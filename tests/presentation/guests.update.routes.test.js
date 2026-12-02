const request = require('supertest');
const { criarApp, cadastrar, responder, listar, comToken } = require('../helpers/guestApp');

async function criarComConvidado() {
  const base = await criarApp();
  const ana = await cadastrar(base.app, { name: 'Ana Souza', phone: '21987654321' });
  return { ...base, guestId: ana.body.id };
}

const editar = (app, guestId, corpo, token = 'token-a', eventId = 'evento-1') =>
  comToken(request(app).put(`/events/${eventId}/guests/${guestId}`), token).send(corpo);

describe('PUT /events/:id/guests/:guestId', () => {
  it('exige autenticação', async () => {
    const { app, guestId } = await criarComConvidado();

    const res = await request(app).put(`/events/evento-1/guests/${guestId}`).send({ name: 'X' });

    expect(res.status).toBe(401);
  });

  it('edita nome e telefone e mantém o resto, sem cache', async () => {
    const { app, guestId } = await criarComConvidado();

    const res = await editar(app, guestId, { name: '  Ana Maria  ', phone: '(21) 91234-5678' });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      id: guestId,
      name: 'Ana Maria',
      phone: '21912345678',
      status: 'pendente',
      code: 'codigo0000000000000001',
    });
  });

  it('o organizador marca a resposta e a data da resposta é registrada', async () => {
    const { app, guestId } = await criarComConvidado();

    const res = await editar(app, guestId, {
      status: 'confirmado',
      plusOne: true,
      plusOneName: 'Pedro',
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'confirmado',
      plusOne: true,
      plusOneName: 'Pedro',
      respondedAt: expect.any(String),
    });
  });

  it('voltar para pendente limpa a data da resposta e o acompanhante', async () => {
    const { app, guestId } = await criarComConvidado();
    await editar(app, guestId, { status: 'confirmado', plusOne: true });

    const res = await editar(app, guestId, { status: 'pendente' });

    expect(res.body).toMatchObject({
      status: 'pendente',
      plusOne: false,
      plusOneName: null,
      respondedAt: null,
    });
  });

  it('ao mudar para recusado, tira o acompanhante junto', async () => {
    const { app, guestId } = await criarComConvidado();
    await editar(app, guestId, { status: 'confirmado', plusOne: true, plusOneName: 'Pedro' });

    const res = await editar(app, guestId, { status: 'recusado' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'recusado', plusOne: false, plusOneName: null });
  });

  it('tirar o acompanhante apaga o nome dele', async () => {
    const { app, guestId } = await criarComConvidado();
    await editar(app, guestId, { status: 'confirmado', plusOne: true, plusOneName: 'Pedro' });

    const res = await editar(app, guestId, { plusOne: false });

    expect(res.body).toMatchObject({ status: 'confirmado', plusOne: false, plusOneName: null });
  });

  it('não aceita acompanhante para quem não confirmou', async () => {
    const { app, guestId } = await criarComConvidado();

    const res = await editar(app, guestId, { status: 'recusado', plusOne: true });

    expect(res.status).toBe(400);
  });

  it('a alteração aparece na lista e no resumo do evento', async () => {
    const { app, guestId } = await criarComConvidado();

    await editar(app, guestId, { status: 'confirmado', plusOne: true });
    const lista = await listar(app, '?status=confirmado');
    const resumo = await comToken(request(app).get('/events/evento-1/summary'));

    expect(lista.body).toHaveLength(1);
    expect(resumo.body).toMatchObject({
      confirmed: 1,
      pending: 0,
      companions: 1,
      expectedPeople: 2,
      responseRate: 100,
    });
  });

  it('não muda código, origem nem outros campos do convidado', async () => {
    const { app, guestId } = await criarComConvidado();

    const res = await editar(app, guestId, {
      name: 'Ana Maria',
      code: 'invasor-invasor-invasor',
      origin: 'convite',
      id: 'x',
      createdAt: '2000-01-01T00:00:00.000Z',
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: guestId,
      code: 'codigo0000000000000001',
      origin: 'organizador',
    });
    expect(res.body.createdAt).not.toBe('2000-01-01T00:00:00.000Z');
  });

  it('retorna 409 ao trocar para o nome de outro convidado, mas aceita o próprio nome', async () => {
    const { app, guestId } = await criarComConvidado();
    await cadastrar(app, { name: 'Bruno Lima' });

    const repetido = await editar(app, guestId, { name: 'bruno  LIMA' });
    const proprio = await editar(app, guestId, { name: 'ANA SOUZA' });

    expect(repetido.status).toBe(409);
    expect(repetido.body).toEqual({ error: 'Já existe um convidado com esse nome neste evento' });
    expect(proprio.status).toBe(200);
  });

  it('retorna 400 para dados inválidos e sem nenhum campo editável', async () => {
    const { app, guestId } = await criarComConvidado();
    const casos = [
      { name: '' },
      { name: 'a'.repeat(121) },
      { phone: '12345' },
      { status: 'talvez' },
      { status: 'confirmado', plusOne: 'sim' },
      { plusOne: true },
      { plusOneName: 'Pedro' },
      { email: 'outro@teste.com' },
      {},
    ];

    for (const corpo of casos) {
      expect((await editar(app, guestId, corpo)).status).toBe(400);
    }
    const semCorpo = await comToken(request(app).put(`/events/evento-1/guests/${guestId}`));
    expect(semCorpo.status).toBe(400);
  });

  it('retorna 404 para convidado inexistente ou com id de formato inválido', async () => {
    const { app } = await criarComConvidado();

    const inexistente = await editar(app, 'nao-existe', { name: 'Xis' });
    const invalido = await editar(app, 'a.b', { name: 'Xis' });

    expect(inexistente.status).toBe(404);
    expect(inexistente.body).toEqual({ error: 'Convidado não encontrado' });
    expect(invalido.status).toBe(404);
  });

  it('retorna 404 para evento de outro organizador ou inexistente, sem alterar nada', async () => {
    const { app, guestId } = await criarComConvidado();

    const alheio = await editar(app, guestId, { name: 'Invasor' }, 'token-b');
    const semEvento = await editar(app, guestId, { name: 'Xis' }, 'token-a', 'nao-existe');
    const lista = await listar(app);

    expect(alheio.status).toBe(404);
    expect(alheio.body).toEqual({ error: 'Evento não encontrado' });
    expect(semEvento.status).toBe(404);
    expect(lista.body[0].name).toBe('Ana Souza');
  });

  it('o link pessoal continua valendo depois da edição', async () => {
    const { app, slug, guestId } = await criarComConvidado();
    await editar(app, guestId, { name: 'Ana Maria' });

    const res = await request(app).get(`/invites/${slug}?c=codigo0000000000000001`);

    expect(res.body.guest).toMatchObject({ name: 'Ana Maria', status: 'pendente' });
    expect(responder).toBeDefined();
  });
});
