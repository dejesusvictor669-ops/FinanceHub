console.log("carregou: dashboard.js");

async function calcularTotais() {
    const dados = await carregarDados();

    const totalRendaExtra = (dados.rendasExtras || []).reduce((soma, r) => soma + r.valor, 0);
    const rendaTotal = dados.salario + totalRendaExtra;

    const gastosNormais = dados.gastos
        .filter(g => String(g.categoria || "").toLowerCase() !== "lazer")
        .reduce((soma, g) => soma + (Number(g.valor) || 0), 0);

    const gastosLazer = dados.gastos
        .filter(g => String(g.categoria || "").toLowerCase() === "lazer")
        .reduce((soma, g) => soma + (Number(g.valor) || 0), 0);

    const totalCartoesMensal = dados.cartoes
        .reduce((soma, c) => {
            const parcelas = calcularParcelasCartao(c);
            return soma + (parcelas.parcelasRestantes > 0 ? parcelas.valorParcela : 0);
        }, 0);

    const totalInvestimentos = dados.investimentos
        .filter(i => i.tipo !== "reserva")
        .reduce((soma, i) => soma + i.valor, 0);

    const totalReserva = dados.investimentos
        .filter(i => i.tipo === "reserva")
        .reduce((soma, i) => soma + i.valor, 0);

    const lazerOrcamento = dados.lazerMensal || 0;
    const lazerRestante = lazerOrcamento - gastosLazer;

    const saldo = rendaTotal - gastosNormais - totalCartoesMensal - totalInvestimentos - totalReserva - lazerOrcamento;

    return {
        dados, rendaTotal, totalRendaExtra, saldo,
        gastosNormais, gastosLazer, totalCartoesMensal,
        totalInvestimentos, totalReserva, lazerOrcamento, lazerRestante
    };
}

const CATEGORIAS_ROTULO = {
    moradia: "Moradia", contas: "Contas", mercado: "Mercado",
    lazer: "Lazer", cartao: "Cartão", outros: "Outros"
};
const CATEGORIAS_ICONE = {
    moradia: "fa-house", contas: "fa-file-invoice-dollar", mercado: "fa-basket-shopping",
    lazer: "fa-champagne-glasses", cartao: "fa-credit-card", outros: "fa-ellipsis"
};

async function renderizarDashboard() {
    try {
        const t = await calcularTotais();

        document.getElementById("saldo").textContent = formatarMoeda(t.saldo);
        document.getElementById("saldo").classList.toggle("negativo", t.saldo < 0);
        document.getElementById("investimentos").textContent = formatarMoeda(t.totalInvestimentos);
        document.getElementById("reserva").textContent = formatarMoeda(t.totalReserva);

        // Receitas - Despesas - Aportes = Saldo
        const despesas = t.gastosNormais + t.totalCartoesMensal + t.lazerOrcamento;
        const aportes = t.totalInvestimentos + t.totalReserva;
        document.getElementById("kpiReceitas").textContent = formatarMoeda(t.rendaTotal);
        document.getElementById("kpiDespesas").textContent = formatarMoeda(despesas);
        document.getElementById("kpiAportes").textContent = formatarMoeda(aportes);

        const lazerEl = document.getElementById("lazer");
        lazerEl.textContent = formatarMoeda(t.lazerRestante);
        lazerEl.classList.toggle("negativo", t.lazerRestante < 0);
        const lazerNota = document.getElementById("lazerNota");
        if (lazerNota) {
            lazerNota.textContent = t.lazerOrcamento > 0
                ? "de " + formatarMoeda(t.lazerOrcamento) + " no orçamento"
                : "Defina um orçamento de lazer";
        }

        const metaReserva = t.dados.metaReserva > 0 ? t.dados.metaReserva : 0;
        const porcentagem = metaReserva > 0 ? Math.min((t.totalReserva / metaReserva) * 100, 100) : 0;
        document.getElementById("barraReserva").style.width = porcentagem + "%";
        const notaReserva = document.getElementById("reservaMeta");
        if (notaReserva) {
            notaReserva.textContent = metaReserva > 0
                ? porcentagem.toFixed(0) + "% da meta de " + formatarMoeda(metaReserva)
                : "Defina uma meta de reserva";
        }

        renderizarResumoMes(t);
        renderizarResumoCartoes(t.dados);
        renderizarCategoriasGasto(t.dados);
        if (typeof renderizarGraficoDashboard === "function") renderizarGraficoDashboard(t.dados);
        preencherFormularioConfig(t.dados);
    } catch (err) {
        console.error("Erro ao montar o dashboard:", err);
        if (typeof toastErro === "function") toastErro("Não consegui carregar o painel. Tente atualizar a página.");
    }
}

