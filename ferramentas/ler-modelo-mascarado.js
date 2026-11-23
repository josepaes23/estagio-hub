// Leitura mascarada de um modelo .docx: mostra o texto fixo e a formatação do documento (página, margens,
// parágrafos, negrito, tamanhos, tabelas, imagens), mas troca antes os dados de pessoas por marcadores:
//   nomes próprios → [NOME]   números (R.A., CRM, datas, telefones) → [NÚMERO]   e-mails e sites → [CONTATO]
// Serve para reproduzir um modelo real sem ver os dados pessoais que estão nele.
//
// Na pasta do projeto, no terminal (o número é o do arquivo na pasta, em ordem de nome, como no inspetor):
//   node ferramentas/ler-modelo-mascarado.js dados-reais 4
//
// Como a máscara decide: palavra com algarismo vira [NÚMERO]; com @ ou endereço de site, [CONTATO]; palavra que
// começa com maiúscula só fica se estiver na lista de palavras da instituição (abaixo); e, numa sequência de
// palavras com maiúscula (um nome completo), se uma vira [NOME], todas viram. Palavras em minúscula ficam.
// Nunca mostra o nome do arquivo, o autor nem os comentários do documento.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirZip, textoXml } from './inspecionar-estrutura.js';

const semAcento = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '');
// Uma lista de palavras separadas por espaço → conjunto, em minúsculas e sem acento.
const conjunto = (palavras) => new Set(palavras.split(/\s+/).filter(Boolean).map((p) => semAcento(p.toLocaleLowerCase('pt-BR'))));

// Palavras que ficam mesmo com maiúscula: o vocabulário dos ofícios. De propósito, sem nomes de pessoas
// (nem os que também são palavras, como Clara, Rosa, Luz, Glória ou Socorro).
const VOCABULARIO = conjunto(`
a à ao aos as às o os um uma uns umas de da do das dos d e é em no na nos nas num numa para pra por pelo pela pelos pelas
com sem sob sobre até após ante entre desde conforme mediante perante que se ou nem mas como quando onde qual quais quanto
este esta estes estas esse essa isso isto aquele aquela neste nesta nesse nessa naquele naquela seu sua seus suas nosso nossa
nossos nossas vosso vossa vossa senhoria excelência v vs v.s v.s.ª v.sª v.sa sª sa s.ª exa exª ex.ª v.exa ilmo ilma ilmº ilmª exmo exma exmº exmª ilustríssimo
ilustríssima excelentíssimo excelentíssima senhor senhora senhores senhoras sr sra srs sras dr dra drs dras prof profa prof.ª
profª me ma msc dr.ª dra.ª prezado prezada prezados prezadas caro cara caros caras estimado estimada
universidade centro universitário faculdade ceuma uniceuma ies instituição instituições ensino superior educação
coordenação coordenador coordenadora coordenadores coordenadoria coordenações curso cursos graduação medicina internato
estágio estágios estagiário estagiária estagiários estagiárias supervisionado supervisionada obrigatório obrigatória
curricular extracurricular prática práticas campo campos atividade atividades acadêmico acadêmica acadêmicos acadêmicas
aluno aluna alunos alunas discente discentes docente docentes estudante estudantes grupo grupos turma turmas
preceptor preceptora preceptores preceptoras preceptoria supervisor supervisora supervisores orientador orientadora tutor
tutora professor professora professores responsável responsáveis técnico técnica profissional profissionais residente
residentes residência médico médica médicos médicas enfermeiro enfermeira
secretaria secretário secretária secretarias municipal municipais estadual estaduais federal saúde prefeitura município
municípios estado governo maranhão brasil república ministério superintendência superintendente diretoria diretor diretora
gerência gerente gestor gestora gestão adjunto adjunta regional distrito sanitário núcleo departamento setor setores
comissão comitê reitoria pró-reitoria pró-reitor pró-reitora vice-reitor vice-reitora reitor reitora
unidade unidades básica básicas hospital hospitais hospitalar clínica clínicas clínico ambulatório ambulatorial enfermaria
pronto atendimento urgência emergência maternidade policlínica posto ubs upa usf caps sus semus ses sesma
atenção primária família estratégia programa programas módulo módulos período períodos rodízio rodízios semestre ano
eletivo eletiva pediatria cirurgia cirúrgica ginecologia obstetrícia mental coletiva mulher criança pessoa idosa idoso
nome nomes completo matrícula r.a ra ch carga horária horário horários hora horas total dias dia semana turno turnos
matutino vespertino noturno manhã tarde noite segunda terça quarta quinta sexta sábado domingo feira
janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro
ofício of nº n° n.º número assunto ref referência solicitação solicitações autorização autorizações pedido termo termos
compromisso convênio parceria seguro seguradora apólice vencimento vigência crm rqe coren cpf inss assinatura assinaturas
carimbo data local locais lista relação quadro tabela anexo anexos item itens observação observações obs
sim não deferido indeferido autorizado autorizada autorizo ciente visto aprovado aprovada de acordo
solicitamos solicito informamos informo encaminhamos encaminho vimos venho cumprimentamos cumprimento cumprimentando
agradecemos agradeço aproveitamos aproveito renovamos reiteramos certos certas contando considerando diante assim
atenciosamente cordialmente respeitosamente sem mais nada outro outros outra outras
escola pública público direção portaria art artigo inciso parágrafo resolução lei decreto norma instrução kit epi epis
proteção individual equipamento equipamentos material materiais quantidade quantidades especificação descrição tipo luva luvas
máscara máscaras touca toucas gorro gorros avental aventais propé propés óculos jaleco jalecos álcool gel sabonete recebido
recebida recebimento entregue entrega uso exclusivo titulação especialista mestre doutor doutora especialidade endereço bairro
cep cidade telefone celular fixo e-mail email contato contatos visita aula aulas disciplina semanal mensal término inicial final
rua avenida av quadra lote bloco trabalha supervisor supervisora dados cadastro formadoras formadora instituições higiene
profilaxia consumo procedimento procedimentos cirúrgica cirúrgico descartável descartáveis caixa caixas quinzenal
`);

