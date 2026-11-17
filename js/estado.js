// O estado do protótipo tem duas partes:
//  - dados: tudo o que seria o banco de dados (preceptores, turmas, escalas...). Fica salvo no navegador.
//  - ui: o que está na tela agora (aba aberta, filtros, gaveta aberta, mensagem). Não é salvo.
import { criarExemploInicial } from './dados-exemplo.js';
import {
  atualizarAssinaturas, problemasNosDados, atualizarRodizioAtual, periodosDe, dadosDoPeriodo, pendencias,
} from './dominio/index.js';
import { hoje } from './util.js';

const CHAVE_NO_NAVEGADOR = 'ceuma-prototipo-estagios-v2';
const CHAVE_DO_TEMA = 'ceuma-tema'; // a mesma do script no <head> do index.html

// Modo de cor escolhido no botão sol/lua: 'claro', 'escuro' ou null (segue o computador).
function lerTemaEscolhido() {
  try {
    const tema = localStorage.getItem(CHAVE_DO_TEMA);
    return tema === 'claro' || tema === 'escuro' ? tema : null;
  } catch (erro) {
    return null;
  }
}

export function salvarTemaEscolhido(tema) {
  try {
    localStorage.setItem(CHAVE_DO_TEMA, tema);
  } catch (erro) {
    // Sem armazenamento: a escolha vale só até fechar a página.
  }
}

const AVISO_DADOS_COM_PROBLEMA = {
  nivel: 'aviso',
  texto: 'Os dados salvos neste navegador estavam com problema e não puderam ser abertos. '
    + 'A página está mostrando os dados de exemplo; a próxima alteração vai gravar por cima dos dados antigos.',
};

// Lê os dados salvos no navegador. Devolve { dados, aviso }: o aviso só aparece se os dados salvos estavam estragados.
function carregarDados() {
  let salvo = null;
  try {
    salvo = localStorage.getItem(CHAVE_NO_NAVEGADOR);
  } catch (erro) {
    // Navegador sem armazenamento: começa do exemplo.
  }
  if (!salvo) return { dados: criarExemploInicial(), aviso: null };

  let lidos = null;
  try {
    lidos = JSON.parse(salvo);
  } catch (erro) {
    // Não é um JSON: conta como dados estragados.
  }
  if (problemasNosDados(lidos).length) return { dados: criarExemploInicial(), aviso: AVISO_DADOS_COM_PROBLEMA };

  // Dados salvos antes de as relações guardarem só um resumo: converte e grava na hora,
  // para as cópias antigas de nomes e CPFs saírem do navegador.
  let convertido;
  try {
    convertido = atualizarAssinaturas(lidos);
  } catch (erro) {
    return { dados: criarExemploInicial(), aviso: AVISO_DADOS_COM_PROBLEMA };
  }
  if (convertido.alteradas) {
    try {
      localStorage.setItem(CHAVE_NO_NAVEGADOR, JSON.stringify(convertido.dados));
    } catch (erro) {
      // Não deu para gravar agora: os dados convertidos ficam na memória e são gravados na próxima alteração.
    }
  }
  return { dados: convertido.dados, aviso: null };
}

const carregado = carregarDados();
// O rodízio em andamento vem da data de hoje, e não do que estava salvo (que pode ser de outro mês).
const dadosIniciais = atualizarRodizioAtual(carregado.dados, hoje()).dados;

export const estado = {
  dados: dadosIniciais,
  ui: {
    aba: 'painel', // painel, escalas, cadastros ou relacoes
    tema: lerTemaEscolhido(), // modo escolhido no botão sol/lua: 'claro', 'escuro' ou null (segue o computador)
    periodoId: periodosDe(dadosIniciais)[0].id, // período mostrado nas telas (9º ao 12º); troque com escolherPeriodo()

    // Painel e Escalas
    rodizioId: dadosIniciais.rodizioAtual,
    moduloId: dadosIniciais.modulos[0].id,
    turnoAberto: null, // turno clicado na escala, com a gaveta aberta: { preceptorId, slot }

    // Ofícios: o que exportar ('grupo', 'modulo' ou 'periodo'), o módulo e o grupo (sem escolha, os primeiros)
    oficio: { alcance: 'modulo', moduloId: null, grupoId: null },

    // Cadastros
    cadastro: 'preceptores', // sub-aba: preceptores, turmas, unidades ou periodo
    filtroModulo: '', // filtro da lista de preceptores ('' = todos)
    busca: '', // busca da lista de preceptores
    rascunho: null, // ficha de preceptor aberta na gaveta (uma cópia, que só vale ao salvar)
    erros: {}, // erros da ficha, por campo
    turmaId: dadosIniciais.turmas[0].id,
    novoAluno: null, // o que foi digitado em "Cadastrar aluno" quando deu erro, para o formulário não voltar vazio
    novoFeriado: null, // o mesmo para o formulário de feriado, na tela do Período
    novaAtividade: null, // o mesmo para o formulário de atividade fixa, na tela do Período
    novaArea: null, // o mesmo para o formulário de área de módulo, na tela do Período

    // Relações de alunos
    moduloDasRelacoes: dadosIniciais.modulos[0].id,
    preceptorDaRelacao: null,

    // Mensagem depois de uma ação: { nivel: 'ok' | 'aviso' | 'erro', texto, naGaveta }
    // Ao abrir, mostra o aviso de dados estragados, se for o caso.
    aviso: carregado.aviso,
  },
};

export function salvarDados() {
  try {
    localStorage.setItem(CHAVE_NO_NAVEGADOR, JSON.stringify(estado.dados));
  } catch (erro) {
    // Sem armazenamento: as mudanças valem só até fechar a página.
  }
}

