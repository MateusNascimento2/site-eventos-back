const { NotFoundError } = require('../../domain/errors');

const SLUG_VALIDO = /^[A-Za-z0-9_-]{12}$/;

async function findInviteEvent({ eventRepository, organizerRepository, slug }) {
  if (!SLUG_VALIDO.test(slug)) throw new NotFoundError('Convite não encontrado');

  const event = await eventRepository.findBySlug(slug);
  if (!event) throw new NotFoundError('Convite não encontrado');

  // Organizador desativado pelo admin tira os convites do ar
  const organizer = await organizerRepository.findById(event.organizerId);
  if (organizer?.disabled) throw new NotFoundError('Convite não encontrado');

  return event;
}

module.exports = { findInviteEvent };
