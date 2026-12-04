const { LAYOUTS } = require('../../../domain/layouts');
const { ACOES } = require('../../../domain/entities/AuditLog');
const { version } = require('../../../../package.json');

const ref = (nome) => ({ $ref: `#/components/schemas/${nome}` });
const parametro = (nome) => ({ $ref: `#/components/parameters/${nome}` });
const lista = (schema) => ({ type: 'array', items: schema });
const texto = (extra = {}) => ({ type: 'string', ...extra });
const textoOuNulo = (extra = {}) => ({ type: 'string', nullable: true, ...extra });
const data = { type: 'string', format: 'date-time' };

const TIPOS_EVENTO = ['casamento', 'quinze', 'evento'];
const STATUS_CONVIDADO = ['pendente', 'confirmado', 'recusado'];

const ERROS = {
  400: 'BadRequest',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'NotFound',
  409: 'Conflict',
  429: 'TooManyRequests',
  503: 'ServiceUnavailable',
};

function json(descricao, schema) {
  return { description: descricao, content: { 'application/json': { schema } } };
}

function corpo(schema, descricao) {
  return {
    required: true,
    description: descricao,
    content: { 'application/json': { schema: ref(schema) } },
  };
}

function operacao({
  tag,
  resumo,
  descricao,
  publica = false,
  parametros = [],
  requestBody,
  ok,
  erros = [],
}) {
  const codigosErro = publica ? erros : [401, ...erros, 429];
  const respostas = { ...ok };
  for (const codigo of codigosErro) {
    respostas[codigo] = { $ref: `#/components/responses/${ERROS[codigo]}` };
  }

  const resultado = { tags: [tag], summary: resumo };
  if (descricao) resultado.description = descricao;
  if (!publica) resultado.security = [{ bearerAuth: [] }];
  if (parametros.length) resultado.parameters = parametros;
  if (requestBody) resultado.requestBody = requestBody;
  resultado.responses = respostas;
  return resultado;
}

const semConteudo = (descricao) => ({ 204: { description: descricao } });

const eventoPropriedades = {
  id: texto(),
  organizerId: texto({ description: 'UID do organizador dono do evento' }),
  title: texto({ maxLength: 120 }),
  date: texto({ format: 'date', example: '2026-12-20' }),
  location: texto({ description: 'Nome do local' }),
  kind: texto({ enum: TIPOS_EVENTO }),
  time: textoOuNulo({ pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '19:30' }),
  address: textoOuNulo({ maxLength: 120 }),
  description: texto({ maxLength: 1000 }),
  layout: texto({ enum: LAYOUTS.map((layout) => layout.id) }),
  slug: textoOuNulo({
    description: 'Identificador do convite público, nulo se não houver convite',
  }),
  whatsapp: textoOuNulo({ description: 'Somente dígitos', example: '21999998888' }),
  pixKey: textoOuNulo({ description: 'Chave Pix normalizada' }),
  pixEnabled: { type: 'boolean' },
  pixName: textoOuNulo({ maxLength: 25 }),
  pixCity: textoOuNulo({ maxLength: 15 }),
  createdAt: data,
};

