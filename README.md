# site-eventos-back

Backend (API Node.js + Firebase) do Sistema SaaS de Landing Pages para Eventos e Aniversários.

## Requisitos

- Node.js 22 ou superior
- Projeto no Firebase com Authentication e Firestore ativos
- Credenciais do Admin SDK (conta de serviço)

## Como rodar

1. `npm install`
2. Copie `.env.example` para `.env` e preencha as variáveis (veja abaixo).
3. `npm run dev`

A API sobe em `http://localhost:3000`.

## Variáveis de ambiente

| Variável                | Descrição                                                                   |
| ----------------------- | --------------------------------------------------------------------------- |
| `PORT`                  | Porta do servidor (padrão 3000)                                             |
| `FIREBASE_PROJECT_ID`   | ID do projeto no Firebase                                                   |
| `FIREBASE_CLIENT_EMAIL` | E-mail da conta de serviço                                                  |
| `FIREBASE_PRIVATE_KEY`  | Chave privada, entre aspas duplas, com `\n` literais                        |
| `FRONTEND_URL`          | URL do front (opcional), usada para montar o link do convite                |
| `CORS_ORIGINS`          | Outras origens do navegador, separadas por vírgula (opcional)               |
| `RATE_LIMIT_STORE`      | `memory` guarda a contagem dos limites na memória; sem ela, usa o Firestore |

Com `FRONTEND_URL` ou `CORS_ORIGINS` preenchidos, só essas origens podem chamar a API pelo navegador (exemplo de `CORS_ORIGINS`: `http://localhost:5173`). Sem nenhuma das duas, qualquer origem é aceita, o que serve só para desenvolvimento. Postman e curl não são afetados.

O servidor não inicia se alguma variável do Firebase estiver ausente. **Nunca** commite o `.env` nem o JSON da chave.

## Scripts

| Comando                    | O que faz                                       |
| -------------------------- | ----------------------------------------------- |
| `npm run dev`              | Servidor com reinício automático (nodemon)      |
| `npm start`                | Servidor em modo produção                       |
| `npm test`                 | Testes (Jest + Supertest)                       |
| `npm run lint`             | Análise estática (ESLint)                       |
| `npm run format`           | Formatação (Prettier)                           |
| `npm run test:conexao`     | Verifica a conexão com o Firestore              |
| `npm run test:fumaca`      | Teste de fumaça da API                          |
| `npm run test:repositorio` | Testa o repositório no Firestore real           |
| `npm run admin -- email`   | Torna o e-mail administrador (`--remover` tira) |

## Rotas

Todas respondem JSON. Erros vêm no formato `{ "error": "mensagem" }`.

### Documentação (OpenAPI)

A documentação fica em `/docs` (por exemplo `http://localhost:3000/docs`). Para testar rotas protegidas, clique em **Authorize** e cole o idToken do Firebase. A especificação está em `src/presentation/http/openapi/openapiDocument.js`: ao criar ou mudar uma rota, atualize esse arquivo. O teste `tests/presentation/docs.routes.test.js` falha se a documentação citar uma rota que não existe.

### Autenticação

O login e o cadastro são feitos pelo front com o Firebase Authentication. As rotas protegidas exigem o cabeçalho:

```
Authorization: Bearer <idToken do Firebase>
```

Sem o cabeçalho a resposta é `401 Token não informado`, e com token inválido ou expirado é `401 Token inválido`. O dono do evento é sempre o usuário do token: `organizerId` enviado no corpo é ignorado.

### Públicas