// Palavras que nunca viram marcador, mesmo ao lado de um nome (títulos e siglas de registro).
const SEMPRE = conjunto('dr dra sr sra prof profa me ma msc crm rqe coren r.a ra ch nº n° n.º of v.s.ª ilmo ilma exmo exma');
// Palavras de ligação: separam um nome do outro e ficam sempre ("Secretaria de Saúde", "Maria DE Souza").
const LIGACOES = conjunto('de da do das dos d e a o em no na');
// Palavras da lista acima que também são sobrenomes: ao lado de um nome, viram [NOME] também.
const TAMBEM_SOBRENOME = conjunto('dias dia campos campo pessoa santos monte prado cruz porto franco leite rocha costa lima');
// Letras que podem vir grudadas num número sem identificar ninguém ("07h", "12º", "RA:2022...").
const UNIDADES = conjunto('h hs hr hrs hora horas min º ª o a ma crm rqe ra cpf nº n km kg x');

const PALAVRA = /[\p{L}\p{N}][\p{L}\p{N}\p{M}.'’@_\-/:ºª°]*/gu;
const chave = (palavra) => semAcento(palavra.toLocaleLowerCase('pt-BR')).replace(/[.:]+$/, '');
const comMaiuscula = (palavra) => /^\p{Lu}/u.test(palavra);
const naLista = (k) => VOCABULARIO.has(k) || SEMPRE.has(k);
// Conhecida: está na lista; ou é composta ("PRÓ-REITORIA", "CRM/MA") e todas as partes estão.
const conhecida = (palavra) => {
  const k = chave(palavra);
  return naLista(k) || (/[-/]/.test(k) && k.split(/[-/]/).every((parte) => !parte || naLista(parte)));
};

// Um número vira [NÚMERO ##/##/####]: só o formato, com os algarismos trocados por #. Se tiver letras que não
// sejam de unidade ("07h", "12º") nem da lista, vira só [NÚMERO], sem o formato.
function marcadorDoNumero(nucleo) {
  const letras = nucleo.match(/\p{L}+/gu) || [];
  const soUnidades = letras.every((letra) => UNIDADES.has(chave(letra)) || naLista(chave(letra)));
  return soUnidades ? `[NÚMERO ${nucleo.replace(/\p{N}/gu, '#')}]` : '[NÚMERO]';
}

// O que trocar num texto: [{ inicio, fim, texto }], só das palavras que viram marcador.
function trocasDoTexto(texto) {
  const palavras = [...texto.matchAll(PALAVRA)].map((achado) => {
    const original = achado[0];
    const final = original.match(/[.:]+$/)?.[0] || ''; // o ponto ou os dois-pontos depois da palavra ficam
    const nucleo = original.slice(0, original.length - final.length);
    let marcador = null;
    if (/@|^(www|https?)/i.test(original)) marcador = '[CONTATO]';
    else if (/\p{N}/u.test(original)) marcador = marcadorDoNumero(nucleo);
    else if (comMaiuscula(original) && !conhecida(original)) marcador = '[NOME]';
    return { inicio: achado.index, fim: achado.index + original.length, original, final, marcador };
  });
  // Nome completo: palavras com maiúscula seguidas, separadas só por espaço (ou coladas). Se uma vira [NOME],
  // as que também podem ser sobrenome viram junto ("Ana Campos" → "[NOME] [NOME]").
  let sequencia = [];
  const fecharSequencia = () => {
    if (sequencia.some((p) => p.marcador === '[NOME]')) {
      sequencia.filter((p) => TAMBEM_SOBRENOME.has(chave(p.original))).forEach((p) => { p.marcador = p.marcador || '[NOME]'; });
    }
    sequencia = [];
  };
  palavras.forEach((palavra, i) => {
    const anterior = palavras[i - 1];
    const separadas = anterior && !/^[  ]*$/.test(texto.slice(anterior.fim, palavra.inicio));
    const ligacao = LIGACOES.has(chave(palavra.original));
    if (separadas || ligacao || !comMaiuscula(palavra.original)) fecharSequencia();
    if (!ligacao && comMaiuscula(palavra.original)) sequencia.push(palavra);
  });
  fecharSequencia();
  return palavras.filter((p) => p.marcador).map((p) => ({ inicio: p.inicio, fim: p.fim, texto: `${p.marcador}${p.final}` }));
}

// Mascara pedaços de texto com estilos diferentes ({ texto, ... }), como os pedaços de um parágrafo do Word.
// A máscara olha o parágrafo inteiro: um nome partido em dois pedaços ("Joa" + "na") também some.
export function mascararTrechos(trechos) {
  const inteiro = trechos.map((t) => t.texto).join('');
  const trocas = trocasDoTexto(inteiro);
  let inicio = 0;
  return trechos.map((trecho) => {
    const fim = inicio + trecho.texto.length;
    let saida = '';
    let posicao = inicio;
    trocas.filter((troca) => troca.fim > inicio && troca.inicio < fim).forEach((troca) => {
      saida += inteiro.slice(posicao, Math.max(posicao, troca.inicio));
      if (troca.inicio >= inicio) saida += troca.texto; // o marcador fica no pedaço onde a palavra começa
      posicao = Math.min(fim, troca.fim);
    });
    saida += inteiro.slice(posicao, fim);
    inicio = fim;
    return { ...trecho, texto: saida };
  });
}

export const mascarar = (texto) => mascararTrechos([{ texto: String(texto ?? '') }])[0].texto;

// Leitor de XML pequeno (o suficiente para o XML do Word): devolve a árvore { nome, atributos, filhos, texto }.
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodificar = (texto) => texto.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (inteira, nome) => {
  if (nome[0] === '#') return String.fromCodePoint(nome[1].toLowerCase() === 'x' ? parseInt(nome.slice(2), 16) : Number(nome.slice(1)));
  return ENTIDADES[nome] ?? inteira;
});
function arvoreXml(xml) {
  const raiz = { nome: '#raiz', atributos: {}, filhos: [] };
  const pilha = [raiz];
  const MARCA = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (const [, cdata, fecha, nome, atributos, sozinha, texto] of xml.matchAll(MARCA)) {
    const atual = pilha[pilha.length - 1];
    if (cdata !== undefined) atual.filhos.push({ nome: '#texto', texto: cdata, filhos: [] });
    else if (texto !== undefined) atual.filhos.push({ nome: '#texto', texto: decodificar(texto), filhos: [] });
    else if (fecha) { if (pilha.length > 1) pilha.pop(); }
    else if (nome) {
      const no = { nome, atributos: {}, filhos: [] };
      for (const [, chaveDoAtributo, aspas, apostrofo] of atributos.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        no.atributos[chaveDoAtributo] = decodificar(aspas ?? apostrofo);
      }
      atual.filhos.push(no);
      if (!sozinha) pilha.push(no);
    }
  }
  return raiz;
}
const filhos = (no, nome) => (no ? no.filhos.filter((f) => f.nome === nome) : []);
const filho = (no, nome) => filhos(no, nome)[0] || null;
const valor = (no, nome = 'w:val') => (no ? no.atributos[nome] : undefined);
const ligado = (no) => Boolean(no) && !['0', 'false', 'off'].includes(String(valor(no) ?? 'true'));

