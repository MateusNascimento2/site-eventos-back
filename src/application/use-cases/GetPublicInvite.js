const { CODIGO_VALIDO } = require('../../domain/entities/Guest');
const { findInviteEvent } = require('./findInviteEvent');

class GetPublicInvite {
  constructor({ eventRepository, organizerRepository, guestRepository }) {
    this.eventRepository = eventRepository;
    this.organizerRepository = organizerRepository;
    this.guestRepository = guestRepository;
  }

  async execute({ slug, code }) {
    const event = await findInviteEvent({
      eventRepository: this.eventRepository,
      organizerRepository: this.organizerRepository,
      slug,
    });

    // Com o link pessoal, devolve a resposta atual daquele convidado
    let guest = null;
    if (typeof code === 'string' && CODIGO_VALIDO.test(code)) {
      const convidado = await this.guestRepository.findByCode(event.id, code);
      if (convidado) {
        guest = {
          name: convidado.name,
          status: convidado.status,
          plusOne: convidado.plusOne,
          plusOneName: convidado.plusOneName,
          message: convidado.message,
        };
      }
    }

    // Só o que o convidado pode ver: nada de organizerId, id interno ou dados de Pix
    return {
      slug: event.slug,
      title: event.title,
      date: event.date,
      location: event.location,
      kind: event.kind,
      time: event.time,
      address: event.address,
      description: event.description,
      layout: event.layout,
      guest,
    };
  }
}

module.exports = { GetPublicInvite };