| Método | Rota                   | Resposta                                                                                         |
| ------ | ---------------------- | ------------------------------------------------------------------------------------------------ |
| GET    | `/`                    | `200 { "status": "API no ar" }`                                                                  |
| GET    | `/health/firebase`     | `200` se o Firestore responde, `503` se não                                                      |
| GET    | `/layouts`             | Lista os layouts disponíveis para o convite, com cache de 1 hora                                 |
| GET    | `/docs`                | Documentação interativa da API (Swagger UI)                                                      |
| GET    | `/docs/openapi.json`   | Especificação OpenAPI 3 da API, para importar no Postman ou gerar tipos no front                 |
| GET    | `/invites/:slug/gifts` | Presentes do evento e dados do Pix, quando habilitado (`404` como acima)                         |
| GET    | `/invites/:slug`       | Dados públicos do evento para a página do convite (`404` se o link não existe ou foi desativado) |
| POST   | `/invites/:slug/rsvp`  | O convidado confirma ou recusa presença (`201`)                                                  |

### Organizador (protegidas)

| Método | Rota             | O que faz                         | Sucesso |
| ------ | ---------------- | --------------------------------- | ------- |
| POST   | `/organizers`    | Cria o perfil de quem está logado | 201     |
| GET    | `/organizers/me` | Devolve o perfil de quem logou    | 200     |
| PUT    | `/organizers/me` | Edita nome e WhatsApp do perfil   | 200     |

`POST /organizers` recebe `{ "name": "Ana Souza", "whatsapp": "(21) 98765-4321" }`. O `name` é obrigatório (até 120 caracteres) e o `whatsapp` é opcional (telefone brasileiro com DDD, salvo só com dígitos, sem o `+55`; texto em branco ou `null` deixa vazio). O `id` e o `email` vêm do token. Devolve:

```json
{
  "id": "uid-do-firebase",
  "name": "Ana Souza",
  "email": "ana@email.com",
  "whatsapp": "21987654321",
  "disabled": false,
  "createdAt": "2026-10-28T22:00:00.000Z"
}
```

Erros: `400` sem nome ou com WhatsApp inválido, `409 Organizador já cadastrado`, e `404 Organizador não encontrado` no `GET` e no `PUT /organizers/me` se o perfil ainda não foi criado.

`PUT /organizers/me` aceita só `name` (obrigatório se enviado, até 120 caracteres, sem espaços nas pontas) e `whatsapp` (texto em branco limpa) e devolve o perfil completo. `email`, `disabled`, `id` e `createdAt` enviados no corpo são ignorados, então o organizador não consegue trocar o e-mail do perfil nem se reativar. Um corpo sem `name` devolve `400 Informe ao menos um campo para atualizar`.

### Administrador (protegidas)

Todas as rotas de `/admin` exigem token de um usuário com o claim `admin: true`. Sem o claim, a resposta é `403 Acesso restrito a administradores`. Para virar administrador, rode `npm run admin -- email@exemplo.com` (com o `.env` configurado) e entre de novo no sistema para o token novo valer. `npm run admin -- email@exemplo.com --remover` tira o acesso.

| Método | Rota                            | O que faz                                               | Sucesso |
| ------ | ------------------------------- | ------------------------------------------------------- | ------- |
| GET    | `/admin/summary`                | Totais: organizadores, eventos, convites ativos e Pix   | 200     |
| GET    | `/admin/organizers`             | Todos os organizadores, do mais novo para o mais antigo | 200     |
| GET    | `/admin/events`                 | Todos os eventos, sem Pix, WhatsApp nem descrição       | 200     |
| POST   | `/admin/organizers/:id/disable` | Bloqueia o login do organizador e derruba as sessões    | 200     |
| POST   | `/admin/organizers/:id/enable`  | Libera o login de novo                                  | 200     |
| DELETE | `/admin/events/:id/invite`      | Desativa o convite de qualquer evento                   | 204     |
| DELETE | `/admin/events/:id`             | Remove qualquer evento, com convidados e presentes      | 204     |
| GET    | `/admin/audit-logs`             | Últimas 100 ações de administrador                      | 200     |