// Medidas do Word → texto: vigésimos de ponto, meios pontos e "EMU".
const numero = (n, casas = 1) => String(Math.round(n * 10 ** casas) / 10 ** casas).replace('.', ',');
const mmDeVigesimos = (v) => `${numero(Number(v) / 20 * 25.4 / 72)} mm`;
const ptDeVigesimos = (v) => `${numero(Number(v) / 20)} pt`;
const mmDeEmu = (v) => numero(Number(v) / 36000);

// Os pedaços de texto de um parágrafo, com o estilo de cada um. Entra em links, campos e controles do Word;
// pula o que foi apagado com controle de alterações e a versão "de reserva" dos desenhos.
function trechosDoParagrafo(paragrafo) {
  const trechos = [];
  const andar = (no) => {
    if (['w:del', 'w:pPr', 'mc:Fallback', 'w:sdtPr', 'w:rPr'].includes(no.nome)) {
      if (no.nome === 'w:sdtPr') {
        const nomeDoCampo = valor(filho(no, 'w:alias')) || valor(filho(no, 'w:tag'));
        if (nomeDoCampo) trechos.push({ texto: `⟦campo: ${mascarar(nomeDoCampo)}⟧ `, especial: true });
      }
      return;
    }
    if (no.nome === 'w:r') {
      const rPr = filho(no, 'w:rPr');
      const estilo = {
        negrito: ligado(filho(rPr, 'w:b')),
        italico: ligado(filho(rPr, 'w:i')),
        sublinhado: Boolean(filho(rPr, 'w:u')) && valor(filho(rPr, 'w:u')) !== 'none',
        tamanho: valor(filho(rPr, 'w:sz')) ? Number(valor(filho(rPr, 'w:sz'))) / 2 : null,
        letra: valor(filho(rPr, 'w:rFonts'), 'w:ascii') || null,
        maiusculas: ligado(filho(rPr, 'w:caps')),
      };
      no.filhos.forEach((parte) => {
        if (parte.nome === 'w:t') trechos.push({ ...estilo, texto: parte.filhos.map((f) => f.texto || '').join('') });
        else if (parte.nome === 'w:tab') trechos.push({ ...estilo, texto: '→' });
        else if (parte.nome === 'w:br') trechos.push({ ...estilo, texto: valor(parte, 'w:type') === 'page' ? ' ⟨quebra de página⟩ ' : ' ⏎ ' });
        else if (parte.nome === 'w:noBreakHyphen') trechos.push({ ...estilo, texto: '-' });
        else if (parte.nome === 'w:instrText') trechos.push({ texto: ` ⟦código de campo: ${mascarar(parte.filhos.map((f) => f.texto || '').join('').trim())}⟧ `, especial: true });
        else if (parte.nome === 'w:drawing' || parte.nome === 'w:pict' || parte.nome === 'mc:AlternateContent') {
          trechos.push({ texto: ` ${descreverDesenho(parte)} `, especial: true });
        }
      });
      return;
    }
    no.filhos.forEach(andar);
  };
  paragrafo.filhos.forEach(andar);
  return trechos;
}

