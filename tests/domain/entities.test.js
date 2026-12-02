const { Event } = require('../../src/domain/entities/Event');
const { Guest, CODIGO_VALIDO, nomeParaChave } = require('../../src/domain/entities/Guest');
const { Gift } = require('../../src/domain/entities/Gift');
const { EventRepository } = require('../../src/domain/repositories/EventRepository');
const { GuestRepository } = require('../../src/domain/repositories/GuestRepository');
const { GiftRepository } = require('../../src/domain/repositories/GiftRepository');
const { ValidationError } = require('../../src/domain/errors');

const eventoValido = {
  organizerId: 'uid-1',
  title: 'Casamento',
  date: '2026-12-01',
  location: 'Rio de Janeiro',
};

describe('Event', () => {
  it('cria um evento válido com valores padrão', () => {
    const evento = new Event(eventoValido);

    expect(evento.title).toBe('Casamento');
    expect(evento.layout).toBe('sunset');
    expect(evento).toMatchObject({ kind: 'evento', time: null, address: null });
    expect(evento.pixEnabled).toBe(false);
    expect(evento.id).toBeNull();
  });

  it('toPlain não inclui o id', () => {
    const plano = new Event({ ...eventoValido, id: 'abc' }).toPlain();

    expect(plano).not.toHaveProperty('id');
    expect(plano.organizerId).toBe('uid-1');
  });

  it('rejeita título vazio', () => {
    expect(() => new Event({ ...eventoValido, title: '  ' })).toThrow(ValidationError);
  });

  it('rejeita data fora do formato e data inexistente', () => {
    expect(() => new Event({ ...eventoValido, date: '01/12/2026' })).toThrow(ValidationError);
    expect(() => new Event({ ...eventoValido, date: '2026-02-30' })).toThrow(ValidationError);
  });

  it('exige organizador e local', () => {
    expect(() => new Event({ ...eventoValido, organizerId: '' })).toThrow(ValidationError);
    expect(() => new Event({ ...eventoValido, location: '' })).toThrow(ValidationError);
  });
});

const convidadoValido = { name: 'Ana', phone: '(21) 98765-4321' };

describe('Guest', () => {
  it('nasce pendente, sem acompanhante e com origem organizador', () => {
    const convidado = new Guest({ name: ' Ana Souza ' });

    expect(convidado).toMatchObject({
      name: 'Ana Souza',
      phone: null,
      status: 'pendente',
      plusOne: false,
      plusOneName: null,
      message: null,
      origin: 'organizador',
      code: null,
      respondedAt: null,
    });
  });

  it('cria convidado confirmado com acompanhante, nome do acompanhante e recado', () => {
    const convidado = new Guest({
      ...convidadoValido,
      status: 'confirmado',
      plusOne: true,
      plusOneName: ' Pedro ',
      message: ' Até lá! ',
    });

    expect(convidado).toMatchObject({ plusOne: true, plusOneName: 'Pedro', message: 'Até lá!' });
  });

  it('normaliza o telefone e aceita fixo e celular com DDD', () => {
    expect(new Guest({ ...convidadoValido, phone: '+55 (21) 98765-4321' }).phone).toBe(
      '21987654321',
    );
    expect(new Guest({ ...convidadoValido, phone: '2133334444' }).phone).toBe('2133334444');
    expect(new Guest({ ...convidadoValido, phone: '' }).phone).toBeNull();
  });

  it('gera a chave do nome sem acento, caixa e espaços repetidos', () => {
    expect(new Guest({ name: '  JOSÉ   Álvares ' }).nameKey).toBe('jose alvares');
    expect(nomeParaChave('Ana  Souza')).toBe('ana souza');
  });

  it('toPlain tem os campos do convidado, sem o id', () => {
    const plano = new Guest({ ...convidadoValido, id: 'abc' }).toPlain();

    expect(Object.keys(plano).sort()).toEqual([
      'code',
      'createdAt',
      'message',
      'name',
      'nameKey',
      'origin',
      'phone',
      'plusOne',
      'plusOneName',
      'respondedAt',
      'status',
    ]);
  });

  it('rejeita acompanhante para quem não confirmou', () => {
    for (const status of ['pendente', 'recusado']) {
      expect(() => new Guest({ ...convidadoValido, status, plusOne: true })).toThrow(
        ValidationError,
      );
    }
  });

  it('rejeita nome do acompanhante sem acompanhante ou longo demais', () => {
    expect(
      () => new Guest({ ...convidadoValido, status: 'confirmado', plusOneName: 'Pedro' }),
    ).toThrow(ValidationError);
    expect(
      () =>
        new Guest({
          ...convidadoValido,
          status: 'confirmado',
          plusOne: true,
          plusOneName: 'a'.repeat(121),
        }),
    ).toThrow(ValidationError);
  });

  it('rejeita nome ausente, curto, longo ou que não é texto', () => {
    for (const name of [undefined, '', '   ', 'A', 'a'.repeat(121), 123]) {
      expect(() => new Guest({ ...convidadoValido, name })).toThrow(ValidationError);
    }
  });

  it('rejeita status, plusOne e origem inválidos', () => {
    expect(() => new Guest({ ...convidadoValido, status: 'talvez' })).toThrow(ValidationError);
    expect(() => new Guest({ ...convidadoValido, plusOne: 'sim' })).toThrow(ValidationError);
    expect(() => new Guest({ ...convidadoValido, origin: 'outro' })).toThrow(ValidationError);
  });

  it('rejeita telefone inválido e recado longo ou que não é texto', () => {
    for (const phone of ['12345', 'abc', '0987654321', '2188887777666', 123]) {
      expect(() => new Guest({ ...convidadoValido, phone })).toThrow(ValidationError);
    }
    expect(() => new Guest({ ...convidadoValido, message: 'a'.repeat(201) })).toThrow(
      ValidationError,
    );
    expect(() => new Guest({ ...convidadoValido, message: 5 })).toThrow(ValidationError);
  });

  it('o código do link pessoal aceita só letras, números, _ e - com 16 a 64 caracteres', () => {
    expect(CODIGO_VALIDO.test('abcDEF123_-abcDEF123_-')).toBe(true);
    for (const codigo of ['curto', '../../etc/passwd/xxxxxxxx', 'a'.repeat(65), 'a b'.repeat(8)]) {
      expect(CODIGO_VALIDO.test(codigo)).toBe(false);
    }
  });
});

