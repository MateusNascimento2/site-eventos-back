const request = require('supertest');
const { criarApp, cadastrar, responder, listar, comToken } = require('../helpers/guestApp');

describe('POST /events/:id/guests (pré-cadastro)', () => {
  it('exige autenticação', async () => {
    const { app } = await criarApp();

    const res = await request(app).post('/events/evento-1/guests').send({ name: 'Ana Souza' });

    expect(res.status).toBe(401);
  });

  it('cadastra o convidado como pendente, com link pessoal, e devolve 201 sem cache', async () => {
    const { app } = await criarApp();

    const res = await cadastrar(app, { name: '  Ana Souza ', phone: '(21) 98765-4321' });

    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      id: expect.any(String),
      name: 'Ana Souza',
      phone: '21987654321',
      status: 'pendente',
      plusOne: false,
      plusOneName: null,
      message: null,
      origin: 'organizador',
      code: 'codigo0000000000000001',
      respondedAt: null,
      createdAt: expect.any(String),
    });
  });

  it('o telefone é opcional e o nome já basta', async () => {
    const { app } = await criarApp();

    const res = await cadastrar(app, { name: 'Bruno Lima' });

    expect(res.status).toBe(201);
    expect(res.body.phone).toBeNull();
  });

  it('aceita cadastrar já como confirmado, com acompanhante, e marca a data da resposta', async () => {
    const { app } = await criarApp();

    const res = await cadastrar(app, {
      name: 'Carla Dias',
      status: 'confirmado',
      plusOne: true,
      plusOneName: ' Pedro ',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'confirmado',
      plusOne: true,
      plusOneName: 'Pedro',
      respondedAt: expect.any(String),
    });
  });

  it('cada convidado recebe um código diferente e o convidado aparece na lista', async () => {
    const { app } = await criarApp();

    const a = await cadastrar(app, { name: 'Ana Souza' });
    const b = await cadastrar(app, { name: 'Bruno Lima' });
    const lista = await listar(app);

    expect(a.body.code).not.toBe(b.body.code);
    expect(lista.body.map((g) => g.name)).toEqual(['Ana Souza', 'Bruno Lima']);
  });

  it('ignora id, code, origin e createdAt enviados no corpo', async () => {
    const { app } = await criarApp();

    const res = await cadastrar(app, {
      name: 'Ana Souza',
      id: 'x',
      code: 'invasor-invasor-invasor',
      origin: 'convite',
      createdAt: '2000-01-01T00:00:00.000Z',
      respondedAt: '2000-01-01T00:00:00.000Z',
    });

    expect(res.status).toBe(201);
    expect(res.body.id).not.toBe('x');
    expect(res.body.code).toBe('codigo0000000000000001');
    expect(res.body.origin).toBe('organizador');
    expect(res.body.createdAt).not.toBe('2000-01-01T00:00:00.000Z');
    expect(res.body.respondedAt).toBeNull();
  });

  it('retorna 409 para o mesmo nome, mesmo com outra grafia, mas aceita em outro evento', async () => {
    const { app } = await criarApp();
    await cadastrar(app, { name: 'José Álvares' });

    const repetido = await cadastrar(app, { name: '  JOSE   alvares ' });
    await comToken(request(app).post('/events')).send({
      title: 'Outro',
      date: '2026-12-02',
      location: 'Rio',
    });
    const outroEvento = await cadastrar(app, { name: 'José Álvares' }, 'token-a', 'evento-2');

    expect(repetido.status).toBe(409);
    expect(repetido.body).toEqual({ error: 'Já existe um convidado com esse nome neste evento' });
    expect(outroEvento.status).toBe(201);
  });

  it('retorna 400 para dados inválidos', async () => {
    const { app } = await criarApp();
    const casos = [
      {},
      { name: '' },
      { name: 'A' },
      { name: 'a'.repeat(121) },
      { name: 'Ana', phone: '12345' },
      { name: 'Ana', phone: 123 },
      { name: 'Ana', status: 'talvez' },
      { name: 'Ana', plusOne: 'sim' },
      { name: 'Ana', plusOne: true },
      { name: 'Ana', status: 'recusado', plusOne: true },
      { name: 'Ana', plusOneName: 'Pedro' },
      { name: 'Ana', status: 'confirmado', plusOne: true, plusOneName: 'a'.repeat(121) },
    ];

    for (const corpo of casos) {
      expect((await cadastrar(app, corpo)).status).toBe(400);
    }
    const semCorpo = await comToken(request(app).post('/events/evento-1/guests'));
    expect(semCorpo.status).toBe(400);
    expect((await listar(app)).body).toEqual([]);
  });

  it('retorna 404 para evento de outro organizador, inexistente ou id inválido', async () => {
    const { app } = await criarApp();

    const alheio = await cadastrar(app, { name: 'Ana Souza' }, 'token-b');
    const inexistente = await cadastrar(app, { name: 'Ana Souza' }, 'token-a', 'nao-existe');
    const invalido = await cadastrar(app, { name: 'Ana Souza' }, 'token-a', '..%2Fx');

    for (const res of [alheio, inexistente, invalido]) expect(res.status).toBe(404);
    expect(alheio.body).toEqual({ error: 'Evento não encontrado' });
    expect((await listar(app)).body).toEqual([]);
  });
});