// Uma imagem ou caixa de texto: o tamanho (e a posição, se não estiver na linha do texto). A descrição e o nome
// da imagem não aparecem (podem ter o nome de alguém). O texto de uma caixa de texto aparece, mascarado.
function descreverDesenho(no) {
  const todos = [];
  const juntar = (n) => { if (n.nome === 'mc:Fallback') return; todos.push(n); n.filhos.forEach(juntar); };
  juntar(no);
  const extensao = todos.find((n) => n.nome === 'wp:extent');
  const ancora = todos.find((n) => n.nome === 'wp:anchor');
  const desloca = (eixo) => {
    const posicao = todos.find((n) => n.nome === `wp:position${eixo}`);
    const offset = posicao && filho(posicao, 'wp:posOffset');
    const alinhado = posicao && filho(posicao, 'wp:align');
    if (offset) return `${mmDeEmu(offset.filhos[0]?.texto || 0)} mm de ${valor(posicao, 'relativeFrom')}`;
    if (alinhado) return `${alinhado.filhos[0]?.texto} em ${valor(posicao, 'relativeFrom')}`;
    return '';
  };
  const caixas = todos.filter((n) => n.nome === 'w:txbxContent')
    .map((caixa) => filhos(caixa, 'w:p').map((p) => textoMascarado(trechosDoParagrafo(p))).join(' / '));
  const tamanho = extensao ? `${mmDeEmu(valor(extensao, 'cx'))} × ${mmDeEmu(valor(extensao, 'cy'))} mm` : 'sem tamanho';
  const onde = ancora ? `, solta na página: ${[desloca('H'), desloca('V')].filter(Boolean).join('; ')}` : ', na linha do texto';
  return `[IMAGEM ${tamanho}${onde}${caixas.length ? `; caixa de texto: ${caixas.join(' | ')}` : ''}]`;
}