function renderizarResumoMes(t) {
    const resumo = document.getElementById("resumoMes");
    const linha = (icone, rotulo, valor, classe) =>
        `<li class="item-linha"><span><i class="fa-solid ${icone}"></i> ${rotulo}</span><strong class="${classe}">${valor}</strong></li>`;
    resumo.innerHTML =
        linha("fa-briefcase", "Salário base", formatarMoeda(t.dados.salario), "pos") +
        linha("fa-money-bill-wave", "Rendas extras", "+ " + formatarMoeda(t.totalRendaExtra), "pos") +
        linha("fa-receipt", "Gastos lançados", "− " + formatarMoeda(t.gastosNormais), "neg") +
        linha("fa-credit-card", "Parcelas do cartão (mês)", "− " + formatarMoeda(t.totalCartoesMensal), "neg") +
        linha("fa-champagne-glasses", "Orçamento de lazer", "− " + formatarMoeda(t.lazerOrcamento), "neu") +
        linha("fa-chart-line", "Investimentos registrados", "− " + formatarMoeda(t.totalInvestimentos), "neu") +
        linha("fa-shield-halved", "Reserva registrada", "− " + formatarMoeda(t.totalReserva), "neu");
}

// Cartões agrupados pelo nome do cartão (só dados que já existem)
function renderizarResumoCartoes(dados) {
    const area = document.getElementById("resumoCartoes");
    if (!area) return;

    const mesAtual = hojeISO().slice(0, 7);
    const grupos = {};
    (dados.cartoes || []).forEach((c) => {
        const nome = String(c.nome || "Cartão").trim() || "Cartão";
        const g = grupos[nome] || (grupos[nome] = { nome, fatura: 0, ativas: 0, comprometido: 0, pagas: 0 });
        const p = calcularParcelasCartao(c);
        if (p.parcelasRestantes > 0) {
            g.fatura += p.valorParcela;
            g.ativas += 1;
            if ((c.pagos || []).includes(mesAtual)) g.pagas += 1;
            g.comprometido += p.valorParcela * p.parcelasRestantes;
        }
    });

    const lista = Object.values(grupos);
    if (lista.length === 0) {
        area.innerHTML = `
            <div class="vazio">
                <i class="fa-solid fa-credit-card" aria-hidden="true"></i>
                <p>Nenhuma compra no cartão ainda.</p>
                <button type="button" class="link-acao" data-ir="cartoes" data-foco="cartaoDescricao">Registrar compra <i class="fa-solid fa-arrow-right"></i></button>
            </div>`;
        return;
    }

    area.innerHTML = lista.map((g) => {
        const paga = g.ativas > 0 && g.pagas === g.ativas;
        const sinal = g.ativas === 0 ? "" : paga
            ? `<button type="button" class="btn-fatura paga" data-cartao="${encodeURIComponent(g.nome)}" title="Desfazer" aria-label="Fatura paga, toque para desfazer"><i class="fa-solid fa-circle-check"></i> Paga</button>`
            : `<button type="button" class="btn-fatura" data-cartao="${encodeURIComponent(g.nome)}"><i class="fa-regular fa-circle-check"></i> Marcar como paga</button>`;
        return `
        <article class="cartao-resumo${paga ? " fatura-paga" : ""}">
            <div class="cartao-topo">
                <span class="cartao-nome"><i class="fa-solid fa-credit-card" aria-hidden="true"></i> ${sanitizar(g.nome)}</span>
                <span class="chip">${g.ativas} ${g.ativas === 1 ? "compra ativa" : "compras ativas"}</span>
            </div>
            <dl>
                <div><dt>Fatura do mês</dt><dd>${formatarMoeda(g.fatura)}</dd></div>
                <div><dt>Ainda a pagar</dt><dd>${formatarMoeda(g.comprometido)}</dd></div>
            </dl>
            ${sinal}
        </article>`;
    }).join("");
}

// Marca/desmarca a fatura do mês. Só registra o pagamento: o saldo não muda.
async function alternarFaturaPaga(nomeCartao) {
    const dados = await carregarDados();
    const mesAtual = hojeISO().slice(0, 7);
    const ativas = dados.cartoes.filter((c) =>
        (String(c.nome || "Cartão").trim() || "Cartão") === nomeCartao && calcularParcelasCartao(c).parcelasRestantes > 0);
    if (ativas.length === 0) return;

    const todasPagas = ativas.every((c) => (c.pagos || []).includes(mesAtual));
    ativas.forEach((c) => {
        const lista = new Set(c.pagos || []);
        if (todasPagas) lista.delete(mesAtual); else lista.add(mesAtual);
        c.pagos = [...lista];
    });

    const ok = await salvarDados(dados);
    if (!ok) { toastErro("Não consegui salvar. Tente de novo."); return; }
    renderizarResumoCartoes(await carregarDados());
    toastSucesso(todasPagas ? "Pagamento desfeito." : "Fatura marcada como paga!");
}

