// Aba "Painel": o que precisa de atenção no rodízio, o resumo das escalas e as últimas alterações,
// do período escolhido (9º ao 12º).
import { estado, fecharGavetas, dadosNaTela, periodoEscolhido, pendenciasDoPeriodo } from '../estado.js';
import { porId, resumoEscalas, rotuloSlot, emAndamento } from '../dominio/index.js';
import { seletorDeRodizio, nomeDoPreceptor, descreverTroca } from '../componentes.js';
import { escapar, plural, somar, formatarData, formatarDataHora, primeiraMaiuscula, hoje } from '../util.js';
import { abrirFicha } from './ficha-preceptor.js';

export function telaPainel() {
  const { ui } = estado;
  const dados = dadosNaTela();
  const rodizio = porId(dados.rodizios, ui.rodizioId);
  const escalas = resumoEscalas(dados, rodizio.id);
  const estaEmAndamento = emAndamento(rodizio, hoje()); // só entre o início e o fim do rodízio
  const totalGrupos = somar(escalas, (escala) => escala.grupos);
  const totalAlunos = somar(escalas, (escala) => escala.alunos);

  return `
    <section class="secao">
      <div class="cab-secao">
        <div>
          <h2>Rodízio ${rodizio.ordem}${estaEmAndamento ? ' <span class="selo">em andamento</span>' : ''}</h2>
          <p class="mudo">
            ${escapar(formatarData(rodizio.inicio))} a ${escapar(formatarData(rodizio.fim))} · ${rodizio.semanas} semanas ·
            ${escalas.length} escalas · ${totalGrupos} grupos · ${totalAlunos} alunos
          </p>
        </div>
        ${seletorDeRodizio(dados, rodizio.id)}
      </div>
    </section>
    ${secaoPendencias(rodizio)}
    ${secaoEscalas(escalas, rodizio)}
    ${secaoUltimasAlteracoes(dados)}`;
}

// Os assuntos da lista "Precisa de atenção" (o assunto de cada pendência vem de js/dominio/pendencias.js), nesta
// ordem; os assuntos que têm erro sobem para o começo. Pendência de assunto desconhecido vai para "Outros".
const ASSUNTOS = [
  ['periodo', 'Período e rodízios'],
  ['escalas', 'Escalas'],
  ['turmas', 'Turmas e alunos'],
  ['carga', 'Carga horária e feriados'],
  ['preceptores', 'Cadastro dos preceptores'],
  ['relacoes', 'Relações de alunos'],
];

// Erros e avisos do rodízio no período, agrupados por assunto, com os erros primeiro em cada assunto.
// (A lista vem guardada: copia antes de ordenar.)
function secaoPendencias(rodizio) {
  const ORDEM = { erro: 0, aviso: 1 };
  const lista = [...pendenciasDoPeriodo(periodoEscolhido().id, rodizio.id)].sort((a, b) => ORDEM[a.nivel] - ORDEM[b.nivel]);
  const conhecidos = new Set(ASSUNTOS.map(([id]) => id));
  const grupos = [...ASSUNTOS, ['outros', 'Outros']]
    .map(([id, titulo]) => ({ titulo, itens: lista.filter((p) => (conhecidos.has(p.assunto) ? p.assunto : 'outros') === id) }))
    .filter((grupo) => grupo.itens.length);
  const temErro = (grupo) => grupo.itens.some((p) => p.nivel === 'erro');
  grupos.sort((a, b) => Number(temErro(b)) - Number(temErro(a))); // a ordem fixa continua entre os que empatam

  const assunto = ({ titulo, itens }) => `
    <div class="pendencias-assunto">
      <h4>${titulo} <span class="mudo">(${itens.length})</span></h4>
      <ul>${itens.map((pendencia) => `
        <li>
          <span class="nivel nivel-${pendencia.nivel}">${pendencia.nivel === 'erro' ? 'Erro' : 'Aviso'}</span>
          <span class="txt">${escapar(pendencia.texto)}</span>
          ${botaoIr('Abrir', pendencia.alvo, `Abrir: ${pendencia.texto}`)}
        </li>`).join('')}
      </ul>
    </div>`;

  return `
    <section class="secao">
      <h3>Precisa de atenção</h3>
      ${grupos.length ? `<div class="pendencias">${grupos.map(assunto).join('')}</div>` : '<p class="mudo">Nada pendente neste rodízio.</p>'}
    </section>`;
}