describe('Gift', () => {
  it('cria presente válido', () => {
    const presente = new Gift({ name: 'Jogo de panelas' });

    expect(presente.description).toBe('');
  });

  it('rejeita nome vazio e descrição longa', () => {
    expect(() => new Gift({ name: '' })).toThrow(ValidationError);
    expect(() => new Gift({ name: 'Panela', description: 'a'.repeat(301) })).toThrow(
      ValidationError,
    );
  });
});

describe('Contratos dos repositórios', () => {
  it('método não implementado lança erro com o nome da classe e do método', async () => {
    await expect(new EventRepository().create()).rejects.toThrow(
      'EventRepository.create não implementado',
    );
    await expect(new GuestRepository().listByEvent()).rejects.toThrow(
      'GuestRepository.listByEvent não implementado',
    );
    await expect(new GiftRepository().delete()).rejects.toThrow(
      'GiftRepository.delete não implementado',
    );
  });
});

describe('Event (limites)', () => {
  it('rejeita título e descrição muito longos', () => {
    expect(() => new Event({ ...eventoValido, title: 'a'.repeat(121) })).toThrow(ValidationError);
    expect(() => new Event({ ...eventoValido, description: 'a'.repeat(1001) })).toThrow(
      ValidationError,
    );
  });

  it('rejeita descrição e layout que não são texto', () => {
    expect(() => new Event({ ...eventoValido, description: 123 })).toThrow(ValidationError);
    expect(() => new Event({ ...eventoValido, layout: { x: 1 } })).toThrow(ValidationError);
  });
});

describe('Event (layout)', () => {
  it('aceita só os layouts da lista', () => {
    for (const layout of ['sunset', 'lavender', 'sage', 'gold']) {
      expect(new Event({ ...eventoValido, layout }).layout).toBe(layout);
    }
    for (const layout of ['elegante', 'Sunset', ' sunset', 'basico', '']) {
      expect(() => new Event({ ...eventoValido, layout })).toThrow(ValidationError);
    }
  });

  it('informa os layouts válidos na mensagem de erro', () => {
    expect(() => new Event({ ...eventoValido, layout: 'elegante' })).toThrow(
      'layout inválido, use um de: sunset, lavender, sage, gold',
    );
  });
});