document.addEventListener("click", (e) => {
    const b = e.target.closest?.(".btn-fatura");
    if (b) alternarFaturaPaga(decodeURIComponent(b.dataset.cartao));
});

// Uma linha por categoria: valor, % do total e barra de progresso
function renderizarCategoriasGasto(dados) {
    const area = document.getElementById("categoriasGasto");
    if (!area) return;

    const totais = {};
    (dados.gastos || []).forEach((g) => {
        const k = String(g.categoria || "outros").toLowerCase();
        totais[k] = (totais[k] || 0) + (Number(g.valor) || 0);
    });
    const entradas = Object.entries(totais).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const total = entradas.reduce((s, [, v]) => s + v, 0);

    if (entradas.length === 0) {
        area.innerHTML = `
            <div class="vazio">
                <i class="fa-solid fa-chart-pie" aria-hidden="true"></i>
                <p>Quando você lançar gastos, eles aparecem aqui por categoria.</p>
                <button type="button" class="link-acao" data-ir="gastos" data-foco="gastoDescricao">Lançar gasto <i class="fa-solid fa-arrow-right"></i></button>
            </div>`;
        return;
    }

    area.innerHTML = entradas.map(([k, v]) => {
        const pct = total > 0 ? (v / total) * 100 : 0;
        const rotulo = CATEGORIAS_ROTULO[k] || sanitizar(k.charAt(0).toUpperCase() + k.slice(1));
        const icone = CATEGORIAS_ICONE[k] || "fa-tag";
        return `
        <div class="categoria">
            <div class="categoria-topo">
                <span class="categoria-nome"><i class="fa-solid ${icone}" aria-hidden="true"></i> ${rotulo}</span>
                <span class="categoria-valor">${formatarMoeda(v)} <small>${pct.toFixed(0)}%</small></span>
            </div>
            <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct.toFixed(0)}" aria-label="${rotulo}: ${pct.toFixed(0)}% do total">
                <span style="width:${pct.toFixed(1)}%"></span>
            </div>
        </div>`;
    }).join("");
}

function preencherFormularioConfig(dados) {
    document.getElementById("configSalario").value = dados.salario > 0 ? dados.salario : "";
    document.getElementById("configLazer").value = dados.lazerMensal > 0 ? dados.lazerMensal : "";
    document.getElementById("configMetaReserva").value = dados.metaReserva > 0 ? dados.metaReserva : "";
}

function iniciarListenerConfig() {
    const formConfig = document.getElementById("formConfig");
    if (!formConfig) return;

    formConfig.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const salario = parseFloat(document.getElementById("configSalario").value);
        const lazerMensal = parseFloat(document.getElementById("configLazer").value);
        const metaReserva = parseFloat(document.getElementById("configMetaReserva").value) || 0;

        const dados = await carregarDados();

        if (!isNaN(salario) && salario >= 0) dados.salario = salario;
        if (!isNaN(lazerMensal) && lazerMensal >= 0) dados.lazerMensal = lazerMensal;
        if (!isNaN(metaReserva) && metaReserva >= 0) dados.metaReserva = metaReserva;

        await salvarDados(dados);
        await renderizarDashboard();
        toastSucesso("Configurações salvas!");
    });
}

iniciarListenerConfig();
// ======================================
// CARDS NAVEGÁVEIS, AÇÕES RÁPIDAS E DESTAQUE
// ======================================

