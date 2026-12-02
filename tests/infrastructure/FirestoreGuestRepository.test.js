const {
  FirestoreGuestRepository,
} = require('../../src/infrastructure/repositories/FirestoreGuestRepository');
const {
  FirestoreEventRepository,
} = require('../../src/infrastructure/repositories/FirestoreEventRepository');
const { Guest } = require('../../src/domain/entities/Guest');
const { Event } = require('../../src/domain/entities/Event');
const { FakeFirestore } = require('../helpers/FakeFirestore');

const convidado = (extra = {}) =>
  new Guest({
    name: 'Ana Souza',
    phone: '21987654321',
    code: 'codigo0000000000000001',
    ...extra,
  });

describe('FirestoreGuestRepository', () => {
  it('add gera o id, grava na subcoleção guests do evento e não grava o campo id', async () => {
    const db = new FakeFirestore();
    const repositorio = new FirestoreGuestRepository(db);

    const salvo = await repositorio.add('evento-1', convidado({ status: 'pendente' }));

    expect(salvo).toBeInstanceOf(Guest);
    expect(salvo.id).toEqual(expect.any(String));
    const gravado = db.dados['events/evento-1/guests'][salvo.id];
    expect(gravado).toMatchObject({
      name: 'Ana Souza',
      nameKey: 'ana souza',
      status: 'pendente',
      code: 'codigo0000000000000001',
    });
    expect(gravado).not.toHaveProperty('id');
  });

  it('add repassa erros do Firestore', async () => {
    const repositorio = new FirestoreGuestRepository(new FakeFirestore());
    jest.spyOn(repositorio, 'guests').mockReturnValue({
      doc: () => ({
        id: 'x',
        create: async () => {
          throw Object.assign(new Error('falha de rede'), { code: 14 });
        },
      }),
    });

    await expect(repositorio.add('evento-1', convidado())).rejects.toThrow('falha de rede');
  });

  it('convidados com o mesmo nome em eventos diferentes não se misturam', async () => {
    const repositorio = new FirestoreGuestRepository(new FakeFirestore());
    await repositorio.add('evento-1', convidado());
    await repositorio.add('evento-2', convidado());

    expect(await repositorio.listByEvent('evento-1')).toHaveLength(1);
    expect(await repositorio.listByEvent('evento-2')).toHaveLength(1);
  });

  it('listByEvent devolve só os convidados do evento, do mais antigo ao mais novo', async () => {
    const repositorio = new FirestoreGuestRepository(new FakeFirestore());
    await repositorio.add(
      'evento-1',
      convidado({ name: 'Segundo', createdAt: '2026-11-06T12:00:00.000Z' }),
    );
    await repositorio.add(
      'evento-1',
      convidado({ name: 'Primeiro', createdAt: '2026-11-06T10:00:00.000Z' }),
    );
    await repositorio.add('evento-2', convidado({ name: 'De Outro' }));

    const lista = await repositorio.listByEvent('evento-1');

    expect(lista.map((g) => g.name)).toEqual(['Primeiro', 'Segundo']);
    expect(lista[0]).toBeInstanceOf(Guest);
    expect(await repositorio.listByEvent('sem-convidados')).toEqual([]);
  });

  it('findById devolve o convidado do evento ou null', async () => {
    const repositorio = new FirestoreGuestRepository(new FakeFirestore());
    const { id } = await repositorio.add('evento-1', convidado());

    const achado = await repositorio.findById('evento-1', id);

    expect(achado).toBeInstanceOf(Guest);
    expect(achado).toMatchObject({ id, name: 'Ana Souza' });
    expect(await repositorio.findById('evento-2', id)).toBeNull();
    expect(await repositorio.findById('evento-1', 'nao-existe')).toBeNull();
  });

  it('findByCode e findByNameKey procuram só dentro do evento', async () => {
    const repositorio = new FirestoreGuestRepository(new FakeFirestore());
    const { id } = await repositorio.add('evento-1', convidado());

    expect((await repositorio.findByCode('evento-1', 'codigo0000000000000001')).id).toBe(id);
    expect((await repositorio.findByNameKey('evento-1', 'ana souza')).id).toBe(id);
    expect(await repositorio.findByCode('evento-2', 'codigo0000000000000001')).toBeNull();
    expect(await repositorio.findByNameKey('evento-2', 'ana souza')).toBeNull();
    expect(await repositorio.findByCode('evento-1', 'outro-codigo-qualquer')).toBeNull();
    expect(await repositorio.findByNameKey('evento-1', 'bruno lima')).toBeNull();
  });

  it('update muda só os campos enviados e mantém o resto', async () => {
    const db = new FakeFirestore();
    const repositorio = new FirestoreGuestRepository(db);
    const { id } = await repositorio.add('evento-1', convidado());

    const atualizado = await repositorio.update('evento-1', id, {
      name: 'Ana Maria',
      status: 'recusado',
    });

    expect(atualizado).toBeInstanceOf(Guest);
    expect(atualizado).toMatchObject({
      name: 'Ana Maria',
      status: 'recusado',
      phone: '21987654321',
      code: 'codigo0000000000000001',
    });
    expect(db.dados['events/evento-1/guests'][id]).not.toHaveProperty('id');
  });

  it('delete remove só o convidado indicado do evento', async () => {
    const repositorio = new FirestoreGuestRepository(new FakeFirestore());
    const ana = await repositorio.add('evento-1', convidado());
    const bruno = await repositorio.add('evento-1', convidado({ name: 'Bruno' }));
    const outra = await repositorio.add('evento-2', convidado());

    await repositorio.delete('evento-1', ana.id);

    expect((await repositorio.listByEvent('evento-1')).map((g) => g.id)).toEqual([bruno.id]);
    expect(await repositorio.findById('evento-2', outra.id)).not.toBeNull();
  });

  it('converte convidados antigos (e-mail e confirmed) para o modelo com status', async () => {
    const db = new FakeFirestore();
    const repositorio = new FirestoreGuestRepository(db);
    db.dados['events/evento-1/guests'] = {
      vai: {
        name: 'Antigo Vai',
        email: 'a@teste.com',
        phone: '21987654321',
        confirmed: true,
        plusOne: true,
        createdAt: '2026-11-01T10:00:00.000Z',
      },
      nao: {
        name: 'Antigo Nao',
        email: 'b@teste.com',
        phone: '21987654321',
        confirmed: false,
        plusOne: false,
        createdAt: '2026-11-02T10:00:00.000Z',
      },
    };

    const [vai, nao] = await repositorio.listByEvent('evento-1');

    expect(vai).toMatchObject({ status: 'confirmado', plusOne: true, origin: 'convite' });
    expect(nao).toMatchObject({ status: 'recusado', plusOne: false, origin: 'convite' });
    expect(vai).not.toHaveProperty('email');
    expect(vai).not.toHaveProperty('confirmed');
  });

  it('remover o evento apaga também os convidados dele', async () => {
    const db = new FakeFirestore();
    const eventos = new FirestoreEventRepository(db);
    const convidados = new FirestoreGuestRepository(db);
    const criado = await eventos.create(
      new Event({ organizerId: 'uid-1', title: 'Casamento', date: '2026-12-01', location: 'Rio' }),
    );
    await convidados.add(criado.id, convidado());

    await eventos.delete(criado.id);

    expect(await eventos.findById(criado.id)).toBeNull();
    expect(await convidados.listByEvent(criado.id)).toEqual([]);
  });
});