describe('GET /events/:id/guests', () => {
  it('exige autenticação', async () => {
    const { app } = await criarApp();

    expect((await request(app).get('/events/evento-1/guests')).status).toBe(401);
  });

  it('devolve lista vazia quando não há convidados', async () => {
    const { app } = await criarApp();

    const res = await listar(app);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('lista pré-cadastrados e respostas do convite, do mais antigo ao mais novo, sem cache', async () => {
    const { app, slug } = await criarApp();
    await cadastrar(app, { name: 'Ana', phone: '21987654321' });
    await responder(app, slug, {
      name: 'Bruno',
      status: 'confirmado',
      plusOne: true,
      plusOneName: 'Júlia',
      message: 'Parabéns!',
    });

    const res = await listar(app);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.map((g) => [g.name, g.status, g.origin])).toEqual([
      ['Ana', 'pendente', 'organizador'],
      ['Bruno', 'confirmado', 'convite'],
    ]);
    expect(res.body[1]).toMatchObject({
      plusOne: true,
      plusOneName: 'Júlia',
      message: 'Parabéns!',
      respondedAt: expect.any(String),
      code: expect.any(String),
    });
    expect(res.body[0]).not.toHaveProperty('nameKey');
  });

  it('filtra por status', async () => {
    const { app } = await criarApp();
    await cadastrar(app, { name: 'Pendente' });
    await cadastrar(app, { name: 'Vai', status: 'confirmado' });
    await cadastrar(app, { name: 'Nao vai', status: 'recusado' });

    const nomes = async (status) =>
      (await listar(app, `?status=${status}`)).body.map((g) => g.name);

    expect(await nomes('pendente')).toEqual(['Pendente']);
    expect(await nomes('confirmado')).toEqual(['Vai']);
    expect(await nomes('recusado')).toEqual(['Nao vai']);
  });

  it('retorna 400 para filtro inválido', async () => {
    const { app } = await criarApp();

    for (const consulta of ['status=talvez', 'status=', 'confirmed=true', 'status=a&status=b']) {
      const res = await listar(app, `?${consulta}`);
      expect(res.status).toBe(consulta === 'confirmed=true' ? 200 : 400);
    }
    expect((await listar(app, '?status=talvez')).body).toEqual({
      error: 'status deve ser pendente, confirmado, recusado',
    });
  });

  it('retorna 404 para evento de outro organizador, inexistente ou id inválido', async () => {
    const { app } = await criarApp();

    const alheio = await listar(app, '', 'token-b');
    const inexistente = await comToken(request(app).get('/events/nao-existe/guests'));
    const invalido = await comToken(request(app).get('/events/..%2Fx/guests'));

    for (const res of [alheio, inexistente, invalido]) expect(res.status).toBe(404);
    expect(alheio.body).toEqual({ error: 'Evento não encontrado' });
  });
});

describe('GET /events/:id/summary', () => {
  const resumo = (app, token = 'token-a') =>
    comToken(request(app).get('/events/evento-1/summary'), token);

  it('exige autenticação', async () => {
    const { app } = await criarApp();

    expect((await request(app).get('/events/evento-1/summary')).status).toBe(401);
  });

  it('devolve zeros quando não há convidados', async () => {
    const { app } = await criarApp();

    const res = await resumo(app);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      invited: 0,
      confirmed: 0,
      declined: 0,
      pending: 0,
      companions: 0,
      expectedPeople: 0,
      responseRate: 0,
    });
  });

  it('conta convidados, respostas, pendentes, acompanhantes e a taxa de resposta', async () => {
    const { app, slug } = await criarApp();
    await cadastrar(app, { name: 'Pendente 1' });
    await cadastrar(app, { name: 'Pendente 2' });
    await cadastrar(app, { name: 'Com +1', status: 'confirmado', plusOne: true });
    await cadastrar(app, { name: 'Sozinho', status: 'confirmado' });
    await responder(app, slug, { name: 'Aberto', status: 'recusado' });

    const res = await resumo(app);

    expect(res.body).toEqual({
      invited: 5,
      confirmed: 2,
      declined: 1,
      pending: 2,
      companions: 1,
      expectedPeople: 3,
      responseRate: 60,
    });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('retorna 404 para evento de outro organizador', async () => {
    const { app } = await criarApp();

    expect((await resumo(app, 'token-b')).status).toBe(404);
  });
});
