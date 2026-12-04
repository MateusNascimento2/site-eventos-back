const request = require('supertest');
const { createApp } = require('../../src/main/app');
const { buildContainer } = require('../../src/main/container');
const { InMemoryEventRepository } = require('../helpers/InMemoryEventRepository');
const { InMemoryOrganizerRepository } = require('../helpers/InMemoryOrganizerRepository');

const verifyToken = async (token) => {
  if (token !== 'token-a') throw new Error('token ruim');
  return { uid: 'uid-a', email: 'a@teste.com' };
};

const comToken = (req) => req.set('Authorization', 'Bearer token-a');

function criarApp() {
  return createApp({
    checkDatabase: async () => {},
    container: buildContainer({
      eventRepository: new InMemoryEventRepository(),
      organizerRepository: new InMemoryOrganizerRepository(),
      verifyToken,
    }),
  });
}

const criar = (app, corpo) => comToken(request(app).post('/organizers')).send(corpo);
const editar = (app, corpo) => comToken(request(app).put('/organizers/me')).send(corpo);

describe('whatsapp do organizador', () => {
  it('é salvo só com dígitos no cadastro e volta no perfil', async () => {
    const app = criarApp();

    const criado = await criar(app, { name: 'Ana Souza', whatsapp: '(21) 98765-4321' });
    const perfil = await comToken(request(app).get('/organizers/me'));

    expect(criado.status).toBe(201);
    expect(criado.body.whatsapp).toBe('21987654321');
    expect(perfil.body.whatsapp).toBe('21987654321');
  });

  it('é opcional: sem ele o perfil vem com whatsapp nulo', async () => {
    const res = await criar(criarApp(), { name: 'Ana Souza' });

    expect(res.status).toBe(201);
    expect(res.body.whatsapp).toBeNull();
  });

  it('tira o +55 e aceita fixo com DDD', async () => {
    const app = criarApp();

    const celular = await criar(app, { name: 'Ana Souza', whatsapp: '+55 21 98765-4321' });
    const fixo = await editar(app, { whatsapp: '(21) 3333-4444' });

    expect(celular.body.whatsapp).toBe('21987654321');
    expect(fixo.body.whatsapp).toBe('2133334444');
  });

  it('pode ser editado junto com o nome, ou sozinho, e texto em branco limpa', async () => {
    const app = criarApp();
    await criar(app, { name: 'Ana Souza', whatsapp: '21987654321' });

    const sozinho = await editar(app, { whatsapp: '21911112222' });
    const junto = await editar(app, { name: 'Ana Maria', whatsapp: '21933334444' });
    const soNome = await editar(app, { name: 'Ana M. Souza' });
    const limpo = await editar(app, { whatsapp: ' ' });

    expect(sozinho.body).toMatchObject({ name: 'Ana Souza', whatsapp: '21911112222' });
    expect(junto.body).toMatchObject({ name: 'Ana Maria', whatsapp: '21933334444' });
    expect(soNome.body).toMatchObject({ name: 'Ana M. Souza', whatsapp: '21933334444' });
    expect(limpo.body.whatsapp).toBeNull();
  });

  it('retorna 400 para telefone inválido, no cadastro e na edição', async () => {
    const app = criarApp();
    const invalidos = ['12345', 'abc', '0987654321', 123];

    for (const whatsapp of invalidos) {
      expect((await criar(app, { name: 'Ana', whatsapp })).status).toBe(400);
    }
    await criar(app, { name: 'Ana Souza' });
    for (const whatsapp of invalidos) {
      expect((await editar(app, { whatsapp })).status).toBe(400);
    }
  });
});