const schemas = {
  Error: {
    type: 'object',
    required: ['error'],
    properties: { error: texto({ example: 'Mensagem de erro' }) },
  },
  Layout: {
    type: 'object',
    description: 'Tema do convite. O id é o mesmo themeId do front',
    properties: {
      id: texto({ example: 'sunset' }),
      name: texto({ example: 'Pôr do sol' }),
      from: texto({ example: '#ffe3d3' }),
      to: texto({ example: '#ff9a85' }),
      accent: texto({ example: '#c2392b' }),
    },
  },
  Event: { type: 'object', properties: eventoPropriedades },
  EventInput: {
    type: 'object',
    required: ['title', 'date', 'location'],
    properties: {
      title: eventoPropriedades.title,
      date: eventoPropriedades.date,
      location: eventoPropriedades.location,
      kind: { ...eventoPropriedades.kind, default: 'evento' },
      time: eventoPropriedades.time,
      address: eventoPropriedades.address,
      description: eventoPropriedades.description,
      layout: { ...eventoPropriedades.layout, default: LAYOUTS[0].id },
    },
  },
  EventUpdate: {
    type: 'object',
    minProperties: 1,
    description: 'Informe ao menos um campo',
    properties: {
      title: eventoPropriedades.title,
      date: eventoPropriedades.date,
      location: eventoPropriedades.location,
      kind: eventoPropriedades.kind,
      time: eventoPropriedades.time,
      address: eventoPropriedades.address,
      description: eventoPropriedades.description,
      layout: eventoPropriedades.layout,
    },
  },
  PixUpdate: {
    type: 'object',
    minProperties: 1,
    description:
      'Informe ao menos um campo. Texto em branco limpa o campo. Para habilitar o Pix, pixKey, whatsapp, pixName e pixCity precisam estar preenchidos.',
    properties: {
      pixKey: textoOuNulo({
        description: 'CPF, CNPJ, e-mail, telefone com +55 ou chave aleatória',
      }),
      whatsapp: textoOuNulo({ description: 'DDD e número' }),
      pixEnabled: { type: 'boolean' },
      pixName: textoOuNulo({ maxLength: 25 }),
      pixCity: textoOuNulo({ maxLength: 15 }),
    },
  },
  Guest: {
    type: 'object',
    properties: {
      id: texto({ description: 'ID gerado pelo Firestore' }),
      name: texto({ maxLength: 120 }),
      phone: textoOuNulo({ description: 'Somente dígitos', example: '21999998888' }),
      status: texto({ enum: STATUS_CONVIDADO }),
      plusOne: { type: 'boolean' },
      plusOneName: textoOuNulo({ maxLength: 120 }),
      message: textoOuNulo({ maxLength: 200, description: 'Recado deixado pelo convidado' }),
      origin: texto({
        enum: ['organizador', 'convite'],
        description: 'organizador: pré-cadastrado. convite: respondeu pelo link aberto',
      }),
      code: texto({
        description: 'Código do link pessoal. O link é /convite/{slug}?c={code} no front',
      }),
      respondedAt: { ...data, nullable: true },
      createdAt: data,
    },
  },
  GuestInput: {
    type: 'object',
    required: ['name'],
    description:
      'Pré-cadastro. O convidado nasce pendente, com link pessoal. plusOne só vale com status confirmado e plusOneName só vale com plusOne.',
    properties: {
      name: texto({ minLength: 2, maxLength: 120 }),
      phone: texto({ description: 'Opcional. DDD e número' }),
      status: texto({ enum: STATUS_CONVIDADO, default: 'pendente' }),
      plusOne: { type: 'boolean', default: false },
      plusOneName: texto({ maxLength: 120 }),
    },
  },
  GuestUpdate: {
    type: 'object',
    minProperties: 1,
    description:
      'Informe ao menos um campo. Sair de confirmado zera plusOne e plusOneName. Voltar para pendente limpa respondedAt.',
    properties: {
      name: texto({ minLength: 2, maxLength: 120 }),
      phone: texto({ description: 'DDD e número' }),
      status: texto({ enum: STATUS_CONVIDADO }),
      plusOne: { type: 'boolean' },
      plusOneName: texto({ maxLength: 120 }),
    },
  },
  EventSummary: {
    type: 'object',
    properties: {
      invited: { type: 'integer', description: 'Todos os convidados da lista' },
      confirmed: { type: 'integer' },
      declined: { type: 'integer' },
      pending: { type: 'integer' },
      companions: { type: 'integer', description: 'Acompanhantes dos confirmados' },
      expectedPeople: { type: 'integer', description: 'confirmed + companions' },
      responseRate: {
        type: 'integer',
        description: 'Percentual de (confirmed + declined) sobre invited, de 0 a 100',
      },
    },
  },
  Gift: {
    type: 'object',
    properties: {
      id: texto(),
      name: texto({ maxLength: 120 }),
      description: texto({ maxLength: 300 }),
      emoji: texto({ maxLength: 16, example: '🎁' }),
      price: {
        type: 'number',
        minimum: 0,
        maximum: 1000000,
        description: 'Valor sugerido em reais',
      },
      note: textoOuNulo({ maxLength: 200 }),
      createdAt: data,
    },
  },
  GiftInput: {
    type: 'object',
    required: ['name'],
    properties: {
      name: texto({ maxLength: 120 }),
      description: texto({ maxLength: 300 }),
      emoji: texto({ maxLength: 16, default: '🎁' }),
      price: { type: 'number', minimum: 0, maximum: 1000000, default: 0 },
      note: texto({ maxLength: 200 }),
    },
  },
  GiftUpdate: {
    type: 'object',
    minProperties: 1,
    description: 'Informe ao menos um campo. note em branco limpa a observação',
    properties: {
      name: texto({ maxLength: 120 }),
      description: texto({ maxLength: 300 }),
      emoji: texto({ maxLength: 16 }),
      price: { type: 'number', minimum: 0, maximum: 1000000 },
      note: texto({ maxLength: 200 }),
    },
  },
  InviteLink: {
    type: 'object',
    properties: {
      eventId: texto(),
      slug: texto(),
      url: textoOuNulo({
        description: 'Link completo do convite, nulo se FRONTEND_URL não estiver configurada',
      }),
    },
  },
  Organizer: {
    type: 'object',
    properties: {
      id: texto({ description: 'UID do Firebase Auth' }),
      name: texto({ maxLength: 120 }),
      email: texto({ format: 'email' }),
      whatsapp: textoOuNulo({ description: 'Somente dígitos', example: '21999998888' }),
      disabled: { type: 'boolean' },
      createdAt: data,
    },
  },
  OrganizerInput: {
    type: 'object',
    required: ['name'],
    properties: {
      name: texto({ maxLength: 120 }),
      whatsapp: texto({ description: 'Opcional. DDD e número' }),
    },
  },
  OrganizerUpdate: {
    type: 'object',
    minProperties: 1,
    description: 'Informe ao menos um campo. whatsapp em branco limpa',
    properties: {
      name: texto({ maxLength: 120 }),
      whatsapp: texto({ description: 'DDD e número' }),
    },
  },
  PublicInvite: {
    type: 'object',
    properties: {
      slug: texto(),
      title: texto(),
      date: texto({ format: 'date' }),
      location: texto(),
      kind: texto({ enum: TIPOS_EVENTO }),
      time: textoOuNulo(),
      address: textoOuNulo(),
      description: texto(),
      layout: texto({ enum: LAYOUTS.map((layout) => layout.id) }),
      guest: {
        type: 'object',
        nullable: true,
        description:
          'Resposta atual do convidado dono do link pessoal (?c=). null sem código ou com código desconhecido',
        properties: {
          name: texto(),
          status: texto({ enum: STATUS_CONVIDADO }),
          plusOne: { type: 'boolean' },
          plusOneName: textoOuNulo(),
          message: textoOuNulo(),
        },
      },
    },
  },
  PublicGifts: {
    type: 'object',
    properties: {
      gifts: lista({
        type: 'object',
        properties: {
          id: texto(),
          name: texto(),
          description: texto(),
          emoji: texto(),
          price: { type: 'number' },
          note: textoOuNulo(),
        },
      }),
      pix: {
        type: 'object',
        nullable: true,
        description: 'Nulo quando o organizador não habilitou o Pix',
        properties: {
          key: texto(),
          name: texto(),
          whatsapp: texto(),
          payload: texto({
            description: 'Pix copia e cola (BR Code). O QR Code deve ser gerado a partir dele',
          }),
        },
      },
    },
  },
  RsvpInput: {
    type: 'object',
    required: ['status'],
    description:
      'Com code, a resposta vai para o convidado dono do link e name é ignorado. Sem code, name é obrigatório.',
    properties: {
      code: texto({ description: 'Código do link pessoal (query c do link)' }),
      name: texto({ minLength: 2, maxLength: 120 }),
      phone: texto({ description: 'Opcional. DDD e número' }),
      status: texto({ enum: ['confirmado', 'recusado'] }),
      plusOne: { type: 'boolean', default: false, description: 'Só vale com status confirmado' },
      plusOneName: texto({ maxLength: 120, description: 'Só vale com plusOne' }),
      message: texto({ maxLength: 200 }),
    },
  },
  RsvpResult: {
    type: 'object',
    properties: {
      name: texto(),
      status: texto({ enum: ['confirmado', 'recusado'] }),
      plusOne: { type: 'boolean' },
      plusOneName: textoOuNulo(),
      message: textoOuNulo(),
      code: texto({ description: 'Código do link pessoal, para o convidado alterar a resposta' }),
    },
  },
  AdminSummary: {
    type: 'object',
    properties: {
      organizers: { type: 'integer' },
      events: { type: 'integer' },
      activeInvites: { type: 'integer' },
      pixEnabled: { type: 'integer' },
    },
  },
  AdminEvent: {
    type: 'object',
    properties: {
      id: texto(),
      organizerId: texto(),
      title: texto(),
      date: texto({ format: 'date' }),
      location: texto(),
      layout: texto(),
      slug: textoOuNulo(),
      pixEnabled: { type: 'boolean' },
      createdAt: data,
    },
  },
  AuditLog: {
    type: 'object',
    properties: {
      id: texto(),
      action: texto({ enum: Object.values(ACOES) }),
      adminId: texto(),
      adminEmail: textoOuNulo(),
      targetType: texto(),
      targetId: texto(),
      createdAt: data,
    },
  },
};

