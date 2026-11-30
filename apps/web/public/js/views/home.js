import { api } from "../api.js";
import { formatNumber, html, render as paint } from "../dom.js";
import { icon } from "../icons.js";

const TRACK_ICONS = { fundamentos: "terminal", "estrutura-de-dados": "list", algoritmos: "route", entrevistas: "trophy" };

const FEATURES = [
  ["play", "Execução sem pontuação", "Rode nos exemplos e numa entrada sua. Não conta tentativa nem pontua."],
  ["terminal", "Primeiro caso que falhou", "Oculto ou não, com a entrada, a saída esperada e a sua. Erros de compilação vêm com a linha."],
  ["clock", "Casos de complexidade", "Entradas com centenas de milhares de valores: a solução ingênua estoura o tempo, como numa entrevista."],
  ["check", "Regras verificadas no código", "Recursão de verdade, sem ordenação pronta, com malloc, e casos que pegam respostas decoradas."],
  ["book", "Dicas e solução comentada", "As dicas são livres. A solução abre quando você resolve, ou depois de 3 tentativas, sem pontos."],
  ["user", "Turmas para professores", "Código de acesso, progresso por estudante, exportação em CSV e validação de soluções de referência."]
];

const plural = (count, one, many) => `${formatNumber(count)} ${count === 1 ? one : many}`;

export async function render({ root, session }) {
  const [catalog, trackData, ranking] = await Promise.all([
    api.challenges().catch(() => ({ challenges: [] })),
    api.tracks().catch(() => ({ tracks: [] })),
    api.ranking().catch(() => ({ ranking: [] }))
  ]);
  const user = session.user;
  const tracks = trackData.tracks;
  const challengeCount = catalog.challenges.length;
  const lessonCount = tracks.reduce((sum, track) => sum + track.modules.reduce((total, module) => total + module.lessons.length, 0), 0);
  const moduleCount = tracks.reduce((sum, track) => sum + track.modules.length, 0);

  const hasRanking = ranking.ranking.length > 0;
  const alt = "Tela de um desafio no Code Lab: o editor com uma função somar e, abaixo, o resultado Resposta errada, com o retorno da função (7) e o esperado (6) no caso que falhou.";

  paint(
    root,
    html`
      <div class="lp">
        <section class="lp-grid lp-hero" aria-labelledby="lp-titulo">
          <div class="lp-copy">
            <h1 class="lp-title" id="lp-titulo">
              <span class="lp-line"><span>Treine programação</span></span>
              <span class="lp-line"><span>com um juiz online</span></span>
            </h1>
            <p class="lp-lead">
              O Code Lab tem <strong>${plural(challengeCount, "desafio", "desafios")} em ${plural(tracks.length, "trilha", "trilhas")}</strong>, em JavaScript, Python e C. Quando a resposta erra, você vê o caso que falhou: a entrada, a saída esperada e a sua.
            </p>
            <div class="lp-actions">
              ${user
                ? html`<a class="btn btn-primary" href="#/dashboard">Continuar de onde parei</a>
                    <a class="btn" href="#/trilhas">Ver as trilhas</a>`
                : html`<a class="btn btn-primary" href="#/cadastro">Criar conta grátis</a>
                    <a class="btn" href="#/trilhas">Ver as trilhas</a>`}
            </div>
          </div>
          <figure class="lp-product">
            <img class="lp-shot-light" src="/img/juiz-claro.png" width="1130" height="1224" alt="${alt}" />
            <img class="lp-shot-dark" src="/img/juiz-escuro.png" width="1130" height="1224" alt="${alt}" />
          </figure>
        </section>

        <section class="lp-section" aria-labelledby="trilhas-titulo">
          <div class="lp-head">
            <h2 class="lp-h2" id="trilhas-titulo">Quatro trilhas, do primeiro programa à entrevista</h2>
            <p class="lp-sub">${plural(moduleCount, "módulo", "módulos")} e ${plural(lessonCount, "lição curta", "lições curtas")}. Cada módulo tem uma lição, desafios em dificuldade crescente e um desafio final.</p>
          </div>
          <ul class="lp-tracks">
            ${tracks.map(
              (track) => html`
                <li>
                  <a class="lp-track" href="#/trilhas/${track.slug}">
                    <span class="lp-icon" aria-hidden="true">${icon(TRACK_ICONS[track.slug] ?? "book", 20)}</span>
                    <h3>${track.title}</h3>
                    <span class="meta">${plural(track.modules.length, "módulo", "módulos")} · ${plural(track.modules.reduce((sum, module) => sum + module.challenges.length, 0), "desafio", "desafios")}</span>
                    <span class="mods">${track.modules.slice(0, 4).map((module) => module.title).join(" · ")}${track.modules.length > 4 ? " …" : ""}</span>
                  </a>
                </li>
              `
            )}
          </ul>
        </section>

        <section class="lp-section" aria-labelledby="como-titulo">
          <div class="lp-head">
            <h2 class="lp-h2" id="como-titulo">O que o juiz faz a cada envio</h2>
          </div>
          <ul class="lp-features">
            ${FEATURES.map(
              ([name, title, text]) => html`
                <li class="lp-feature">
                  <span class="lp-icon" aria-hidden="true">${icon(name, 20)}</span>
                  <h3>${title}</h3>
                  <p>${text}</p>
                </li>
              `
            )}
          </ul>
        </section>

        <div class="lp-bottom ${hasRanking ? "" : "is-single"}">
          ${hasRanking
            ? html`<section class="lp-board" aria-labelledby="ranking-titulo">
                <div class="lp-board-head">
                  <h2 id="ranking-titulo">Quem está na frente</h2>
                  <a class="btn btn-sm" href="#/ranking">Ranking completo</a>
                </div>
                <ol>
                  ${ranking.ranking.slice(0, 5).map(
                    (entry, index) => html`<li><span class="rank">${index + 1}</span><a href="#/u/${entry.userId}">${entry.name}</a><span class="pts">${formatNumber(entry.totalPoints)} pts</span></li>`
                  )}
                </ol>
              </section>`
            : ""}
          <section class="lp-cta" aria-labelledby="final-titulo">
            <h2 id="final-titulo">Resolva o primeiro desafio em 10 minutos</h2>
            <div class="actions">
              <a class="btn" href="${user ? "#/dashboard" : "#/cadastro"}">${user ? "Ir para o próximo passo" : "Criar conta grátis"}</a>
              <a class="btn btn-ghost" href="#/desafios">Ver os desafios</a>
            </div>
          </section>
        </div>
      </div>
    `
  );
}
