const sessao = sessionStorage.getItem('ceuma-sessao');
if (!sessao) {
  window.location.href = "login.html";
}

// Ponto de partida do protótipo.
//
// Como funciona:
//  1. desenhar() monta o HTML da aba aberta a partir do estado (estado.js).
//  2. Cada botão ou campo diz, num atributo, qual ação dispara:
//       data-acao="..."    ao clicar
//       data-mudar="..."   ao mudar uma lista ou opção
//       data-digitar="..." a cada letra digitada
//       data-form="..."    ao enviar um formulário
//  3. A ação muda o estado e a página é desenhada de novo.
// As ações de cada tela ficam no próprio arquivo da tela, em telas/.
import {
  estado, fecharGavetas, restaurarExemplo, salvarTemaEscolhido, periodoEscolhido, escolherPeriodo, errosDoRodizioAtual,
  desfazerRemocao,
} from './estado.js';
import { periodosDe, temVariosPeriodos } from './dominio/index.js';
import { caixaDeAviso, descricaoDoCurso, seletorDePeriodo, focarBotaoMarcado, ajustarFolhas } from './componentes.js';
import { telaPainel, acoes as acoesDoPainel } from './telas/painel.js';
import { telaEscalas, acoes as acoesDasEscalas } from './telas/escalas.js';
import { telaDocumentosDaEscala, acoes as acoesDosDocumentosDaEscala } from './telas/oficios.js';
import { telaOficiosAdministrativos, acoes as acoesDosOficiosAdministrativos } from './telas/oficios-administrativos.js';
import { gavetaDoTurno, acoes as acoesDoTurno } from './telas/turno.js';
import { telaCadastros, acoes as acoesDosCadastros } from './telas/cadastros.js';
import { gavetaDaFicha, podeFecharFicha, acoes as acoesDaFicha } from './telas/ficha-preceptor.js';
import { telaRelacoes, acoes as acoesDasRelacoes } from './telas/relacoes.js';

const ABAS = [
  { id: 'painel', nome: 'Painel', tela: telaPainel },
  { id: 'escalas', nome: 'Escalas', tela: telaEscalas },
  { id: 'documentos', nome: 'Documentos da escala', tela: telaDocumentosDaEscala },
  { id: 'oficios', nome: 'Ofícios', tela: telaOficiosAdministrativos },
  { id: 'cadastros', nome: 'Cadastros', tela: telaCadastros },
  { id: 'relacoes', nome: 'Relações de alunos', tela: telaRelacoes },
];

// Ações que valem para a página toda.
const acoesGerais = {
  'abrir-aba'(botao) {
    const aba = botao.dataset.id;
    if (!podeFecharFicha()) return;
    fecharGavetas();
    estado.ui.aba = aba;
    estado.ui.aviso = null;
    try {
      history.replaceState(null, '', `#${aba}`);
    } catch (erro) {
      // Sem histórico (página aberta de um jeito que não deixa mudar o endereço): segue sem.
    }
    window.scrollTo(0, 0);
  },
  // O "×" some junto com a mensagem. Sem isto, o foco cairia no começo da página (e o próximo Tab iria para o
  // botão sol/lua); assim, ele vai para o começo do conteúdo, que vem logo depois da mensagem, sem rolar a página.
  'fechar-aviso'() {
    estado.ui.aviso = null;
    return () => {
      const conteudo = document.querySelector('main');
      if (conteudo) conteudo.focus({ preventScroll: true });
    };
  },
  // O "Desfazer" da mensagem (depois de remover um feriado, uma atividade fixa ou uma área): volta aos dados de antes.
  // A mensagem passa a dizer o que voltou; o foco vai para o começo do conteúdo, como no "×".
  desfazer() {
    desfazerRemocao();
    return () => {
      const conteudo = document.querySelector('main');
      if (conteudo) conteudo.focus({ preventScroll: true });
    };
  },
  'escolher-rodizio'(botao) {
    estado.ui.rodizioId = botao.dataset.id;
    estado.ui.turnoAberto = null;
    estado.ui.aviso = null;
  },
  'escolher-periodo'(botao) {
    escolherPeriodo(botao.dataset.id);
    estado.ui.aviso = null;
    return () => focarBotaoMarcado('escolher-periodo');
  },
  // Esc, clique fora da gaveta, "Cancelar" ou "×". Na ficha com mudanças, pergunta antes.
  fechar() {
    if (!podeFecharFicha()) return;
    fecharGavetas();
  },
  // Apaga tudo o que foi salvo neste navegador, então pergunta antes.
  restaurar() {
    const confirmou = window.confirm('Apagar todas as mudanças salvas neste navegador e voltar aos dados de exemplo?');
    if (confirmou) restaurarExemplo();
  },
  // Botão sol/lua: troca entre o modo claro e o escuro e guarda a escolha neste navegador.
  'trocar-tema'() {
    estado.ui.tema = temaNaTela() === 'escuro' ? 'claro' : 'escuro';
    salvarTemaEscolhido(estado.ui.tema);
  },
  // Folhas A4 numa tela mais estreita que elas (Ofícios e Documentos da escala): troca entre encolhidas para caber e o
  // tamanho real. O botão tem id, então o foco volta para ele depois do redesenho.
  'tamanho-da-folha'() {
    estado.ui.folhasEmTamanhoReal = !estado.ui.folhasEmTamanhoReal;
  },
};

