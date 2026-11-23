// Inspeciona a estrutura de arquivos .docx e .xlsx sem devolver conteúdo, nomes internos ou metadados pessoais.
// Use de preferência com uma pasta inteira, para nem os nomes dos arquivos aparecerem no comando:
//   node ferramentas/inspecionar-estrutura.js dados-reais --saida dados-reais/estrutura-sanitizada.json
//
// O relatório identifica os documentos apenas como arquivo_1, arquivo_2... e as planilhas como planilha_1,
// planilha_2... O script lê localmente o ZIP/XML do Office, mas só grava contagens e características estruturais.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const FORMATOS = new Set(['.docx', '.xlsx']);
const MAX_DOCUMENTOS = 100;
const MAX_ARQUIVO = 512 * 1024 * 1024;
const MAX_ENTRADAS = 10000;
const MAX_TOTAL_DESCOMPACTADO = 256 * 1024 * 1024;
const MAX_PARTE = 64 * 1024 * 1024;
const ASSINATURA_LOCAL = 0x04034b50;
const ASSINATURA_CENTRAL = 0x02014b50;
const ASSINATURA_FIM = 0x06054b50;

class ErroEstrutura extends Error {}

const falhar = (mensagem) => { throw new ErroEstrutura(mensagem); };
const dentro = (valor, minimo, maximo) => Number.isInteger(valor) && valor >= minimo && valor <= maximo;

// Lê somente o índice do ZIP. As partes são descompactadas sob demanda e nunca são gravadas no disco.
export function abrirZip(bytes) {
  if (bytes.length < 22) falhar('O arquivo não tem uma estrutura Office válida.');
  const inicioDaBusca = Math.max(0, bytes.length - 22 - 0xffff);
  let fim = -1;
  for (let i = bytes.length - 22; i >= inicioDaBusca; i--) {
    if (bytes.readUInt32LE(i) === ASSINATURA_FIM) {
      fim = i;
      break;
    }
  }
  if (fim < 0) falhar('O arquivo não tem uma estrutura Office válida.');

  const quantidade = bytes.readUInt16LE(fim + 10);
  const tamanhoCentral = bytes.readUInt32LE(fim + 12);
  const inicioCentral = bytes.readUInt32LE(fim + 16);
  if (quantidade === 0xffff || tamanhoCentral === 0xffffffff || inicioCentral === 0xffffffff) {
    falhar('Arquivos Office maiores que 4 GB não são aceitos por este inspetor.');
  }
  if (quantidade > MAX_ENTRADAS || !dentro(inicioCentral, 0, bytes.length)
    || !dentro(inicioCentral + tamanhoCentral, inicioCentral, fim)) {
    falhar('O arquivo Office tem um índice inválido ou grande demais.');
  }

  const entradas = new Map();
  let posicao = inicioCentral;
  let totalDescompactado = 0;
  for (let i = 0; i < quantidade; i++) {
    if (posicao + 46 > bytes.length || bytes.readUInt32LE(posicao) !== ASSINATURA_CENTRAL) {
      falhar('O arquivo Office tem um índice inválido.');
    }
    const flags = bytes.readUInt16LE(posicao + 8);
    const metodo = bytes.readUInt16LE(posicao + 10);
    const comprimido = bytes.readUInt32LE(posicao + 20);
    const descompactado = bytes.readUInt32LE(posicao + 24);
    const nomeTamanho = bytes.readUInt16LE(posicao + 28);
    const extraTamanho = bytes.readUInt16LE(posicao + 30);
    const comentarioTamanho = bytes.readUInt16LE(posicao + 32);
    const local = bytes.readUInt32LE(posicao + 42);
    const proxima = posicao + 46 + nomeTamanho + extraTamanho + comentarioTamanho;
    if (proxima > bytes.length || comprimido === 0xffffffff || descompactado === 0xffffffff) {
      falhar('O arquivo Office tem uma entrada inválida.');
    }
    if (flags & 1) falhar('Arquivos Office protegidos por senha não podem ser inspecionados.');
    if (![0, 8].includes(metodo)) falhar('O arquivo usa uma compressão não suportada.');

    const nome = bytes.subarray(posicao + 46, posicao + 46 + nomeTamanho).toString('utf8').replaceAll('\\', '/');
    totalDescompactado += descompactado;
    if (totalDescompactado > MAX_TOTAL_DESCOMPACTADO || descompactado > MAX_PARTE) {
      falhar('O arquivo Office é grande demais para uma inspeção segura.');
    }
    if (descompactado > 10 * 1024 * 1024 && descompactado > Math.max(1, comprimido) * 1000) {
      falhar('O arquivo Office tem uma taxa de compressão insegura.');
    }
    entradas.set(nome, { metodo, comprimido, descompactado, local });
    posicao = proxima;
  }

  function ler(nome) {
    const entrada = entradas.get(nome);
    if (!entrada) return null;
    const { local, comprimido, descompactado, metodo } = entrada;
    if (local + 30 > bytes.length || bytes.readUInt32LE(local) !== ASSINATURA_LOCAL) {
      falhar('O arquivo Office tem uma entrada inválida.');
    }
    const nomeTamanho = bytes.readUInt16LE(local + 26);
    const extraTamanho = bytes.readUInt16LE(local + 28);
    const inicio = local + 30 + nomeTamanho + extraTamanho;
    const fimDosDados = inicio + comprimido;
    if (!dentro(inicio, 0, bytes.length) || !dentro(fimDosDados, inicio, bytes.length)) {
      falhar('O arquivo Office tem uma entrada inválida.');
    }
    let resultado;
    try {
      const conteudo = bytes.subarray(inicio, fimDosDados);
      resultado = metodo === 0 ? Buffer.from(conteudo) : inflateRawSync(conteudo);
    } catch {
      falhar('Uma parte do arquivo Office não pôde ser descompactada.');
    }
    if (resultado.length !== descompactado) falhar('Uma parte do arquivo Office está incompleta.');
    return resultado;
  }

  return { nomes: [...entradas.keys()], ler };
}

