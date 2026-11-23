// Pedaços de tela que aparecem em mais de uma aba.
import { porId, periodosDe } from './dominio/index.js';
import { escapar, formatarDiaMes } from './util.js';

// "Medicina · Internato" ou, com o período, "Medicina · Internato · 9º período".
// Aparece no topo da página (com o período escolhido) e em Cadastros > Período e rodízios. O curso vem de dados-exemplo.js.
export const descricaoDoCurso = (dados, periodo = null) => `${dados.curso} · Internato${periodo ? ` · ${periodo.nome}` : ''}`;

// Seletor de período (9º ao 12º), no começo das abas. Cada período mostra quantos erros tem no rodízio em andamento.
// erros: Map de periodoId → número de erros.
export function seletorDePeriodo(periodos, escolhidoId, erros) {
  const opcoes = periodos.map((periodo) => {
    const quantos = erros.get(periodo.id) || 0;
    const contador = quantos
      ? ` <span class="contador">${quantos}<span class="sr"> ${quantos === 1 ? 'erro' : 'erros'}</span></span>`
      : '';
    return { id: periodo.id, texto: `${escapar(periodo.nome)}${contador}` };
  });
  return `<section class="secao barra-periodo">${seletor({ acao: 'escolher-periodo', rotulo: 'Período', marcado: escolhidoId, opcoes })}</section>`;
}

export const nomeDoPreceptor = (dados, preceptorId) =>
  (preceptorId ? porId(dados.preceptores, preceptorId).nome : 'ninguém');

// "grupo A1" ou, sem grupo, "turno livre". Devolve texto comum: no HTML, passe por escapar().
export const grupoOuLivre = (grupoId) => (grupoId ? `grupo ${grupoId}` : 'turno livre');

// Uma troca de escala em palavras, já protegida para o HTML:
// "grupo A1 passou de Fulano para Beltrano" (troca de preceptor) ou "grupo A1 → turno livre" (troca de grupo).
export function descreverTroca(dados, troca) {
  if (troca.tipo === 'preceptor') {
    const de = escapar(nomeDoPreceptor(dados, troca.de));
    const para = escapar(nomeDoPreceptor(dados, troca.para));
    return `grupo ${escapar(troca.grupoId)} passou de ${de} para ${para}`;
  }
  return `${escapar(grupoOuLivre(troca.de))} → ${escapar(grupoOuLivre(troca.para))}`;
}

// As opções de uma lista de módulos (<option>), com o módulo escolhido marcado.
// Quando os módulos são de mais de um período, eles vêm agrupados por período (<optgroup>).
export function opcoesDeModulo(dados, escolhidoId) {
  const opcao = (m) => `<option value="${escapar(m.id)}" ${m.id === escolhidoId ? 'selected' : ''}>${escapar(m.nome)}</option>`;
  const periodos = periodosDe(dados).filter((periodo) => dados.modulos.some((m) => m.periodoId === periodo.id));
  if (periodos.length < 2) return dados.modulos.map(opcao).join('');
  return periodos.map((periodo) => `<optgroup label="${escapar(periodo.nome)}">${dados.modulos
    .filter((m) => m.periodoId === periodo.id).map(opcao).join('')}</optgroup>`).join('');
}

// As linhas da instituição no topo dos documentos (relação de alunos e escala do grupo).
export const nomesDaInstituicao = (curso) => [
  'Universidade CEUMA',
  'Coordenação de Estágio',
  `Coordenação do Curso de ${curso || 'Medicina'}`,
  'Coordenação do Internato',
];
// As mesmas linhas, em HTML. Os arquivos baixados (PDF e Word) usam nomesDaInstituicao.
export const linhasDaInstituicao = (curso) => nomesDaInstituicao(curso).map((linha) => `<p>${escapar(linha)}</p>`).join('');

// Manda o navegador baixar um arquivo montado aqui na página (os bytes de um PDF, por exemplo).
// Ele vai para a pasta de downloads, com o nome dado.
export function baixarArquivo(nome, bytes, tipo) {
  const endereco = URL.createObjectURL(new Blob([bytes], { type: tipo }));
  const link = document.createElement('a');
  link.href = endereco;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 10000); // solta a memória depois que o navegador já pegou o arquivo
}

// Depois do redesenho, devolve o foco ao botão marcado de um seletor. O redesenho troca os botões,
// e quem usa o teclado perderia o lugar na página.
export function focarBotaoMarcado(acao) {
  const botao = document.querySelector(`[data-acao="${acao}"][aria-pressed="true"]`);
  if (botao) botao.focus();
}

// Rola a página até o elemento, com um respiro em cima. No computador o topo da página fica fixo e cobriria o
// elemento, então a altura dele é descontada; no celular o topo rola junto com a página e não entra na conta.
export function rolarAte(elemento) {
  const topo = document.querySelector('.topo');
  const topoFixo = topo && getComputedStyle(topo).position === 'sticky';
  window.scrollTo(0, elemento.getBoundingClientRect().top + window.scrollY - (topoFixo ? topo.offsetHeight : 0) - 12);
}