const respostasComuns = {
  BadRequest: json('Dados inválidos', ref('Error')),
  Unauthorized: json('Token ausente, inválido ou expirado', ref('Error')),
  Forbidden: json('Acesso negado', ref('Error')),
  NotFound: json('Não encontrado', ref('Error')),
  Conflict: json('Conflito com dados existentes', ref('Error')),
  TooManyRequests: {
    ...json('Limite de requisições excedido', ref('Error')),
    headers: {
      'Retry-After': {
        description: 'Segundos até poder tentar de novo',
        schema: { type: 'integer' },
      },
    },
  },
  ServiceUnavailable: json('Serviço indisponível', ref('Error')),
};

const parametros = {
  EventId: { name: 'id', in: 'path', required: true, description: 'ID do evento', schema: texto() },
  Codigo: {
    name: 'c',
    in: 'query',
    description: 'Código do link pessoal do convidado',
    schema: texto(),
  },
  GuestId: {
    name: 'guestId',
    in: 'path',
    required: true,
    description: 'ID do convidado',
    schema: texto(),
  },
  GiftId: {
    name: 'giftId',
    in: 'path',
    required: true,
    description: 'ID do presente',
    schema: texto(),
  },
  OrganizerId: {
    name: 'id',
    in: 'path',
    required: true,
    description: 'UID do organizador',
    schema: texto(),
  },
  Slug: {
    name: 'slug',
    in: 'path',
    required: true,
    description: 'Slug do convite',
    schema: texto(),
  },
};