export function textoXml(zip, nome) {
  const conteudo = zip.ler(nome);
  if (!conteudo) return '';
  if (conteudo[0] === 0xff && conteudo[1] === 0xfe) return conteudo.subarray(2).toString('utf16le');
  return conteudo.toString('utf8');
}

const regexSeguro = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const contarTag = (xml, tag) => (xml.match(new RegExp(`<${regexSeguro(tag)}(?=[\\s/>])`, 'g')) || []).length;
const contar = (xml, expressao) => (xml.match(expressao) || []).length;

function partes(zip, expressao) {
  return zip.nomes.filter((nome) => expressao.test(nome));
}

function tiposDeMidia(nomes, prefixo) {
  const aceitos = new Set(['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff', 'svg', 'emf', 'wmf']);
  const tipos = {};
  nomes.filter((nome) => nome.startsWith(prefixo) && !nome.endsWith('/')).forEach((nome) => {
    const extensao = path.posix.extname(nome).slice(1).toLowerCase();
    const tipo = aceitos.has(extensao) ? extensao : 'outro';
    tipos[tipo] = (tipos[tipo] || 0) + 1;
  });
  return { quantidade: Object.values(tipos).reduce((total, quantidade) => total + quantidade, 0), tipos };
}

function inspecionarDocx(zip) {
  const documento = textoXml(zip, 'word/document.xml');
  if (!documento) falhar('O DOCX não contém o documento principal esperado.');
  const estilos = textoXml(zip, 'word/styles.xml');
  const comentarios = textoXml(zip, 'word/comments.xml');
  const notas = textoXml(zip, 'word/footnotes.xml');
  const notasFinais = textoXml(zip, 'word/endnotes.xml');
  const cabecalhos = partes(zip, /^word\/header\d+\.xml$/);
  const rodapes = partes(zip, /^word\/footer\d+\.xml$/);
  const camposComplexos = contar(documento, /<w:fldChar(?=[\s>])[^>]*\bw:fldCharType\s*=\s*["']begin["']/g);
  return {
    paragrafos: contarTag(documento, 'w:p'),
    tabelas: contarTag(documento, 'w:tbl'),
    linhasDeTabela: contarTag(documento, 'w:tr'),
    celulasDeTabela: contarTag(documento, 'w:tc'),
    secoes: contarTag(documento, 'w:sectPr'),
    quebrasDePagina: contar(documento, /<w:br(?=[\s>])[^>]*\bw:type\s*=\s*["']page["']/g),
    links: contarTag(documento, 'w:hyperlink'),
    campos: contarTag(documento, 'w:fldSimple') + camposComplexos,
    controlesDeConteudo: contarTag(documento, 'w:sdt'),
    estilos: contarTag(estilos, 'w:style'),
    cabecalhos: cabecalhos.length,
    rodapes: rodapes.length,
    comentarios: contarTag(comentarios, 'w:comment'),
    notasDeRodape: contarTag(notas, 'w:footnote'),
    notasFinais: contarTag(notasFinais, 'w:endnote'),
    imagens: tiposDeMidia(zip.nomes, 'word/media/'),
    objetosIncorporados: partes(zip, /^word\/embeddings\/[^/]+$/).length,
    possuiMacros: zip.nomes.some((nome) => nome.toLowerCase().endsWith('/vbaproject.bin')),
    observacao: 'A quantidade final de páginas depende da renderização no Word e não é lida pelo inspetor.',
  };
}

function colunaNumero(letras) {
  return [...letras.toUpperCase()].reduce((total, letra) => total * 26 + letra.charCodeAt(0) - 64, 0);
}

function dimensaoDaReferencia(referencia) {
  const celulas = [...String(referencia || '').matchAll(/\$?([A-Z]+)\$?(\d+)/gi)]
    .map(([, coluna, linha]) => ({ coluna: colunaNumero(coluna), linha: Number(linha) }))
    .filter(({ coluna, linha }) => coluna > 0 && linha > 0);
  if (!celulas.length) return null;
  const linhas = celulas.map((celula) => celula.linha);
  const colunas = celulas.map((celula) => celula.coluna);
  return {
    linhas: Math.max(...linhas) - Math.min(...linhas) + 1,
    colunas: Math.max(...colunas) - Math.min(...colunas) + 1,
  };
}

function dimensaoDaPlanilha(xml) {
  const tag = xml.match(/<dimension(?=[\s>])[^>]*>/)?.[0] || '';
  const referencia = tag.match(/\bref\s*=\s*["']([^"']+)["']/)?.[1];
  return dimensaoDaReferencia(referencia);
}

function contarNaSecao(xml, secao, tag) {
  const corpo = xml.match(new RegExp(`<${secao}(?=[\\s>])[^>]*>([\\s\\S]*?)<\/${secao}>`))?.[1] || '';
  return contarTag(corpo, tag);
}

function inspecionarXlsx(zip) {
  const workbook = textoXml(zip, 'xl/workbook.xml');
  if (!workbook) falhar('O XLSX não contém a pasta de trabalho esperada.');
  const nomesDasPlanilhas = partes(zip, /^xl\/worksheets\/[^/]+\.xml$/).sort((a, b) => a.localeCompare(b));
  const planilhas = nomesDasPlanilhas.map((nome, indice) => {
    const xml = textoXml(zip, nome);
    return {
      id: `planilha_${indice + 1}`,
      dimensao: dimensaoDaPlanilha(xml),
      linhas: contarTag(xml, 'row'),
      celulas: contarTag(xml, 'c'),
      celulasComEstilo: contar(xml, /<c(?=[\s>])[^>]*\bs\s*=\s*["'][^"']*["']/g),
      formulas: contarTag(xml, 'f'),
      mesclagens: contarTag(xml, 'mergeCell'),
      validacoes: contarTag(xml, 'dataValidation'),
      links: contarTag(xml, 'hyperlink'),
      desenhos: contarTag(xml, 'drawing'),
    };
  });
  const estilos = textoXml(zip, 'xl/styles.xml');
  const compartilhadas = textoXml(zip, 'xl/sharedStrings.xml');
  return {
    planilhas,
    planilhasOcultas: contar(workbook, /<sheet(?=[\s>])[^>]*\bstate\s*=\s*["'](?:hidden|veryHidden)["']/g),
    nomesDefinidos: contarTag(workbook, 'definedName'),
    stringsCompartilhadas: contarTag(compartilhadas, 'si'),
    formatosDeCelula: contarNaSecao(estilos, 'cellXfs', 'xf'),
    fontes: contarNaSecao(estilos, 'fonts', 'font'),
    preenchimentos: contarNaSecao(estilos, 'fills', 'fill'),
    bordas: contarNaSecao(estilos, 'borders', 'border'),
    tabelas: partes(zip, /^xl\/tables\/[^/]+\.xml$/).length,
    graficos: partes(zip, /^xl\/charts\/[^/]+\.xml$/).length,
    tabelasDinamicas: partes(zip, /^xl\/pivotTables\/[^/]+\.xml$/).length,
    vinculosExternos: partes(zip, /^xl\/externalLinks\/[^/]+\.xml$/).length,
    comentarios: partes(zip, /^xl\/comments\d*\.xml$/).length,
    imagens: tiposDeMidia(zip.nomes, 'xl/media/'),
    objetosIncorporados: partes(zip, /^xl\/embeddings\/[^/]+$/).length,
    possuiMacros: zip.nomes.some((nome) => nome.toLowerCase().endsWith('/vbaproject.bin')),
  };
}

export function inspecionarArquivo(caminho, id = 'arquivo_1') {
  const extensao = path.extname(caminho).toLowerCase();
  if (!FORMATOS.has(extensao)) falhar(`${id}: o formato não é DOCX nem XLSX.`);
  let bytes;
  try {
    const tamanho = fs.statSync(caminho).size;
    if (tamanho > MAX_ARQUIVO) falhar(`${id}: o arquivo é grande demais para uma inspeção segura.`);
    bytes = fs.readFileSync(caminho);
  } catch (erro) {
    if (erro instanceof ErroEstrutura) throw erro;
    falhar(`${id}: o arquivo não pôde ser lido.`);
  }
  let zip;
  try {
    zip = abrirZip(bytes);
  } catch (erro) {
    const motivo = erro instanceof ErroEstrutura ? erro.message : 'O arquivo não pôde ser inspecionado.';
    falhar(`${id}: ${motivo}`);
  }
  return {
    id,
    formato: extensao === '.docx' ? 'DOCX' : 'XLSX',
    tamanhoEmBytes: bytes.length,
    estrutura: extensao === '.docx' ? inspecionarDocx(zip) : inspecionarXlsx(zip),
  };
}

function arquivosDaEntrada(entrada) {
  let situacao;
  try {
    situacao = fs.statSync(entrada);
  } catch {
    falhar('A entrada não pôde ser aberta.');
  }
  if (situacao.isFile()) return [entrada];
  if (!situacao.isDirectory()) falhar('A entrada precisa ser um arquivo ou uma pasta.');
  let itens;
  try {
    itens = fs.readdirSync(entrada, { withFileTypes: true });
  } catch {
    falhar('A pasta não pôde ser lida.');
  }
  return itens
    .filter((item) => item.isFile() && !item.name.startsWith('~$') && FORMATOS.has(path.extname(item.name).toLowerCase()))
    .map((item) => path.join(entrada, item.name))
    .sort((a, b) => a.localeCompare(b));
}

export function inspecionarCaminho(entrada) {
  const arquivos = arquivosDaEntrada(entrada);
  if (!arquivos.length) falhar('Nenhum arquivo DOCX ou XLSX foi encontrado na entrada.');
  if (arquivos.length > MAX_DOCUMENTOS) falhar(`A entrada tem mais de ${MAX_DOCUMENTOS} documentos; divida a inspeção em pastas menores.`);
  return {
    versao: 1,
    conteudoExposto: false,
    nomesOriginaisExpostos: false,
    metadadosPessoaisExpostos: false,
    arquivos: arquivos.map((arquivo, indice) => inspecionarArquivo(arquivo, `arquivo_${indice + 1}`)),
  };
}

function argumentosDaLinhaDeComando(argumentos) {
  const restantes = [...argumentos];
  const posicaoSaida = restantes.indexOf('--saida');
  let saida = null;
  if (posicaoSaida >= 0) {
    saida = restantes[posicaoSaida + 1] || null;
    restantes.splice(posicaoSaida, 2);
  }
  if (restantes.length !== 1 || (posicaoSaida >= 0 && !saida)) {
    falhar('Uso: node ferramentas/inspecionar-estrutura.js <arquivo-ou-pasta> [--saida relatorio.json]');
  }
  if (saida && path.extname(saida).toLowerCase() !== '.json') falhar('O relatório de saída precisa terminar em .json.');
  return { entrada: restantes[0], saida };
}

const esteArquivo = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === esteArquivo.toLowerCase()) {
  try {
    const { entrada, saida } = argumentosDaLinhaDeComando(process.argv.slice(2));
    const relatorio = `${JSON.stringify(inspecionarCaminho(entrada), null, 2)}\n`;
    if (saida) {
      fs.writeFileSync(saida, relatorio, 'utf8');
      console.log('Relatório estrutural sanitizado gravado.');
    } else {
      process.stdout.write(relatorio);
    }
  } catch (erro) {
    const mensagem = erro instanceof ErroEstrutura ? erro.message : 'Não foi possível gerar o relatório sanitizado.';
    console.error(mensagem);
    process.exitCode = 1;
  }
}
