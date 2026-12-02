const request = require('supertest');
const { criarApp, cadastrar, responder, listar, comToken } = require('../helpers/guestApp');

describe('POST /invites/:slug/rsvp (pública, convite aberto)', () => {
  it('confirma presença sem login e devolve 201 com o código do link pessoal', async () => {
    const { app, slug } = await criarApp();

    const res = await responder(app, slug, {
      name: 'Ana Souza',
      status: 'confirmado',
      plusOne: true,
      plusOneName: 'Pedro',
      message: 'Estaremos lá!',
    });

    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      name: 'Ana Souza',
      status: 'confirmado',
      plusOne: true,
      plusOneName: 'Pedro',
      message: 'Estaremos lá!',
      code: 'codigo0000000000000001',
    });
  });

  it('grava o convidado com origem convite, nome sem espaços extras e data da resposta', async () => {
    const { app, guestRepository, slug } = await criarApp();

    await responder(app, slug, {
      name: '  Ana Souza  ',
      phone: '(21) 98765-4321',
      status: 'confirmado',
    });
    const guardados = await guestRepository.listByEvent('evento-1');

    expect(guardados).toHaveLength(1);
    expect(guardados[0]).toMatchObject({
      name: 'Ana Souza',
      phone: '21987654321',
      status: 'confirmado',
      plusOne: false,
      origin: 'convite',
      respondedAt: expect.any(String),
    });
  });

  it('registra quem não vai', async () => {
    const { app, slug } = await criarApp();

    const res = await responder(app, slug, { name: 'Bruno Lima', status: 'recusado' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Bruno Lima', status: 'recusado', plusOne: false });
  });

  it('não aceita "pendente" como resposta', async () => {
    const { app, slug } = await criarApp();

    const res = await responder(app, slug, { name: 'Ana Souza', status: 'pendente' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'status deve ser confirmado ou recusado' });
  });

  it('ignora id, origin e createdAt enviados no corpo', async () => {
    const { app, guestRepository, slug } = await criarApp();

    await responder(app, slug, {
      name: 'Carla Dias',
      status: 'confirmado',
      id: 'outro-id',
      origin: 'organizador',
      createdAt: '2000-01-01T00:00:00.000Z',
    });
    const [guardado] = await guestRepository.listByEvent('evento-1');

    expect(guardado.id).not.toBe('outro-id');
    expect(guardado.origin).toBe('convite');
    expect(guardado.createdAt).not.toBe('2000-01-01T00:00:00.000Z');
  });

  it('retorna 400 para dados inválidos', async () => {
    const { app, slug } = await criarApp();
    const base = { name: 'Ana', status: 'confirmado' };

    const casos = [
      { ...base, name: undefined },
      { ...base, name: 'a'.repeat(121) },
      { ...base, status: undefined },
      { ...base, status: 'talvez' },
      { ...base, status: 'recusado', plusOne: true },
      { ...base, plusOne: 'sim' },
      { ...base, plusOneName: 'Pedro' },
      { ...base, phone: '12345' },
      { ...base, message: 'a'.repeat(201) },
    ];

    for (const corpo of casos) {
      expect((await responder(app, slug, corpo)).status).toBe(400);
    }
    const semCorpo = await request(app).post(`/invites/${slug}/rsvp`);
    expect(semCorpo.status).toBe(400);
  });

  it('o telefone é opcional e a resposta não devolve telefone', async () => {
    const { app, slug } = await criarApp();

    const res = await responder(app, slug, {
      name: 'Ana',
      status: 'confirmado',
      phone: '21987654321',
    });

    expect(res.status).toBe(201);
    expect(res.body).not.toHaveProperty('phone');
    expect(res.body).not.toHaveProperty('email');
  });

  it('retorna 409 quando o nome já respondeu, mesmo com outra grafia', async () => {
    const { app, guestRepository, slug } = await criarApp();
    await responder(app, slug, { name: 'José da Silva', status: 'confirmado' });

    const repetido = await responder(app, slug, { name: '  JOSE  da silva', status: 'recusado' });

    expect(repetido.status).toBe(409);
    expect(repetido.body).toEqual({
      error: 'Esse nome já respondeu. Use o seu link pessoal para alterar a resposta',
    });
    expect(await guestRepository.listByEvent('evento-1')).toHaveLength(1);
  });

  it('aceita o mesmo nome em eventos diferentes', async () => {
    const { app, slug } = await criarApp();
    await comToken(request(app).post('/events')).send({
      title: 'Outro',
      date: '2026-12-02',
      location: 'Rio',
    });
    const outro = await comToken(request(app).post('/events/evento-2/invite'));
    await responder(app, slug, { name: 'Ana Souza', status: 'confirmado' });

    const res = await responder(app, outro.body.slug, { name: 'Ana Souza', status: 'confirmado' });

    expect(res.status).toBe(201);
  });

  it('responde por um pré-cadastrado sem o link, pelo nome, enquanto ele está pendente', async () => {
    const { app, guestRepository, slug } = await criarApp();
    const pre = await cadastrar(app, { name: 'Ana Souza', phone: '21987654321' });

    const res = await responder(app, slug, {
      name: 'ana souza',
      status: 'confirmado',
      plusOne: true,
    });
    const guardados = await guestRepository.listByEvent('evento-1');

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: 'Ana Souza',
      status: 'confirmado',
      code: pre.body.code,
    });
    expect(guardados).toHaveLength(1);
    expect(guardados[0]).toMatchObject({
      origin: 'organizador',
      phone: '21987654321',
      plusOne: true,
      respondedAt: expect.any(String),
    });
  });

  it('depois de responder pelo nome, uma nova resposta sem o link dá 409', async () => {
    const { app, slug } = await criarApp();
    await cadastrar(app, { name: 'Ana Souza' });
    await responder(app, slug, { name: 'Ana Souza', status: 'confirmado' });

    const res = await responder(app, slug, { name: 'Ana Souza', status: 'recusado' });

    expect(res.status).toBe(409);
  });

  describe('com o link pessoal (code)', () => {
    it('atualiza exatamente aquele convidado, mesmo com outro nome digitado', async () => {
      const { app, guestRepository, slug } = await criarApp();
      const pre = await cadastrar(app, { name: 'Ana Souza' });
      await cadastrar(app, { name: 'Bruno Lima' });

      const res = await responder(app, slug, {
        code: pre.body.code,
        name: 'Qualquer Nome',
        status: 'confirmado',
        plusOne: true,
        plusOneName: 'Pedro',
        message: 'Até lá!',
      });
      const guardados = await guestRepository.listByEvent('evento-1');

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        name: 'Ana Souza',
        status: 'confirmado',
        code: pre.body.code,
      });
      expect(guardados).toHaveLength(2);
      expect(guardados.find((g) => g.name === 'Ana Souza')).toMatchObject({
        status: 'confirmado',
        plusOne: true,
        plusOneName: 'Pedro',
        message: 'Até lá!',
      });
      expect(guardados.find((g) => g.name === 'Bruno Lima').status).toBe('pendente');
    });

    it('o nome não é obrigatório quando há código', async () => {
      const { app, slug } = await criarApp();
      const pre = await cadastrar(app, { name: 'Ana Souza' });

      const res = await responder(app, slug, { code: pre.body.code, status: 'recusado' });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ name: 'Ana Souza', status: 'recusado' });
    });

    it('permite mudar de ideia quantas vezes quiser', async () => {
      const { app, slug } = await criarApp();
      const pre = await cadastrar(app, { name: 'Ana Souza' });

      await responder(app, slug, { code: pre.body.code, status: 'confirmado', plusOne: true });
      const muda = await responder(app, slug, { code: pre.body.code, status: 'recusado' });
      const lista = await listar(app);

      expect(muda.status).toBe(201);
      expect(lista.body).toHaveLength(1);
      expect(lista.body[0]).toMatchObject({
        status: 'recusado',
        plusOne: false,
        plusOneName: null,
      });
    });

    it('o resumo reflete a resposta do link pessoal', async () => {
      const { app, slug } = await criarApp();
      const pre = await cadastrar(app, { name: 'Ana Souza' });

      await responder(app, slug, { code: pre.body.code, status: 'confirmado', plusOne: true });
      const resumo = await comToken(request(app).get('/events/evento-1/summary'));

      expect(resumo.body).toMatchObject({
        invited: 1,
        confirmed: 1,
        pending: 0,
        companions: 1,
        expectedPeople: 2,
        responseRate: 100,
      });
    });

    it('código desconhecido ou malformado cai no fluxo pelo nome', async () => {
      const { app, slug } = await criarApp();

      const desconhecido = await responder(app, slug, {
        code: 'naoexiste-naoexiste-naoexiste',
        name: 'Ana Souza',
        status: 'confirmado',
      });
      const malformado = await responder(app, slug, {
        code: '../x',
        name: 'Bruno Lima',
        status: 'confirmado',
      });
      const semNome = await responder(app, slug, {
        code: 'naoexiste-naoexiste-naoexiste',
        status: 'confirmado',
      });

      expect(desconhecido.status).toBe(201);
      expect(malformado.status).toBe(201);
      expect(semNome.status).toBe(400);
    });

    it('o código de um evento não vale em outro', async () => {
      const { app } = await criarApp();
      const pre = await cadastrar(app, { name: 'Ana Souza' });
      await comToken(request(app).post('/events')).send({
        title: 'Outro',
        date: '2026-12-02',
        location: 'Rio',
      });
      const outro = await comToken(request(app).post('/events/evento-2/invite'));

      const res = await responder(app, outro.body.slug, {
        code: pre.body.code,
        name: 'Intruso Silva',
        status: 'confirmado',
      });
      const original = await listar(app);

      expect(res.status).toBe(201);
      expect(original.body[0].status).toBe('pendente');
    });
  });

  it('retorna 404 para slug inexistente, inválido, trocado ou desativado', async () => {
    const { app, slug } = await criarApp();
    const corpo = { name: 'Ana Souza', status: 'confirmado' };

    const inexistente = await responder(app, 'AAAAAAAAAAAA', corpo);
    const invalido = await responder(app, 'abc', corpo);
    const novo = await comToken(request(app).post('/events/evento-1/invite/regenerate'));
    const antigo = await responder(app, slug, corpo);
    await comToken(request(app).delete('/events/evento-1/invite'));
    const desativado = await responder(app, novo.body.slug, corpo);

    for (const res of [inexistente, invalido, antigo, desativado]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'Convite não encontrado' });
    }
  });

  it('não grava nada quando o convite não existe', async () => {
    const { app, guestRepository } = await criarApp();

    await responder(app, 'AAAAAAAAAAAA', { name: 'Ana Souza', status: 'confirmado' });

    expect(await guestRepository.listByEvent('evento-1')).toEqual([]);
  });
});

