const { Guest } = require('../../domain/entities/Guest');
const { ConflictError, ValidationError } = require('../../domain/errors');
const { findGuest } = require('./findGuest');

const CAMPOS_EDITAVEIS = ['name', 'phone', 'status', 'plusOne', 'plusOneName'];

class UpdateGuest {
  constructor({ guestRepository, getEvent }) {
    this.guestRepository = guestRepository;
    this.getEvent = getEvent;
  }

  async execute({ eventId, organizerId, guestId, dados = {} }) {
    await this.getEvent.execute({ eventId, organizerId });
    const guest = await findGuest({ guestRepository: this.guestRepository, eventId, guestId });

    const alteracoes = {};
    for (const campo of CAMPOS_EDITAVEIS) {
      if (dados[campo] !== undefined) alteracoes[campo] = dados[campo];
    }
    if (Object.keys(alteracoes).length === 0) {
      throw new ValidationError('Informe ao menos um campo para atualizar');
    }

    // Quem deixa de confirmar perde o acompanhante
    const status = alteracoes.status ?? guest.status;
    const informouAcompanhante =
      alteracoes.plusOne !== undefined || alteracoes.plusOneName !== undefined;
    if (status !== 'confirmado' && !informouAcompanhante) {
      alteracoes.plusOne = false;
      alteracoes.plusOneName = null;
    }
    if (alteracoes.plusOne === false && alteracoes.plusOneName === undefined) {
      alteracoes.plusOneName = null;
    }

    // Reaproveita as validações da entidade
    const atualizado = new Guest({ ...guest, ...alteracoes });

    if (atualizado.nameKey !== guest.nameKey) {
      const repetido = await this.guestRepository.findByNameKey(eventId, atualizado.nameKey);
      if (repetido) throw new ConflictError('Já existe um convidado com esse nome neste evento');
    }

    let respondedAt = guest.respondedAt;
    if (atualizado.status !== guest.status) {
      respondedAt = atualizado.status === 'pendente' ? null : new Date().toISOString();
    }

    return this.guestRepository.update(eventId, guestId, {
      name: atualizado.name,
      nameKey: atualizado.nameKey,
      phone: atualizado.phone,
      status: atualizado.status,
      plusOne: atualizado.plusOne,
      plusOneName: atualizado.plusOneName,
      respondedAt,
    });
  }
}

module.exports = { UpdateGuest };