As listagens trazem até 500 itens e saem sem cache. O administrador não pode desativar a própria conta (`400`). Organizador ou evento inexistente devolve `404`. Cada ação gera um registro na coleção `auditLogs` com a ação, o administrador (uid e e-mail), o alvo e a data. O organizador desativado aparece com `"disabled": true` e não consegue mais usar a API, porque o token passa a ser checado contra o Firebase Auth a cada requisição. Os convites dos eventos dele também saem do ar: `GET /invites/:slug`, `GET /invites/:slug/gifts` e `POST /invites/:slug/rsvp` devolvem `404 Convite não encontrado` até o admin reativar o organizador. Os eventos e convidados continuam guardados.

### Eventos (protegidas)

| Método | Rota                            | O que faz                                                         | Sucesso                        |
| ------ | ------------------------------- | ----------------------------------------------------------------- | ------------------------------ |
| POST   | `/events`                       | Cria um evento                                                    | 201                            |
| GET    | `/events`                       | Lista os eventos do organizador, ordenados por data               | 200                            |
| GET    | `/events/:id`                   | Detalhes de um evento                                             | 200                            |
| PUT    | `/events/:id`                   | Edita o evento (só os campos enviados)                            | 200                            |
| PUT    | `/events/:id/pix`               | Salva a chave Pix, o nome, a cidade e o WhatsApp e habilita o Pix | 200                            |
| DELETE | `/events/:id`                   | Remove o evento, com convidados e presentes                       | 204                            |
| POST   | `/events/:id/invite`            | Gera o link do convite, ou devolve o atual                        | 201 (novo) ou 200 (já existia) |
| POST   | `/events/:id/invite/regenerate` | Gera um novo link; o antigo deixa de funcionar                    | 200                            |
| DELETE | `/events/:id/invite`            | Desativa o convite: o link deixa de funcionar                     | 204                            |

Campos do corpo em `POST` e `PUT`:

| Campo         | Regra                                                         |
| ------------- | ------------------------------------------------------------- |
| `title`       | Obrigatório no `POST`, até 120 caracteres                     |
| `date`        | Obrigatório no `POST`, formato `AAAA-MM-DD` e data real       |
| `location`    | Obrigatório no `POST`, nome do local                          |
| `kind`        | Opcional, `casamento`, `quinze` ou `evento` (padrão `evento`) |
| `time`        | Opcional, horário `HH:mm`. Texto em branco limpa              |
| `address`     | Opcional, até 120 caracteres. Texto em branco limpa           |
| `description` | Opcional, texto de até 1000 caracteres                        |
| `layout`      | Opcional, um `id` de `GET /layouts` (padrão `sunset`)         |

`GET /layouts` devolve a lista que o front usa para montar a escolha de tema, sem login:

```json
[
  { "id": "sunset", "name": "Pôr do sol", "from": "#ffe3d3", "to": "#ff9a85", "accent": "#c2392b" },
  { "id": "lavender", "name": "Lavanda", "from": "#ece5ff", "to": "#a793ff", "accent": "#5b3fd1" },
  { "id": "sage", "name": "Jardim", "from": "#e6f1de", "to": "#90c186", "accent": "#2f6b3a" },
  { "id": "gold", "name": "Champanhe", "from": "#fff3cf", "to": "#f5b83d", "accent": "#8a5a00" }
]
```

Layout fora da lista devolve `400 layout inválido, use um de: sunset, lavender, sage, gold`, na criação e na edição. Os ids são os mesmos `themeId` do front, e o campo no evento continua se chamando `layout`. Evento antigo que tenha um layout que não existe mais (como `basico`) é lido com `sunset`. `kind`, `time` e `address` inválidos devolvem `400`; evento antigo sem esses campos é lido com `kind: "evento"`, `time: null` e `address: null`.

Resposta de um evento:

```json
{
  "id": "abc123",
  "organizerId": "uid-do-firebase",
  "title": "Casamento",
  "date": "2026-12-01",
  "location": "Rio de Janeiro",
  "kind": "casamento",
  "time": "19:30",
  "address": "Rua das Flores, 100 — Botafogo, Rio de Janeiro",
  "description": "",
  "layout": "sunset",
  "slug": null,
  "whatsapp": null,
  "pixKey": null,
  "pixName": null,
  "pixCity": null,
  "pixEnabled": false,
  "createdAt": "2026-10-28T22:00:00.000Z"
}
```

`slug` só muda pelas rotas de convite, e `whatsapp`, `pixKey`, `pixName`, `pixCity` e `pixEnabled` só mudam pela rota de Pix.

Erros comuns:

| Código | Quando                                                                                                     |
| ------ | ---------------------------------------------------------------------------------------------------------- |
| 400    | Dado inválido, ou `PUT` sem nenhum campo editável                                                          |
| 401    | Token ausente ou inválido                                                                                  |
| 404    | Evento inexistente, de outro organizador ou com `id` de formato inválido (a API não revela que ele existe) |

### Convite (protegidas)

`POST /events/:id/invite` gera o `slug` do convite: 12 caracteres aleatórios e seguros para URL. Se o evento já tem convite, devolve o mesmo link (200). `POST /events/:id/invite/regenerate` troca o `slug`, e o link antigo deixa de funcionar. Nas duas, não há corpo. `DELETE /events/:id/invite` desativa o convite (o `slug` é apagado) e devolve `204`, mesmo que o convite já estivesse desativado. Depois disso, `POST /events/:id/invite` gera um link novo.

```json
{
  "eventId": "abc123",
  "slug": "k3Jd9xQ_a1Zb",
  "url": "https://seu-front.vercel.app/convite/k3Jd9xQ_a1Zb"
}
```

A `url` é montada com a variável `FRONTEND_URL` e o caminho `/convite/<slug>`. Sem `FRONTEND_URL`, a `url` vem `null` e o front monta o link com o `slug`. Evento inexistente ou de outro organizador devolve `404`.

### Convidados do evento (protegidas)

| Método | Rota                          | O que faz                                        | Resposta |
| ------ | ----------------------------- | ------------------------------------------------ | -------- |
| GET    | `/events/:id/guests`          | Lista os convidados, do mais antigo ao mais novo | 200      |
| POST   | `/events/:id/guests`          | Pré-cadastra um convidado (nome e telefone)      | 201      |
| PUT    | `/events/:id/guests/:guestId` | Edita dados ou marca a resposta de um convidado  | 200      |
| DELETE | `/events/:id/guests/:guestId` | Remove um convidado da lista                     | 204      |
| GET    | `/events/:id/summary`         | Totais do evento para o painel                   | 200      |

O organizador cadastra a lista antes de mandar o convite. Cada convidado nasce com `status: "pendente"` e ganha um `code` aleatório, que forma o link pessoal dele: `FRONTEND_URL/convite/<slug>?c=<code>`. Quem não está na lista também pode responder pelo link aberto do convite, e entra com `origin: "convite"`.

`POST /events/:id/guests` aceita `name` (obrigatório, 2 a 120 caracteres), `phone` (opcional, DDD e número), e também `status`, `plusOne` e `plusOneName` para o organizador já marcar a resposta. Nome repetido no mesmo evento, ignorando maiúsculas, acentos e espaços, devolve `409 Já existe um convidado com esse nome neste evento`. Não existe e-mail: o convidado é identificado pelo `code` ou pelo nome.

`GET /events/:id/guests` aceita estes parâmetros, que podem ser combinados:

| Parâmetro | O que faz                                                                                          |
| --------- | -------------------------------------------------------------------------------------------------- |
| `status`  | `pendente`, `confirmado` ou `recusado`. Outro valor devolve `400`                                  |
| `search`  | Texto de até 100 caracteres, procurado no nome e no telefone, sem diferenciar maiúsculas e acentos |
| `limit`   | Itens por página, de 1 a 100. Sem `limit`, a lista vem inteira                                     |
| `page`    | Página, a partir de 1 (padrão 1). Só vale junto com `limit`                                        |

