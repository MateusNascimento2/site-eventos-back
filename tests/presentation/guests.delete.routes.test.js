const request = require('supertest');
const { criarApp, cadastrar, responder, listar, comToken } = require('../helpers/guestApp');

async function criarComConvidados() {
  const base = await criarApp();
  const ana = await cadastrar(base.app, {
    name: 'Ana Souza',
    status: 'confirmado',
    plusOne: true,
  });
  const bruno = await cadastrar(base.app, { name: 'Bruno Lima', status: 'confirmado' });
  return { ...base, ana: ana.body, bruno: bruno.body };
}

const remover = (app, guestId, token = 'token-a', eventId = 'evento-1') =>
  comToken(request(app).delete(`/events/${eventId}/guests/${guestId}`), token);

describe('DELETE /events/:id/guests/:guestId', () => {
  it('exige autenticação', async () => {
    const { app, ana } = await criarComConvidados();

    const res = await request(app).delete(`/events/evento-1/guests/${ana.id}`);

    expect(res.status).toBe(401);
  });

  it('remove só o convidado indicado e devolve 204 sem corpo', async () => {
    const { app, ana, bruno } = await criarComConvidados();

    const res = await remover(app, ana.id);
    const lista = await listar(app);

    expect(res.status).toBe(204);
    expect(res.body).toEqual({});
    expect(lista.body.map((g) => g.id)).toEqual([bruno.id]);
  });

  it('o resumo do evento deixa de contar o convidado e o acompanhante dele', async () => {
    const { app, ana } = await criarComConvidados();

    await remover(app, ana.id);
    const resumo = await comToken(request(app).get('/events/evento-1/summary'));

    expect(resumo.body).toMatchObject({
      invited: 1,
      confirmed: 1,
      companions: 0,
      expectedPeople: 1,
    });
  });

  it('o link pessoal do convidado removido deixa de identificá-lo', async () => {
    const { app, slug, ana } = await criarComConvidados();

    await remover(app, ana.id);
    const res = await request(app).get(`/invites/${slug}?c=${ana.code}`);

    expect(res.status).toBe(200);
    expect(res.body.guest).toBeNull();
  });

  it('o mesmo nome pode ser cadastrado ou responder de novo depois da remoção', async () => {
    const { app, slug, ana } = await criarComConvidados();

    const antes = await responder(app, slug, { name: 'Ana Souza', status: 'confirmado' });
    await remover(app, ana.id);
    const depois = await responder(app, slug, { name: 'Ana Souza', status: 'confirmado' });

    expect(antes.status).toBe(409);
    expect(depois.status).toBe(201);
  });

  it('remover de novo devolve 404', async () => {
    const { app, ana } = await criarComConvidados();

    await remover(app, ana.id);
    const repetido = await remover(app, ana.id);

    expect(repetido.status).toBe(404);
    expect(repetido.body).toEqual({ error: 'Convidado não encontrado' });
  });

  it('retorna 404 para convidado inexistente ou com id de formato inválido', async () => {
    const { app } = await criarComConvidados();

    expect((await remover(app, 'nao-existe')).status).toBe(404);
    expect((await remover(app, 'a.b')).status).toBe(404);
  });

  it('retorna 404 para evento de outro organizador ou inexistente, sem remover nada', async () => {
    const { app, ana } = await criarComConvidados();

    const alheio = await remover(app, ana.id, 'token-b');
    const semEvento = await remover(app, ana.id, 'token-a', 'nao-existe');
    const lista = await listar(app);

    expect(alheio.status).toBe(404);
    expect(alheio.body).toEqual({ error: 'Evento não encontrado' });
    expect(semEvento.status).toBe(404);
    expect(lista.body).toHaveLength(2);
  });
});
