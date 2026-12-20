console.log("carregou: storage.js");

let _usuarioAtual = null;
let _dadosCache = null;

function chavePerfis() {
    return _usuarioAtual ? `financehub_perfis_${_usuarioAtual.id}` : "financehub_perfis";
}

function obterUsuario() {
    return _usuarioAtual;
}

function obterNomeUsuario() {
    return _usuarioAtual ? (_usuarioAtual.user_metadata?.nome || _usuarioAtual.email) : "";
}

// ======================================
// VALIDAÇÃO E SANITIZAÇÃO
// (sanitizarTexto e sanitizarId definidos em utils.js)
// ======================================

function validarDados(dados) {
    if (typeof dados.salario !== "number" || dados.salario < 0 || dados.salario > 9999999) dados.salario = 0;
    if (typeof dados.lazerMensal !== "number" || dados.lazerMensal < 0) dados.lazerMensal = 0;
    if (typeof dados.metaReserva !== "number" || dados.metaReserva < 0) dados.metaReserva = 0;

    if (!Array.isArray(dados.gastos)) dados.gastos = [];
    dados.gastos = dados.gastos.slice(0, 500).map(g => ({
        id: sanitizarId(g.id, 50),
        descricao: sanitizarTexto(g.descricao),
        valor: Math.abs(Number(g.valor) || 0),
        categoria: sanitizarTexto(g.categoria, 50).toLowerCase(),
        data: validarData(g.data),
        recorrente: Boolean(g.recorrente),
        pago: Boolean(g.pago)
    }));

    if (!Array.isArray(dados.perfis) || dados.perfis.length === 0) {
        dados.perfis = [{ id: "principal", nome: "Principal" }];
    }
    dados.perfis = dados.perfis.slice(0, 20).map(perfil => ({
        id: sanitizarId(perfil.id, 50),
        nome: sanitizarTexto(perfil.nome, 50) || "Perfil"
    }));
    if (!dados.perfis.some(perfil => perfil.id === dados.perfilAtivo)) {
        dados.perfilAtivo = dados.perfis[0].id;
    }

    if (!Array.isArray(dados.cartoes)) dados.cartoes = [];
    dados.cartoes = dados.cartoes.slice(0, 100).map(c => ({
        id: sanitizarId(c.id, 50),
        descricao: sanitizarTexto(c.descricao),
        nome: sanitizarTexto(c.nome, 50),
        valor: Math.abs(Number(c.valor) || 0),
        parcelas: Math.min(Math.max(Number(c.parcelas) || 1, 1), 360),
        data: validarData(c.data),
        // meses (AAAA-MM) cuja parcela já foi marcada como paga
        pagos: Array.isArray(c.pagos) ? c.pagos.filter(p => /^\d{4}-\d{2}$/.test(String(p))).slice(0, 360) : []
    }));

    if (!Array.isArray(dados.investimentos)) dados.investimentos = [];
    dados.investimentos = dados.investimentos.slice(0, 200).map(i => ({
        id: sanitizarId(i.id, 50),
        descricao: sanitizarTexto(i.descricao),
        banco: sanitizarTexto(i.banco, 100),
        valor: Math.abs(Number(i.valor) || 0),
        tipo: sanitizarTexto(i.tipo, 50),
        data: validarData(i.data)
    }));

    if (!Array.isArray(dados.rendasExtras)) dados.rendasExtras = [];
    dados.rendasExtras = dados.rendasExtras.slice(0, 200).map(r => ({
        id: sanitizarId(r.id, 50),
        descricao: sanitizarTexto(r.descricao),
        valor: Math.abs(Number(r.valor) || 0),
        data: validarData(r.data)
    }));

    if (!Array.isArray(dados.metas)) dados.metas = [];
    dados.metas = dados.metas.slice(0, 50).map(m => ({
        id: sanitizarId(m.id, 50),
        nome: sanitizarTexto(m.nome, 100),
        valorAlvo: Math.abs(Number(m.valorAlvo) || 0),
        valorAtual: Math.abs(Number(m.valorAtual) || 0)
    }));

    if (!Array.isArray(dados.relatorios)) dados.relatorios = [];
    dados.relatorios = dados.relatorios.slice(0, 120).map(relatorio => ({
        ano: Number.isInteger(Number(relatorio.ano)) ? Number(relatorio.ano) : new Date().getFullYear(),
        mes: Math.min(Math.max(Number(relatorio.mes) || 0, 0), 11),
        fechadoEm: sanitizarTexto(relatorio.fechadoEm, 30),
        salario: Math.abs(Number(relatorio.salario) || 0),
        rendaExtra: Math.abs(Number(relatorio.rendaExtra) || 0),
        receita: Math.abs(Number(relatorio.receita) || 0),
        gastosNormais: Math.abs(Number(relatorio.gastosNormais) || 0),
        gastosLazer: Math.abs(Number(relatorio.gastosLazer) || 0),
        cartoes: Math.abs(Number(relatorio.cartoes) || 0),
        investimentos: Math.abs(Number(relatorio.investimentos) || 0),
        reserva: Math.abs(Number(relatorio.reserva) || 0),
        lazerOrcamento: Math.abs(Number(relatorio.lazerOrcamento) || 0),
        saldo: Number(relatorio.saldo) || 0,
        qtdGastos: Math.max(Number(relatorio.qtdGastos) || 0, 0),
        qtdCartoes: Math.max(Number(relatorio.qtdCartoes) || 0, 0),
        qtdInvestimentos: Math.max(Number(relatorio.qtdInvestimentos) || 0, 0),
        qtdRendas: Math.max(Number(relatorio.qtdRendas) || 0, 0),
        qtdMetas: Math.max(Number(relatorio.qtdMetas) || 0, 0)
    }));

    if (!Array.isArray(dados.listasCompras)) dados.listasCompras = [];
    dados.listasCompras = dados.listasCompras.slice(0, 100).map(l => ({
            id: sanitizarId(l.id, 50),
        nome: sanitizarTexto(l.nome, 100),
        status: l.status === "finalizada" ? "finalizada" : "aberta",
        valorGasto: Math.abs(Number(l.valorGasto) || 0),
        data: validarData(l.data),
        itens: (Array.isArray(l.itens) ? l.itens : []).slice(0, 200).map(i => ({
            id: sanitizarId(i.id, 50),
            nome: sanitizarTexto(i.nome, 100),
            checked: !!i.checked
        }))
    }));

    return dados;
}

