require('dotenv').config();

const API_URL = (process.env.API_URL || 'http://localhost:3000').replace(/\/$/, '');

// Testa as rotas da API de verdade (local ou Vercel) e apaga o evento que criou
async function obterToken({ token, email, senha }) {
  if (token) return token;
  if (!email || !senha || !process.env.FIREBASE_API_KEY) return null;

  const resposta = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: senha, returnSecureToken: true }),
    },
  );
  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(`Login falhou: ${dados.error?.message}`);
  return dados.idToken;
}

function uidDoToken(token) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).user_id;
}

async function chamar(metodo, caminho, { token, corpo } = {}) {
  const resposta = await fetch(API_URL + caminho, {
    method: metodo,
    headers: {
      ...(corpo ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await resposta.text();
  try {
    return { status: resposta.status, corpo: texto ? JSON.parse(texto) : null };
  } catch {
    return { status: resposta.status, corpo: texto };
  }
}

async function executar() {
  const token = await obterToken({
    token: process.env.TOKEN,
    email: process.env.TESTE_EMAIL,
    senha: process.env.TESTE_SENHA,
  });
  if (!token) {
    throw new Error('Informe TOKEN, ou FIREBASE_API_KEY, TESTE_EMAIL e TESTE_SENHA no .env');
  }
  const token2 = await obterToken({
    token: process.env.TOKEN_2,
    email: process.env.TESTE_EMAIL_2,
    senha: process.env.TESTE_SENHA_2,
  });

  const tokenAdmin = await obterToken({
    token: process.env.TOKEN_ADMIN,
    email: process.env.TESTE_EMAIL_ADMIN,
    senha: process.env.TESTE_SENHA_ADMIN,
  });

  console.log(`Testando ${API_URL}\n`);
  const resultados = [];
  const verificar = (descricao, ok) => {
    resultados.push(ok);
    console.log(`${ok ? 'OK    ' : 'FALHOU'} - ${descricao}`);
  };

  let id = null;
  let idExtra = null;
  let uidDesativado = null;
  try {
    const semToken = await chamar('GET', '/events');
    verificar('GET /events sem token devolve 401', semToken.status === 401);

    const perfil = await chamar('POST', '/organizers', { token, corpo: { name: 'Teste Rotas' } });
    verificar(
      'POST /organizers cria o perfil (201) ou já existe (409)',
      [201, 409].includes(perfil.status),
    );

    const eu = await chamar('GET', '/organizers/me', { token });
    verificar(
      'GET /organizers/me devolve o perfil (200)',
      eu.status === 200 && Boolean(eu.corpo?.id),
    );

    const nomeAntigo = eu.corpo?.name;
    const renomeado = await chamar('PUT', '/organizers/me', {
      token,
      corpo: { name: 'Nome Editado', email: 'outro@teste.com', disabled: true },
    });
    verificar(
      'PUT /organizers/me muda o nome e ignora e-mail e bloqueio (200)',
      renomeado.status === 200 &&
        renomeado.corpo?.name === 'Nome Editado' &&
        renomeado.corpo?.email === eu.corpo?.email &&
        renomeado.corpo?.disabled === false,
    );
    const renomeadoVazio = await chamar('PUT', '/organizers/me', { token, corpo: {} });
    verificar('PUT /organizers/me sem campo editável devolve 400', renomeadoVazio.status === 400);
    await chamar('PUT', '/organizers/me', { token, corpo: { name: nomeAntigo } });

    const layouts = await chamar('GET', '/layouts');
    verificar(
      'GET /layouts lista os layouts sem login (200)',
      layouts.status === 200 &&
        ['sunset', 'lavender', 'sage', 'gold'].every((tema) =>
          layouts.corpo?.some((l) => l.id === tema),
        ),
    );

    const docs = await chamar('GET', '/docs/openapi.json');
    verificar(
      'GET /docs/openapi.json devolve a especificação sem login (200)',
      docs.status === 200 && docs.corpo?.openapi === '3.0.3' && !!docs.corpo?.paths?.['/events'],
    );

    const invalido = await chamar('POST', '/events', { token, corpo: { title: '' } });
    verificar('POST /events com dados inválidos devolve 400', invalido.status === 400);

    const layoutInvalido = await chamar('POST', '/events', {
      token,
      corpo: { title: 'X', date: '2026-12-01', location: 'Rio', layout: 'nao-existe' },
    });
    verificar('POST /events com layout fora da lista devolve 400', layoutInvalido.status === 400);

    const camposInvalidos = await chamar('POST', '/events', {
      token,
      corpo: { title: 'X', date: '2026-12-01', location: 'Rio', kind: 'festa', time: '25:00' },
    });
    verificar('POST /events com kind e time inválidos devolve 400', camposInvalidos.status === 400);

    const criado = await chamar('POST', '/events', {
      token,
      corpo: {
        title: 'Evento do teste das rotas',
        date: '2026-12-01',
        location: 'Rio de Janeiro',
        kind: 'casamento',
        time: '19:30',
        address: 'Rua das Flores, 100 — Botafogo',
        layout: 'lavender',
      },
    });
    id = criado.corpo?.id || null;
    verificar(
      'POST /events cria o evento com tipo, horário, endereço e tema (201)',
      criado.status === 201 &&
        Boolean(id) &&
        criado.corpo?.kind === 'casamento' &&
        criado.corpo?.time === '19:30' &&
        criado.corpo?.address === 'Rua das Flores, 100 — Botafogo' &&
        criado.corpo?.layout === 'lavender',
    );
    verificar('o dono do evento é o usuário do token', criado.corpo?.organizerId === eu.corpo?.id);

    const lista = await chamar('GET', '/events', { token });
    verificar(
      'GET /events lista o evento criado',
      lista.status === 200 && lista.corpo?.some((evento) => evento.id === id),
    );

    const detalhe = await chamar('GET', `/events/${id}`, { token });
    verificar('GET /events/:id devolve o evento (200)', detalhe.status === 200);

    const editado = await chamar('PUT', `/events/${id}`, {
      token,
      corpo: { title: 'Título editado' },
    });
    verificar(
      'PUT /events/:id altera só o título (200)',
      editado.status === 200 &&
        editado.corpo?.title === 'Título editado' &&
        editado.corpo?.location === 'Rio de Janeiro',
    );

    const convite = await chamar('POST', `/events/${id}/invite`, { token });
    verificar(
      'POST /events/:id/invite gera o slug (201)',
      convite.status === 201 && /^[A-Za-z0-9_-]{12}$/.test(convite.corpo?.slug || ''),
    );

    const repetido = await chamar('POST', `/events/${id}/invite`, { token });
    verificar(
      'POST /events/:id/invite de novo devolve o mesmo slug (200)',
      repetido.status === 200 && repetido.corpo?.slug === convite.corpo?.slug,
    );

    const novoConvite = await chamar('POST', `/events/${id}/invite/regenerate`, { token });
    verificar(
      'POST /events/:id/invite/regenerate troca o slug (200)',
      novoConvite.status === 200 && novoConvite.corpo?.slug !== convite.corpo?.slug,
    );

    const publico = await chamar('GET', `/invites/${novoConvite.corpo?.slug}`);
    verificar(
      'GET /invites/:slug abre sem login e não expõe dados internos (200)',
      publico.status === 200 &&
        publico.corpo?.title === 'Título editado' &&
        !('organizerId' in publico.corpo) &&
        !('id' in publico.corpo) &&
        publico.corpo?.kind === 'casamento' &&
        publico.corpo?.time === '19:30',
    );

    const nomeConvidado = `Convidado Teste ${Date.now()}`;
    const preCadastro = await chamar('POST', `/events/${id}/guests`, {
      token,
      corpo: { name: nomeConvidado, phone: '(21) 98765-4321' },
    });
    const codigo = preCadastro.corpo?.code;
    verificar(
      'POST /events/:id/guests pré-cadastra como pendente, com link pessoal (201)',
      preCadastro.status === 201 &&
        preCadastro.corpo?.status === 'pendente' &&
        preCadastro.corpo?.origin === 'organizador' &&
        typeof codigo === 'string' &&
        codigo.length >= 16,
    );

    const cadastroRepetido = await chamar('POST', `/events/${id}/guests`, {
      token,
      corpo: { name: nomeConvidado.toUpperCase() },
    });
    verificar('pré-cadastrar o mesmo nome de novo devolve 409', cadastroRepetido.status === 409);

    const cadastroInvalido = await chamar('POST', `/events/${id}/guests`, {
      token,
      corpo: { name: 'A' },
    });
    verificar(
      'POST /events/:id/guests com nome curto devolve 400',
      cadastroInvalido.status === 400,
    );

    const conviteComLink = await chamar('GET', `/invites/${novoConvite.corpo?.slug}?c=${codigo}`);
    verificar(
      'GET /invites/:slug?c= devolve o convidado dono do link e sem telefone (200)',
      conviteComLink.status === 200 &&
        conviteComLink.corpo?.guest?.name === nomeConvidado &&
        conviteComLink.corpo?.guest?.status === 'pendente' &&
        !('phone' in conviteComLink.corpo.guest),
    );
    verificar('GET /invites/:slug sem código devolve guest null', publico.corpo?.guest === null);

    const rsvp = await chamar('POST', `/invites/${novoConvite.corpo?.slug}/rsvp`, {
      corpo: {
        code: codigo,
        status: 'confirmado',
        plusOne: true,
        plusOneName: 'Acompanhante Teste',
        message: 'Estaremos lá!',
      },
    });
    verificar(
      'POST /invites/:slug/rsvp com o link pessoal atualiza o convidado (201)',
      rsvp.status === 201 &&
        rsvp.corpo?.name === nomeConvidado &&
        rsvp.corpo?.status === 'confirmado' &&
        rsvp.corpo?.plusOne === true,
    );

    const nomeAberto = `Convidado Aberto ${Date.now()}`;
    const rsvpAberto = await chamar('POST', `/invites/${novoConvite.corpo?.slug}/rsvp`, {
      corpo: { name: nomeAberto, status: 'recusado' },
    });
    verificar(
      'POST /invites/:slug/rsvp sem link cria convidado novo pelo convite aberto (201)',
      rsvpAberto.status === 201 && rsvpAberto.corpo?.status === 'recusado',
    );

    const rsvpRepetido = await chamar('POST', `/invites/${novoConvite.corpo?.slug}/rsvp`, {
      corpo: { name: nomeAberto.toUpperCase(), status: 'confirmado' },
    });
    verificar(
      'o mesmo nome respondendo de novo sem o link devolve 409',
      rsvpRepetido.status === 409,
    );

    const convidados = await chamar('GET', `/events/${id}/guests`, { token });
    verificar(
      'GET /events/:id/guests lista os dois convidados (200)',
      convidados.status === 200 &&
        convidados.corpo?.length === 2 &&
        convidados.corpo[0].name === nomeConvidado &&
        convidados.corpo[0].status === 'confirmado',
    );

    const guestId = convidados.corpo?.[0]?.id;
    const convidadoEditado = await chamar('PUT', `/events/${id}/guests/${guestId}`, {
      token,
      corpo: { name: 'Convidado Editado' },
    });
    verificar(
      'PUT /events/:id/guests/:guestId edita o nome e mantém resposta e link (200)',
      convidadoEditado.status === 200 &&
        convidadoEditado.corpo?.name === 'Convidado Editado' &&
        convidadoEditado.corpo?.plusOne === true &&
        convidadoEditado.corpo?.code === codigo,
    );
    const convidadoInexistente = await chamar('PUT', `/events/${id}/guests/nao-existe`, {
      token,
      corpo: { name: 'Xis' },
    });
    verificar(
      'PUT /events/:id/guests/:guestId com convidado inexistente devolve 404',
      convidadoInexistente.status === 404,
    );

    const buscaConvidado = await chamar('GET', `/events/${id}/guests?search=aberto&limit=1`, {
      token,
    });
    verificar(
      'GET /events/:id/guests?search=...&limit=1 filtra e pagina (200)',
      buscaConvidado.status === 200 &&
        buscaConvidado.corpo?.length === 1 &&
        buscaConvidado.corpo[0].name === nomeAberto,
    );
    const limiteInvalido = await chamar('GET', `/events/${id}/guests?limit=0`, { token });
    verificar('GET /events/:id/guests?limit=0 devolve 400', limiteInvalido.status === 400);

    const soRecusados = await chamar('GET', `/events/${id}/guests?status=recusado`, { token });
    verificar(
      'GET /events/:id/guests?status=recusado traz só quem recusou',
      soRecusados.status === 200 &&
        soRecusados.corpo?.length === 1 &&
        soRecusados.corpo[0].name === nomeAberto,
    );
    const statusInvalido = await chamar('GET', `/events/${id}/guests?status=talvez`, { token });
    verificar('GET /events/:id/guests?status=talvez devolve 400', statusInvalido.status === 400);

    const resumo = await chamar('GET', `/events/${id}/summary`, { token });
    verificar(
      'GET /events/:id/summary conta convidados, respostas e acompanhante',
      resumo.status === 200 &&
        resumo.corpo?.invited === 2 &&
        resumo.corpo?.confirmed === 1 &&
        resumo.corpo?.declined === 1 &&
        resumo.corpo?.pending === 0 &&
        resumo.corpo?.companions === 1 &&
        resumo.corpo?.expectedPeople === 2 &&
        resumo.corpo?.responseRate === 100,
    );

    const idRemovido = convidados.corpo?.find((g) => g.name === nomeAberto)?.id;
    const convidadoRemovido = await chamar('DELETE', `/events/${id}/guests/${idRemovido}`, {
      token,
    });
    const removidoDeNovo = await chamar('DELETE', `/events/${id}/guests/${idRemovido}`, { token });
    const semRemovido = await chamar('GET', `/events/${id}/guests`, { token });
    verificar(
      'DELETE /events/:id/guests/:guestId remove só o convidado (204) e repetir devolve 404',
      convidadoRemovido.status === 204 &&
        removidoDeNovo.status === 404 &&
        semRemovido.corpo?.length === 1 &&
        semRemovido.corpo[0].code === codigo,
    );

    const rsvpInvalido = await chamar('POST', `/invites/${novoConvite.corpo?.slug}/rsvp`, {
      corpo: { name: 'Sem resposta' },
    });
    verificar('POST /invites/:slug/rsvp sem status devolve 400', rsvpInvalido.status === 400);

    const jsonQuebrado = await fetch(`${API_URL}/invites/${novoConvite.corpo?.slug}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ "name": ',
    });
    verificar('JSON inválido devolve 400', jsonQuebrado.status === 400);

    const corpoGrande = await chamar('POST', `/invites/${novoConvite.corpo?.slug}/rsvp`, {
      corpo: { name: 'a'.repeat(20000) },
    });
    verificar('corpo grande demais devolve 413', corpoGrande.status === 413);

    const antigo = await chamar('GET', `/invites/${convite.corpo?.slug}`);
    verificar('o slug antigo devolve 404 depois de regenerar', antigo.status === 404);

    const inexistente = await chamar('GET', '/events/id-que-nao-existe', { token });
    verificar('GET /events/:id inexistente devolve 404', inexistente.status === 404);

    if (token2) {
      const alheio = await chamar('GET', `/events/${id}`, { token: token2 });
      const alheioPut = await chamar('PUT', `/events/${id}`, {
        token: token2,
        corpo: { title: 'X' },
      });
      const alheioDelete = await chamar('DELETE', `/events/${id}`, { token: token2 });
      const alheioConvite = await chamar('POST', `/events/${id}/invite`, { token: token2 });
      const alheioGuests = await chamar('GET', `/events/${id}/guests`, { token: token2 });
      const alheioResumo = await chamar('GET', `/events/${id}/summary`, { token: token2 });
      const alheioPresentes = await chamar('GET', `/events/${id}/gifts`, { token: token2 });
      const alheioPix = await chamar('PUT', `/events/${id}/pix`, {
        token: token2,
        corpo: { pixEnabled: false },
      });
      verificar(
        'outro organizador recebe 404 em GET, PUT, DELETE, convite, lista, resumo, presentes e Pix',
        [
          alheio,
          alheioPut,
          alheioDelete,
          alheioConvite,
          alheioGuests,
          alheioResumo,
          alheioPresentes,
          alheioPix,
        ].every((r) => r.status === 404),
      );
    } else {
      console.log('PULADO - teste com outro organizador (defina TOKEN_2 ou TESTE_EMAIL_2/SENHA_2)');
    }

    const presente = await chamar('POST', `/events/${id}/gifts`, {
      token,
      corpo: {
        name: 'Jogo de panelas',
        description: 'Inox',
        emoji: '🍳',
        price: 349.9,
        note: 'Pode ser de outra marca',
      },
    });
    verificar(
      'POST /events/:id/gifts cria o presente com emoji, preço e observação (201)',
      presente.status === 201 &&
        presente.corpo?.name === 'Jogo de panelas' &&
        presente.corpo?.emoji === '🍳' &&
        presente.corpo?.price === 349.9 &&
        presente.corpo?.note === 'Pode ser de outra marca',
    );

    const presenteInvalido = await chamar('POST', `/events/${id}/gifts`, {
      token,
      corpo: { description: 'sem nome' },
    });
    verificar('POST /events/:id/gifts sem name devolve 400', presenteInvalido.status === 400);

    const precoInvalido = await chamar('POST', `/events/${id}/gifts`, {
      token,
      corpo: { name: 'Panela', price: -5 },
    });
    verificar(
      'POST /events/:id/gifts com price negativo devolve 400',
      precoInvalido.status === 400,
    );

    const presenteEditado = await chamar('PUT', `/events/${id}/gifts/${presente.corpo?.id}`, {
      token,
      corpo: { name: 'Jogo de panelas inox', price: 399.9 },
    });
    verificar(
      'PUT /events/:id/gifts/:giftId edita nome e preço e mantém o resto (200)',
      presenteEditado.status === 200 &&
        presenteEditado.corpo?.name === 'Jogo de panelas inox' &&
        presenteEditado.corpo?.price === 399.9 &&
        presenteEditado.corpo?.emoji === '🍳' &&
        presenteEditado.corpo?.description === 'Inox',
    );

    const presentes = await chamar('GET', `/events/${id}/gifts`, { token });
    verificar(
      'GET /events/:id/gifts lista o presente (200)',
      presentes.status === 200 && presentes.corpo?.length === 1,
    );

    const presenteRemovido = await chamar('DELETE', `/events/${id}/gifts/${presente.corpo?.id}`, {
      token,
    });
    const presenteDeNovo = await chamar('DELETE', `/events/${id}/gifts/${presente.corpo?.id}`, {
      token,
    });
    verificar(
      'DELETE /events/:id/gifts/:giftId remove (204) e repetir devolve 404',
      presenteRemovido.status === 204 && presenteDeNovo.status === 404,
    );

    const pixInvalido = await chamar('PUT', `/events/${id}/pix`, {
      token,
      corpo: { pixEnabled: true },
    });
    verificar('PUT /events/:id/pix habilitando sem chave devolve 400', pixInvalido.status === 400);

    const pixSalvo = await chamar('PUT', `/events/${id}/pix`, {
      token,
      corpo: {
        pixKey: 'casal@teste.com',
        pixName: 'Maria Silva',
        pixCity: 'Rio de Janeiro',
        whatsapp: '(21) 98765-4321',
        pixEnabled: true,
      },
    });
    verificar(
      'PUT /events/:id/pix salva a chave, o WhatsApp e habilita o Pix (200)',
      pixSalvo.status === 200 &&
        pixSalvo.corpo?.whatsapp === '21987654321' &&
        pixSalvo.corpo?.pixEnabled === true,
    );

    const presentesPublicos = await chamar('GET', `/invites/${novoConvite.corpo?.slug}/gifts`);
    verificar(
      'GET /invites/:slug/gifts mostra o Pix com copia e cola, sem login (200)',
      presentesPublicos.status === 200 &&
        presentesPublicos.corpo?.pix?.key === 'casal@teste.com' &&
        /^000201.*6304[0-9A-F]{4}$/.test(presentesPublicos.corpo?.pix?.payload ?? ''),
    );

    await chamar('PUT', `/events/${id}/pix`, { token, corpo: { pixEnabled: false } });
    const semPix = await chamar('GET', `/invites/${novoConvite.corpo?.slug}/gifts`);
    verificar(
      'Pix desabilitado some do GET público',
      semPix.status === 200 && semPix.corpo?.pix === null,
    );

    const desativado = await chamar('DELETE', `/events/${id}/invite`, { token });
    const aposDesativar = await chamar('GET', `/invites/${novoConvite.corpo?.slug}`);
    verificar(
      'DELETE /events/:id/invite desativa o convite (204) e o link devolve 404',
      desativado.status === 204 && aposDesativar.status === 404,
    );

    const rsvpAposDesativar = await chamar('POST', `/invites/${novoConvite.corpo?.slug}/rsvp`, {
      corpo: {
        name: 'Depois de desativar',
        phone: '21999998888',
        status: 'confirmado',
      },
    });
    verificar('RSVP com o convite desativado devolve 404', rsvpAposDesativar.status === 404);

    if (tokenAdmin) {
      const comum = await chamar('GET', '/admin/summary', { token });
      const anonimo = await chamar('GET', '/admin/summary');
      verificar(
        'GET /admin/summary devolve 401 sem token e 403 para usuário comum',
        anonimo.status === 401 && comum.status === 403,
      );

      const resumo = await chamar('GET', '/admin/summary', { token: tokenAdmin });
      verificar(
        'GET /admin/summary devolve os totais (200)',
        resumo.status === 200 &&
          ['organizers', 'events', 'activeInvites', 'pixEnabled'].every(
            (campo) => typeof resumo.corpo?.[campo] === 'number',
          ),
      );

      const organizadores = await chamar('GET', '/admin/organizers', { token: tokenAdmin });
      verificar(
        'GET /admin/organizers lista os organizadores (200)',
        organizadores.status === 200 &&
          Array.isArray(organizadores.corpo) &&
          organizadores.corpo.some((item) => item.id === eu.corpo?.id),
      );

      const eventosAdmin = await chamar('GET', '/admin/events', { token: tokenAdmin });
      verificar(
        'GET /admin/events lista os eventos de todos (200)',
        eventosAdmin.status === 200 &&
          Array.isArray(eventosAdmin.corpo) &&
          eventosAdmin.corpo.some((item) => item.id === id),
      );

      const proprio = await chamar('POST', `/admin/organizers/${uidDoToken(tokenAdmin)}/disable`, {
        token: tokenAdmin,
      });
      verificar('o admin não consegue desativar a própria conta (400)', proprio.status === 400);

      const inexistenteAdmin = await chamar('POST', '/admin/organizers/nao-existe-xyz/disable', {
        token: tokenAdmin,
      });
      verificar('desativar organizador inexistente devolve 404', inexistenteAdmin.status === 404);

      const conviteAdmin = await chamar('POST', `/events/${id}/invite`, { token });
      const desativadoPeloAdmin = await chamar('DELETE', `/admin/events/${id}/invite`, {
        token: tokenAdmin,
      });
      const publicoDepois = await chamar('GET', `/invites/${conviteAdmin.corpo?.slug}`);
      verificar(
        'DELETE /admin/events/:id/invite desativa o convite (204) e o link devolve 404',
        desativadoPeloAdmin.status === 204 && publicoDepois.status === 404,
      );

      const extra = await chamar('POST', '/events', {
        token,
        corpo: { title: 'Evento para o admin remover', date: '2026-12-01', location: 'Rio' },
      });
      idExtra = extra.corpo?.id || null;
      const removidoPeloAdmin = await chamar('DELETE', `/admin/events/${idExtra}`, {
        token: tokenAdmin,
      });
      if (removidoPeloAdmin.status === 204) idExtra = null;
      const donoVe = await chamar('GET', `/events/${extra.corpo?.id}`, { token });
      verificar(
        'DELETE /admin/events/:id remove o evento (204) e o dono recebe 404',
        removidoPeloAdmin.status === 204 && donoVe.status === 404,
      );

      const eventoInexistenteAdmin = await chamar('DELETE', '/admin/events/nao-existe-xyz', {
        token: tokenAdmin,
      });
      verificar(
        'remover evento inexistente pelo admin devolve 404',
        eventoInexistenteAdmin.status === 404,
      );

      const logs = await chamar('GET', '/admin/audit-logs', { token: tokenAdmin });
      verificar(
        'GET /admin/audit-logs registra as ações do admin (200)',
        logs.status === 200 &&
          logs.corpo?.some((item) => item.action === 'invite.disable' && item.targetId === id) &&
          logs.corpo?.some(
            (item) => item.action === 'event.delete' && item.targetId === extra.corpo?.id,
          ),
      );
    } else {
      console.log(
        'PULADO - teste das rotas /admin (defina TOKEN_ADMIN ou TESTE_EMAIL_ADMIN/SENHA_ADMIN)',
      );
    }

    const removido = await chamar('DELETE', `/events/${id}`, { token });
    verificar('DELETE /events/:id devolve 204', removido.status === 204);
    if (removido.status === 204) id = null;

    const depois = await chamar('GET', `/events/${criado.corpo?.id}`, { token });
    verificar('evento removido devolve 404', depois.status === 404);

    if (tokenAdmin && token2) {
      uidDesativado = uidDoToken(token2);
      await chamar('POST', '/organizers', { token: token2, corpo: { name: 'Teste Rotas 2' } });
      const eventoDoSegundo = await chamar('POST', '/events', {
        token: token2,
        corpo: { title: 'Evento do organizador desativado', date: '2026-12-01', location: 'Rio' },
      });
      idExtra = eventoDoSegundo.corpo?.id || null;
      const conviteDoSegundo = await chamar('POST', `/events/${idExtra}/invite`, { token: token2 });
      const slugDoSegundo = conviteDoSegundo.corpo?.slug;
      const antes = await chamar('GET', `/invites/${slugDoSegundo}`);

      const desativado = await chamar('POST', `/admin/organizers/${uidDesativado}/disable`, {
        token: tokenAdmin,
      });
      const bloqueado = await chamar('GET', '/events', { token: token2 });
      const conviteFora = await chamar('GET', `/invites/${slugDoSegundo}`);
      const rsvpFora = await chamar('POST', `/invites/${slugDoSegundo}/rsvp`, {
        corpo: {
          name: 'Fora do ar',
          phone: '21999998888',
          status: 'confirmado',
        },
      });
      verificar(
        'organizador desativado perde o login (401) e os convites dele devolvem 404',
        antes.status === 200 &&
          desativado.status === 200 &&
          desativado.corpo?.disabled === true &&
          bloqueado.status === 401 &&
          conviteFora.status === 404 &&
          rsvpFora.status === 404,
      );

      const reativado = await chamar('POST', `/admin/organizers/${uidDesativado}/enable`, {
        token: tokenAdmin,
      });
      uidDesativado = null;
      const conviteVolta = await chamar('GET', `/invites/${slugDoSegundo}`);
      verificar(
        'organizador reativado volta (200) e o convite volta ao ar',
        reativado.status === 200 &&
          reativado.corpo?.disabled === false &&
          conviteVolta.status === 200,
      );

      const removidoDoSegundo = await chamar('DELETE', `/admin/events/${idExtra}`, {
        token: tokenAdmin,
      });
      if (removidoDoSegundo.status === 204) idExtra = null;
    } else if (tokenAdmin) {
      console.log(
        'PULADO - desativar e reativar organizador (precisa também de TOKEN_2 ou TESTE_EMAIL_2/SENHA_2)',
      );
    }
  } finally {
    if (uidDesativado) {
      await chamar('POST', `/admin/organizers/${uidDesativado}/enable`, { token: tokenAdmin });
      console.log('\nOrganizador reativado.');
    }
    if (idExtra) {
      await chamar('DELETE', `/admin/events/${idExtra}`, { token: tokenAdmin });
    }
    if (id) {
      await chamar('DELETE', `/events/${id}`, { token });
      console.log('\nEvento temporário removido.');
    }
  }

  const falhas = resultados.filter((ok) => !ok).length;
  console.log(`\n${resultados.length - falhas} de ${resultados.length} verificações passaram.`);
  if (falhas > 0) process.exit(1);
}

executar().catch((erro) => {
  console.error('Falha no teste das rotas:', erro.message);
  process.exit(1);
});
