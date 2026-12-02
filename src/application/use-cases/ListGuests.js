const { STATUS } = require('../../domain/entities/Guest');
const { ValidationError } = require('../../domain/errors');

// Busca sem diferenciar maiúsculas e acentos
function paraBusca(texto) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

class ListGuests {
  constructor({ guestRepository, getEvent }) {
    this.guestRepository = guestRepository;
    this.getEvent = getEvent;
  }

  async execute({ eventId, organizerId, status, search, page = 1, limit }) {
    if (status !== undefined && !STATUS.includes(status)) {
      throw new ValidationError(`status deve ser ${STATUS.join(', ')}`);
    }

    await this.getEvent.execute({ eventId, organizerId });
    let guests = await this.guestRepository.listByEvent(eventId);

    if (status !== undefined) guests = guests.filter((g) => g.status === status);

    const termo = search ? paraBusca(search) : '';
    if (termo) {
      const digitos = termo.replace(/\D/g, '');
      guests = guests.filter(
        (g) =>
          paraBusca(g.name).includes(termo) ||
          (digitos.length >= 3 && (g.phone || '').includes(digitos)),
      );
    }

    const total = guests.length;
    if (limit === undefined) return { guests, total, page: 1, totalPages: 1 };

    const inicio = (page - 1) * limit;
    return {
      guests: guests.slice(inicio, inicio + limit),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }
}

module.exports = { ListGuests };
