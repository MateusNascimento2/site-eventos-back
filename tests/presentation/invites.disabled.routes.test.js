const request = require('supertest');
const { createApp } = require('../../src/main/app');
const { buildContainer } = require('../../src/main/container');
const { Organizer } = require('../../src/domain/entities/Organizer');
const { InMemoryEventRepository } = require('../helpers/InMemoryEventRepository');
const { InMemoryOrganizerRepository } = require('../helpers/InMemoryOrganizerRepository');
const { InMemoryGuestRepository } = require('../helpers/InMemoryGuestRepository');
const { InMemoryGiftRepository } = require('../helpers/InMemoryGiftRepository');
const { InMemoryAuditLogRepository } = require('../helpers/InMemoryAuditLogRepository');

const usuarios = {
  'token-admin': { uid: 'uid-admin', email: 'admin@teste.com', admin: true },
  'token-a': { uid: 'uid-a', email: 'a@teste.com' },
};

const comToken = (req, token) => req.set('Authorization', `Bearer ${token}`);
const rsvp = { name: 'Bia', email: 'bia@teste.com', phone: '21999998888', confirmed: true };

async function criarCenario() {
  const organizerRepository = new InMemoryOrganizerRepository();
  const app = createApp({
    checkDatabase: async () => {},
    container: buildContainer({
      eventRepository: new InMemoryEventRepository(),
      organizerRepository,
      guestRepository: new InMemoryGuestRepository(),
      giftRepository: new InMemoryGiftRepository(),
      auditLogRepository: new InMemoryAuditLogRepository(),
      setUserDisabled: async () => {},
      verifyToken: async (token) => usuarios[token],
    }),
  });

  await organizerRepository.create(
    new Organizer({ id: 'uid-a', name: 'Ana', email: 'a@teste.com' }),
  );
  await comToken(request(app).post('/events'), 'token-a').send({
    title: 'Casamento',
    date: '2026-12-01',
    location: 'Rio',
  });
  const convite = await comToken(request(app).post('/events/evento-1/invite'), 'token-a');

  return { app, slug: convite.body.slug };
}

describe('convites de organizador desativado', () => {
  it('saem do ar: convite, presentes e RSVP respondem 404', async () => {
    const { app, slug } = await criarCenario();
    expect((await request(app).get(`/invites/${slug}`)).status).toBe(200);

    await comToken(request(app).post('/admin/organizers/uid-a/disable'), 'token-admin');

    const convite = await request(app).get(`/invites/${slug}`);
    const presentes = await request(app).get(`/invites/${slug}/gifts`);
    const resposta = await request(app).post(`/invites/${slug}/rsvp`).send(rsvp);

    expect(convite.status).toBe(404);
    expect(convite.body).toEqual({ error: 'Convite não encontrado' });
    expect(presentes.status).toBe(404);
    expect(resposta.status).toBe(404);
  });

  it('voltam quando o organizador é reativado', async () => {
    const { app, slug } = await criarCenario();
    await comToken(request(app).post('/admin/organizers/uid-a/disable'), 'token-admin');
    await comToken(request(app).post('/admin/organizers/uid-a/enable'), 'token-admin');

    expect((await request(app).get(`/invites/${slug}`)).status).toBe(200);
    expect((await request(app).post(`/invites/${slug}/rsvp`).send(rsvp)).status).toBe(201);
  });

  it('não bloqueia o convite de organizador ativo', async () => {
    const { app, slug } = await criarCenario();

    expect((await request(app).get(`/invites/${slug}/gifts`)).status).toBe(200);
  });
});