// ======================================
// DADOS PADRÃO
// ======================================

function dadosPadrao() {
    return {
        salario: 0,
        metaReserva: 0,
        lazerMensal: 0,
        gastos: [],
        cartoes: [],
        investimentos: [],
        rendasExtras: [],
        metas: [],
        relatorios: [],
        listasCompras: [],
        perfis: [{ id: "principal", nome: "Principal" }],
        perfilAtivo: "principal"
    };
}

// ======================================
// CARREGAR DADOS DO SUPABASE
// ======================================

async function carregarDados() {
    if (_dadosCache) return _dadosCache;
    if (!_usuarioAtual) {
        _dadosCache = dadosPadrao();
        return _dadosCache;
    }

    const { data, error } = await obterSupabase()
        .from("dados_financeiros")
        .select("*")
        .eq("user_id", _usuarioAtual.id)
        .single();

    if (error || !data) {
        _dadosCache = dadosPadrao();
        return _dadosCache;
    }

    _dadosCache = {
        salario: data.salario || 0,
        metaReserva: data.meta_reserva || 0,
        lazerMensal: data.lazer_mensal || 0,
        gastos: data.gastos || [],
        cartoes: data.cartoes || [],
        investimentos: (data.investimentos || []).map(i => ({
            ...i,
            tipo: i.tipo || "renda-fixa"
        })),
        rendasExtras: data.rendas_extras || [],
        metas: data.metas || [],
        relatorios: data.relatorios || [],
        listasCompras: data.listas_compras || [],
        perfis: data.perfis || [{ id: "principal", nome: "Principal" }],
        perfilAtivo: data.perfil_ativo || "principal"
    };

    const perfisLocais = localStorage.getItem(chavePerfis());
    if (perfisLocais) {
        try {
            const perfilData = JSON.parse(perfisLocais);
            _dadosCache.perfis = perfilData.perfis;
            _dadosCache.perfilAtivo = perfilData.perfilAtivo;
        } catch (error) {
            localStorage.removeItem(chavePerfis());
        }
    }

    _dadosCache = validarDados(_dadosCache);
    return _dadosCache;
}

// ======================================
// SALVAR DADOS NO SUPABASE
// ======================================

async function salvarDados(dados) {
    if (!_usuarioAtual) return false;
    dados = validarDados(dados);
    _dadosCache = null;
    const dadosParaSalvar = { ...dados };
    localStorage.setItem(chavePerfis(), JSON.stringify({
        perfis: dadosParaSalvar.perfis,
        perfilAtivo: dadosParaSalvar.perfilAtivo
    }));

    const { error } = await obterSupabase()
        .from("dados_financeiros")
        .upsert({
            user_id: _usuarioAtual.id,
            salario: dadosParaSalvar.salario,
            lazer_mensal: dadosParaSalvar.lazerMensal,
            meta_reserva: dadosParaSalvar.metaReserva,
            gastos: dadosParaSalvar.gastos,
            cartoes: dadosParaSalvar.cartoes,
            investimentos: dadosParaSalvar.investimentos,
            rendas_extras: dadosParaSalvar.rendasExtras,
            metas: dadosParaSalvar.metas,
            relatorios: dadosParaSalvar.relatorios,
            listas_compras: dadosParaSalvar.listasCompras,
            updated_at: new Date().toISOString()
        }, { onConflict: "user_id" });

    if (error) {
        console.error("Erro ao salvar:", error.message);
        return false;
    } else {
        _dadosCache = dadosParaSalvar;
        return true;
    }
}

