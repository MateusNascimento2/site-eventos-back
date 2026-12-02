const { randomBytes } = require('crypto');

// Código do link pessoal do convidado: 22 caracteres, impossível de adivinhar
function generateCode() {
  return randomBytes(16).toString('base64url');
}

module.exports = { generateCode };
