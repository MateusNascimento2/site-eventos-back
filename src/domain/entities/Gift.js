const { ValidationError } = require('../errors');

const NOME_MAXIMO = 120;
const DESCRICAO_MAXIMA = 300;
const EMOJI_MAXIMO = 16;
const OBSERVACAO_MAXIMA = 200;
const PRECO_MAXIMO = 1000000;

class Gift {
  constructor({
    id = null,
    name,
    description = '',
    emoji = '🎁',
    price = 0,
    note = null,
    createdAt = new Date().toISOString(),
  }) {
    if (typeof name !== 'string' || !name.trim()) throw new ValidationError('name é obrigatório');
    if (name.trim().length > NOME_MAXIMO) {
      throw new ValidationError(`name deve ter no máximo ${NOME_MAXIMO} caracteres`);
    }
    if (typeof description !== 'string' || description.length > DESCRICAO_MAXIMA) {
      throw new ValidationError(`description deve ter no máximo ${DESCRICAO_MAXIMA} caracteres`);
    }

    if (typeof emoji !== 'string' || !emoji.trim() || emoji.trim().length > EMOJI_MAXIMO) {
      throw new ValidationError(`emoji deve ser um texto de 1 a ${EMOJI_MAXIMO} caracteres`);
    }
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > PRECO_MAXIMO) {
      throw new ValidationError(`price deve ser um número entre 0 e ${PRECO_MAXIMO}`);
    }
    if (note !== null && note !== undefined) {
      if (typeof note !== 'string' || note.length > OBSERVACAO_MAXIMA) {
        throw new ValidationError(`note deve ter no máximo ${OBSERVACAO_MAXIMA} caracteres`);
      }
    }

    this.id = id;
    this.name = name.trim();
    this.description = description;
    this.emoji = emoji.trim();
    this.price = Math.round(price * 100) / 100;
    this.note = typeof note === 'string' && note.trim() ? note.trim() : null;
    this.createdAt = createdAt;
  }

  toPlain() {
    const dados = { ...this };
    delete dados.id;
    return dados;
  }
}

module.exports = { Gift };