// O texto de um parágrafo, mascarado, com **negrito** e _itálico_ marcados.
function textoMascarado(trechos) {
  const normais = trechos.filter((t) => !t.especial);
  const mascarados = mascararTrechos(normais);
  let i = 0;
  return trechos.map((trecho) => {
    if (trecho.especial) return trecho.texto; // já mascarado onde foi montado (só a parte que vem do documento)
    const { texto } = mascarados[i++];
    if (!texto.trim()) return texto;
    const [, antes, meio, depois] = texto.match(/^(\s*)([\s\S]*?)(\s*)$/);
    let marcado = meio;
    if (trecho.italico) marcado = `⟪${marcado}⟫`;
    if (trecho.negrito) marcado = `**${marcado}**`;
    return `${antes}${marcado}${depois}`;
  }).join('').replace(/\*\*(\s*)\*\*/g, '$1').replace(/⟫(\s*)⟪/g, '$1');
}

const ALINHAMENTOS = { center: 'centro', both: 'justificado', right: 'direita', end: 'direita', left: 'esquerda', start: 'esquerda', distribute: 'distribuído' };

// As características de um parágrafo, num colchete: alinhamento, letra, espaços e recuos.
function formatoDoParagrafo(paragrafo, trechos, estilos) {
  const pPr = filho(paragrafo, 'w:pPr');
  const partes = [];
  const estilo = valor(filho(pPr, 'w:pStyle'));
  if (estilo) partes.push(`estilo ${estilos.get(estilo) || estilo}`);
  const alinhamento = valor(filho(pPr, 'w:jc'));
  if (alinhamento) partes.push(ALINHAMENTOS[alinhamento] || alinhamento);
  const tamanhos = [...new Set(trechos.filter((t) => !t.especial && t.texto.trim() && t.tamanho).map((t) => t.tamanho))];
  if (tamanhos.length) partes.push(tamanhos.map((t) => `${numero(t)} pt`).join('/'));
  const letras = [...new Set(trechos.filter((t) => t.letra).map((t) => t.letra))];
  if (letras.length) partes.push(letras.join('/'));
  if (trechos.some((t) => t.sublinhado && t.texto.trim())) partes.push('sublinhado');
  if (trechos.some((t) => t.maiusculas && t.texto.trim())) partes.push('em maiúsculas');
  const espaco = filho(pPr, 'w:spacing');
  if (valor(espaco, 'w:before')) partes.push(`antes ${ptDeVigesimos(valor(espaco, 'w:before'))}`);
  if (valor(espaco, 'w:after')) partes.push(`depois ${ptDeVigesimos(valor(espaco, 'w:after'))}`);
  if (valor(espaco, 'w:line')) {
    const regra = valor(espaco, 'w:lineRule') || 'auto';
    partes.push(regra === 'auto' ? `entrelinha ${numero(Number(valor(espaco, 'w:line')) / 240, 2)}`
      : `linha ${regra === 'exact' ? 'exata' : 'mínima'} ${ptDeVigesimos(valor(espaco, 'w:line'))}`);
  }
  const recuo = filho(pPr, 'w:ind');
  [['w:left', 'recuo esquerdo'], ['w:start', 'recuo esquerdo'], ['w:right', 'recuo direito'], ['w:firstLine', 'recuo da 1ª linha'], ['w:hanging', 'recuo deslocado']]
    .forEach(([atributo, nome]) => { if (valor(recuo, atributo) && valor(recuo, atributo) !== '0') partes.push(`${nome} ${mmDeVigesimos(valor(recuo, atributo))}`); });
  if (filho(pPr, 'w:numPr')) partes.push('item de lista');
  if (filho(pPr, 'w:pageBreakBefore')) partes.push('começa página nova');
  if (filho(pPr, 'w:keepNext')) partes.push('junto do próximo');
  return partes.length ? `[${partes.join(' · ')}] ` : '';
}

