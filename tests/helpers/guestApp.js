const request = require('supertest');
const { createApp } = require('../../src/main/app');
const { buildContainer } = require('../../src/main/container');
const { InMemoryEventRepository } = require('./InMemoryEventRepository');
const { InMemoryOrganizerRepository } = require('./InMemoryOrganizerRepository');
const { InMemoryGuestRepository } = require('./InMemoryGuestRepository');

const usuarios = {
  'token-a': { uid: 'uid-a', email: 'a@teste.com' },
  'token-b': { uid: 'uid-b', email: 'b@teste.com' },
};

const verifyToken = async (token) => {
  if (!usuarios[token]) throw new Error('token ruim');
  return usuarios[token];
};

const evento = { title: 'Casamento', date: '2026-12-01', location: 'Rio de Janeiro' };
const comToken = (req, token = 'token-a') => req.set('Authorization', `Bearer ${token}`);

// App com um evento (evento-1) que já tem convite; os códigos dos convidados são previsíveis
async function criarApp() {
  let contador = 0;
  const guestRepository = new InMemoryGuestRepository();
  const app = createApp({
    checkDatabase: async () => {},
    container: buildContainer({
      eventRepository: new InMemoryEventRepository(),
      guestRepository,
      organizerRepository: new InMemoryOrganizerRepository(),
      generateCode: () => `codigo${String(++contador).padStart(16, '0')}`,
      verifyToken,
    }),
  });
  await comToken(request(app).post('/events')).send(evento);
  const convite = await comToken(request(app).post('/events/evento-1/invite'));
  return { app, guestRepository, slug: convite.body.slug };
}

const cadastrar = (app, corpo, token = 'token-a', eventId = 'evento-1') =>
  comToken(request(app).post(`/events/${eventId}/guests`), token).send(corpo);

const responder = (app, slug, corpo) => request(app).post(`/invites/${slug}/rsvp`).send(corpo);

const listar = (app, query = '', token = 'token-a') =>
  comToken(request(app).get(`/events/evento-1/guests${query}`), token);

module.exports = { criarApp, cadastrar, responder, listar, comToken, evento };
