const { ValidationError } = require('../errors');
const { TELEFONE_VALIDO, soDigitos } = require('../phone');

const NOME_MINIMO = 2;
const NOME_MAXIMO = 120;
const RECADO_MAXIMO = 200;
const STATUS = ['pendente', 'confirmado', 'recusado'];
const ORIGENS = ['organizador', 'convite'];
const CODIGO_VALIDO = /^[A-Za-z0-9_-]{16,64}$/;

// Chave para achar o convidado pelo nome, sem diferenciar maiúsculas, acentos e espaços repetidos
function nomeParaChave(nome) {
  return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function textoOpcional(valor, campo, maximo) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string') throw new ValidationError(`${campo} deve ser um texto`);
  const texto = valor.trim();
  if (!texto) return null;
  if (texto.length > maximo) {
    throw new ValidationError(`${campo} deve ter no máximo ${maximo} caracteres`);
  }
  return texto;
}

class Guest {
  constructor({
    id = null,
    name,
    phone = null,
    status = 'pendente',
    plusOne = false,
    plusOneName = null,
    message = null,
    origin = 'organizador',
    code = null,
    respondedAt = null,
    createdAt = new Date().toISOString(),
  }) {
    if (typeof name !== 'string' || !name.trim()) throw new ValidationError('name é obrigatório');
    if (name.trim().length < NOME_MINIMO) {
      throw new ValidationError(`name deve ter no mínimo ${NOME_MINIMO} caracteres`);
    }
    if (name.trim().length > NOME_MAXIMO) {
      throw new ValidationError(`name deve ter no máximo ${NOME_MAXIMO} caracteres`);
    }

    let telefone = null;
    if (phone !== undefined && phone !== null && phone !== '') {
      if (typeof phone !== 'string') throw new ValidationError('phone deve ser um texto');
      if (phone.trim()) {
        telefone = soDigitos(phone);
        if (!TELEFONE_VALIDO.test(telefone)) {
          throw new ValidationError('phone inválido, informe DDD e número');
        }
      }
    }

    if (!STATUS.includes(status)) {
      throw new ValidationError(`status deve ser ${STATUS.join(', ')}`);
    }
    if (typeof plusOne !== 'boolean') throw new ValidationError('plusOne deve ser true ou false');
    if (plusOne && status !== 'confirmado') {
      throw new ValidationError('plusOne só vale para convidado confirmado');
    }

    const nomeAcompanhante = textoOpcional(plusOneName, 'plusOneName', NOME_MAXIMO);
    if (nomeAcompanhante && !plusOne) {
      throw new ValidationError('plusOneName só vale para convidado com acompanhante');
    }

    if (!ORIGENS.includes(origin)) {
      throw new ValidationError(`origin deve ser ${ORIGENS.join(' ou ')}`);
    }

    this.id = id;
    this.name = name.trim();
    this.phone = telefone;
    this.status = status;
    this.plusOne = plusOne;
    this.plusOneName = nomeAcompanhante;
    this.message = textoOpcional(message, 'message', RECADO_MAXIMO);
    this.origin = origin;
    this.code = code;
    this.nameKey = nomeParaChave(this.name);
    this.respondedAt = respondedAt;
    this.createdAt = createdAt;
  }

  toPlain() {
    const dados = { ...this };
    delete dados.id;
    return dados;
  }
}

module.exports = { Guest, STATUS, CODIGO_VALIDO, nomeParaChave };