const acoes = {
  ...acoesGerais,
  ...acoesDoPainel,
  ...acoesDasEscalas,
  ...acoesDosDocumentosDaEscala,
  ...acoesDosOficiosAdministrativos,
  ...acoesDoTurno,
  ...acoesDosCadastros,
  ...acoesDaFicha,
  ...acoesDasRelacoes,
};

// Desenho da página

function desenhar() {
  const { dados, ui } = estado;
  const foco = lembrarFoco();
  const gavetaJaEstavaAberta = Boolean(document.querySelector('.gaveta'));
  const abaAberta = ABAS.find((aba) => aba.id === ui.aba);

  const erros = errosDoRodizioAtual();
  const variosPeriodos = temVariosPeriodos(dados);

  document.title = `${abaAberta.nome} · Estágios de Medicina`; // título da aba do navegador: "Escalas · Estágios de Medicina"
  document.getElementById('abas').innerHTML = botoesDasAbas(ui, erros.total);
  document.getElementById('contexto').textContent = descricaoDoCurso(dados, variosPeriodos ? periodoEscolhido() : null);
  aplicarTema();
  document.getElementById('conteudo').innerHTML = barraDePeriodo(dados, ui, erros) + abaAberta.tela();
  ajustarFolhas(); // folhas A4 mais largas que a tela: quanto encolher
  mostrarAviso(ui);
  document.getElementById('gaveta').innerHTML = gavetaAberta(ui);

  const temGaveta = Boolean(ui.rascunho || ui.turnoAberto);
  document.body.classList.toggle('travado', temGaveta); // a página de trás não rola com a gaveta aberta
  deixarPaginaInerte(temGaveta);
  devolverFoco(foco);
  if (temGaveta && !gavetaJaEstavaAberta) document.getElementById('fechar-gaveta').focus();
  if (!temGaveta && gavetaAnterior) focarQuemAbriu(gavetaAnterior);
  gavetaAnterior = qualGaveta(ui);
}

// Com a gaveta aberta, ela funciona como uma janela de diálogo: o resto da página fica "inerte"
// (o teclado e o leitor de tela não vão para trás dela). Ao fechar, o foco volta para o que abriu a gaveta.
const PARTES_DA_PAGINA = ['.topo', 'main', '.rodape'];
function deixarPaginaInerte(inerte) {
  PARTES_DA_PAGINA.forEach((seletor) => {
    const parte = document.querySelector(seletor);
    if (parte) parte.inert = inerte;
  });
}

let gavetaAnterior = null; // a gaveta que estava aberta no desenho anterior

function qualGaveta(ui) {
  if (ui.rascunho) return { tipo: 'ficha', preceptorId: ui.rascunho.id || null };
  if (ui.turnoAberto) return { tipo: 'turno', preceptorId: ui.turnoAberto.preceptorId, slot: ui.turnoAberto.slot };
  return null;
}

