// Exportação dos ofícios administrativos, nos modelos institucionais:
//   autorização de estágio (arquivo 2): A4 em pé;
//   solicitação à Secretaria Municipal (arquivo 4, lido com a leitura mascarada): A4 deitado, com a tabela dos alunos;
//   solicitação à Escola de Saúde Pública (arquivo 3, lido com a leitura mascarada): A4 em pé, várias folhas (a carta,
//   o kit estágio, a ficha do docente com os dados do estágio e a relação de alunos por grupo, com CPF).
// O mesmo conteúdo alimenta a prévia da tela, o PDF e o Word; este arquivo não altera dados nem acessa o DOM.
import { A4, A4_PAISAGEM, larguraDoTexto, mm, montarPdf } from './pdf.js';
import { montarDocx, paragrafoDocx, tabelaDocx } from './docx.js';

const MODELO_SOLICITACAO_MUNICIPAL = 'solicitacao-municipal';
const MODELO_SOLICITACAO_ESCOLA = 'solicitacao-escola';

const MARGEM_HORIZONTAL = mm(19.05); // 1,9 cm, como no modelo
const MARGEM_VERTICAL = mm(25.4); // 2,54 cm, como no modelo
const LARGURA = A4.largura - 2 * MARGEM_HORIZONTAL;
const TAMANHO = 11;
const ENTRELINHA = TAMANHO * 1.5;
const RECUO = mm(12.5);
const LOGO = mm(28.1);

const texto = (valor) => String(valor ?? '').trim();
const maiusculas = (valor) => texto(valor).toLocaleUpperCase('pt-BR');
const negrito = (valor) => ({ texto: texto(valor), negrito: true });
const normal = (valor) => ({ texto: String(valor ?? ''), negrito: false });

const dataCurta = (data) => {
  const [ano, mes, dia] = texto(data).split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : texto(data);
};

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dataLonga = (data) => {
  const [ano, mes, dia] = texto(data).split('-').map(Number);
  return ano && mes && dia ? `${dia} de ${MESES[mes - 1]} de ${ano}` : texto(data);
};

export const nomeDoOficioAdministrativo = (oficio) => `OFÍCIO ${texto(oficio.numero).replaceAll('/', '-')}`;

// O parágrafo principal preserva os destaques em negrito do modelo do Word.
export function trechosDoCorpoDoOficio(oficio) {
  return [
    normal('Solicitamos a V.S.ª '), negrito(oficio.modalidade), normal(', para o Curso de '),
    negrito(oficio.curso), normal(', '), negrito(oficio.periodo), normal(' PERÍODO, desenvolvido (a) no (a) '),
    negrito(oficio.unidade), normal(', '), negrito(oficio.setor), normal(', sob orientação do (a) preceptor (a) '),
    negrito(oficio.preceptor), normal(', CRM '), negrito(oficio.crm), normal(', que será realizado no período de '),
    negrito(dataCurta(oficio.inicio)), normal(' a '), negrito(dataCurta(oficio.fim)), normal(', total de '),
    negrito(oficio.totalAlunos), normal(' alunos, no(s) turno(s) '), negrito(oficio.turno), normal('.'),
  ];
}

function pedacosDosTrechos(trechos) {
  return trechos.flatMap((trecho) => String(trecho.texto).split(/(\s+)/)
    .filter(Boolean).map((parte) => ({ ...trecho, texto: parte })));
}

const ESPACO = (tamanho) => ({ texto: ' ', negrito: false, espaco: true, largura: larguraDoTexto(' ', tamanho) });
const somar = (itens) => itens.reduce((total, item) => total + item.largura, 0);

// Quebra trechos com estilos diferentes em linhas, mantendo cada palavra no negrito correto.
// Pedaços sem espaço entre si ficam juntos na mesma linha (a vírgula logo depois de um valor em negrito, por exemplo).
// Devolve as linhas; cada uma é uma lista de pedaços { texto, negrito, largura } e de espaços ({ espaco: true }).
function quebrarTrechos(trechos, largura, tamanho, recuo = 0) {
  const palavras = [];
  let depoisDeEspaco = true;
  pedacosDosTrechos(trechos).forEach((pedaco) => {
    if (!pedaco.texto.trim()) {
      depoisDeEspaco = true;
      return;
    }
    const item = { ...pedaco, largura: larguraDoTexto(pedaco.texto, tamanho, Boolean(pedaco.negrito)) };
    if (depoisDeEspaco || !palavras.length) palavras.push([item]);
    else palavras.at(-1).push(item);
    depoisDeEspaco = false;
  });

  const linhas = [];
  let linha = [];
  palavras.forEach((palavra) => {
    const limite = largura - (linhas.length ? 0 : recuo);
    if (linha.length && somar(linha) + ESPACO(tamanho).largura + somar(palavra) > limite) {
      linhas.push(linha);
      linha = [];
    }
    if (linha.length) linha.push(ESPACO(tamanho));
    linha.push(...palavra);
  });
  if (linha.length) linhas.push(linha);
  return linhas;
}

// Escreve no PDF um parágrafo (pedaços com e sem negrito) na faixa que começa em x e tem a largura dada,
// a partir de y (o alto da primeira linha). Devolve o y logo abaixo da última linha.
// alinhamento: 'esquerda', 'meio', 'direita' ou 'justificado' (como no Word: a sobra da linha é dividida entre os
// espaços, e a última linha não é esticada). recuo: o recuo da primeira linha.
// Para escrever só um pedaço do parágrafo (o que cabe na folha): linhas (as já quebradas), primeira (o pedaço começa
// na primeira linha do parágrafo, que tem o recuo) e continua (o parágrafo segue depois do pedaço).
function escreverParagrafo(comandos, trechos, {
  x, largura, y, tamanho, alinhamento = 'esquerda', recuo = 0, alturaDaLinha = tamanho * 1.35,
  linhas: prontas = null, primeira = true, continua = false,
}) {
  let topo = y;
  const linhas = prontas || quebrarTrechos(trechos, largura, tamanho, recuo);
  linhas.forEach((linha, indice) => {
    const larguraDaLinha = somar(linha);
    const deslocamento = indice === 0 && primeira ? recuo : 0;
    let posicao = x + deslocamento;
    if (alinhamento === 'direita') posicao = x + largura - larguraDaLinha;
    if (alinhamento === 'meio') posicao = x + (largura - larguraDaLinha) / 2;
    const espacos = linha.filter((item) => item.espaco).length;
    const ultimaDoParagrafo = indice === linhas.length - 1 && !continua;
    const sobra = alinhamento === 'justificado' && !ultimaDoParagrafo && espacos
      ? (largura - deslocamento - larguraDaLinha) / espacos : 0;
    linha.forEach((item) => {
      if (!item.espaco) comandos.push({ tipo: 'texto', texto: item.texto, x: posicao, y: topo + tamanho, tamanho, negrito: Boolean(item.negrito) });
      posicao += item.largura + (item.espaco ? sobra : 0);
    });
    topo += alturaDaLinha;
  });
  return topo;
}