O corpo continua sendo a lista de convidados. O total fica nos headers `X-Total-Count` (itens depois dos filtros), `X-Page` e `X-Total-Pages`, liberados para o navegador por CORS. Parâmetro inválido devolve `400`. Cada item da lista:

```json
{
  "id": "9f2c...",
  "name": "Ana Souza",
  "phone": "21987654321",
  "status": "confirmado",
  "plusOne": true,
  "plusOneName": "Pedro",
  "message": "Estaremos lá!",
  "origin": "organizador",
  "code": "q1W2e3R4t5Y6u7I8o9P0aQ",
  "respondedAt": "2026-11-10T18:30:00.000Z",
  "createdAt": "2026-11-06T22:00:00.000Z"
}
```

`PUT /events/:id/guests/:guestId` aceita `name`, `phone`, `status`, `plusOne` e `plusOneName`. Só os campos enviados mudam, e a resposta é o convidado completo. O `code`, a `origin` e a data de criação não mudam. Sair de `confirmado` zera o acompanhante, e voltar para `pendente` limpa `respondedAt`. Enviar `plusOne: true` para quem não está confirmado devolve `400`, e trocar o nome para o de outro convidado devolve `409`. Um corpo sem nenhum campo editável devolve `400`. Convidado inexistente ou com `guestId` de formato inválido devolve `404 Convidado não encontrado`.

```json
{ "status": "confirmado", "plusOne": true, "plusOneName": "Pedro" }
```

`DELETE /events/:id/guests/:guestId` remove o convidado e devolve `204` sem corpo. O resumo deixa de contá-lo, o link pessoal dele deixa de identificá-lo e o mesmo nome pode ser cadastrado ou responder de novo. Repetir a chamada, ou usar um `guestId` inexistente ou de formato inválido, devolve `404 Convidado não encontrado`.

`GET /events/:id/summary`:

```json
{
  "invited": 5,
  "confirmed": 2,
  "declined": 1,
  "pending": 2,
  "companions": 1,
  "expectedPeople": 3,
  "responseRate": 60
}
```

`invited` é toda a lista, `companions` conta os acompanhantes dos confirmados, `expectedPeople` é `confirmed + companions` e `responseRate` é o percentual de `confirmed + declined` sobre `invited`, de 0 a 100.

As rotas de convidados só funcionam para o dono do evento (`404 Evento não encontrado` para evento de outro organizador, inexistente ou com `id` inválido) e saem com `Cache-Control: no-store`, porque trazem telefone e o código do link pessoal.

### Presentes (protegidas)

| Método | Rota                        | O que faz                                                      | Resposta |
| ------ | --------------------------- | -------------------------------------------------------------- | -------- |
| GET    | `/events/:id/gifts`         | Lista as sugestões de presente, das mais antigas às mais novas | 200      |
| POST   | `/events/:id/gifts`         | Cadastra uma sugestão                                          | 201      |
| PUT    | `/events/:id/gifts/:giftId` | Edita os campos enviados                                       | 200      |
| DELETE | `/events/:id/gifts/:giftId` | Remove a sugestão                                              | 204      |

Campos do corpo em `POST` e `PUT`:

| Campo         | Regra                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------ |
| `name`        | Obrigatório no `POST`, até 120 caracteres                                                  |
| `description` | Opcional, até 300 caracteres                                                               |
| `emoji`       | Opcional, até 16 caracteres (padrão `🎁`)                                                  |
| `price`       | Opcional, valor sugerido em reais de 0 a 1.000.000, arredondado para centavos (padrão `0`) |
| `note`        | Opcional, até 200 caracteres. Texto em branco limpa                                        |

Resposta de um presente:

```json
{
  "id": "Xk29...",
  "name": "Jogo de panelas",
  "description": "Inox",
  "emoji": "🍳",
  "price": 349.9,
  "note": "Pode ser de outra marca",
  "createdAt": "2026-11-12T22:00:00.000Z"
}
```

Cada evento aceita até 50 presentes (acima disso, `400`). O `PUT` sem nenhum campo editável devolve `400`. Evento de outro organizador ou inexistente devolve `404 Evento não encontrado`, e presente inexistente (ou já removido) devolve `404 Presente não encontrado`. Remover o evento apaga os presentes junto.

### Pix e WhatsApp (protegida)

`PUT /events/:id/pix` salva os dados para o convidado fazer o presente em dinheiro. Só os campos enviados mudam.

| Campo        | Regra                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| `pixKey`     | CPF, CNPJ, e-mail, telefone com `+55` ou chave aleatória (validada e salva sem máscara). Em branco apaga |
| `pixName`    | Nome do recebedor, até 25 caracteres. Em branco apaga                                                    |
| `pixCity`    | Cidade do recebedor, até 15 caracteres. Em branco apaga                                                  |
| `whatsapp`   | Telefone brasileiro com DDD, salvo só com dígitos. Em branco apaga                                       |
| `pixEnabled` | `true` ou `false`. Só pode ser `true` com chave, nome, cidade e WhatsApp salvos                          |

```json
{
  "pixKey": "casal@email.com",
  "pixName": "Maria Silva",
  "pixCity": "Rio de Janeiro",
  "whatsapp": "(21) 98765-4321",
  "pixEnabled": true
}
```

A resposta é o evento completo, como no `PUT /events/:id`. Sem nenhum desses campos no corpo o resultado é `400`, e outros campos do evento enviados aqui são ignorados. Para apagar a chave com o Pix habilitado, envie `"pixEnabled": false` junto.

### Convite público (sem login)

`GET /invites/:slug` é a rota que a página do convite usa. Não precisa de token e devolve só o que o convidado pode ver:

```json
{
  "slug": "k3Jd9xQ_a1Zb",
  "title": "Casamento",
  "date": "2026-12-01",
  "location": "Rio de Janeiro",
  "kind": "casamento",
  "time": "19:30",
  "address": "Rua das Flores, 100 — Botafogo, Rio de Janeiro",
  "description": "Venha celebrar com a gente",
  "layout": "sunset",
  "guest": null
}
```

Não devolve `id`, `organizerId`, `createdAt` nem dados de Pix. Slug inexistente, de formato inválido, trocado ou desativado devolve `404 Convite não encontrado`. A resposta sai com `Cache-Control: no-store`, para o link desativado parar de funcionar na hora.

### Nomes dos campos no front

O front usa alguns nomes diferentes. O adapter HTTP do front faz esta tradução:

| Front                   | Back                      |
| ----------------------- | ------------------------- |
| `themeId`               | `layout`                  |
| `place`                 | `location`                |
| `message` (boas-vindas) | `description`             |
| Presente: `title`       | Presente: `name`          |
| Presente: `note`        | Presente: `note`          |
| `GET /events/:id/stats` | `GET /events/:id/summary` |

### Presentes do convite (sem login)

`GET /invites/:slug/gifts` mostra os presentes e o Pix para o convidado. Não precisa de token e sai com `Cache-Control: no-store`.

```json
{
  "gifts": [
    {
      "id": "Xk29...",
      "name": "Jogo de panelas",
      "description": "Inox",
      "emoji": "🍳",
      "price": 349.9,
      "note": null
    }
  ],
  "pix": {
    "key": "casal@email.com",
    "name": "Maria Silva",
    "whatsapp": "21987654321",
    "payload": "00020126...6304ABCD"
  }
}
```