// Foca a célula do turno ou o botão da ficha que corresponde à gaveta que acabou de fechar.
// Se ele não estiver na tela (por exemplo, com a lista de preceptores filtrada), o foco não é forçado.
function focarQuemAbriu(gaveta) {
  const valor = (texto) => CSS.escape(String(texto));
  let seletor = '[data-acao="novo-preceptor"]';
  if (gaveta.tipo === 'turno') {
    seletor = `[data-acao="abrir-turno"][data-preceptor="${valor(gaveta.preceptorId)}"][data-slot="${valor(gaveta.slot)}"]`;
  } else if (gaveta.preceptorId) {
    seletor = `[data-acao="abrir-ficha"][data-id="${valor(gaveta.preceptorId)}"]`;
  }
  const elemento = document.querySelector(seletor);
  if (elemento) elemento.focus();
}

// Seletor de período no começo da aba, quando os dados têm mais de um período.
// Em Cadastros > Unidades ele não aparece: as unidades valem para todos os períodos.
function barraDePeriodo(dados, ui, erros) {
  if (!temVariosPeriodos(dados)) return '';
  if (ui.aba === 'cadastros' && ui.cadastro === 'unidades') return '';
  return seletorDePeriodo(periodosDe(dados), periodoEscolhido().id, erros.porPeriodo);
}

// Botões das abas. Elas funcionam como um menu de navegação (mudam o endereço: #escalas, #cadastros...):
// a aberta é marcada com aria-current="page", e o leitor de tela diz "página atual".
// A aba Painel mostra quantos erros o rodízio em andamento tem, somando todos os períodos. O leitor de tela lê
// "Painel 2 erros": a palavra fica num texto só para ele (.sr), como no seletor de período.
function botoesDasAbas(ui, erros) {
  return ABAS.map((aba) => {
    const contador = aba.id === 'painel' && erros
      ? `<span class="contador">${erros}<span class="sr"> ${erros === 1 ? 'erro' : 'erros'}</span></span>`
      : '';
    const atual = aba.id === ui.aba ? ' aria-current="page"' : '';
    return `<button type="button"${atual} data-acao="abrir-aba" data-id="${aba.id}">${aba.nome}${contador}</button>`;
  }).join('');
}

// Mensagem da última ação: no computador, no cabeçalho fixo, abaixo das abas; no celular, numa barra fixa no pé
// da tela (css/base.css). Nos dois, fica à vista mesmo com a página rolada.
// As mensagens da gaveta aparecem dentro dela. O espaço #aviso já tem role="status" no index.html e só é
// redesenhado quando a mensagem muda, para o leitor de tela não repetir a mesma mensagem a cada letra digitada.
let avisoNaTela = null;
function mostrarAviso(ui) {
  const html = ui.aviso && !ui.aviso.naGaveta ? caixaDeAviso(ui.aviso, null, { fechar: true, desfazer: Boolean(ui.aviso.desfazer) }) : '';
  if (html === avisoNaTela) return;
  document.getElementById('aviso').innerHTML = html;
  avisoNaTela = html;
  medirMensagem();
}

// A altura da mensagem vai para a variável --altura-da-mensagem. No celular, o CSS usa a variável para dar esse
// espaço no fim da página, embaixo da barra, e para o navegador deixar acima dela o campo que recebe o foco.
// Ela é medida na hora em que a mensagem muda (antes de o foco ir para um campo com erro) e sempre que o tamanho
// dela muda sozinho (a tela que gira, a janela que estreita).
const espacoDaMensagem = document.getElementById('aviso');
function medirMensagem() {
  document.documentElement.style.setProperty('--altura-da-mensagem', `${espacoDaMensagem.offsetHeight}px`);
}
new ResizeObserver(medirMensagem).observe(espacoDaMensagem, { box: 'border-box' });