function secaoEscalas(escalas, rodizio) {
  const linhas = escalas.map((escala) => {
    const alvo = { aba: 'escalas', rodizioId: rodizio.id, moduloId: escala.modulo.id };
    const carga = escala.abaixo
      ? `<span class="txt-aviso">${plural(escala.abaixo, 'grupo', 'grupos')} abaixo da carga</span>`
      : '<span class="mudo">Em dia</span>';
    return `
      <tr>
        <td>${escala.numero}</td>
        <td>${botaoIr(escapar(escala.modulo.nome), alvo)}</td>
        <td>${escala.turma ? escapar(escala.turma.nome) : '—'}</td>
        <td class="num">${escala.grupos}</td>
        <td class="num">${escala.alunos}</td>
        <td class="num">${escala.turnosOcupados} de ${escala.turnosOferecidos}</td>
        <td>${carga}</td>
      </tr>`;
  }).join('');

  return `
    <section class="secao">
      <h3>Escalas do rodízio</h3>
      <div class="tabela"><table class="escalas-do-rodizio">
        <thead>
          <tr>
            <th>Nº</th><th>Módulo</th><th>Turma</th><th class="num">Grupos</th><th class="num">Alunos</th>
            <th class="num">Turnos ocupados</th><th>Carga horária</th>
          </tr>
        </thead>
        <tbody>${linhas}</tbody>
      </table></div>
    </section>`;
}

// As 5 alterações mais recentes, da mais nova para a mais antiga.
function secaoUltimasAlteracoes(dados) {
  const itens = dados.trocas.slice(-5).reverse().map((troca) => {
    const rodizio = porId(dados.rodizios, troca.rodizioId);
    return `
      <li>
        <span class="mudo">${escapar(formatarDataHora(troca.quando))} · Rodízio ${rodizio.ordem}, ${rotuloSlot(troca.slot)}</span>
        <span>${textoDaTroca(dados, troca)}</span>
      </li>`;
  }).join('');

  return `
    <section class="secao">
      <h3>Últimas alterações nas escalas</h3>
      ${itens ? `<ul class="historico">${itens}</ul>` : '<p class="mudo">Nenhuma alteração registrada.</p>'}
    </section>`;
}

// No painel, a frase começa com maiúscula e, na troca de grupo, leva o nome do preceptor na frente.
function textoDaTroca(dados, troca) {
  const descricao = descreverTroca(dados, troca);
  if (troca.tipo === 'preceptor') return primeiraMaiuscula(descricao);
  return `${escapar(nomeDoPreceptor(dados, troca.preceptorId))}: ${descricao}`;
}

// Botão que leva para outra parte do sistema. O alvo diz para onde: aba, rodízio, módulo, turno, ficha...
// nomeCompleto é o que o leitor de tela fala quando o texto do botão se repete (vários "Abrir" no painel).
const botaoIr = (texto, alvo, nomeCompleto) => {
  const rotulo = nomeCompleto ? ` aria-label="${escapar(nomeCompleto)}"` : '';
  return `<button type="button" class="link" data-acao="ir" data-alvo="${escapar(JSON.stringify(alvo))}"${rotulo}>${texto}</button>`;
};

export const acoes = {
  // Leva para o lugar indicado no botão (por exemplo, abre o turno com conflito na escala).
  ir(botao) {
    const { dados, ui } = estado;
    const alvo = JSON.parse(botao.dataset.alvo);
    fecharGavetas();
    ui.aba = alvo.aba;
    ui.aviso = null;
    if (alvo.rodizioId) ui.rodizioId = alvo.rodizioId;
    if (alvo.moduloId) ui.moduloId = alvo.moduloId;
    if (alvo.sub) ui.cadastro = alvo.sub;
    if (alvo.turmaId) ui.turmaId = alvo.turmaId;
    if (alvo.aba === 'relacoes' && alvo.preceptorId) {
      ui.preceptorDaRelacao = alvo.preceptorId;
      ui.moduloDasRelacoes = porId(dados.preceptores, alvo.preceptorId).moduloId;
    }
    if (alvo.slot) ui.turnoAberto = { preceptorId: alvo.preceptorId, slot: alvo.slot };
    if (alvo.ficha) abrirFicha(alvo.ficha);
    window.scrollTo(0, 0);
  },
};
