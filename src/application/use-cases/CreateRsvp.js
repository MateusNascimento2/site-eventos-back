const { Guest, CODIGO_VALIDO } = require('../../domain/entities/Guest');
const { ConflictError, ValidationError } = require('../../domain/errors');
const { findInviteEvent } = require('./findInviteEvent');

class CreateRsvp {
  constructor({ eventRepository, guestRepository, organizerRepository, generateCode }) {
    this.eventRepository = eventRepository;
    this.organizerRepository = organizerRepository;
    this.guestRepository = guestRepository;
    this.generateCode = generateCode;
  }

  async execute({ slug, code, name, phone, status, plusOne, plusOneName, message }) {
    const event = await findInviteEvent({
      eventRepository: this.eventRepository,
      organizerRepository: this.organizerRepository,
      slug,
    });

    if (status !== 'confirmado' && status !== 'recusado') {
      throw new ValidationError('status deve ser confirmado ou recusado');
    }

    // O link pessoal manda: a resposta vai para aquele convidado, com o nome que o organizador cadastrou
    const porCodigo =
      typeof code === 'string' && CODIGO_VALIDO.test(code)
        ? await this.guestRepository.findByCode(event.id, code)
        : null;

    const resposta = new Guest({
      name: porCodigo ? porCodigo.name : name,
      phone,
      status,
      plusOne,
      plusOneName,
      message,
      origin: 'convite',
      code: porCodigo ? porCodigo.code : this.generateCode(),
      respondedAt: new Date().toISOString(),
    });

    if (porCodigo) return this.registrar(event.id, porCodigo, resposta);

    // Sem o link pessoal, só dá para responder por quem ainda não respondeu
    const porNome = await this.guestRepository.findByNameKey(event.id, resposta.nameKey);
    if (!porNome) {
      return paraResultado(await this.guestRepository.add(event.id, resposta));
    }
    if (porNome.status !== 'pendente') {
      throw new ConflictError(
        'Esse nome já respondeu. Use o seu link pessoal para alterar a resposta',
      );
    }
    return this.registrar(event.id, porNome, resposta);
  }

  async registrar(eventId, existente, resposta) {
    const atualizado = await this.guestRepository.update(eventId, existente.id, {
      code: existente.code ?? resposta.code,
      phone: resposta.phone ?? existente.phone,
      status: resposta.status,
      plusOne: resposta.plusOne,
      plusOneName: resposta.plusOneName,
      message: resposta.message,
      respondedAt: resposta.respondedAt,
    });
    return paraResultado(atualizado);
  }
}

function paraResultado(guest) {
  return {
    name: guest.name,
    status: guest.status,
    plusOne: guest.plusOne,
    plusOneName: guest.plusOneName,
    message: guest.message,
    code: guest.code,
  };
}

module.exports = { CreateRsvp };