Quando o organizador não habilitou o Pix, `pix` vem `null`. O `payload` é o Pix copia e cola (BR Code estático, com CRC16) pronto: o front mostra o texto com um botão de copiar e gera o QR code a partir dele, sem valor definido (o convidado digita no app do banco). O QR code deve ser gerado a partir do `payload`, nunca da `key`, senão o app do banco não reconhece. O convidado envia o comprovante ao WhatsApp. O limite de 120 consultas por IP vale para essa rota também.

### Link pessoal e confirmação de presença (sem login)

`GET /invites/:slug?c=<code>` devolve os dados do convite e, em `guest`, a resposta atual do dono do link (`name`, `status`, `plusOne`, `plusOneName`, `message`). Sem `c`, ou com um código desconhecido, `guest` vem `null` e o front mostra o formulário aberto. O telefone e o código nunca voltam nessa rota.

`POST /invites/:slug/rsvp` registra a resposta. Não precisa de token.

| Campo         | Regra                                                                          |
| ------------- | ------------------------------------------------------------------------------ |
| `code`        | Opcional. Código do link pessoal (`?c=` do link). Com ele, o `name` é ignorado |
| `name`        | Obrigatório sem `code`, de 2 a 120 caracteres                                  |
| `status`      | Obrigatório, `confirmado` ou `recusado`                                        |
| `phone`       | Opcional, telefone brasileiro com DDD (10 ou 11 dígitos)                       |
| `plusOne`     | Opcional (padrão `false`), `true` só vale com `status: "confirmado"`           |
| `plusOneName` | Opcional, até 120 caracteres, só vale com `plusOne: true`                      |
| `message`     | Opcional, recado de até 200 caracteres                                         |

```json
{
  "code": "q1W2e3R4t5Y6u7I8o9P0aQ",
  "status": "confirmado",
  "plusOne": true,
  "plusOneName": "Pedro",
  "message": "Estaremos lá!"
}
```

Resposta `201`:

```json
{
  "name": "Ana Souza",
  "status": "confirmado",
  "plusOne": true,
  "plusOneName": "Pedro",
  "message": "Estaremos lá!",
  "code": "q1W2e3R4t5Y6u7I8o9P0aQ"
}
```

Como a resposta é tratada:

- **Com `code` válido**: atualiza exatamente aquele convidado, com o nome que o organizador cadastrou, e pode ser repetida para mudar de ideia.
- **Sem `code`**: procura o nome na lista (sem diferenciar maiúsculas, acentos e espaços). Se achar um convidado `pendente`, responde por ele. Se o nome já respondeu, devolve `409 Esse nome já respondeu. Use o seu link pessoal para alterar a resposta`. Se não achar, cria um convidado novo com `origin: "convite"`.
- `code` desconhecido, de outro evento ou malformado é tratado como se não tivesse sido enviado.

O `code` guardado pelo convidado (devolvido na resposta `201`) permite a ele mudar a resposta depois. O telefone é salvo só com dígitos (o `+55` é removido) e não volta na resposta. Telefone é dado pessoal (LGPD): o front deve avisar que ele será usado só para o evento. A data da resposta (`respondedAt`) vem sempre do servidor.

Erros: `400` para dados inválidos (inclusive `status: "pendente"`), `409` para nome que já respondeu sem o link pessoal, e `404 Convite não encontrado` se o link não existe, foi trocado ou foi desativado.

### Teste das rotas

`npm run test:rotas` chama a API de verdade (local ou Vercel) e apaga o que criou. Configure no `.env`: `API_URL`, `FIREBASE_API_KEY`, `TESTE_EMAIL` e `TESTE_SENHA`. Os blocos opcionais são pulados quando faltam as variáveis: `TESTE_EMAIL_2` e `TESTE_SENHA_2` (outro organizador, para o isolamento entre contas) e `TESTE_EMAIL_ADMIN` e `TESTE_SENHA_ADMIN` (usuário com o claim `admin`, para as rotas `/admin`). Em vez de e-mail e senha dá para informar `TOKEN`, `TOKEN_2` e `TOKEN_ADMIN`. O bloco do admin desativa e reativa o organizador 2, o que derruba as sessões abertas dele; faça login de novo depois.

