const { gerarPayloadPix } = require('../../domain/pix');
const { findInviteEvent } = require('./findInviteEvent');

class GetPublicGifts {
  constructor({ eventRepository, giftRepository, organizerRepository }) {
    this.eventRepository = eventRepository;
    this.organizerRepository = organizerRepository;
    this.giftRepository = giftRepository;
  }

  async execute({ slug }) {
    const event = await findInviteEvent({
      eventRepository: this.eventRepository,
      organizerRepository: this.organizerRepository,
      slug,
    });
    const gifts = await this.giftRepository.listByEvent(event.id);

    return {
      gifts: gifts.map((g) => ({
        id: g.id,
        name: g.name,
        description: g.description,
        emoji: g.emoji,
        price: g.price,
        note: g.note,
      })),
      // O Pix só aparece quando o organizador habilitou
      pix: event.pixEnabled
        ? {
            key: event.pixKey,
            name: event.pixName,
            whatsapp: event.whatsapp,
            payload: gerarPayloadPix({
              key: event.pixKey,
              name: event.pixName,
              city: event.pixCity,
            }),
          }
        : null,
    };
  }
}

module.exports = { GetPublicGifts };