describe('GET /invites/:slug?c= (link pessoal)', () => {
  it('sem código ou com código desconhecido devolve guest null', async () => {
    const { app, slug } = await criarApp();

    const sem = await request(app).get(`/invites/${slug}`);
    const desconhecido = await request(app).get(`/invites/${slug}?c=naoexiste-naoexiste-naoexiste`);
    const malformado = await request(app).get(`/invites/${slug}?c=../x`);
    const repetido = await request(app).get(`/invites/${slug}?c=a&c=b`);

    for (const res of [sem, desconhecido, malformado, repetido]) {
      expect(res.status).toBe(200);
      expect(res.body.guest).toBeNull();
    }
  });

  it('com o código devolve só nome e resposta atual do convidado', async () => {
    const { app, slug } = await criarApp();
    const pre = await cadastrar(app, { name: 'Ana Souza', phone: '21987654321' });

    const antes = await request(app).get(`/invites/${slug}?c=${pre.body.code}`);
    await responder(app, slug, {
      code: pre.body.code,
      status: 'confirmado',
      plusOne: true,
      plusOneName: 'Pedro',
      message: 'Até lá!',
    });
    const depois = await request(app).get(`/invites/${slug}?c=${pre.body.code}`);

    expect(antes.body.guest).toEqual({
      name: 'Ana Souza',
      status: 'pendente',
      plusOne: false,
      plusOneName: null,
      message: null,
    });
    expect(depois.body.guest).toEqual({
      name: 'Ana Souza',
      status: 'confirmado',
      plusOne: true,
      plusOneName: 'Pedro',
      message: 'Até lá!',
    });
    expect(depois.body.guest).not.toHaveProperty('phone');
    expect(depois.body.guest).not.toHaveProperty('code');
  });

  it('o código de um evento não revela convidado em outro convite', async () => {
    const { app } = await criarApp();
    const pre = await cadastrar(app, { name: 'Ana Souza' });
    await comToken(request(app).post('/events')).send({
      title: 'Outro',
      date: '2026-12-02',
      location: 'Rio',
    });
    const outro = await comToken(request(app).post('/events/evento-2/invite'));

    const res = await request(app).get(`/invites/${outro.body.slug}?c=${pre.body.code}`);

    expect(res.body.guest).toBeNull();
  });
});
