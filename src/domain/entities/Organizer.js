const { ValidationError } = require('../errors');
const { TELEFONE_VALIDO, soDigitos } = require('../phone');

const NOME_MAXIMO = 120;

class Organizer {
  constructor({
    id,
    name,
    email,
    whatsapp = null,
    disabled = false,
    createdAt = new Date().toISOString(),
  }) {
    if (typeof id !== 'string' || !id.trim()) throw new ValidationError('id é obrigatório');
    if (typeof name !== 'string' || !name.trim()) throw new ValidationError('name é obrigatório');
    if (name.trim().length > NOME_MAXIMO) {
      throw new ValidationError(`name deve ter no máximo ${NOME_MAXIMO} caracteres`);
    }
    if (typeof email !== 'string' || !email.trim()) {
      throw new ValidationError('email é obrigatório');
    }

    let contato = null;
    if (whatsapp !== null && whatsapp !== undefined && whatsapp !== '') {
      if (typeof whatsapp !== 'string') throw new ValidationError('whatsapp deve ser um texto');
      if (whatsapp.trim()) {
        contato = soDigitos(whatsapp);
        if (!TELEFONE_VALIDO.test(contato)) {
          throw new ValidationError('whatsapp inválido, informe DDD e número');
        }
      }
    }

    this.id = id;
    this.name = name.trim();
    this.email = email.trim();
    this.whatsapp = contato;
    this.disabled = disabled === true;
    this.createdAt = createdAt;
  }

  toPlain() {
    const dados = { ...this };
    delete dados.id;
    return dados;
  }
}

module.exports = { Organizer };