const cabecalhosPaginacao = {
  'X-Total-Count': {
    description: 'Total de convidados depois dos filtros',
    schema: { type: 'integer' },
  },
  'X-Page': { description: 'Página retornada', schema: { type: 'integer' } },
  'X-Total-Pages': { description: 'Total de páginas', schema: { type: 'integer' } },
};

const consultaConvidados = [
  {
    name: 'status',
    in: 'query',
    description: 'Filtra por status',
    schema: texto({ enum: STATUS_CONVIDADO }),
  },
  {
    name: 'search',
    in: 'query',
    description: 'Busca por nome ou telefone, sem diferenciar maiúsculas e acentos',
    schema: texto({ maxLength: 100 }),
  },
  {
    name: 'limit',
    in: 'query',
    description: 'Itens por página. Sem limit, retorna todos',
    schema: { type: 'integer', minimum: 1, maximum: 100 },
  },
  {
    name: 'page',
    in: 'query',
    description: 'Página, a partir de 1. Exige limit',
    schema: { type: 'integer', minimum: 1, default: 1 },
  },
];

const paths = {
  '/': {
    get: operacao({
      tag: 'Saúde',
      resumo: 'Status da API',
      publica: true,
      ok: {
        200: json('API no ar', {
          type: 'object',
          properties: { status: texto({ example: 'API no ar' }) },
        }),
      },
    }),
  },
  '/health/firebase': {
    get: operacao({
      tag: 'Saúde',
      resumo: 'Verifica a conexão com o Firebase',
      publica: true,
      ok: {
        200: json('Conectado', {
          type: 'object',
          properties: {
            status: texto({ example: 'ok' }),
            firebase: texto({ example: 'conectado' }),
          },
        }),
      },
      erros: [503],
    }),
  },
  '/layouts': {
    get: operacao({
      tag: 'Layouts',
      resumo: 'Lista os layouts disponíveis',
      descricao: 'Resposta com Cache-Control público de 1 hora.',
      publica: true,
      ok: { 200: json('Layouts', lista(ref('Layout'))) },
      erros: [429],
    }),
  },
  '/organizers': {
    post: operacao({
      tag: 'Organizadores',
      resumo: 'Cadastra o organizador logado',
      descricao: 'Usa o UID e o e-mail do token. Chamar uma vez após o primeiro login.',
      requestBody: corpo('OrganizerInput'),
      ok: { 201: json('Organizador criado', ref('Organizer')) },
      erros: [400, 409],
    }),
  },
  '/organizers/me': {
    get: operacao({
      tag: 'Organizadores',
      resumo: 'Dados do organizador logado',
      ok: { 200: json('Organizador', ref('Organizer')) },
      erros: [404],
    }),
    put: operacao({
      tag: 'Organizadores',
      resumo: 'Atualiza o organizador logado',
      requestBody: corpo('OrganizerUpdate'),
      ok: { 200: json('Organizador atualizado', ref('Organizer')) },
      erros: [400, 404],
    }),
  },
  '/events': {
    post: operacao({
      tag: 'Eventos',
      resumo: 'Cria um evento',
      requestBody: corpo('EventInput'),
      ok: { 201: json('Evento criado', ref('Event')) },
      erros: [400],
    }),
    get: operacao({
      tag: 'Eventos',
      resumo: 'Lista os eventos do organizador logado',
      ok: { 200: json('Eventos', lista(ref('Event'))) },
    }),
  },
  '/events/{id}': {
    get: operacao({
      tag: 'Eventos',
      resumo: 'Detalhes de um evento',
      descricao: 'Evento de outro organizador retorna 404.',
      parametros: [parametro('EventId')],
      ok: { 200: json('Evento', ref('Event')) },
      erros: [404],
    }),
    put: operacao({
      tag: 'Eventos',
      resumo: 'Atualiza um evento',
      parametros: [parametro('EventId')],
      requestBody: corpo('EventUpdate'),
      ok: { 200: json('Evento atualizado', ref('Event')) },
      erros: [400, 404],
    }),
    delete: operacao({
      tag: 'Eventos',
      resumo: 'Remove um evento',
      descricao: 'Remove também convidados e presentes do evento.',
      parametros: [parametro('EventId')],
      ok: semConteudo('Evento removido'),
      erros: [404],
    }),
  },
  '/events/{id}/pix': {
    put: operacao({
      tag: 'Pix',
      resumo: 'Configura o Pix do evento',
      parametros: [parametro('EventId')],
      requestBody: corpo('PixUpdate'),
      ok: { 200: json('Evento atualizado', ref('Event')) },
      erros: [400, 404],
    }),
  },
  '/events/{id}/summary': {
    get: operacao({
      tag: 'Convidados',
      resumo: 'Resumo de confirmações do evento',
      parametros: [parametro('EventId')],
      ok: { 200: json('Resumo', ref('EventSummary')) },
      erros: [404],
    }),
  },
  '/events/{id}/guests': {
    get: operacao({
      tag: 'Convidados',
      resumo: 'Lista os convidados do evento',
      descricao:
        'O corpo é sempre uma lista. Os dados de paginação vêm nos headers X-Total-Count, X-Page e X-Total-Pages.',
      parametros: [parametro('EventId'), ...consultaConvidados],
      ok: {
        200: {
          ...json('Convidados', lista(ref('Guest'))),
          headers: cabecalhosPaginacao,
        },
      },
      erros: [400, 404],
    }),
    post: operacao({
      tag: 'Convidados',
      resumo: 'Pré-cadastra um convidado',
      descricao:
        'Nasce pendente e já com o código do link pessoal. Nome repetido no mesmo evento retorna 409.',
      parametros: [parametro('EventId')],
      requestBody: corpo('GuestInput'),
      ok: { 201: json('Convidado criado', ref('Guest')) },
      erros: [400, 404, 409],
    }),
  },
  '/events/{id}/guests/{guestId}': {
    put: operacao({
      tag: 'Convidados',
      resumo: 'Edita um convidado',
      parametros: [parametro('EventId'), parametro('GuestId')],
      requestBody: corpo('GuestUpdate'),
      ok: { 200: json('Convidado atualizado', ref('Guest')) },
      erros: [400, 404, 409],
    }),
    delete: operacao({
      tag: 'Convidados',
      resumo: 'Remove um convidado',
      parametros: [parametro('EventId'), parametro('GuestId')],
      ok: semConteudo('Convidado removido'),
      erros: [404],
    }),
  },
  '/events/{id}/gifts': {
    get: operacao({
      tag: 'Presentes',
      resumo: 'Lista os presentes do evento',
      parametros: [parametro('EventId')],
      ok: { 200: json('Presentes', lista(ref('Gift'))) },
      erros: [404],
    }),
    post: operacao({
      tag: 'Presentes',
      resumo: 'Cria um presente',
      parametros: [parametro('EventId')],
      requestBody: corpo('GiftInput'),
      ok: { 201: json('Presente criado', ref('Gift')) },
      erros: [400, 404],
    }),
  },
  '/events/{id}/gifts/{giftId}': {
    put: operacao({
      tag: 'Presentes',
      resumo: 'Edita um presente',
      parametros: [parametro('EventId'), parametro('GiftId')],
      requestBody: corpo('GiftUpdate'),
      ok: { 200: json('Presente atualizado', ref('Gift')) },
      erros: [400, 404],
    }),
    delete: operacao({
      tag: 'Presentes',
      resumo: 'Remove um presente',
      parametros: [parametro('EventId'), parametro('GiftId')],
      ok: semConteudo('Presente removido'),
      erros: [404],
    }),
  },
  '/events/{id}/invite': {
    post: operacao({
      tag: 'Convite',
      resumo: 'Gera o link do convite',
      descricao: 'Se o convite já existe, devolve o mesmo link com status 200.',
      parametros: [parametro('EventId')],
      ok: {
        200: json('Convite já existia', ref('InviteLink')),
        201: json('Convite criado', ref('InviteLink')),
      },
      erros: [404],
    }),
    delete: operacao({
      tag: 'Convite',
      resumo: 'Desativa o convite',
      parametros: [parametro('EventId')],
      ok: semConteudo('Convite desativado'),
      erros: [404],
    }),
  },
  '/events/{id}/invite/regenerate': {
    post: operacao({
      tag: 'Convite',
      resumo: 'Troca o link do convite',
      descricao: 'O link antigo deixa de funcionar.',
      parametros: [parametro('EventId')],
      ok: { 200: json('Novo link', ref('InviteLink')) },
      erros: [404],
    }),
  },
  '/invites/{slug}': {
    get: operacao({
      tag: 'Convite público',
      resumo: 'Dados públicos do convite',
      publica: true,
      parametros: [parametro('Slug'), parametro('Codigo')],
      ok: { 200: json('Convite', ref('PublicInvite')) },
      erros: [404, 429],
    }),
  },
  '/invites/{slug}/gifts': {
    get: operacao({
      tag: 'Convite público',
      resumo: 'Presentes e Pix do convite',
      publica: true,
      parametros: [parametro('Slug')],
      ok: { 200: json('Presentes e Pix', ref('PublicGifts')) },
      erros: [404, 429],
    }),
  },
  '/invites/{slug}/rsvp': {
    post: operacao({
      tag: 'Convite público',
      resumo: 'Confirma ou recusa presença',
      descricao:
        'Com o código do link pessoal, atualiza aquele convidado quantas vezes quiser. Sem código, responde pelo nome e só funciona uma vez: nome que já respondeu retorna 409.',
      publica: true,
      parametros: [parametro('Slug')],
      requestBody: corpo('RsvpInput'),
      ok: { 201: json('Resposta registrada', ref('RsvpResult')) },
      erros: [400, 404, 409, 429],
    }),
  },
  '/admin/summary': {
    get: operacao({
      tag: 'Admin',
      resumo: 'Totais da plataforma',
      ok: { 200: json('Totais', ref('AdminSummary')) },
      erros: [403],
    }),
  },
  '/admin/organizers': {
    get: operacao({
      tag: 'Admin',
      resumo: 'Lista os organizadores',
      descricao: 'Limitada a 500 itens, do mais novo para o mais antigo.',
      ok: { 200: json('Organizadores', lista(ref('Organizer'))) },
      erros: [403],
    }),
  },
  '/admin/organizers/{id}/disable': {
    post: operacao({
      tag: 'Admin',
      resumo: 'Desativa um organizador',
      descricao:
        'Bloqueia o login, revoga os tokens e tira do ar os convites dos eventos dele. Não é possível desativar a própria conta. Gera registro de auditoria.',
      parametros: [parametro('OrganizerId')],
      ok: { 200: json('Organizador desativado', ref('Organizer')) },
      erros: [400, 403, 404],
    }),
  },
  '/admin/organizers/{id}/enable': {
    post: operacao({
      tag: 'Admin',
      resumo: 'Reativa um organizador',
      descricao: 'Gera registro de auditoria.',
      parametros: [parametro('OrganizerId')],
      ok: { 200: json('Organizador reativado', ref('Organizer')) },
      erros: [403, 404],
    }),
  },
  '/admin/events': {
    get: operacao({
      tag: 'Admin',
      resumo: 'Lista os eventos de todos os organizadores',
      descricao: 'Limitada a 500 itens, do mais novo para o mais antigo.',
      ok: { 200: json('Eventos', lista(ref('AdminEvent'))) },
      erros: [403],
    }),
  },
  '/admin/events/{id}': {
    delete: operacao({
      tag: 'Admin',
      resumo: 'Remove um evento',
      descricao: 'Gera registro de auditoria.',
      parametros: [parametro('EventId')],
      ok: semConteudo('Evento removido'),
      erros: [403, 404],
    }),
  },
  '/admin/events/{id}/invite': {
    delete: operacao({
      tag: 'Admin',
      resumo: 'Desativa o convite de um evento',
      descricao: 'Gera registro de auditoria.',
      parametros: [parametro('EventId')],
      ok: semConteudo('Convite desativado'),
      erros: [403, 404],
    }),
  },
  '/admin/audit-logs': {
    get: operacao({
      tag: 'Admin',
      resumo: 'Últimas ações de administradores',
      descricao: 'Até 100 registros, do mais novo para o mais antigo.',
      ok: { 200: json('Registros', lista(ref('AuditLog'))) },
      erros: [403],
    }),
  },
};

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'API Site Eventos',
    version,
    description:
      'API do Sistema SaaS de Landing Pages para Eventos e Aniversários. As rotas protegidas exigem o ID token do Firebase Auth no header Authorization: Bearer. As rotas de /admin exigem a claim admin.',
  },
  servers: [{ url: '/' }],
  tags: [
    { name: 'Saúde' },
    { name: 'Layouts' },
    { name: 'Organizadores' },
    { name: 'Eventos' },
    { name: 'Pix' },
    { name: 'Convidados' },
    { name: 'Presentes' },
    { name: 'Convite' },
    { name: 'Convite público' },
    { name: 'Admin' },
  ],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'Firebase ID token' },
    },
    schemas,
    responses: respostasComuns,
    parameters: parametros,
  },
};

module.exports = { spec };