function descreverParagrafo(paragrafo, estilos) {
  const trechos = trechosDoParagrafo(paragrafo);
  const texto = textoMascarado(trechos).trim();
  return `${formatoDoParagrafo(paragrafo, trechos, estilos)}${texto || '(vazio)'}`;
}

// Uma tabela: as larguras das colunas e, linha a linha, as células com o formato e o texto mascarado.
function descreverTabela(tabela, estilos, recuo) {
  const tblPr = filho(tabela, 'w:tblPr');
  const colunas = filhos(filho(tabela, 'w:tblGrid'), 'w:gridCol').map((c) => mmDeVigesimos(valor(c, 'w:w')).replace(' mm', ''));
  const linhas = filhos(tabela, 'w:tr');
  const bordas = filho(tblPr, 'w:tblBorders');
  const tiposDeBorda = bordas ? [...new Set(bordas.filhos.map((b) => valor(b)).filter(Boolean))].join('/') : 'do estilo';
  const larguraTotal = valor(filho(tblPr, 'w:tblW'), 'w:w');
  const saida = [`${recuo}TABELA: ${linhas.length} linhas × ${colunas.length} colunas; larguras (mm): ${colunas.join(', ')}`
    + `${larguraTotal && valor(filho(tblPr, 'w:tblW'), 'w:type') === 'dxa' ? `; largura total ${mmDeVigesimos(larguraTotal)}` : ''}`
    + `; bordas: ${tiposDeBorda}${valor(filho(tblPr, 'w:jc')) ? `; alinhada: ${ALINHAMENTOS[valor(filho(tblPr, 'w:jc'))] || valor(filho(tblPr, 'w:jc'))}` : ''}`];
  linhas.forEach((linha, l) => {
    const trPr = filho(linha, 'w:trPr');
    const altura = filho(trPr, 'w:trHeight');
    const cabecalho = filho(trPr, 'w:tblHeader') ? ', repete no alto de cada página' : '';
    saida.push(`${recuo}  linha ${l + 1}${altura ? ` (altura ${valor(altura, 'w:hRule') === 'exact' ? 'exata' : 'mínima'} ${mmDeVigesimos(valor(altura, 'w:val'))})` : ''}${cabecalho}:`);
    filhos(linha, 'w:tc').forEach((celula, c) => {
      const tcPr = filho(celula, 'w:tcPr');
      const detalhes = [];
      if (valor(filho(tcPr, 'w:gridSpan'))) detalhes.push(`ocupa ${valor(filho(tcPr, 'w:gridSpan'))} colunas`);
      if (filho(tcPr, 'w:vMerge')) detalhes.push(valor(filho(tcPr, 'w:vMerge')) === 'restart' ? 'junta com as de baixo' : 'continuação da de cima');
      const fundo = valor(filho(tcPr, 'w:shd'), 'w:fill');
      if (fundo && fundo !== 'auto') detalhes.push(`fundo ${fundo}`);
      if (valor(filho(tcPr, 'w:vAlign'))) detalhes.push(`vertical: ${valor(filho(tcPr, 'w:vAlign'))}`);
      if (filho(tcPr, 'w:tcBorders')) detalhes.push('bordas próprias');
      const conteudo = celula.filhos.flatMap((parte) => {
        if (parte.nome === 'w:p') return [descreverParagrafo(parte, estilos)];
        if (parte.nome === 'w:tbl') return [`\n${descreverTabela(parte, estilos, `${recuo}      `)}`];
        return [];
      });
      saida.push(`${recuo}    célula ${c + 1}${detalhes.length ? ` (${detalhes.join(', ')})` : ''}: ${conteudo.join(' / ')}`);
    });
  });
  return saida.join('\n');
}