### Integração contínua

O GitHub Actions (`.github/workflows/ci.yml`) roda a cada push na `main` e em todo pull request: `npm ci`, `npm run lint`, `npm run format:check` e `npm test`. Para a verificação de formatação passar, rode `npm run format` antes do commit. O `.gitattributes` mantém os arquivos com final de linha LF, inclusive no Windows.

### Proteções da API

- Corpo da requisição de até 16 KB. Acima disso a resposta é `413 Corpo da requisição grande demais`.
- JSON malformado devolve `400 JSON inválido`.
- As duas rotas públicas têm limite por IP em janelas de 15 minutos: `GET /invites/:slug` aceita 120 requisições e `POST /invites/:slug/rsvp` aceita 20. Passando disso a resposta é `429 Muitas requisições, tente novamente em alguns minutos`, com o header `Retry-After` em segundos.
- As rotas protegidas também têm limite, em janelas de 15 minutos: 600 requisições por IP (contadas antes de validar o token, para frear quem testa tokens), e por usuário 300 leituras (`GET`) e 100 escritas (`POST`, `PUT`, `DELETE`). As rotas `/admin` têm ainda um limite próprio de 150 requisições por administrador, que só conta quem passou na checagem de admin. Passando de qualquer limite a resposta é a mesma `429` com `Retry-After`. As rotas públicas e o `/docs` não entram nessa contagem.
- A contagem dos limites fica no Firestore, na coleção `rateLimits`, e vale para todas as instâncias da Vercel. O id do documento é o hash da chave, então o IP não fica gravado. Cada requisição dessas rotas faz uma leitura e, enquanto está dentro do limite, uma escrita; passando do limite só lê. Se o Firestore falhar, o limite continua na memória da instância e a requisição não é derrubada. `/layouts` e `/docs` contam só na memória. Com `RATE_LIMIT_STORE=memory` tudo conta na memória, o que serve para desenvolvimento.
- Para o Firestore apagar sozinho os contadores vencidos, ative o TTL uma vez: `gcloud firestore fields ttls update expiraEm --collection-group=rateLimits --enable-ttl --project=<id-do-projeto>`.
- Os headers de segurança vêm do `helmet`: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy` e `Content-Security-Policy`, entre outros. `Cross-Origin-Resource-Policy` fica em `cross-origin` para o front poder ler a API, e a página `/docs` tem uma política própria que libera só o CDN do Swagger UI.
- O header `X-Powered-By` fica desligado.
- O token é checado contra o Firebase Auth a cada requisição, então conta desativada ou sessão revogada perde o acesso na hora.

### Exemplo

```
curl -X POST https://SEU-APP.vercel.app/events \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "title": "Casamento", "date": "2026-12-01", "location": "Rio de Janeiro" }'
```

## Arquitetura (Clean Architecture)

```
src/
├── domain/            # entidades e contratos de repositório (sem dependências externas)
├── application/       # casos de uso
├── infrastructure/    # configuração, Firebase e implementações dos repositórios
├── presentation/http/ # rotas, controllers e middlewares (Express)
└── main/              # composição (container) e inicialização do servidor
```

Regra de dependência: `presentation` e `infrastructure` dependem de `application`, que depende de `domain`. O `domain` não importa nada de fora.

## Convenções

- Todo caso de uso novo recebe seus repositórios pelo construtor e é ligado em `src/main/container.js`.
- Rota nova ou alterada também entra na documentação OpenAPI.
- Contratos de repositório lançam erro nos métodos não implementados; a implementação sobrescreve todos.
- Antes do commit: `npm run lint`, `npm run format` e `npm test`; o CI roda os mesmos passos.
