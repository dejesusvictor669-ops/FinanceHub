console.log("carregou: graficos.js");

let graficoMensalInstance = null;
let graficoCategoriaInstance = null;

async function renderizarGraficos() {
    const dados = await carregarDados();
    renderizarGraficoMensal(dados);
    renderizarGraficoCategoria(dados);
}

function renderizarGraficoMensal(dados) {
    const ctx = document.getElementById("graficoMensal");
    if (!ctx) return;

    const gastosPorMes = {};

    dados.gastos.forEach((g) => {
        const mes = g.data ? g.data.substring(0, 7) : "sem data";
        gastosPorMes[mes] = (gastosPorMes[mes] || 0) + g.valor;
    });

    dados.cartoes.forEach((c) => {
        const mes = c.data ? c.data.substring(0, 7) : "sem data";
        const parcelas = calcularParcelasCartao(c);
        if (parcelas.parcelasPagas > 0 && parcelas.parcelasRestantes > 0) {
            gastosPorMes[mes] = (gastosPorMes[mes] || 0) + parcelas.valorParcela;
        }
    });

    const mesesOrdenados = Object.keys(gastosPorMes).sort();
    const nomes = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

    const labels = mesesOrdenados.map((m) => {
        if (m === "sem data") return "Sem data";
        const [ano, mes] = m.split("-");
        return `${nomes[parseInt(mes) - 1]}/${ano.substring(2)}`;
    });

    const valores = mesesOrdenados.map((m) => gastosPorMes[m]);

    if (graficoMensalInstance) graficoMensalInstance.destroy();

    graficoMensalInstance = new Chart(ctx.getContext("2d"), {
        type: "bar",
        data: {
            labels: labels.length > 0 ? labels : ["Nenhum dado"],
            datasets: [{
                label: "Gastos + Parcelas (R$)",
                data: valores.length > 0 ? valores : [0],
                backgroundColor: "rgba(37, 99, 235, 0.7)",
                borderColor: "#2563EB",
                borderWidth: 2,
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { labels: { color: coresGrafico().texto } },
                tooltip: { callbacks: { label: (c) => " " + formatarMoeda(c.raw) } }
            },
            scales: {
                x: { ticks: { color: coresGrafico().suave }, grid: { color: coresGrafico().grade } },
                y: {
                    ticks: { color: coresGrafico().suave, callback: (v) => formatarMoeda(v) },
                    grid: { color: coresGrafico().grade }
                }
            }
        }
    });
}

function renderizarGraficoCategoria(dados) {
    const ctx = document.getElementById("graficoCategoria");
    if (!ctx) return;

    const gastosPorCategoria = {};
    dados.gastos.forEach((g) => {
        gastosPorCategoria[g.categoria] = (gastosPorCategoria[g.categoria] || 0) + g.valor;
    });

    const emojis = {
        moradia: "Moradia",
        contas: "Contas",
        mercado: "Mercado",
        lazer: "Lazer",
        cartao: "Cartão",
        outros: "Outros"
    };

    const labels = Object.keys(gastosPorCategoria).map((k) => emojis[k] || k);
    const valores = Object.values(gastosPorCategoria);
    const cores = ["#2563EB","#22C55E","#F59E0B","#EF4444","#06B6D4","#F97316"];

    if (graficoCategoriaInstance) graficoCategoriaInstance.destroy();

    graficoCategoriaInstance = new Chart(ctx.getContext("2d"), {
        type: "doughnut",
        data: {
            labels: labels.length > 0 ? labels : ["Nenhum dado"],
            datasets: [{
                data: valores.length > 0 ? valores : [1],
                backgroundColor: cores,
                borderColor: coresGrafico().fundo,
                borderWidth: 3
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: "bottom", labels: { color: coresGrafico().texto, padding: 15 } },
                tooltip: {
                    callbacks: {
                        label: (ctx) => {
                            const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                            const pct = ((ctx.raw / total) * 100).toFixed(1);
                            return ` R$ ${ctx.raw.toFixed(2)} (${pct}%)`;
                        }
                    }
                }
            }
        }
    });
}

// ======================================
// GRÁFICO DA VISÃO GERAL — últimos 6 meses
// ======================================

let graficoDashboardInstance = null;

function gastosPorMesDados(dados) {
    const porMes = {};
    (dados.gastos || []).forEach((g) => {
        if (!g.data) return;
        const mes = g.data.substring(0, 7);
        porMes[mes] = (porMes[mes] || 0) + (Number(g.valor) || 0);
    });
    (dados.cartoes || []).forEach((c) => {
        if (!c.data) return;
        const mes = c.data.substring(0, 7);
        const p = calcularParcelasCartao(c);
        if (p.parcelasPagas > 0 && p.parcelasRestantes > 0) {
            porMes[mes] = (porMes[mes] || 0) + p.valorParcela;
        }
    });
    return porMes;
}

function renderizarGraficoDashboard(dados) {
    const canvas = document.getElementById("graficoDashboard");
    const caixa = canvas?.parentElement;
    const chip = document.getElementById("periodoGrafico");
    if (!canvas || !caixa || typeof Chart === "undefined") return;

    const nomes = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
    const porMes = gastosPorMesDados(dados);

    // últimos 6 meses, incluindo o atual (meses sem gasto aparecem zerados)
    const hoje = new Date();
    const meses = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
        meses.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
    }
    const valores = meses.map((m) => porMes[m] || 0);
    const labels = meses.map((m) => {
        const [a, mm] = m.split("-");
        return nomes[parseInt(mm, 10) - 1] + "/" + a.substring(2);
    });

    if (chip) chip.textContent = labels[0] + " – " + labels[labels.length - 1];

    caixa.querySelector(".vazio")?.remove();
    const temDados = valores.some((v) => v > 0);
    if (!temDados) {
        if (graficoDashboardInstance) { graficoDashboardInstance.destroy(); graficoDashboardInstance = null; }
        canvas.style.display = "none";
        caixa.insertAdjacentHTML("beforeend", `
            <div class="vazio">
                <i class="fa-solid fa-chart-column" aria-hidden="true"></i>
                <p>Ainda não há gastos nos últimos 6 meses.</p>
            </div>`);
        return;
    }
    canvas.style.display = "";

    const cores = coresGrafico();
    const estilo = getComputedStyle(document.documentElement);
    const primaria = estilo.getPropertyValue("--primary").trim() || "#2F7BFF";
    const ultimo = valores.length - 1;

    if (graficoDashboardInstance) graficoDashboardInstance.destroy();
    graficoDashboardInstance = new Chart(canvas.getContext("2d"), {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Gastos + parcelas (R$)",
                data: valores,
                // mês atual em destaque, os demais mais discretos
                backgroundColor: valores.map((_, i) => i === ultimo ? primaria : primaria + "66"),
                borderRadius: 8,
                borderSkipped: false,
                maxBarThickness: 44
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 500 },
            plugins: {
                legend: { display: true, labels: { color: cores.texto, boxWidth: 12, boxHeight: 12, usePointStyle: true, pointStyle: "rectRounded" } },
                tooltip: {
                    callbacks: {
                        title: (it) => it[0].label,
                        label: (c) => " " + formatarMoeda(c.raw)
                    }
                }
            },
            scales: {
                x: { ticks: { color: cores.suave, maxRotation: 0, autoSkip: true }, grid: { display: false } },
                y: {
                    beginAtZero: true,
                    ticks: { color: cores.suave, maxTicksLimit: 5, callback: (v) => formatarMoeda(v) },
                    grid: { color: cores.grade }
                }
            }
        }
    });
}