// O corpo (ou um cabeçalho ou rodapé): os parágrafos e as tabelas, na ordem.
function descreverBloco(raizDoBloco, estilos) {
  const linhas = [];
  let n = 0;
  const andar = (no) => {
    no.filhos.forEach((parte) => {
      if (parte.nome === 'w:p') linhas.push(`${String(++n).padStart(3)}. ${descreverParagrafo(parte, estilos)}`);
      else if (parte.nome === 'w:tbl') linhas.push(descreverTabela(parte, estilos, `${String(++n).padStart(3)}. `));
      else if (['w:sdt', 'w:sdtContent', 'w:customXml'].includes(parte.nome)) andar(parte);
    });
  };
  andar(raizDoBloco);
  return linhas.join('\n');
}

function descreverPagina(secao) {
  const tamanho = filho(secao, 'w:pgSz');
  const margens = filho(secao, 'w:pgMar');
  const largura = Number(valor(tamanho, 'w:w'));
  const altura = Number(valor(tamanho, 'w:h'));
  const deitada = valor(tamanho, 'w:orient') === 'landscape' || largura > altura;
  const lados = [['w:top', 'em cima'], ['w:right', 'direita'], ['w:bottom', 'embaixo'], ['w:left', 'esquerda'], ['w:header', 'cabeçalho'], ['w:footer', 'rodapé']]
    .filter(([atributo]) => valor(margens, atributo) !== undefined)
    .map(([atributo, nome]) => `${nome} ${mmDeVigesimos(valor(margens, atributo))}`);
  return `Página: ${deitada ? 'deitada' : 'em pé'}, ${mmDeVigesimos(largura).replace(' mm', '')} × ${mmDeVigesimos(altura)}; margens: ${lados.join(', ')}.`;
}

// A letra e o tamanho padrão do documento, e o nome de cada estilo (para "estilo Título 1" em vez de um código).
function estilosDoDocumento(zip) {
  const raiz = arvoreXml(textoXml(zip, 'word/styles.xml') || '');
  const estilos = new Map();
  let padrao = '';
  let normal = '';
  const andar = (no) => {
    if (no.nome === 'w:style') {
      estilos.set(valor(no, 'w:styleId'), valor(filho(no, 'w:name')) || valor(no, 'w:styleId'));
      // O estilo Normal: a letra de todo parágrafo que não diz outra.
      if (valor(no, 'w:default') === '1' && valor(no, 'w:type') === 'paragraph') {
        const rPr = filho(no, 'w:rPr');
        const tamanho = valor(filho(rPr, 'w:sz'));
        const espaco = filho(filho(no, 'w:pPr'), 'w:spacing');
        normal = [valor(filho(rPr, 'w:rFonts'), 'w:ascii'), tamanho ? `${numero(Number(tamanho) / 2)} pt` : '',
          valor(espaco, 'w:after') ? `depois ${ptDeVigesimos(valor(espaco, 'w:after'))}` : '',
          valor(espaco, 'w:line') ? `entrelinha ${numero(Number(valor(espaco, 'w:line')) / 240, 2)}` : ''].filter(Boolean).join(' · ');
      }
    }
    if (no.nome === 'w:rPrDefault') {
      const rPr = filho(no, 'w:rPr');
      const letra = valor(filho(rPr, 'w:rFonts'), 'w:ascii');
      const tamanho = valor(filho(rPr, 'w:sz'));
      padrao = [letra, tamanho ? `${numero(Number(tamanho) / 2)} pt` : ''].filter(Boolean).join(' ');
    }
    no.filhos.forEach(andar);
  };
  andar(raiz);
  return { estilos, padrao: [padrao, normal && `estilo Normal: ${normal}`].filter(Boolean).join('; ') };
}

