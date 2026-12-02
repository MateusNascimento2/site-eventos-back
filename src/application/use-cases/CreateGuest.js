const { Guest } = require('../../domain/entities/Guest');
const { ConflictError } = require('../../domain/errors');

class CreateGuest {
  constructor({ guestRepository, getEvent, generateCode }) {
    this.guestRepository = guestRepository;
    this.getEvent = getEvent;
    this.generateCode = generateCode;
  }

  async execute({ eventId, organizerId, dados = {} }) {
    await this.getEvent.execute({ eventId, organizerId });

    const { name, phone, status, plusOne, plusOneName } = dados;
    const convidado = new Guest({
      name,
      phone,
      status,
      plusOne,
      plusOneName,
      origin: 'organizador',
      code: this.generateCode(),
    });

    const repetido = await this.guestRepository.findByNameKey(eventId, convidado.nameKey);
    if (repetido) throw new ConflictError('Já existe um convidado com esse nome neste evento');

    const respondedAt = convidado.status === 'pendente' ? null : new Date().toISOString();
    return this.guestRepository.add(eventId, new Guest({ ...convidado, respondedAt }));
  }
}

module.exports = { CreateGuest };