// Quando a largura da página muda (a janela, a tela que gira), as folhas A4 encolhidas são recalculadas.
// Só a largura importa: a altura muda a cada desenho e não mexe na conta.
const areaDoConteudo = document.getElementById('conteudo');
let larguraDoConteudo = 0;
new ResizeObserver(() => {
  if (areaDoConteudo.clientWidth === larguraDoConteudo) return;
  larguraDoConteudo = areaDoConteudo.clientWidth;
  ajustarFolhas();
}).observe(areaDoConteudo);

// Modo claro ou escuro. Sem escolha no botão sol/lua, a página segue o modo do computador
// (e acompanha se ele mudar com a página aberta).
const computadorNoEscuro = window.matchMedia('(prefers-color-scheme: dark)');
computadorNoEscuro.addEventListener('change', () => {
  if (!estado.ui.tema) desenhar();
});

function temaNaTela() {
  return estado.ui.tema || (computadorNoEscuro.matches ? 'escuro' : 'claro');
}

const ICONE_SOL = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">'
  + '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const ICONE_LUA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

// O botão mostra para onde vai: no modo escuro, o sol (volta para o claro); no claro, a lua.
function aplicarTema() {
  const raiz = document.documentElement;
  if (estado.ui.tema) raiz.dataset.theme = estado.ui.tema === 'escuro' ? 'dark' : 'light';
  else delete raiz.dataset.theme;

  const noEscuro = temaNaTela() === 'escuro';
  const texto = noEscuro ? 'Mudar para o modo claro' : 'Mudar para o modo escuro';
  const botao = document.getElementById('botao-tema');
  botao.innerHTML = noEscuro ? ICONE_SOL : ICONE_LUA;
  botao.setAttribute('aria-label', texto);
  botao.title = texto;
}

function gavetaAberta(ui) {
  if (ui.rascunho) return gavetaDaFicha();
  if (ui.turnoAberto) return gavetaDoTurno();
  return '';
}

// Cada redesenho troca o HTML inteiro, e o campo em que a pessoa estava digitando sumiria.
// Por isso guardamos qual campo tinha o foco (pelo id) e onde estava o cursor, e devolvemos depois.
function lembrarFoco() {
  const campo = document.activeElement;
  if (!campo || !campo.id) return null;
  return { id: campo.id, cursor: typeof campo.selectionStart === 'number' ? campo.selectionStart : null };
}

function devolverFoco(foco) {
  const campo = foco && document.getElementById(foco.id);
  if (!campo) return;
  campo.focus();
  if (foco.cursor !== null) campo.setSelectionRange(foco.cursor, foco.cursor);
}

// A aba aberta fica no endereço da página (#escalas, #cadastros...), para o F5 voltar ao mesmo lugar.
function abaDoEndereco() {
  const id = location.hash.slice(1);
  return ABAS.some((aba) => aba.id === id) ? id : 'painel';
}

// Eventos

// Roda a ação e desenha a página de novo. Se a ação devolver uma função, ela roda depois do desenho
// (por exemplo, para levar o cursor até um campo com erro).
function executar(nomeDaAcao, elemento) {
  const acao = acoes[nomeDaAcao];
  if (!acao) {
    console.warn(`Nenhuma ação chamada "${nomeDaAcao}".`);
    return;
  }
  const depoisDeDesenhar = acao(elemento);
  desenhar();
  if (typeof depoisDeDesenhar === 'function') depoisDeDesenhar();
}

document.addEventListener('click', (evento) => {
  const elemento = evento.target.closest('[data-acao]');
  if (elemento && !elemento.disabled) executar(elemento.dataset.acao, elemento);
});

document.addEventListener('change', (evento) => {
  const nome = evento.target.dataset && evento.target.dataset.mudar;
  if (nome) executar(nome, evento.target);
});

document.addEventListener('input', (evento) => {
  const nome = evento.target.dataset && evento.target.dataset.digitar;
  if (nome) executar(nome, evento.target);
});

document.addEventListener('submit', (evento) => {
  evento.preventDefault();
  executar(evento.target.dataset.form, evento.target);
});

document.addEventListener('keydown', (evento) => {
  const temGaveta = estado.ui.rascunho || estado.ui.turnoAberto;
  if (evento.key === 'Escape' && temGaveta) executar('fechar');
});

estado.ui.aba = abaDoEndereco();
desenhar();