function folhaDaAutorizacao(oficio, { logo = null } = {}) {
  const comandos = [];
  let y = MARGEM_VERTICAL;
  if (logo?.jpeg) comandos.push({ tipo: 'imagem', x: MARGEM_HORIZONTAL, y, largura: LOGO, altura: LOGO });
  y += LOGO + mm(5);

  const paragrafo = (trechos, {
    tamanho = TAMANHO, alinhamento = 'esquerda', recuo = 0, antes = 0, depois = mm(3), altura = null,
  } = {}) => {
    y = escreverParagrafo(comandos, Array.isArray(trechos) ? trechos : [normal(trechos)], {
      x: MARGEM_HORIZONTAL, largura: LARGURA, y: y + antes, tamanho, alinhamento, recuo, alturaDaLinha: altura || tamanho * 1.35,
    }) + depois;
  };

  paragrafo(`Ofício Nº ${oficio.numero}`, { depois: mm(2) });
  paragrafo(`${oficio.cidade} (${oficio.uf}), ${dataLonga(oficio.data)}`, { alinhamento: 'direita', depois: mm(8) });
  paragrafo(oficio.destinatarioOrgao, { depois: mm(1) });
  paragrafo(`${oficio.destinatarioNome} — ${oficio.destinatarioCargo}`, { depois: mm(7) });
  paragrafo(`Assunto: ${oficio.assunto}`, { depois: mm(8) });
  paragrafo(oficio.saudacao, { depois: mm(4), altura: ENTRELINHA });
  paragrafo(trechosDoCorpoDoOficio(oficio), { recuo: RECUO, depois: mm(5), altura: ENTRELINHA, alinhamento: 'justificado' });
  paragrafo('SEGURADORA:', { depois: mm(1) });
  paragrafo(oficio.temSeguro ? '[X] SIM' : '[ ] SIM', { recuo: RECUO, depois: mm(1) });
  if (oficio.temSeguro) {
    paragrafo(`Seguradora ${oficio.seguradora}, ${oficio.apolice}, vencimento em ${dataCurta(oficio.vencimento)}.`, { recuo: RECUO, depois: mm(1) });
  }
  paragrafo(oficio.temSeguro ? '[ ] NÃO' : '[X] NÃO', { recuo: RECUO, depois: mm(8) });
  paragrafo('Informamos que os profissionais residentes são assegurados pelo INSS, portanto não terão apólice de seguro.', {
    recuo: RECUO, depois: mm(6), altura: ENTRELINHA,
  });

  paragrafo('________________________________________', { alinhamento: 'meio', depois: 0 });
  paragrafo(oficio.coordenador, { alinhamento: 'meio', depois: 0 });
  paragrafo(oficio.cargoCoordenador, { alinhamento: 'meio', depois: mm(8) });
  paragrafo('________________________________________', { alinhamento: 'meio', depois: 0 });
  paragrafo(oficio.destinatarioNome, { alinhamento: 'meio', depois: 0 });
  paragrafo(oficio.destinatarioCargo, { alinhamento: 'meio', depois: 0 });
  return comandos;
}

// Solicitação à Secretaria Municipal ---------------------------------------------------------------------------
// Medidas do modelo (arquivo 4), em pontos: A4 deitado; margens de 25 mm (em cima e à esquerda), 19,5 mm (à direita)
// e 20 mm (embaixo); cabeçalho a 5 mm da borda; rodapé a 10,6 mm. Letra Calibri 11 (no PDF, a Helvetica).
const SOLICITACAO = {
  margens: { superior: mm(25), direita: mm(19.5), inferior: mm(20), esquerda: mm(25), cabecalho: mm(5), rodape: mm(10.6) },
  colunas: [17, 77.1, 22.6, 32.9, 32.9, 29.9, 39.9], // larguras da tabela, em mm (no Word, ocupam a largura toda)
  logo: { x: mm(14.2), altura: mm(23.3) }, // a logo do cabeçalho, a 14,2 mm da margem esquerda
  recuoDoCabecalho: mm(52.5), // as linhas da instituição começam depois da logo
  // As três assinaturas, lado a lado, 6,7 mm abaixo do fim do texto: começo (a partir da margem esquerda) e largura
  assinaturas: [{ x: mm(-2.9), largura: mm(63.5) }, { x: mm(80.6), largura: mm(76.6) }, { x: mm(173.7), largura: mm(86.1) }],
};
const TAMANHO_DA_SOLICITACAO = 11;
const LINHA_DA_SOLICITACAO = TAMANHO_DA_SOLICITACAO * 1.2; // uma linha simples
const DEPOIS_DO_NORMAL = 10; // o espaço depois do parágrafo no estilo Normal do modelo
const LARGURA_DA_SOLICITACAO = A4_PAISAGEM.largura - SOLICITACAO.margens.esquerda - SOLICITACAO.margens.direita;