// Folhas A4 (prévia dos ofícios e documentos da escala) mais largas que a tela aparecem encolhidas para caber, inteiras
// (css/oficios.css, só na tela: o papel, o PDF e o Word não mudam). Aqui se calcula quanto encolher cada grupo de folhas:
// a largura disponível dividida pela largura da folha mais larga (a deitada é mais larga). O js/app.js chama depois de
// cada desenho e quando a largura da página muda. A largura da folha vem do estilo calculado, que não muda com o zoom.
export function ajustarFolhas() {
  document.querySelectorAll('.folhas').forEach((folhas) => {
    const larguras = [...folhas.querySelectorAll('.folha')].map((folha) => parseFloat(getComputedStyle(folha).width) || 0);
    const maior = Math.max(0, ...larguras);
    const escala = maior ? Math.min(1, folhas.clientWidth / maior) : 1;
    folhas.style.setProperty('--escala-da-folha', String(escala));
    folhas.classList.toggle('encolhe', escala < 1);
  });
}

// Botão que troca entre a folha encolhida e o tamanho real. Só aparece quando as folhas estão encolhidas (css/oficios.css).
export const botaoDoTamanhoDaFolha = (tamanhoReal) => `<button type="button" class="btn sec pequeno botao-tamanho-da-folha"
  id="tamanho-da-folha" data-acao="tamanho-da-folha">${tamanhoReal ? 'Encolher para caber na tela' : 'Ver em tamanho real'}</button>`;

// Fileira de botões em que só um fica marcado (rodízio, módulo, turma...).
// Cada opção é { id, texto }. O texto pode ter HTML, então escape antes o que vier dos dados.
export function seletor({ acao, rotulo, opcoes, marcado }) {
  const botoes = opcoes.map((opcao) =>
    `<button type="button" aria-pressed="${opcao.id === marcado}" data-acao="${acao}" data-id="${escapar(opcao.id)}">${opcao.texto}</button>`,
  ).join('');
  return `<div class="segmentos" role="group" aria-label="${escapar(rotulo)}">${botoes}</div>`;
}

// Seletor de rodízio, usado no Painel e nas Escalas.
export function seletorDeRodizio(dados, rodizioId) {
  return seletor({
    acao: 'escolher-rodizio',
    rotulo: 'Rodízio',
    marcado: rodizioId,
    opcoes: dados.rodizios.map((r) => ({
      id: r.id,
      texto: `Rodízio ${r.ordem} <span>${escapar(formatarDiaMes(r.inicio))}–${escapar(formatarDiaMes(r.fim))}</span>`,
    })),
  });
}

// Caixa de mensagem colorida. aviso = { nivel: 'ok' | 'aviso' | 'erro', texto }.
// papel: 'status' para mensagens comuns, 'alert' para erros que o leitor de tela deve anunciar na hora.
// Com { fechar: true }, a caixa ganha um "×" para fechar a mensagem; com { desfazer: true }, também um "Desfazer"
// (depois de uma remoção que pode ser desfeita: ver aplicarComDesfazer, em js/estado.js).
export function caixaDeAviso(aviso, papel, { fechar = false, desfazer = false } = {}) {
  const role = papel ? ` role="${papel}"` : '';
  const texto = escapar(aviso.texto);
  if (!fechar) return `<div class="aviso ${aviso.nivel}"${role}>${texto}</div>`;
  const botaoDesfazer = desfazer ? '<button type="button" class="link desfazer" data-acao="desfazer">Desfazer</button>' : '';
  const botao = '<button type="button" class="fechar fechar-aviso" data-acao="fechar-aviso" aria-label="Fechar mensagem">×</button>';
  return `<div class="aviso ${aviso.nivel} com-fechar"${role}><span>${texto}</span>${botaoDesfazer}${botao}</div>`;
}

// Painel que abre pela direita, por cima da página. Os textos já devem vir escapados.
export function gaveta({ larga = false, sobretitulo, titulo, subtitulo = '', conteudo }) {
  return `
    <div class="fundo" data-acao="fechar"></div>
    <aside class="gaveta${larga ? ' larga' : ''}" role="dialog" aria-modal="true" aria-labelledby="gaveta-titulo">
      <div class="gaveta-cab">
        <div>
          <p class="mudo">${sobretitulo}</p>
          <h2 id="gaveta-titulo">${titulo}</h2>
          ${subtitulo ? `<p class="mudo">${subtitulo}</p>` : ''}
        </div>
        <button type="button" class="fechar" id="fechar-gaveta" data-acao="fechar" aria-label="Fechar">×</button>
      </div>
      ${conteudo}
    </aside>`;
}
