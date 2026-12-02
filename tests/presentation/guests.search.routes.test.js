const { criarApp: criarBase, cadastrar, listar, comToken } = require('../helpers/guestApp');
const request = require('supertest');

const convidados = [
  { name: 'Ana Souza', phone: '21987654321', status: 'confirmado' },
  { name: 'José Álvares', phone: '11955554444', status: 'confirmado' },
  { name: 'Bruno Lima', phone: '21933332222', status: 'recusado' },
  { name: 'Carla Dias', status: 'confirmado' },
  { name: 'Anselmo Reis', status: 'recusado' },
];

async function criarApp() {
  const { app } = await criarBase();
  for (const convidado of convidados) await cadastrar(app, convidado);
  return app;
}

const nomes = (res) => res.body.map((g) => g.name);

describe('GET /events/:id/guests com busca e paginação', () => {
  it('sem parâmetros devolve todos, com o total no header', async () => {
    const app = await criarApp();

    const res = await listar(app);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(5);
    expect(res.headers['x-total-count']).toBe('5');
    expect(res.headers['x-page']).toBe('1');
    expect(res.headers['x-total-pages']).toBe('1');
  });

  it('busca por nome ou telefone sem diferenciar maiúsculas e acentos', async () => {
    const app = await criarApp();

    expect(nomes(await listar(app, '?search=JOSE'))).toEqual(['José Álvares']);
    expect(nomes(await listar(app, '?search=%C3%A1lvares'))).toEqual(['José Álvares']);
    expect(nomes(await listar(app, '?search=(21)%2093333'))).toEqual(['Bruno Lima']);
    expect(nomes(await listar(app, '?search=an'))).toEqual(['Ana Souza', 'Anselmo Reis']);
    expect(nomes(await listar(app, '?search=%20%20'))).toHaveLength(5);
    const nada = await listar(app, '?search=xyz');
    expect(nada.body).toEqual([]);
    expect(nada.headers['x-total-count']).toBe('0');
    expect(nada.headers['x-total-pages']).toBe('1');
  });

  it('combina busca com o filtro de status', async () => {
    const app = await criarApp();

    const res = await listar(app, '?search=an&status=recusado');

    expect(nomes(res)).toEqual(['Anselmo Reis']);
    expect(res.headers['x-total-count']).toBe('1');
  });

  it('pagina com limit e page e informa total e páginas', async () => {
    const app = await criarApp();

    const primeira = await listar(app, '?limit=2');
    const segunda = await listar(app, '?limit=2&page=2');
    const ultima = await listar(app, '?limit=2&page=3');
    const alem = await listar(app, '?limit=2&page=9');

    expect(primeira.body).toHaveLength(2);
    expect(segunda.body).toHaveLength(2);
    expect(ultima.body).toHaveLength(1);
    expect(alem.body).toEqual([]);
    expect(primeira.headers['x-total-count']).toBe('5');
    expect(primeira.headers['x-total-pages']).toBe('3');
    expect(segunda.headers['x-page']).toBe('2');
    const todos = [...primeira.body, ...segunda.body, ...ultima.body].map((g) => g.id);
    expect(new Set(todos).size).toBe(5);
  });

  it('o total e as páginas valem para o resultado filtrado', async () => {
    const app = await criarApp();

    const res = await listar(app, '?status=confirmado&limit=2');

    expect(res.body).toHaveLength(2);
    expect(res.headers['x-total-count']).toBe('3');
    expect(res.headers['x-total-pages']).toBe('2');
  });

  it('retorna 400 para parâmetros inválidos', async () => {
    const app = await criarApp();
    const invalidos = [
      '?limit=0',
      '?limit=101',
      '?limit=abc',
      '?limit=-1',
      '?limit=1.5',
      '?limit=2&page=0',
      '?limit=2&page=x',
      '?page=2',
      `?search=${'a'.repeat(101)}`,
      '?search=a&search=b',
    ];

    for (const query of invalidos) {
      expect((await listar(app, query)).status).toBe(400);
    }
  });

  it('mantém o acesso restrito ao dono do evento', async () => {
    const app = await criarApp();

    const semLogin = await request(app).get('/events/evento-1/guests?search=ana');
    const alheio = await listar(app, '?search=ana', 'token-b');

    expect(semLogin.status).toBe(401);
    expect(alheio.status).toBe(404);
  });

  it('libera os headers de paginação para o front via CORS', async () => {
    const app = await criarApp();

    const res = await comToken(request(app).get('/events/evento-1/guests')).set(
      'Origin',
      'http://localhost:5173',
    );

    expect(res.headers['access-control-expose-headers'] ?? '').toMatch(/X-Total-Count/i);
  });
});