// Recebe o resultado de uma regra do domínio ({ ok, dados, ... }).
// Se deu certo, guarda os dados novos e mostra a mensagem de sucesso (com os alertas, se houver).
// Se não deu, mostra o motivo.
export function aplicar(resultado, mensagemDeSucesso) {
  const { ui } = estado;
  if (!resultado.ok) {
    ui.aviso = { nivel: 'erro', texto: resultado.motivo || 'Não foi possível fazer a alteração.' };
    return;
  }
  // Trava: a vista de um período (dadosNaTela) só serve para ler. Gravar uma vista apagaria os outros períodos.
  if (resultado.dados && resultado.dados.vistaDoPeriodo) {
    console.error('aplicar() recebeu a vista de um período: a regra deve receber estado.dados.');
    ui.aviso = { nivel: 'erro', texto: 'Não foi possível gravar a alteração (erro do sistema). Nada foi mudado.' };
    return;
  }

  estado.dados = resultado.dados;
  salvarDados();
  const alertas = [resultado.alerta, ...(resultado.avisos || []).map((a) => a.texto)].filter(Boolean);
  ui.aviso = mensagemDeSucesso
    ? { nivel: alertas.length ? 'aviso' : 'ok', texto: [mensagemDeSucesso, ...alertas].join(' ') }
    : null;
}

// Fecha a gaveta que estiver aberta (turno da escala ou ficha de preceptor).
export function fecharGavetas() {
  const { ui } = estado;
  ui.turnoAberto = null;
  ui.rascunho = null;
  ui.erros = {};
  if (ui.aviso && ui.aviso.naGaveta) ui.aviso = null;
}

// Joga fora as mudanças salvas no navegador e volta para o exemplo.
export function restaurarExemplo() {
  estado.dados = atualizarRodizioAtual(criarExemploInicial(), hoje()).dados;
  salvarDados();
  fecharGavetas();
  estado.ui.rodizioId = estado.dados.rodizioAtual;
  escolherPeriodo(periodosDe(estado.dados)[0].id);
  estado.ui.aviso = { nivel: 'ok', texto: 'Dados de exemplo restaurados.' };
}

// Períodos (9º ao 12º) ---------------------------------------------------------------------------------------
// As telas mostram um período de cada vez: a "vista" do período escolhido (dadosNaTela), que serve só para ler.
// As ações que mudam os dados continuam usando estado.dados, os dados inteiros.

// O período escolhido (ou o primeiro, se a escolha não existe nos dados).
export function periodoEscolhido() {
  const periodos = periodosDe(estado.dados);
  return periodos.find((periodo) => periodo.id === estado.ui.periodoId) || periodos[0];
}

// Troca o período da tela. O módulo, a turma e o preceptor escolhidos passam a ser os primeiros do período,
// para nenhuma tela (nem ação, como "Cadastrar aluno") ficar com a escolha de outro período.
export function escolherPeriodo(periodoId) {
  const { ui } = estado;
  ui.periodoId = periodoId;
  const vista = dadosDoPeriodo(estado.dados, periodoEscolhido().id);
  ui.moduloId = vista.modulos[0].id;
  ui.moduloDasRelacoes = vista.modulos[0].id;
  ui.turmaId = vista.turmas[0].id;
  ui.filtroModulo = '';
  ui.preceptorDaRelacao = null;
  ui.oficio = { ...ui.oficio, moduloId: null, grupoId: null };
  ui.turnoAberto = null;
  ui.novoAluno = null;
  ui.novaArea = null; // o módulo digitado no formulário de área é de um período: não vale no outro
}

// Calcular com os 4 períodos é demorado, então a vista e as pendências ficam guardadas enquanto os dados não
// mudam. Toda mudança passa por aplicar(), que troca estado.dados por um objeto novo: aí tudo é calculado de novo.
const vistasGuardadas = new WeakMap(); // dados → { periodoId → vista }
const pendenciasGuardadas = new WeakMap(); // vista → { rodizioId → pendências }

function guardado(guardados, chave, nome, calcular) {
  if (!guardados.has(chave)) guardados.set(chave, new Map());
  const porNome = guardados.get(chave);
  if (!porNome.has(nome)) porNome.set(nome, calcular());
  return porNome.get(nome);
}

const vistaDoPeriodo = (periodoId) =>
  guardado(vistasGuardadas, estado.dados, periodoId, () => dadosDoPeriodo(estado.dados, periodoId));

// Os dados do período escolhido, para as telas mostrarem. Só para ler.
export const dadosNaTela = () => vistaDoPeriodo(periodoEscolhido().id);

// Pendências do rodízio num período. A lista é guardada: copie antes de ordenar.
export function pendenciasDoPeriodo(periodoId, rodizioId) {
  const vista = vistaDoPeriodo(periodoId);
  return guardado(pendenciasGuardadas, vista, rodizioId, () => pendencias(vista, rodizioId));
}

// Erros do rodízio em andamento: quantos em cada período, e o total. No total, um erro que vale para todos os
// períodos (como as semanas de um rodízio que não batem com as datas) conta uma vez só.
export function errosDoRodizioAtual() {
  const porPeriodo = new Map();
  const textos = new Set();
  periodosDe(estado.dados).forEach((periodo) => {
    const erros = pendenciasDoPeriodo(periodo.id, estado.dados.rodizioAtual).filter((p) => p.nivel === 'erro');
    porPeriodo.set(periodo.id, erros.length);
    erros.forEach((erro) => textos.add(erro.texto));
  });
  return { porPeriodo, total: textos.size };
}
