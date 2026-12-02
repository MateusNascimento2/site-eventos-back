const request = require('supertest');
const { createApp } = require('../../src/main/app');
const { buildContainer } = require('../../src/main/container');
const { InMemoryEventRepository } = require('../helpers/InMemoryEventRepository');
const { InMemoryOrganizerRepository } = require('../helpers/InMemoryOrganizerRepository');

const verifyToken = async (token) => {
  if (token !== 'token-a') throw new Error('token ruim');
  return { uid: 'uid-a', email: 'a@teste.com' };
};

const base = { title: 'Marina & Lucas', date: '2026-12-01', location: 'Jardim das Acácias' };
const completo = {
  ...base,
  kind: 'casamento',
  time: '19:30',
  address: 'Rua das Flores, 100 — Botafogo, Rio de Janeiro',
  layout: 'lavender',
};
const comToken = (req) => req.set('Authorization', 'Bearer token-a');

function criarApp() {
  return createApp({
    checkDatabase: async () => {},
    container: buildContainer({
      eventRepository: new InMemoryEventRepository(),
      organizerRepository: new InMemoryOrganizerRepository(),
      verifyToken,
    }),
  });
}

const criar = (app, corpo) => comToken(request(app).post('/events')).send(corpo);
const editar = (app, corpo) => comToken(request(app).put('/events/evento-1')).send(corpo);

describe('kind, time e address do evento', () => {
  it('criam com os valores enviados e devolvem no evento', async () => {
    const app = criarApp();

    const res = await criar(app, completo);
    const lido = await comToken(request(app).get('/events/evento-1'));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      kind: 'casamento',
      time: '19:30',
      address: completo.address,
      layout: 'lavender',
    });
    expect(lido.body).toMatchObject({ kind: 'casamento', time: '19:30' });
  });

  it('sem eles, o evento vem como evento, sem horário e sem endereço', async () => {
    const res = await criar(criarApp(), base);

    expect(res.body).toMatchObject({ kind: 'evento', time: null, address: null });
  });

  it('aceitam os três tipos de evento', async () => {
    const app = criarApp();

    for (const kind of ['casamento', 'quinze', 'evento']) {
      expect((await criar(app, { ...base, kind })).body.kind).toBe(kind);
    }
  });

  it('podem ser editados sem mexer no resto', async () => {
    const app = criarApp();
    await criar(app, completo);

    const res = await editar(app, { kind: 'quinze', time: '20:00', address: 'Outra rua, 5' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      kind: 'quinze',
      time: '20:00',
      address: 'Outra rua, 5',
      title: 'Marina & Lucas',
      layout: 'lavender',
    });
  });

  it('texto em branco limpa o horário e o endereço', async () => {
    const app = criarApp();
    await criar(app, completo);

    const res = await editar(app, { time: '  ', address: '' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ time: null, address: null });
  });

  it('retornam 400 quando inválidos, na criação e na edição', async () => {
    const app = criarApp();
    await criar(app, base);
    const invalidos = [
      { kind: 'festa' },
      { kind: 'Casamento' },
      { kind: 5 },
      { time: '25:00' },
      { time: '7:30' },
      { time: '19:60' },
      { time: '19h30' },
      { time: 1930 },
      { address: 'a'.repeat(121) },
      { address: 123 },
    ];

    for (const campos of invalidos) {
      expect((await criar(app, { ...base, ...campos })).status).toBe(400);
      expect((await editar(app, campos)).status).toBe(400);
    }
    expect((await criar(app, { ...base, kind: 'festa' })).body).toEqual({
      error: 'kind deve ser casamento, quinze, evento',
    });
    expect((await criar(app, { ...base, time: '25:00' })).body).toEqual({
      error: 'time deve estar no formato HH:mm',
    });
  });

  it('aparecem no convite público, sem expor dados internos', async () => {
    const app = criarApp();
    await criar(app, completo);
    const convite = await comToken(request(app).post('/events/evento-1/invite'));

    const res = await request(app).get(`/invites/${convite.body.slug}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      slug: convite.body.slug,
      title: 'Marina & Lucas',
      date: '2026-12-01',
      location: 'Jardim das Acácias',
      kind: 'casamento',
      time: '19:30',
      address: completo.address,
      description: '',
      layout: 'lavender',
      guest: null,
    });
  });

  it('a edição aparece no convite público', async () => {
    const app = criarApp();
    await criar(app, base);
    const convite = await comToken(request(app).post('/events/evento-1/invite'));

    await editar(app, { time: '21:15', kind: 'quinze' });
    const res = await request(app).get(`/invites/${convite.body.slug}`);

    expect(res.body).toMatchObject({ time: '21:15', kind: 'quinze' });
  });
});
