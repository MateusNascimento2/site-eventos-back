const request = require('supertest');
const { createApp } = require('../../src/main/app');
const { buildContainer } = require('../../src/main/container');
const { InMemoryEventRepository } = require('../helpers/InMemoryEventRepository');
const { InMemoryGiftRepository } = require('../helpers/InMemoryGiftRepository');
const { InMemoryOrganizerRepository } = require('../helpers/InMemoryOrganizerRepository');

const verifyToken = async (token) => {
  if (token !== 'token-a') throw new Error('token ruim');
  return { uid: 'uid-a', email: 'a@teste.com' };
};

const comToken = (req) => req.set('Authorization', 'Bearer token-a');

async function criarApp() {
  const app = createApp({
    checkDatabase: async () => {},
    container: buildContainer({
      eventRepository: new InMemoryEventRepository(),
      giftRepository: new InMemoryGiftRepository(),
      organizerRepository: new InMemoryOrganizerRepository(),
      verifyToken,
    }),
  });
  await comToken(request(app).post('/events')).send({
    title: 'Casamento',
    date: '2026-12-01',
    location: 'Rio',
  });
  const convite = await comToken(request(app).post('/events/evento-1/invite'));
  return { app, slug: convite.body.slug };
}

const criar = (app, corpo) => comToken(request(app).post('/events/evento-1/gifts')).send(corpo);
const editar = (app, giftId, corpo) =>
  comToken(request(app).put(`/events/evento-1/gifts/${giftId}`)).send(corpo);

describe('emoji, price e note do presente', () => {
  it('criam com os valores enviados', async () => {
    const { app } = await criarApp();

    const res = await criar(app, {
      name: 'Cafeteira',
      emoji: '☕',
      price: 249.9,
      note: 'Pode ser a de cápsulas',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: 'Cafeteira',
      emoji: '☕',
      price: 249.9,
      note: 'Pode ser a de cápsulas',
    });
  });

  it('sem eles, o presente vem com 🎁, preço 0 e sem observação', async () => {
    const { app } = await criarApp();

    const res = await criar(app, { name: 'Panela' });

    expect(res.body).toMatchObject({ emoji: '🎁', price: 0, note: null });
  });

  it('arredonda o preço para centavos e aceita observação em branco como vazia', async () => {
    const { app } = await criarApp();

    const res = await criar(app, { name: 'Panela', price: 10.456, note: '   ' });

    expect(res.body).toMatchObject({ price: 10.46, note: null });
  });

  it('editam só o que veio e mantêm o resto', async () => {
    const { app } = await criarApp();
    const { body } = await criar(app, { name: 'Panela', emoji: '🍳', price: 100, note: 'Inox' });

    const res = await editar(app, body.id, { price: 120 });
    const limpa = await editar(app, body.id, { note: '' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Panela', emoji: '🍳', price: 120, note: 'Inox' });
    expect(limpa.body.note).toBeNull();
  });

  it('retornam 400 quando inválidos, na criação e na edição', async () => {
    const { app } = await criarApp();
    const { body } = await criar(app, { name: 'Panela' });
    const invalidos = [
      { emoji: '' },
      { emoji: '   ' },
      { emoji: 'a'.repeat(17) },
      { emoji: 5 },
      { price: -1 },
      { price: '100' },
      { price: null },
      { price: 1000001 },
      { price: Number.NaN },
      { note: 'a'.repeat(201) },
      { note: 5 },
    ];

    for (const campos of invalidos) {
      expect((await criar(app, { name: 'Outra', ...campos })).status).toBe(400);
      expect((await editar(app, body.id, campos)).status).toBe(400);
    }
  });

  it('aparecem na lista do organizador e no convite público', async () => {
    const { app, slug } = await criarApp();
    await criar(app, { name: 'Cafeteira', emoji: '☕', price: 249.9, note: 'Cápsulas' });

    const lista = await comToken(request(app).get('/events/evento-1/gifts'));
    const publico = await request(app).get(`/invites/${slug}/gifts`);

    expect(lista.body[0]).toMatchObject({ emoji: '☕', price: 249.9, note: 'Cápsulas' });
    expect(publico.body.gifts).toEqual([
      {
        id: expect.any(String),
        name: 'Cafeteira',
        description: '',
        emoji: '☕',
        price: 249.9,
        note: 'Cápsulas',
      },
    ]);
  });
});