const DESTINOS_MENU = {
    saldo: {
        titulo: "Saldo disponível",
        sub: "Para onde você quer ir?",
        itens: [
            { pagina: "entradas", icone: "fa-arrow-right-to-bracket", titulo: "Entradas", desc: "Salário e rendas extras", foco: "configSalario" },
            { pagina: "gastos", icone: "fa-money-bill-wave", titulo: "Gastos", desc: "Lançar e acompanhar gastos", foco: "gastoDescricao" },
            { pagina: "cartoes", icone: "fa-credit-card", titulo: "Cartões", desc: "Parcelas e compras no cartão" },
            { pagina: "investimentos", icone: "fa-chart-line", titulo: "Investimentos", desc: "Aportes e reserva de emergência" },
            { pagina: "graficos", icone: "fa-chart-pie", titulo: "Relatórios", desc: "Histórico e gráficos do mês" }
        ]
    },
    lazer: {
        titulo: "Lazer restante",
        sub: "O que você quer fazer?",
        itens: [
            { pagina: "gastos", icone: "fa-champagne-glasses", titulo: "Lançar gasto de lazer", desc: "Registrar um novo gasto", foco: "gastoDescricao" },
            { pagina: "entradas", icone: "fa-sliders", titulo: "Ajustar orçamento de lazer", desc: "Definir quanto pode gastar", foco: "configLazer" },
            { pagina: "graficos", icone: "fa-chart-pie", titulo: "Ver relatórios", desc: "Gastos por categoria" }
        ]
    }
};

let _destinoFocoAnterior = null;

function irParaPagina(pagina, focoId) {
    mostrarPagina(pagina);
    window.scrollTo({ top: 0, behavior: "smooth" });
    // No celular não foca o campo (evita abrir o teclado sem querer)
    if (focoId && window.matchMedia("(hover: hover)").matches) {
        setTimeout(() => document.getElementById(focoId)?.focus({ preventScroll: true }), 420);
    }
}

function fecharMenuDestinos() {
    const overlay = document.getElementById("menuDestinos");
    if (!overlay) return;
    overlay.classList.add("saindo");
    setTimeout(() => overlay.remove(), 180);
    _destinoFocoAnterior?.focus?.();
}

function abrirMenuDestinos(chave) {
    const cfg = DESTINOS_MENU[chave];
    if (!cfg || document.getElementById("menuDestinos")) return;
    _destinoFocoAnterior = document.activeElement;

    const overlay = document.createElement("div");
    overlay.id = "menuDestinos";
    overlay.className = "destinos-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", cfg.titulo);
    overlay.innerHTML = `
        <div class="destinos-sheet">
            <div class="destinos-topo">
                <div>
                    <h3>${cfg.titulo}</h3>
                    <p>${cfg.sub}</p>
                </div>
                <button type="button" class="destinos-fechar" aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="destinos-lista">
                ${cfg.itens.map((it, i) => `
                    <button type="button" class="destino" data-i="${i}">
                        <span class="destino-ico"><i class="fa-solid ${it.icone}"></i></span>
                        <span class="destino-txt"><strong>${it.titulo}</strong><small>${it.desc}</small></span>
                        <i class="fa-solid fa-chevron-right destino-seta"></i>
                    </button>`).join("")}
            </div>
        </div>`;

    overlay.addEventListener("click", (e) => {
        if (e.target === overlay || e.target.closest(".destinos-fechar")) { fecharMenuDestinos(); return; }
        const botao = e.target.closest(".destino");
        if (!botao) return;
        const item = cfg.itens[Number(botao.dataset.i)];
        overlay.remove();
        irParaPagina(item.pagina, item.foco);
    });
    document.body.appendChild(overlay);
    overlay.querySelector(".destino")?.focus();
}

function iniciarCardsInterativos() {
    // Cards clicáveis da Visão Geral
    document.querySelectorAll(".card-link").forEach((card) => {
        const acionar = () => {
            const destino = card.dataset.destino || "";
            if (destino.startsWith("menu:")) abrirMenuDestinos(destino.slice(5));
            else irParaPagina(destino);
        };
        card.addEventListener("click", acionar);
        card.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); acionar(); }
        });
    });

    // Ações rápidas
    document.querySelectorAll(".acao-rapida").forEach((b) => {
        b.addEventListener("click", () => {
            b.closest("details")?.removeAttribute("open");
            irParaPagina(b.dataset.ir, b.dataset.foco);
        });
    });
    // links de ação (inclusive os criados dinamicamente, como "Registrar compra")
    document.addEventListener("click", (e) => {
        const l = e.target.closest?.(".link-acao[data-ir]");
        if (l) irParaPagina(l.dataset.ir, l.dataset.foco);
        // fecha o menu "Mais" ao clicar fora
        const aberto = document.querySelector(".acoes-mais[open]");
        if (aberto && !aberto.contains(e.target)) aberto.removeAttribute("open");
    });

    // Esc fecha o seletor
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") fecharMenuDestinos();
    });

    // Destaque que acompanha o mouse dentro do card
    document.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const card = e.target.closest?.(".card");
        if (!card) return;
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", (e.clientX - r.left) + "px");
        card.style.setProperty("--my", (e.clientY - r.top) + "px");
    }, { passive: true });
}

iniciarCardsInterativos();