// "2026-10-30" → "30/10/26"
const dataComAnoCurto = (data) => {
  const [ano, mes, dia] = texto(data).split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano.slice(2)}` : texto(data);
};
// "07:00–11:00 / 13:00–17:00" → "07:00 às 11:00 e 13:00 às 17:00"
const horarioPorExtenso = (horario) => texto(horario).split('/').map((parte) => parte.trim().replace(/\s*[–-]\s*/, ' às '))
  .filter(Boolean).join(' e ');
// "07:00" → "07H"; "07:30" → "07H30"
const horaCurta = (hora) => {
  const [h, m] = hora.split(/[:hH]/);
  return `${h.padStart(2, '0')}H${m && m !== '00' ? m : ''}`;
};
// O horário de um turno, no padrão da tabela ("07H ÀS 11H"), tirado do horário do rascunho (a manhã começa antes do meio-dia).
function horasDoTurno(horario, manha) {
  const parte = texto(horario).split('/').map((p) => p.trim())
    .find((p) => { const inicio = Number(p.match(/\d{1,2}/)?.[0]); return manha ? inicio < 12 : inicio >= 12; });
  if (!parte) return '';
  const horas = parte.match(/\d{1,2}(?::\d{2})?/g) || [];
  return horas.length >= 2 ? `${horaCurta(horas[0])} ÀS ${horaCurta(horas[1])}` : maiusculas(parte);
}
// "CRM/MA 4100, RQE 123" (se o CRM já vier com "CRM", fica como está).
const registroDoPreceptor = (oficio) => {
  const crm = texto(oficio.crm);
  return [/crm/i.test(crm) ? crm : `CRM/${maiusculas(oficio.uf) || 'MA'} ${crm}`, texto(oficio.rqe) ? `RQE ${texto(oficio.rqe)}` : '']
    .filter(Boolean).join(', ');
};

// O modelo diz "na UNIDADE BÁSICA DE SAÚDE..."; para hospital, centro, CAPS... o certo é "no".
const UNIDADES_NO_MASCULINO = new Set(['hospital', 'centro', 'caps', 'ambulatorio', 'posto', 'pronto-socorro', 'pronto', 'nucleo', 'instituto', 'laboratorio', 'servico', 'complexo', 'consultorio', 'distrito', 'programa']);
const artigoDaUnidade = (unidade) => {
  const primeira = texto(unidade).split(/\s+/)[0].toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '');
  return UNIDADES_NO_MASCULINO.has(primeira) ? 'no' : 'na';
};

export const linhasDoCabecalhoDaSolicitacao = (oficio) => [
  'UNIVERSIDADE CEUMA', 'COORDENAÇÃO DE ESTÁGIO', `COORDENAÇÃO DE ${maiusculas(oficio.curso) || 'MEDICINA'}`,
];
export const numeroDaSolicitacao = (oficio) => `Ofício Ceuma nº ${texto(oficio.numero)}/CEUMA`;
export const localEDataDaSolicitacao = (oficio) => `${texto(oficio.cidade)}, ${dataLonga(oficio.data)}.`;

// O pedido, com os destaques em negrito do modelo.
export function trechosDaSolicitacao(oficio) {
  return [
    normal(`Solicitamos a V. Sª estágio supervisionado para o curso de ${maiusculas(oficio.curso)}, `),
    negrito(`${texto(oficio.periodo)} PERÍODO, MÓDULO DE ${maiusculas(oficio.modulo)},`), normal(' que deverá ser realizado de '),
    negrito(`${dataCurta(oficio.inicio)} à ${dataCurta(oficio.fim)}`), normal(`, ${artigoDaUnidade(oficio.unidade)} `), negrito(`${maiusculas(oficio.unidade)}.`),
    normal(' Os alunos terão atividades durante os dias de '), negrito(maiusculas(oficio.dias)), normal(' no turno '),
    negrito(maiusculas(oficio.turno)), normal(` (${horarioPorExtenso(oficio.horario)}). A preceptoria será feita por `),
    negrito(maiusculas(oficio.preceptor)), normal(', '), negrito(`${registroDoPreceptor(oficio)}.`),
    normal(' A carga horária '), negrito(`TOTAL ${Number(oficio.cargaTotal) || 0}H`), normal(' será de acordo com as tabelas abaixo.'),
  ];
}

// A tabela dos alunos: o cabeçalho (cada célula com as suas linhas), uma linha por aluno e, nas colunas MATUTINO e
// VESPERTINO (juntas na vertical), o período e o horário do turno em que o grupo está com o preceptor.
export function tabelaDaSolicitacao(oficio) {
  const turno = (carga, manha) => (Number(carga) > 0
    ? [`${dataComAnoCurto(oficio.inicio)} A ${dataComAnoCurto(oficio.fim)}`, horasDoTurno(oficio.horario, manha)].filter(Boolean)
    : []);
  const cargaDoAluno = (Number(oficio.cargaMatutina) || 0) + (Number(oficio.cargaVespertina) || 0);
  return {
    cabecalho: [[`${texto(oficio.periodo)} ${texto(oficio.grupo)}`], ['Nome do aluno'], ['R.A'],
      ['Apólice de seguro', maiusculas(oficio.seguradora)], ['CH TOTAL'], ['MATUTINO'], ['VESPERTINO']],
    alunos: (oficio.alunos || []).map((aluno, i) => [
      String(i + 1), texto(aluno.nome), `RA: ${texto(aluno.matricula)}`, texto(oficio.apolice), `${cargaDoAluno}H`,
    ]),
    matutino: turno(oficio.cargaMatutina, true),
    vespertino: turno(oficio.cargaVespertina, false),
  };
}

// As três assinaturas do modelo: só o traço, "Assinatura/Carimbo" e o cargo (sem nomes).
const TRACO = (largura) => '_'.repeat(Math.max(10, Math.floor(largura * 0.9 / larguraDoTexto('_', TAMANHO_DA_SOLICITACAO, true))));
export function assinaturasDaSolicitacao(oficio) {
  const [esquerda, meio, direita] = SOLICITACAO.assinaturas;
  return [
    { ...esquerda, linhas: [TRACO(esquerda.largura), 'Assinatura/Carimbo', texto(oficio.cargoCoordenador)] },
    { ...meio, linhas: [TRACO(meio.largura), 'Assinatura/Carimbo', texto(oficio.cargoCoordenadorEstagio)] },
    { ...direita, linhas: ['Autorização/Assinatura/Carimbo', '', TRACO(direita.largura * 0.85)] },
  ];
}

const larguraDasColunas = (larguraTotal) => {
  const soma = SOLICITACAO.colunas.reduce((total, coluna) => total + coluna, 0);
  return SOLICITACAO.colunas.map((coluna) => larguraTotal * coluna / soma);
};

// A tabela dos alunos no PDF, com o canto em (x, y). Devolve o y logo abaixo dela.
function desenharTabelaDaSolicitacao(comandos, tabela, x, y) {
  const colunas = larguraDasColunas(LARGURA_DA_SOLICITACAO);
  const inicioDa = (c) => x + colunas.slice(0, c).reduce((soma, largura) => soma + largura, 0);
  const BORDA = { borda: '#000000', espessura: 0.5 };
  const FOLGA = 2; // espaço entre a linha da tabela e o texto
  const linhasNaCelula = (linhas, largura, tamanho, emNegrito) => linhas
    .flatMap((linha) => (linha ? quebrarTrechos([{ texto: linha, negrito: emNegrito }], largura - 2 * FOLGA, tamanho) : [[]]));
  // Escreve as linhas de uma célula, no meio da altura dela.
  const escreverCelula = (linhas, c, topo, altura, { tamanho, emNegrito = () => false, alinhamento = 'meio', recuo = 0, colunasOcupadas = 1 }) => {
    const largura = colunas.slice(c, c + colunasOcupadas).reduce((soma, l) => soma + l, 0);
    const alturaDaLinha = tamanho * 1.15;
    const quantas = linhas.reduce((total, linha, i) => total + linhasNaCelula([linha], largura - recuo, tamanho, emNegrito(i)).length, 0);
    let posicao = topo + (altura - quantas * alturaDaLinha) / 2 - (tamanho - tamanho * 0.8);
    linhas.forEach((linha, i) => {
      if (!linha) { posicao += alturaDaLinha; return; }
      posicao = escreverParagrafo(comandos, [{ texto: linha, negrito: emNegrito(i) }], {
        x: inicioDa(c) + FOLGA + recuo, largura: largura - 2 * FOLGA - recuo, y: posicao, tamanho, alinhamento, alturaDaLinha,
      });
    });
  };

  // Cabeçalho: letra 8, em negrito (menos a 1ª coluna e o nome da seguradora).
  const negritoNoCabecalho = (c) => (i) => c > 0 && i === 0;
  const alturaDoCabecalho = Math.max(mm(4.4), ...tabela.cabecalho.map((linhas, c) => linhasNaCelula(linhas, colunas[c], 8, true).length * 8 * 1.15 + 2 * FOLGA));
  tabela.cabecalho.forEach((linhas, c) => {
    comandos.push({ tipo: 'retangulo', x: inicioDa(c), y, largura: colunas[c], altura: alturaDoCabecalho, ...BORDA });
    escreverCelula(linhas, c, y, alturaDoCabecalho, { tamanho: 8, emNegrito: negritoNoCabecalho(c) });
  });
  let topo = y + alturaDoCabecalho;

  // Uma linha por aluno; MATUTINO e VESPERTINO são uma célula só, da primeira à última linha.
  const ANTES = 5; // o espaço antes do texto, em cada linha de aluno
  const inicioDosAlunos = topo;
  tabela.alunos.forEach((aluno) => {
    const altura = Math.max(mm(4.7), ANTES + Math.max(...aluno.map((celula, c) => linhasNaCelula([celula], colunas[c], 10, false).length)) * 10 * 1.15 + 2 * FOLGA);
    aluno.forEach((celula, c) => {
      comandos.push({ tipo: 'retangulo', x: inicioDa(c), y: topo, largura: colunas[c], altura, ...BORDA });
      escreverCelula([celula], c, topo + ANTES / 2, altura, {
        tamanho: c === 0 ? 8 : 10, alinhamento: c === 1 ? 'esquerda' : 'meio', recuo: c === 1 ? mm(1.9) : 0,
      });
    });
    topo += altura;
  });
  const alturaDosAlunos = Math.max(topo - inicioDosAlunos, mm(4.7));
  [tabela.matutino, tabela.vespertino].forEach((linhas, i) => {
    const c = 5 + i;
    comandos.push({ tipo: 'retangulo', x: inicioDa(c), y: inicioDosAlunos, largura: colunas[c], altura: alturaDosAlunos, ...BORDA });
    escreverCelula(linhas, c, inicioDosAlunos, alturaDosAlunos, { tamanho: 8 });
  });
  return inicioDosAlunos + alturaDosAlunos;
}

// A folha da solicitação no PDF.
function folhaDaSolicitacaoMunicipal(oficio, { logo = null } = {}) {
  const { margens } = SOLICITACAO;
  const esquerda = margens.esquerda;
  const direita = A4_PAISAGEM.largura - margens.direita;
  const T = TAMANHO_DA_SOLICITACAO;
  const comandos = [];
  const escrever = (textoDaLinha, x, topo, emNegrito = false) => {
    if (textoDaLinha.trim()) comandos.push({ tipo: 'texto', texto: textoDaLinha, x, y: topo + T, tamanho: T, negrito: emNegrito });
  };

  // Cabeçalho (a 5 mm da borda de cima): uma linha em branco, a logo solta ao lado e as três linhas da instituição.
  let y = margens.cabecalho + LINHA_DA_SOLICITACAO;
  if (logo?.jpeg) {
    const largura = SOLICITACAO.logo.altura * (logo.largura / logo.altura);
    comandos.push({ tipo: 'imagem', x: esquerda + SOLICITACAO.logo.x, y: y + mm(0.3), largura, altura: SOLICITACAO.logo.altura });
  }
  y += LINHA_DA_SOLICITACAO;
  linhasDoCabecalhoDaSolicitacao(oficio).forEach((linha) => {
    escrever(linha, esquerda + SOLICITACAO.recuoDoCabecalho, y, true);
    y += LINHA_DA_SOLICITACAO;
  });
  y = Math.max(y + 2 * LINHA_DA_SOLICITACAO, margens.superior); // o corpo começa depois do cabeçalho

  // O número do ofício (em negrito) e, alinhados à margem direita, a cidade e a data.
  escrever(numeroDaSolicitacao(oficio), esquerda, y, true);
  const local = localEDataDaSolicitacao(oficio);
  escrever(local, direita - larguraDoTexto(local, T), y);
  y += LINHA_DA_SOLICITACAO + DEPOIS_DO_NORMAL;

  const paragrafo = (trechos, alinhamento = 'esquerda') => {
    y = escreverParagrafo(comandos, trechos, {
      x: esquerda, largura: LARGURA_DA_SOLICITACAO, y, tamanho: T, alinhamento, alturaDaLinha: LINHA_DA_SOLICITACAO,
    });
  };
  paragrafo([negrito(`Da: ${maiusculas(oficio.remetente)}`)]);
  paragrafo([normal('Para: '), negrito(maiusculas(oficio.destinatarioOrgao))]);
  paragrafo([normal(oficio.saudacao)], 'justificado');
  paragrafo(trechosDaSolicitacao(oficio), 'justificado');
  y += LINHA_DA_SOLICITACAO; // a linha em branco antes da tabela

  y = desenharTabelaDaSolicitacao(comandos, tabelaDaSolicitacao(oficio), esquerda, y);
  y += 2 * (LINHA_DA_SOLICITACAO + DEPOIS_DO_NORMAL) + mm(6.7); // as duas linhas em branco e a distância das assinaturas

  // As assinaturas: cada uma centralizada no seu espaço, em negrito.
  assinaturasDaSolicitacao(oficio).forEach((assinatura) => {
    let topo = y;
    assinatura.linhas.forEach((linha) => {
      const x = esquerda + assinatura.x + (assinatura.largura - larguraDoTexto(linha, T, true)) / 2;
      escrever(linha, x, topo, true);
      topo += LINHA_DA_SOLICITACAO;
    });
  });

  // Rodapé: o número da página, à direita.
  escrever('1', direita - larguraDoTexto('1', T), A4_PAISAGEM.altura - margens.rodape - LINHA_DA_SOLICITACAO);
  return comandos;
}

// A solicitação no Word: o cabeçalho (logo e instituição), o rodapé (número da página) e o corpo, com as letras
// do modelo (Calibri no texto, Times New Roman na tabela). As assinaturas ficam numa tabela sem linhas.
function partesDaSolicitacaoNoWord(oficio, temImagem) {
  const calibri = (opcoes) => paragrafoDocx({ tamanho: TAMANHO_DA_SOLICITACAO, letra: 'Calibri', ...opcoes });
  const colunas = larguraDasColunas(LARGURA_DA_SOLICITACAO);
  const tabela = tabelaDaSolicitacao(oficio);
  const naTabela = (linha, opcoes = {}) => paragrafoDocx({ linhas: [linha], tamanho: 8, letra: 'Times New Roman', alinhar: 'meio', ...opcoes });

  const cabecalhoDaTabela = {
    altura: mm(4.4),
    celulas: tabela.cabecalho.map((linhas, c) => ({
      margem: [0, mm(1.9)], paragrafos: linhas.map((linha, i) => naTabela(linha, { negrito: c > 0 && i === 0 })),
    })),
  };
  const turno = (linhas, i) => (i === 0
    ? { juncao: 'inicio', margem: [0, mm(1.9)], paragrafos: linhas.map((linha) => naTabela(linha)) }
    : { juncao: 'continua', margem: [0, mm(1.9)] });
  const linhasDosAlunos = tabela.alunos.map((aluno, i) => ({
    altura: mm(4.7),
    celulas: [
      { margem: [0, mm(1.9)], paragrafos: [naTabela(aluno[0], { alinhar: 'esquerda', antes: 5 })] },
      { margem: [0, mm(1.9)], paragrafos: [paragrafoDocx({ linhas: [aluno[1]], tamanho: 10, letra: 'Calibri', recuoEsquerdo: mm(1.9), antes: 5 })] },
      { margem: [0, mm(1.9)], paragrafos: [paragrafoDocx({ linhas: [aluno[2]], tamanho: 10, letra: 'Calibri', alinhar: 'meio', antes: 5 })] },
      { margem: [0, mm(1.9)], paragrafos: [naTabela(aluno[3], { tamanho: 10, antes: 5 })] },
      { margem: [0, mm(1.9)], paragrafos: [naTabela(aluno[4], { tamanho: 10, antes: 5 })] },
      turno(tabela.matutino, i),
      turno(tabela.vespertino, i),
    ],
  }));

  const [esquerda, meio, direita] = assinaturasDaSolicitacao(oficio);
  const assinatura = (linhas) => ({
    paragrafos: linhas.map((linha, i) => calibri({ linhas: [linha], negrito: true, alinhar: 'meio', antes: i === 0 ? mm(6.7) : 0 })),
  });
  const fimDoMeio = meio.x + meio.largura;
  const colunasDasAssinaturas = [esquerda.x + esquerda.largura, meio.x - (esquerda.x + esquerda.largura), meio.largura,
    direita.x - fimDoMeio, LARGURA_DA_SOLICITACAO - direita.x];

  const larguraDaLogo = SOLICITACAO.logo.altura; // a logo do projeto é quadrada
  return {
    cabecalho: [
      tabelaDocx({
        colunas: [SOLICITACAO.recuoDoCabecalho, LARGURA_DA_SOLICITACAO - SOLICITACAO.recuoDoCabecalho],
        linhas: [{
          celulas: [
            { paragrafos: [temImagem
              ? calibri({ recuoEsquerdo: SOLICITACAO.logo.x, imagem: { largura: larguraDaLogo, altura: SOLICITACAO.logo.altura, descricao: 'Logo do CEUMA' } })
              : calibri({})] },
            { paragrafos: ['', ...linhasDoCabecalhoDaSolicitacao(oficio)].map((linha) => calibri({ linhas: [linha], negrito: true })) },
          ],
        }],
      }),
      calibri({}),
    ],
    rodape: [calibri({ alinhar: 'direita', trechos: [{ campo: 'PAGE', texto: '1' }] })],
    corpo: [
      calibri({
        tabDireita: LARGURA_DA_SOLICITACAO, depois: DEPOIS_DO_NORMAL,
        trechos: [{ texto: numeroDaSolicitacao(oficio), negrito: true }, { tab: true }, { texto: localEDataDaSolicitacao(oficio) }],
      }),
      calibri({ linhas: [`Da: ${maiusculas(oficio.remetente)}`], negrito: true }),
      calibri({ trechos: [normal('Para: '), negrito(maiusculas(oficio.destinatarioOrgao))] }),
      calibri({ linhas: [texto(oficio.saudacao)], alinhar: 'justificado' }),
      calibri({ trechos: trechosDaSolicitacao(oficio), alinhar: 'justificado' }),
      calibri({}),
      tabelaDocx({ colunas, borda: '#000000', espessura: 0.5, linhas: [cabecalhoDaTabela, ...linhasDosAlunos] }),
      calibri({ depois: DEPOIS_DO_NORMAL }),
      calibri({ depois: DEPOIS_DO_NORMAL }),
      tabelaDocx({ colunas: colunasDasAssinaturas, linhas: [{ celulas: [assinatura(esquerda.linhas), {}, assinatura(meio.linhas), {}, assinatura(direita.linhas)] }] }),
    ],
  };
}

// Solicitação à Escola de Saúde Pública ------------------------------------------------------------------------
// Medidas do modelo (arquivo 3): A4 em pé; margens de 25,4 mm (em cima), 19,9 mm (à direita), 17,5 mm (embaixo) e
// 22,5 mm (à esquerda); cabeçalho e rodapé a 12,5 mm da borda; letra 11 (Calibri; no PDF, Helvetica).
const ESCOLA = {
  margens: { superior: mm(25.4), direita: mm(19.9), inferior: mm(17.5), esquerda: mm(22.5), cabecalho: mm(12.5), rodape: mm(12.5) },
  logo: { x: mm(6.3), y: mm(-2.6), altura: mm(20.7) }, // a logo, solta ao lado das linhas da instituição
  recuoDoCabecalho: mm(25 + 12.7), // onde começam as linhas da instituição
  azul: '#daeef3', // o fundo dos títulos da ficha do docente
};
const LARGURA_DA_ESCOLA = A4.largura - ESCOLA.margens.esquerda - ESCOLA.margens.direita;
const ALTURA_DA_LINHA = 1.2; // uma linha simples, em tamanhos da letra
const ESTADOS = { MA: 'MARANHÃO', PI: 'PIAUÍ', CE: 'CEARÁ', PA: 'PARÁ', TO: 'TOCANTINS', BA: 'BAHIA', PE: 'PERNAMBUCO', RN: 'RIO GRANDE DO NORTE', PB: 'PARAÍBA' };

// O pedido da carta, com os destaques em negrito do modelo.
export function trechosDaSolicitacaoAEscola(oficio) {
  const supervisao = { 'Dra.': 'da preceptora', 'Dr.': 'do preceptor' }[texto(oficio.tratamento)] || 'do(a) preceptor(a)';
  const registro = [`CRM ${texto(oficio.crm)}`, texto(oficio.rqe) ? `RQE ${texto(oficio.rqe)}` : ''].filter(Boolean).join(', ');
  const turnos = [
    texto(oficio.diasManha) ? [maiusculas(oficio.diasManha), `MATUTINO (${texto(oficio.horarioManha)})`] : null,
    texto(oficio.diasTarde) ? [maiusculas(oficio.diasTarde), `VESPERTINO (${texto(oficio.horarioTarde)})`] : null,
  ].filter(Boolean);
  return [
    normal('Venho por meio deste, solicitar a V.Sa a autorização para realização do '),
    negrito(`INTERNATO MÉDICO, MÓDULO ${maiusculas(oficio.modulo)}, ${texto(oficio.periodo)} PERÍODO`), normal(' na '),
    negrito(maiusculas(oficio.unidade)), normal(` sob a supervisão ${supervisao} `), negrito(`${maiusculas(oficio.preceptor)}, ${registro}`),
    normal(', nos dias de '),
    ...turnos.flatMap(([dias, turno], i) => [...(i ? [normal(' e ')] : []), negrito(dias), normal(' no turno '), negrito(turno)]),
    normal(', no período de '), negrito(`${dataCurta(oficio.inicio)} a ${dataCurta(oficio.fim)}.`),
  ];
}

// O documento como uma lista de blocos, que o PDF, o Word e a prévia da tela desenham do mesmo jeito:
//   { tipo: 'paragrafo', trechos, tamanho, alinhar, recuo (1ª linha), recuoEsquerdo, entrelinha }
//   { tipo: 'espaco', linhas }   linhas em branco        { tipo: 'pagina' }   a próxima coisa começa numa folha nova
//   { tipo: 'tabela', colunas (mm), tamanho, semBordas, inteira (não parte entre folhas), linhas: [{ alturaMinima, celulas }] }
//     cada célula: { paragrafos: [{ trechos, alinhar, recuoEsquerdo }], colunas (quantas ocupa), fundo, alinhar, tamanho }
// O CPF vai como está no oficio: a tela passa um oficio com o CPF mascarado; o arquivo, com o CPF completo.
export function blocosDaSolicitacaoAEscola(oficio) {
  const paragrafo = (trechos, opcoes = {}) => ({ tipo: 'paragrafo', trechos: typeof trechos === 'string' ? [normal(trechos)] : trechos, tamanho: 11, ...opcoes });
  const espaco = (linhas = 1) => ({ tipo: 'espaco', linhas });
  const pagina = { tipo: 'pagina' };
  const celula = (conteudo, opcoes = {}) => ({
    ...opcoes,
    paragrafos: (Array.isArray(conteudo) && Array.isArray(conteudo[0]) ? conteudo : [conteudo])
      .map((parte) => ({ trechos: typeof parte === 'string' ? [normal(parte)] : parte })),
  });
  const docente = oficio.docente || {};
  const ses = docente.ses || {};
  const azul = ESCOLA.azul;

  // A ficha do docente e os dados do estágio: rótulo em negrito à esquerda e o valor ocupando as outras duas colunas.
  const campo = (rotulo, valor, opcoes = {}) => ({
    celulas: [celula([negrito(rotulo)], { recuoEsquerdo: mm(2.5) }), celula(String(valor ?? ''), { colunas: 2, alinhar: 'justificado', ...opcoes })],
  });
  const titulo = (nome, alinhar) => ({ celulas: [celula([negrito(nome)], { colunas: 3, fundo: azul, alinhar })] });
  const trabalhaNaSes = [
    [normal(ses.trabalha ? '(   ) não   ( x ) sim' : '( x ) não   (   ) sim')],
    ...(ses.trabalha ? [
      [normal(`• Unidade: ${maiusculas(ses.unidade)}`)], [normal(`• Dias da Semana: ${maiusculas(ses.dias)}`)],
      [normal(`• Horário de trabalho: ${texto(ses.horario)}`)],
    ] : []),
  ];
  const horarios = [texto(oficio.horarioManha), texto(oficio.horarioTarde)].filter(Boolean).map(maiusculas);

  const tabelaDoGrupo = (grupo) => ({
    tipo: 'tabela', colunas: [7.7, 41.5, 24.3, 24, 0.1, 24.6, 2.8, 47.5], tamanho: 10, inteira: true,
    linhas: [
      { celulas: [celula([negrito(`GRUPO ${texto(grupo.grupoId)}`)], { colunas: 2 }), celula([negrito('Data - início')]),
        celula(dataCurta(grupo.inicio), { colunas: 2 }), celula([negrito('Data - fim')]), celula(dataCurta(grupo.fim), { colunas: 2 })] },
      { alturaMinima: mm(5.3), celulas: [celula([negrito('Dias da semana:'), normal(` ${texto(grupo.dias)}`)], { colunas: 8, alinhar: 'meio' })] },
      { celulas: [celula('N°'), celula([negrito('Nome Completo')], { colunas: 3, alinhar: 'meio' }),
        celula([negrito('Matricula')], { colunas: 3, alinhar: 'meio' }), celula([negrito('CPF')], { alinhar: 'meio' })] },
      ...(grupo.alunos || []).map((aluno, i) => ({
        celulas: [celula(String(i + 1), { alinhar: 'meio' }), celula(maiusculas(aluno.nome), { colunas: 3 }),
          celula(texto(aluno.matricula), { colunas: 3 }), celula(texto(aluno.cpf))],
      })),
    ],
  });

  return [
    // 1. A carta.
    espaco(),
    paragrafo([negrito(`Ofício n° ${texto(oficio.numero)}/CEUMA`)]),
    espaco(),
    // No modelo, a data começa a 88,9 mm (+12,7 mm na 1ª linha); sem o recuo extra, um mês comprido não quebra a linha.
    paragrafo(`${texto(oficio.cidade)} (${texto(oficio.uf)}), ${dataLonga(oficio.data)}.`, { recuoEsquerdo: mm(88.9), entrelinha: 1.5 }),
    espaco(),
    paragrafo([negrito(oficio.destinatarioOrgao)]),
    espaco(),
    paragrafo([negrito('Assunto:'), normal(` ${texto(oficio.assunto)}`)]),
    espaco(2),
    paragrafo(texto(oficio.saudacao), { alinhar: 'justificado', recuo: mm(10), entrelinha: 1.5 }),
    espaco(),
    paragrafo(trechosDaSolicitacaoAEscola(oficio), { alinhar: 'justificado', recuo: mm(10), entrelinha: 1.5 }),
    espaco(),
    paragrafo('Encaminhamos em anexo, os dados para cadastro do supervisor de campo e a relação dos alunos para o estágio curricular com carga horária abaixo discriminada.',
      { alinhar: 'justificado', recuo: mm(10), entrelinha: 1.5 }),
    espaco(3),
    paragrafo('Atenciosamente,', { alinhar: 'meio' }),
    espaco(4),
    paragrafo('Assinatura/ carimbo', { alinhar: 'meio' }),
    paragrafo(texto(oficio.cargoCoordenadorEstagio), { alinhar: 'meio' }),
    pagina,

    // 2. O kit estágio.
    paragrafo([negrito('KIT ESTÁGIO')], { alinhar: 'meio' }),
    espaco(),
    paragrafo(`Conforme a ${texto(oficio.portaria)} - É de responsabilidade das Instituições formadoras a disponibilização de materiais de consumo individual para a manutenção da higiene e profilaxia dos alunos e preceptores, e do Equipamento de Proteção Individual (EPI) para cada grupo, informado através de ofício das Instituições de Ensino à Escola de Saúde Pública do Estado do Maranhão.`,
      { alinhar: 'justificado' }),
    espaco(),
    paragrafo([negrito('KIT ESTÁGIO')], { alinhar: 'meio' }),
    espaco(),
    {
      tipo: 'tabela', colunas: [12.5, 42.5, 110], tamanho: 11,
      linhas: [
        { alturaMinima: mm(9.6), celulas: [celula([negrito('Item')], { alinhar: 'meio' }), celula([negrito('Material')], { alinhar: 'meio' }),
          celula([negrito('Quantidade/Local de Entrega')], { alinhar: 'meio' })] },
        ...(oficio.kit || []).map((item, i) => ({
          celulas: [celula(String(i + 1), { alinhar: 'meio' }), celula(texto(item.material), { alinhar: 'justificado' }),
            celula(texto(item.quantidade), { alinhar: 'justificado' })],
        })),
      ],
    },
    espaco(3),
    { tipo: 'tabela', colunas: [83.8, 83.8], tamanho: 11, semBordas: true,
      linhas: [{ celulas: [celula([['Assinatura/carimbo'], [texto(oficio.cargoCoordenadorEstagio)]].map((l) => [normal(l[0])]), { alinhar: 'meio' }),
        celula([['Assinatura/carimbo'], [texto(oficio.cargoCoordenador)]].map((l) => [normal(l[0])]), { alinhar: 'meio' })] }] },
    espaco(2),
    paragrafo([negrito('PARA USO EXCLUSIVO DA UNIDADE DE SAÚDE')]),
    paragrafo('Recebido por:'),
    paragrafo('Data da entrega: _____/_____/______'),
    paragrafo('Unidade de Saúde:'),
    paragrafo('Setor:'),
    espaco(2),
    paragrafo('Assinatura/carimbo', { alinhar: 'meio' }),
    paragrafo('Unidade de Saúde da SES', { alinhar: 'meio' }),
    pagina,

    // 3. O docente de estágio (da ficha do preceptor) e os dados do estágio.
    {
      tipo: 'tabela', colunas: [57.5, 42.5, 60], tamanho: 10.5,
      linhas: [
        titulo('DOCENTE DE ESTÁGIO', 'meio'),
        campo('Nome completo', maiusculas(docente.nome)),
        campo('CPF', texto(docente.cpf)),
        campo('Graduação', maiusculas(docente.graduacao)),
        campo('Registro Profissional (CRM-MA)', [`CRM ${texto(docente.crm)}`, texto(docente.rqe) ? `RQE ${texto(docente.rqe)}` : ''].filter(Boolean).join('; ')),
        campo('Matricula Uniceuma', texto(docente.matricula)),
        campo('Especialidade', maiusculas(docente.especialidade)),
        campo('Instituição de Ensino', 'UNICEUMA'),
        campo('Endereço', maiusculas(docente.endereco)),
        campo('Bairro', maiusculas(docente.bairro)),
        campo('CEP', texto(docente.cep)),
        campo('Cidade', maiusculas(docente.cidade)),
        campo('Estado', ESTADOS[maiusculas(docente.uf)] || maiusculas(docente.uf)),
        campo('Telefone fixo para contato', texto(docente.fixo)),
        campo('Telefone celular para contato', texto(docente.celular)),
        campo('E-mail para contato', texto(docente.email)),
        { alturaMinima: mm(28.7), celulas: [celula([negrito('Trabalha em Unidade de Saúde da SES?')], { recuoEsquerdo: mm(2.5) }),
          celula(trabalhaNaSes, { colunas: 2, alinhar: 'justificado' })] },
        titulo('DADOS DO ESTÁGIO'),
        { celulas: ['(   ) Visita técnica', '(   ) Aula prática', '( X ) Estágio Curricular'].map((opcao) => celula([negrito(opcao)], { alinhar: 'meio' })) },
        campo('Curso', maiusculas(oficio.curso)),
        campo('Período', texto(oficio.periodo)),
        campo('Turno', maiusculas(oficio.turnoDoCurso)),
        campo('Disciplina', maiusculas(oficio.modulo)),
        campo('Ano', texto(oficio.ano)),
        campo('Unidade concedente', maiusculas(oficio.unidade)),
        campo('Setor', maiusculas(oficio.setores)),
        { alturaMinima: mm(5.6), celulas: [celula([negrito('Data Inicial – Data Final')], { recuoEsquerdo: mm(2.5) }),
          celula([negrito(`${dataCurta(oficio.inicio)} a ${dataCurta(oficio.fim)}`)], { colunas: 2, tamanho: 11 })] },
        campo('N° total de grupos', String(Number(oficio.totalGrupos) || 0)),
        campo('N° total de alunos', String(Number(oficio.totalAlunos) || 0)),
        campo('Dias da semana solicitados', [texto(oficio.diasManha), texto(oficio.diasTarde)].filter(Boolean).map(maiusculas).join('; ')),
        campo('Turno', [texto(oficio.diasManha) ? 'MATUTINO' : '', texto(oficio.diasTarde) ? 'VESPERTINO' : ''].filter(Boolean).join('; ')),
        { celulas: [celula([[negrito('Horário (manhã)')], [negrito('Horário (tarde)')]], { recuoEsquerdo: mm(2.5) }),
          celula(horarios.length ? `${horarios.join(' E DAS ')}.` : '', { colunas: 2 })] },
        campo('Carga horária Individual', texto(oficio.cargaIndividual)),
        campo('Carga horária total', `${Number(oficio.cargaTotal) || 0}h`),
        campo('Número de semanas', String(Number(oficio.semanas) || 0)),
        campo('Apólice de seguro', texto(oficio.apolice)),
        campo('Seguradora', maiusculas(oficio.seguradora)),
        campo('Vencimento da apólice', dataCurta(oficio.vencimento)),
      ].map((linha) => ({ ...linha, celulas: linha.celulas.map((c) => ({ recuoEsquerdo: mm(1), ...c })) })),
    },
    pagina,

    // 4. A relação de alunos por grupo e o fechamento.
    paragrafo([negrito('RELAÇÃO DE ALUNOS POR GRUPO')], { alinhar: 'meio' }),
    espaco(),
    ...(oficio.grupos || []).flatMap((grupo) => [tabelaDoGrupo(grupo), espaco()]),
    espaco(),
    paragrafo(`Sem mais para o momento, agradecemos a atenção dispensada e colocamo-nos à disposição através do (s) e-mail (s): (${texto(oficio.emailContato)}).`,
      { alinhar: 'justificado' }),
    espaco(4),
    { tipo: 'tabela', colunas: [61.9, 64.4], tamanho: 11, semBordas: true,
      linhas: [{ celulas: [
        celula([[negrito('Assinatura/ carimbo')], [negrito(texto(oficio.cargoCoordenadorEstagio))]], { alinhar: 'meio' }),
        celula([[negrito('Assinatura/ carimbo')], [negrito(texto(oficio.cargoCoordenador))]], { alinhar: 'meio' }),
      ] }] },
  ];
}

// As larguras das colunas de uma tabela, em pontos, cabendo na largura dada (se passar, todas diminuem na mesma proporção).
const colunasEmPontos = (colunas, largura) => {
  const total = colunas.reduce((soma, coluna) => soma + mm(coluna), 0);
  const fator = total > largura ? largura / total : 1;
  return colunas.map((coluna) => mm(coluna) * fator);
};
const FOLGA_DA_CELULA = { lado: mm(1.9), topo: 1.5 };

// Mede as linhas de uma tabela: a altura de cada uma e, para cada célula, a posição e o tamanho.
function medirTabelaDaEscola(tabela, largura) {
  const colunas = colunasEmPontos(tabela.colunas, largura);
  const larguraDaTabela = colunas.reduce((soma, coluna) => soma + coluna, 0);
  const inicio = (largura - larguraDaTabela) / 2; // centralizada, como no Word
  const linhas = tabela.linhas.map((linha) => {
    let coluna = 0;
    const celulas = linha.celulas.map((celula) => {
      const ocupa = celula.colunas || 1;
      const x = inicio + colunas.slice(0, coluna).reduce((soma, l) => soma + l, 0);
      const larguraDaCelula = colunas.slice(coluna, coluna + ocupa).reduce((soma, l) => soma + l, 0);
      coluna += ocupa;
      const tamanho = celula.tamanho || tabela.tamanho || 11;
      const recuo = celula.recuoEsquerdo || 0;
      const util = Math.max(1, larguraDaCelula - 2 * FOLGA_DA_CELULA.lado - recuo);
      const alturaDoTexto = celula.paragrafos.reduce((soma, p) => soma + Math.max(1, quebrarTrechos(p.trechos, util, tamanho).length), 0)
        * tamanho * ALTURA_DA_LINHA;
      return { ...celula, x, largura: larguraDaCelula, tamanho, recuo, util, alturaDoTexto };
    });
    const altura = Math.max(linha.alturaMinima || 0, ...celulas.map((c) => c.alturaDoTexto + 2 * FOLGA_DA_CELULA.topo));
    return { celulas, altura };
  });
  return { linhas, altura: linhas.reduce((soma, linha) => soma + linha.altura, 0) };
}

// Desenha uma linha de tabela já medida, com o canto da tabela em (x, y).
function desenharLinhaDaEscola(comandos, linha, x, y, semBordas) {
  linha.celulas.forEach((celula) => {
    const caixa = { tipo: 'retangulo', x: x + celula.x, y, largura: celula.largura, altura: linha.altura };
    if (celula.fundo) comandos.push({ ...caixa, fundo: celula.fundo });
    if (!semBordas) comandos.push({ ...caixa, borda: '#000000', espessura: 0.5 });
    let topo = y + (linha.altura - celula.alturaDoTexto) / 2; // o texto no meio da altura, como no modelo
    celula.paragrafos.forEach((p) => {
      topo = escreverParagrafo(comandos, p.trechos, {
        x: x + celula.x + FOLGA_DA_CELULA.lado + celula.recuo, largura: celula.util, y: topo, tamanho: celula.tamanho,
        alinhamento: p.alinhar || celula.alinhar || 'esquerda', alturaDaLinha: celula.tamanho * ALTURA_DA_LINHA,
      });
    });
  });
}

// As folhas do PDF: os blocos um embaixo do outro, passando para a folha seguinte quando não cabem; parágrafo e
// linha de tabela nunca se partem, e a tabela de um grupo vai inteira. Em cada folha, o cabeçalho e o número.
export function folhasDaSolicitacaoAEscola(oficio, { logo = null } = {}) {
  const { margens } = ESCOLA;
  const T = 11;
  const linhasDoCabecalho = [...linhasDoCabecalhoDaSolicitacao(oficio), ''];
  const topoDoCorpo = Math.max(margens.superior, margens.cabecalho + linhasDoCabecalho.length * T * ALTURA_DA_LINHA);
  const fundo = A4.altura - margens.inferior;
  const x = margens.esquerda;
  const folhas = [];
  let folha;
  let y;
  const novaFolha = () => { folha = []; folhas.push(folha); y = topoDoCorpo; };
  novaFolha();

  blocosDaSolicitacaoAEscola(oficio).forEach((bloco) => {
    if (bloco.tipo === 'pagina') {
      if (y > topoDoCorpo) novaFolha();
    } else if (bloco.tipo === 'espaco') {
      const altura = bloco.linhas * 12 * ALTURA_DA_LINHA;
      if (y === topoDoCorpo && folhas.length > 1) return; // depois de uma quebra, espaço no alto da folha não conta
      if (y + altura > fundo) novaFolha(); else y += altura;
    } else if (bloco.tipo === 'paragrafo') {
      const alturaDaLinha = bloco.tamanho * ALTURA_DA_LINHA * (bloco.entrelinha || 1);
      const largura = LARGURA_DA_ESCOLA - (bloco.recuoEsquerdo || 0);
      const linhas = quebrarTrechos(bloco.trechos, largura, bloco.tamanho, bloco.recuo || 0);
      // Parágrafo curto (até 3 linhas) vai inteiro para a folha seguinte; o longo continua nela, linha a linha.
      if (linhas.length <= 3 && y + linhas.length * alturaDaLinha > fundo && y > topoDoCorpo) novaFolha();
      let feitas = 0;
      while (feitas < linhas.length) {
        if (y + alturaDaLinha > fundo + 0.01 && y > topoDoCorpo) novaFolha();
        const cabem = Math.max(1, Math.floor((fundo - y + 0.01) / alturaDaLinha));
        const pedaco = linhas.slice(feitas, feitas + cabem);
        y = escreverParagrafo(folha, bloco.trechos, {
          x: x + (bloco.recuoEsquerdo || 0), largura, y, tamanho: bloco.tamanho, alinhamento: bloco.alinhar || 'esquerda',
          recuo: bloco.recuo || 0, alturaDaLinha, linhas: pedaco, primeira: feitas === 0, continua: feitas + pedaco.length < linhas.length,
        });
        feitas += pedaco.length;
      }
    } else if (bloco.tipo === 'tabela') {
      const medida = medirTabelaDaEscola(bloco, LARGURA_DA_ESCOLA);
      if (bloco.inteira && y + medida.altura > fundo && y > topoDoCorpo) novaFolha();
      medida.linhas.forEach((linha) => {
        if (y + linha.altura > fundo && y > topoDoCorpo) novaFolha();
        desenharLinhaDaEscola(folha, linha, x, y, bloco.semBordas);
        y += linha.altura;
      });
    }
  });

  // O cabeçalho (a logo e as linhas da instituição) e o número da folha, à direita, no rodapé.
  return folhas.map((comandos, i) => {
    const cabecalho = [];
    if (logo?.jpeg) {
      const largura = ESCOLA.logo.altura * (logo.largura / logo.altura);
      cabecalho.push({ tipo: 'imagem', x: x + ESCOLA.logo.x, y: margens.cabecalho + ESCOLA.logo.y, largura, altura: ESCOLA.logo.altura });
    }
    linhasDoCabecalho.forEach((linha, n) => {
      if (linha) cabecalho.push({ tipo: 'texto', texto: linha, x: x + ESCOLA.recuoDoCabecalho, y: margens.cabecalho + n * T * ALTURA_DA_LINHA + T, tamanho: T, negrito: true });
    });
    const numero = String(i + 1);
    cabecalho.push({ tipo: 'texto', texto: numero, x: A4.largura - margens.direita - larguraDoTexto(numero, T), y: A4.altura - margens.rodape - 2, tamanho: T, negrito: false });
    return [...cabecalho, ...comandos];
  });
}

// A solicitação à Escola no Word: os mesmos blocos, com o cabeçalho e o rodapé do Word. As linhas das tabelas e os
// espaços têm a mesma altura do PDF (1,2 × a letra), para as páginas do Word quebrarem nos mesmos lugares das folhas.
function partesDaSolicitacaoAEscolaNoWord(oficio, temImagem) {
  const calibri = (opcoes) => paragrafoDocx({ tamanho: 11, letra: 'Calibri', ...opcoes });
  const exata = (tamanho) => tamanho * ALTURA_DA_LINHA;
  const corpo = [];
  let quebrar = false;
  blocosDaSolicitacaoAEscola(oficio).forEach((bloco) => {
    if (bloco.tipo === 'pagina') { quebrar = true; return; }
    const novaPagina = quebrar;
    quebrar = false;
    if (bloco.tipo === 'espaco') {
      for (let i = 0; i < bloco.linhas; i += 1) corpo.push(calibri({ tamanho: 12, alturaDaLinha: exata(12), novaPagina: novaPagina && i === 0 }));
    } else if (bloco.tipo === 'paragrafo') {
      corpo.push(calibri({
        trechos: bloco.trechos, tamanho: bloco.tamanho, alinhar: bloco.alinhar || 'esquerda', recuoPrimeiraLinha: bloco.recuo || 0,
        recuoEsquerdo: bloco.recuoEsquerdo || 0, entrelinha: bloco.entrelinha || null, novaPagina,
      }));
    } else if (bloco.tipo === 'tabela') {
      if (novaPagina) corpo.push(calibri({ tamanho: 1, alturaDaLinha: 1, novaPagina: true }));
      corpo.push(tabelaDocx({
        colunas: colunasEmPontos(bloco.colunas, LARGURA_DA_ESCOLA),
        borda: bloco.semBordas ? null : '#000000',
        espessura: 0.5,
        linhas: bloco.linhas.map((linha, n) => ({
          altura: linha.alturaMinima || 0,
          celulas: linha.celulas.map((celula) => {
            const tamanho = celula.tamanho || bloco.tamanho || 11;
            return {
              colunas: celula.colunas || 1,
              fundo: celula.fundo || null,
              margem: [FOLGA_DA_CELULA.topo, FOLGA_DA_CELULA.lado],
              paragrafos: celula.paragrafos.map((p) => calibri({
                trechos: p.trechos, tamanho, alinhar: p.alinhar || celula.alinhar || 'esquerda',
                recuoEsquerdo: celula.recuoEsquerdo || 0, alturaDaLinha: exata(tamanho),
                // A tabela "inteira" (a de um grupo) não se parte: cada linha fica com a seguinte.
                manterComProximo: Boolean(bloco.inteira) && n < bloco.linhas.length - 1,
              })),
            };
          }),
        })),
      }));
      corpo.push(calibri({ tamanho: 1, alturaDaLinha: 1 })); // o Word precisa de um parágrafo entre duas tabelas
    }
  });

  // O cabeçalho como no modelo: a logo solta (não empurra o texto), as linhas da instituição a 37,7 mm e uma linha vazia.
  const logo = { largura: ESCOLA.logo.altura, altura: ESCOLA.logo.altura, descricao: 'Logo do CEUMA', solta: { x: ESCOLA.logo.x, y: ESCOLA.logo.y } };
  return {
    cabecalho: [
      ...linhasDoCabecalhoDaSolicitacao(oficio).map((linha, i) => calibri({
        linhas: [linha], negrito: true, recuoEsquerdo: ESCOLA.recuoDoCabecalho, alturaDaLinha: exata(11),
        imagem: temImagem && i === 0 ? logo : null, // a logo do projeto é quadrada
      })),
      calibri({ alturaDaLinha: exata(11) }),
    ],
    rodape: [calibri({ alinhar: 'direita', trechos: [{ campo: 'PAGE', texto: '1' }] })],
    corpo,
  };
}

// A folha do ofício, como uma lista de comandos de desenho (veja js/exportar/pdf.js), conforme o modelo:
// a autorização (A4 em pé) ou a solicitação à Secretaria Municipal (A4 deitado).
export function folhaDoOficioAdministrativo(oficio, opcoes = {}) {
  if (oficio.modelo === MODELO_SOLICITACAO_ESCOLA) return folhasDaSolicitacaoAEscola(oficio, opcoes)[0];
  return oficio.modelo === MODELO_SOLICITACAO_MUNICIPAL
    ? folhaDaSolicitacaoMunicipal(oficio, opcoes)
    : folhaDaAutorizacao(oficio, opcoes);
}

export function oficioAdministrativoEmPdf(oficio, { logo = null } = {}) {
  const municipal = oficio.modelo === MODELO_SOLICITACAO_MUNICIPAL;
  return montarPdf({
    titulo: nomeDoOficioAdministrativo(oficio),
    paginas: oficio.modelo === MODELO_SOLICITACAO_ESCOLA ? folhasDaSolicitacaoAEscola(oficio, { logo }) : [folhaDoOficioAdministrativo(oficio, { logo })],
    imagem: logo?.jpeg ? { jpeg: logo.jpeg, largura: logo.largura, altura: logo.altura } : null,
    tamanhoPagina: municipal ? A4_PAISAGEM : A4,
  });
}

function corpoDaAutorizacao(oficio, temImagem) {
  const p = (linhas, opcoes = {}) => paragrafoDocx({ linhas: [linhas], tamanho: TAMANHO, depois: mm(3), ...opcoes });
  return [
    paragrafoDocx({
      tamanho: 1, depois: mm(5),
      ...(temImagem ? { imagem: { largura: LOGO, altura: LOGO, descricao: 'Logo institucional' } } : { alturaDaLinha: LOGO }),
    }),
    p(`Ofício Nº ${oficio.numero}`, { depois: mm(2) }),
    p(`${oficio.cidade} (${oficio.uf}), ${dataLonga(oficio.data)}`, { alinhar: 'direita', depois: mm(8) }),
    p(oficio.destinatarioOrgao, { depois: mm(1) }),
    p(`${oficio.destinatarioNome} — ${oficio.destinatarioCargo}`, { depois: mm(7) }),
    p(`Assunto: ${oficio.assunto}`, { depois: mm(8) }),
    p(oficio.saudacao, { alturaDaLinha: ENTRELINHA, depois: mm(4) }),
    paragrafoDocx({
      trechos: trechosDoCorpoDoOficio(oficio), tamanho: TAMANHO, alinhar: 'justificado',
      recuoPrimeiraLinha: RECUO, alturaDaLinha: ENTRELINHA, depois: mm(5),
    }),
    p('SEGURADORA:', { depois: mm(1), manterComProximo: true }),
    p(oficio.temSeguro ? '☒ SIM' : '☐ SIM', { recuoPrimeiraLinha: RECUO, depois: mm(1) }),
    ...(oficio.temSeguro ? [p(`Seguradora ${oficio.seguradora}, ${oficio.apolice}, vencimento em ${dataCurta(oficio.vencimento)}.`, {
      recuoPrimeiraLinha: RECUO, depois: mm(1),
    })] : []),
    p(oficio.temSeguro ? '☐ NÃO' : '☒ NÃO', { recuoPrimeiraLinha: RECUO, depois: mm(2) }),
    p('Informamos que os profissionais residentes são assegurados pelo INSS, portanto não terão apólice de seguro.', {
      recuoPrimeiraLinha: RECUO, alturaDaLinha: ENTRELINHA, depois: mm(6),
    }),
    p('________________________________________', { alinhar: 'meio', depois: 0 }),
    p(oficio.coordenador, { alinhar: 'meio', negrito: true, tamanho: 10, depois: 0 }),
    p(oficio.cargoCoordenador, { alinhar: 'meio', tamanho: 10, depois: mm(8) }),
    p('________________________________________', { alinhar: 'meio', depois: 0 }),
    p(oficio.destinatarioNome, { alinhar: 'meio', negrito: true, tamanho: 10, depois: 0 }),
    p(oficio.destinatarioCargo, { alinhar: 'meio', negrito: true, tamanho: 10, depois: 0 }),
  ];
}

export function oficioAdministrativoEmDocx(oficio, { logo = null, imagem = null } = {}) {
  const png = imagem || logo?.png || null;
  if (oficio.modelo === MODELO_SOLICITACAO_ESCOLA) {
    return montarDocx({ ...partesDaSolicitacaoAEscolaNoWord(oficio, Boolean(png)), imagem: png, margens: ESCOLA.margens });
  }
  if (oficio.modelo === MODELO_SOLICITACAO_MUNICIPAL) {
    return montarDocx({
      ...partesDaSolicitacaoNoWord(oficio, Boolean(png)), imagem: png, orientacao: 'paisagem', margens: SOLICITACAO.margens,
    });
  }
  return montarDocx({
    corpo: corpoDaAutorizacao(oficio, Boolean(png)),
    imagem: png,
    margens: { superior: mm(25.4), direita: mm(19.05), inferior: mm(25.4), esquerda: mm(19.05) },
  });
}