// Lê o arquivo número "posicao" (1, 2, 3...) da pasta, em ordem de nome, e devolve o texto da leitura mascarada.
export function lerModeloMascarado(pasta, posicao) {
  const arquivos = fs.readdirSync(pasta, { withFileTypes: true })
    .filter((item) => item.isFile() && !item.name.startsWith('~$') && ['.docx', '.xlsx'].includes(path.extname(item.name).toLowerCase()))
    .map((item) => item.name)
    .sort((a, b) => a.localeCompare(b));
  const id = `arquivo_${posicao}`;
  const nome = arquivos[posicao - 1];
  if (!nome) throw new Error(`Não há ${id} nessa pasta.`);
  if (path.extname(nome).toLowerCase() !== '.docx') throw new Error(`${id} não é um .docx: a leitura mascarada só lê documentos do Word.`);

  const zip = abrirZip(fs.readFileSync(path.join(pasta, nome)));
  const documento = arvoreXml(textoXml(zip, 'word/document.xml'));
  const corpo = filho(filho(documento, 'w:document'), 'w:body');
  if (!corpo) throw new Error(`${id}: o documento principal não foi encontrado.`);
  const { estilos, padrao } = estilosDoDocumento(zip);
  const secoes = [];
  const acharSecoes = (no) => { if (no.nome === 'w:sectPr') secoes.push(no); no.filhos.forEach(acharSecoes); };
  acharSecoes(corpo);

  const partes = [
    `${id} (DOCX), leitura mascarada: nomes → [NOME], números → [NÚMERO], e-mails e sites → [CONTATO]. **negrito**, ⟪itálico⟫.`,
    ...secoes.map(descreverPagina),
    padrao ? `Letra padrão: ${padrao}.` : '',
  ];
  zip.nomes.filter((n) => /^word\/(header|footer)\d+\.xml$/.test(n)).sort().forEach((parte) => {
    const raiz = arvoreXml(textoXml(zip, parte));
    const bloco = raiz.filhos.find((f) => f.nome === 'w:hdr' || f.nome === 'w:ftr');
    partes.push(`\n${parte.includes('header') ? 'CABEÇALHO' : 'RODAPÉ'} (${path.posix.basename(parte, '.xml')}):\n${bloco ? descreverBloco(bloco, estilos) : '(vazio)'}`);
  });
  partes.push(`\nCORPO:\n${descreverBloco(corpo, estilos)}`);
  return `${partes.filter(Boolean).join('\n')}\n`;
}

// Rodando pelo terminal: node ferramentas/ler-modelo-mascarado.js <pasta> <número do arquivo>
const esteArquivo = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === esteArquivo.toLowerCase()) {
  const [pasta, posicao] = process.argv.slice(2);
  if (!pasta || !/^\d+$/.test(posicao || '')) {
    console.error('Uso: node ferramentas/ler-modelo-mascarado.js <pasta> <número do arquivo, como 4>');
    process.exitCode = 1;
  } else {
    try {
      process.stdout.write(lerModeloMascarado(pasta, Number(posicao)));
    } catch (erro) {
      // A mensagem nunca leva o nome do arquivo nem o conteúdo.
      console.error(erro.message.startsWith('arquivo_') || erro.message.startsWith('Não há') ? erro.message : 'Não foi possível ler o modelo.');
      process.exitCode = 1;
    }
  }
}