// ======================================
// AUTH
// ======================================

// ----- Limite de tentativas de login (freia força bruta pelo app) -----
const LOGIN_CHAVE_LIMITE = "renda_login_limite";
const LOGIN_MAX_FALHAS = 5;                          // falhas até bloquear
const LOGIN_BLOQUEIOS_SEG = [60, 300, 900, 1800, 3600]; // 1 min, 5, 15, 30, 1 h (escalona)

function lerLimiteLogin() {
    try { return JSON.parse(localStorage.getItem(LOGIN_CHAVE_LIMITE) || "{}") || {}; } catch (e) { return {}; }
}
function gravarLimiteLogin(mapa) {
    try { localStorage.setItem(LOGIN_CHAVE_LIMITE, JSON.stringify(mapa)); } catch (e) { /* ignora */ }
}
function textoTempoLogin(seg) {
    return seg >= 60 ? Math.ceil(seg / 60) + " min" : seg + " s";
}
// segundos restantes de bloqueio para este email OU para o aparelho todo
function segundosBloqueadoLogin(email) {
    const mapa = lerLimiteLogin();
    const agora = Date.now();
    const restos = [email.toLowerCase(), "*"].map((k) => Math.ceil(((mapa[k]?.ate || 0) - agora) / 1000));
    return Math.max(0, ...restos);
}
function registrarFalhaLogin(email) {
    const mapa = lerLimiteLogin();
    // por email: LOGIN_MAX_FALHAS; por aparelho (qualquer email): o dobro
    [[email.toLowerCase(), LOGIN_MAX_FALHAS], ["*", LOGIN_MAX_FALHAS * 2]].forEach(([k, max]) => {
        const r = mapa[k] || { n: 0, nivel: 0, ate: 0 };
        if (r.ate && r.ate < Date.now()) r.ate = 0;
        r.n += 1;
        if (r.n >= max) {
            r.ate = Date.now() + LOGIN_BLOQUEIOS_SEG[Math.min(r.nivel, LOGIN_BLOQUEIOS_SEG.length - 1)] * 1000;
            r.nivel += 1;
            r.n = 0;
        }
        mapa[k] = r;
    });
    gravarLimiteLogin(mapa);
}
function limparFalhasLogin(email) {
    const mapa = lerLimiteLogin();
    delete mapa[email.toLowerCase()];
    delete mapa["*"];
    gravarLimiteLogin(mapa);
}

async function loginUsuario(email, senha) {
    const espera = segundosBloqueadoLogin(email);
    if (espera > 0) {
        throw new Error("Muitas tentativas incorretas. Por segurança, aguarde " + textoTempoLogin(espera) + " para tentar de novo.");
    }
    const { data, error } = await obterSupabase().auth.signInWithPassword({ email, password: senha });
    if (error) {
        if (/invalid login credentials/i.test(error.message)) {
            registrarFalhaLogin(email);
            const novaEspera = segundosBloqueadoLogin(email);
            if (novaEspera > 0) {
                throw new Error("Muitas tentativas incorretas. Por segurança, aguarde " + textoTempoLogin(novaEspera) + " para tentar de novo.");
            }
        }
        throw new Error(error.message);
    }
    limparFalhasLogin(email);
    _usuarioAtual = data.user;
    _dadosCache = null;
    return data.user;
}

async function cadastrarUsuario(nome, email, senha) {
    const { data, error } = await obterSupabase().auth.signUp({
        email,
        password: senha,
        // registra o aceite dos Termos/Política (prova do consentimento, LGPD)
        options: { data: { nome, aceite_termos_em: new Date().toISOString(), versao_termos: "2026-11-21" } }
    });
    if (error) throw new Error(error.message);
    _usuarioAtual = data.user;
    await obterSupabase().from("dados_financeiros").insert({
        user_id: data.user.id,
        nome,
        ...dadosPadrao()
    });
    _dadosCache = null;
    return data.user;
}

async function sairUsuario() {
    await obterSupabase().auth.signOut();
    _usuarioAtual = null;
    _dadosCache = null;
}

async function verificarSessao() {
    const { data } = await obterSupabase().auth.getSession();
    if (data.session) {
        _usuarioAtual = data.session.user;
        return true;
    }
    return false;
}