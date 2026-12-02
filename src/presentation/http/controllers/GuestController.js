const { STATUS } = require('../../../domain/entities/Guest');
const { ValidationError } = require('../../../domain/errors');

const BUSCA_MAXIMA = 100;
const LIMITE_MAXIMO = 100;

function numeroInteiro(valor, campo, maximo) {
  if (typeof valor !== 'string' || !/^\d{1,6}$/.test(valor) || Number(valor) < 1) {
    throw new ValidationError(`${campo} deve ser um número inteiro maior que zero`);
  }
  if (maximo && Number(valor) > maximo) {
    throw new ValidationError(`${campo} deve ser no máximo ${maximo}`);
  }
  return Number(valor);
}

function paraResposta(guest) {
  return {
    id: guest.id,
    name: guest.name,
    phone: guest.phone,
    status: guest.status,
    plusOne: guest.plusOne,
    plusOneName: guest.plusOneName,
    message: guest.message,
    origin: guest.origin,
    code: guest.code,
    respondedAt: guest.respondedAt,
    createdAt: guest.createdAt,
  };
}

class GuestController {
  constructor({ listGuests, getEventSummary, createGuest, updateGuest, deleteGuest }) {
    this.listGuests = listGuests;
    this.createGuest = createGuest;
    this.updateGuest = updateGuest;
    this.deleteGuest = deleteGuest;
    this.getEventSummary = getEventSummary;
  }

  list = async (req, res) => {
    const { status } = req.query;
    if (status !== undefined && !STATUS.includes(status)) {
      throw new ValidationError(`status deve ser ${STATUS.join(', ')}`);
    }

    const { search, page, limit } = req.query;
    if (search !== undefined && (typeof search !== 'string' || search.length > BUSCA_MAXIMA)) {
      throw new ValidationError(`search deve ser um texto de até ${BUSCA_MAXIMA} caracteres`);
    }
    if (page !== undefined && limit === undefined) {
      throw new ValidationError('limit é obrigatório para usar page');
    }

    const resultado = await this.listGuests.execute({
      eventId: req.params.id,
      organizerId: req.user.uid,
      status,
      search: search?.trim(),
      page: page === undefined ? 1 : numeroInteiro(page, 'page'),
      limit: limit === undefined ? undefined : numeroInteiro(limit, 'limit', LIMITE_MAXIMO),
    });

    res.set('Cache-Control', 'no-store');
    res.set({
      'X-Total-Count': String(resultado.total),
      'X-Page': String(resultado.page),
      'X-Total-Pages': String(resultado.totalPages),
    });
    res.json(resultado.guests.map(paraResposta));
  };

  create = async (req, res) => {
    const guest = await this.createGuest.execute({
      eventId: req.params.id,
      organizerId: req.user.uid,
      dados: req.body || {},
    });

    res.set('Cache-Control', 'no-store');
    res.status(201).json(paraResposta(guest));
  };

  update = async (req, res) => {
    const guest = await this.updateGuest.execute({
      eventId: req.params.id,
      organizerId: req.user.uid,
      guestId: req.params.guestId,
      dados: req.body || {},
    });

    res.set('Cache-Control', 'no-store');
    res.json(paraResposta(guest));
  };

  remove = async (req, res) => {
    await this.deleteGuest.execute({
      eventId: req.params.id,
      organizerId: req.user.uid,
      guestId: req.params.guestId,
    });

    res.status(204).end();
  };

  summary = async (req, res) => {
    const resumo = await this.getEventSummary.execute({
      eventId: req.params.id,
      organizerId: req.user.uid,
    });

    res.set('Cache-Control', 'no-store');
    res.json(resumo);
  };
}

module.exports = { GuestController };
