// Escritor de Word: monta o arquivo .docx aqui mesmo, sem biblioteca, para o navegador baixar.
//
// Um .docx é um zip com alguns arquivos XML dentro (o texto, os estilos, as ligações entre eles) e as imagens.
// Este arquivo tem as peças para escrever cada parte:
//   paragrafoDocx() e tabelaDocx()  → um parágrafo e uma tabela, na língua do Word
//   montarDocx()                    → junta o corpo (e o cabeçalho e o rodapé, se houver) com as outras partes
//                                     e devolve os bytes do .docx
//   montarZip()                     → o zip (sem compactar: os arquivos ficam maiores, mas o código fica simples)
// As medidas chegam em pontos (use mm() do pdf.js para converter). Nada aqui mexe na página nem nos dados.

// O Word mede a folha em vigésimos de ponto, a letra em meios pontos e as imagens em "EMU" (12700 por ponto).
const vigesimos = (pontos) => Math.round(pontos * 20);
const meiosPontos = (pontos) => Math.round(pontos * 2);
const emu = (pontos) => Math.round(pontos * 12700);
const hexDaCor = (cor) => String(cor).replace('#', '').toUpperCase(); // '#ff0000' → 'FF0000'

const ID_DA_IMAGEM = 'rId3'; // o nome da ligação do documento com a imagem (word/media/logo.png)

// Protege um texto antes de colocá-lo no XML (o mesmo que escapar() faz para o HTML) e tira as letras de
// controle, que o Word não aceita.
// eslint-disable-next-line no-control-regex
const LETRAS_PROIBIDAS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
const ENTIDADES_XML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escaparXml = (texto) => String(texto ?? '').replace(LETRAS_PROIBIDAS, '').replace(/[&<>"]/g, (letra) => ENTIDADES_XML[letra]);

const trecho = (texto) => (texto ? `<w:t xml:space="preserve">${escaparXml(texto)}</w:t>` : '');

// Uma linha de texto. O que está entre parênteses no fim, como o horário "(07-11H)", não pode se partir em duas
// linhas: lá dentro, o hífen e o espaço são trocados pelos "que não quebram" do Word.
function linhaDeTexto(linha) {
  const texto = String(linha ?? '');
  const horario = texto.match(/\(([^)]*)\)$/);
  if (!horario) return trecho(texto);
  return trecho(texto.slice(0, horario.index)) + horario[0].replace(/ /g, ' ').split('-').map(trecho).join('<w:noBreakHyphen/>');
}

// Um parágrafo.
//   linhas: os textos, um por linha (dentro do mesmo parágrafo)
//   tamanho, negrito, cor: a letra
//   letra: o nome da letra (sem ela, a do documento, Arial)
//   alinhar: 'meio', 'direita', 'justificado' ou 'esquerda'
//   alturaDaLinha: altura exata de cada linha, em pontos (sem ela, o Word escolhe)
//   entrelinha: altura proporcional da linha (1,5 = "1,5 linha"), quando não há alturaDaLinha
//   antes, depois: espaço em cima e embaixo, em pontos
//   recuoEsquerdo, recuoPrimeiraLinha: recuos, em pontos
//   tabDireita: posição (em pontos, a partir da margem) de uma tabulação alinhada à direita
//   novaPagina: o parágrafo começa uma página nova
//   imagem: { largura, altura (em pontos), descricao } para pôr a imagem do documento (a logo) no parágrafo;
//           com solta: { x, y } (em pontos), ela flutua nessa posição sem empurrar o texto
//   trechos: no lugar de "linhas", pedaços com estilos próprios: { texto, negrito, tamanho, cor, letra },
//            { tab: true } (pula até a tabulação) ou { campo: 'PAGE', texto: '1' } (um campo do Word, como o número da página)
export function paragrafoDocx({
  linhas = [], tamanho = 8.5, negrito = false, cor = null, letra: nomeDaLetra = null, alinhar = 'esquerda',
  alturaDaLinha = null, entrelinha = null, antes = 0, depois = 0, novaPagina = false, imagem = null,
  trechos = null, recuoEsquerdo = 0, recuoPrimeiraLinha = 0, tabDireita = null, manterComProximo = false,
} = {}) {
  const letraDe = (opcoes = {}) => {
    const emNegrito = opcoes.negrito ?? negrito;
    const naCor = opcoes.cor ?? cor;
    const noTamanho = opcoes.tamanho ?? tamanho;
    const naLetra = opcoes.letra ?? nomeDaLetra;
    const fonte = naLetra ? `<w:rFonts w:ascii="${escaparXml(naLetra)}" w:hAnsi="${escaparXml(naLetra)}" w:cs="${escaparXml(naLetra)}"/>` : '';
    return `${fonte}${emNegrito ? '<w:b/><w:bCs/>' : ''}${naCor ? `<w:color w:val="${hexDaCor(naCor)}"/>` : ''}`
      + `<w:sz w:val="${meiosPontos(noTamanho)}"/><w:szCs w:val="${meiosPontos(noTamanho)}"/>`;
  };
  const letra = letraDe();
  let altura = alturaDaLinha ? ` w:line="${Math.max(1, vigesimos(alturaDaLinha))}" w:lineRule="exact"` : '';
  if (!alturaDaLinha && entrelinha && entrelinha !== 1) altura = ` w:line="${Math.round(240 * entrelinha)}" w:lineRule="auto"`;
  const alinhamento = { meio: 'center', direita: 'right', justificado: 'both' }[alinhar];
  const recuos = [recuoEsquerdo ? `w:left="${vigesimos(recuoEsquerdo)}"` : '', recuoPrimeiraLinha ? `w:firstLine="${vigesimos(recuoPrimeiraLinha)}"` : '']
    .filter(Boolean).join(' ');
  const propriedades = `<w:pPr>${novaPagina ? '<w:pageBreakBefore/>' : ''}`
    + `${manterComProximo ? '<w:keepNext/>' : ''}`
    + `${tabDireita ? `<w:tabs><w:tab w:val="right" w:pos="${vigesimos(tabDireita)}"/></w:tabs>` : ''}`
    + `<w:spacing w:before="${vigesimos(antes)}" w:after="${vigesimos(depois)}"${altura}/>`
    + `${recuos ? `<w:ind ${recuos}/>` : ''}`
    + `${alinhamento ? `<w:jc w:val="${alinhamento}"/>` : ''}<w:rPr>${letra}</w:rPr></w:pPr>`;
  const texto = linhas.map((linha, i) => `${i ? '<w:br/>' : ''}${linhaDeTexto(linha)}`).join('');
  const execucao = (item) => {
    if (item.tab) return '<w:r><w:tab/></w:r>';
    const corrida = `<w:r><w:rPr>${letraDe(item)}</w:rPr>${linhaDeTexto(item.texto)}</w:r>`;
    return item.campo ? `<w:fldSimple w:instr=" ${escaparXml(item.campo)} ">${corrida}</w:fldSimple>` : corrida;
  };
  const execucoes = Array.isArray(trechos)
    ? trechos.map(execucao).join('')
    : (texto ? `<w:r><w:rPr>${letra}</w:rPr>${texto}</w:r>` : '');
  return `<w:p>${propriedades}${imagem ? desenhoDaImagem(imagem) : ''}${execucoes}</w:p>`;
}

// A imagem do documento num parágrafo: na linha do texto ou, com "solta", flutuando sem empurrar o texto
// (x a partir da margem esquerda, y a partir do alto do parágrafo, em pontos), como a logo do cabeçalho dos modelos.
function desenhoDaImagem(imagem) {
  const tamanho = `<wp:extent cx="${emu(imagem.largura)}" cy="${emu(imagem.altura)}"/>`;
  const nome = `<wp:docPr id="1" name="Imagem" descr="${escaparXml(imagem.descricao)}"/>`;
  const figura = '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>'
    + '<pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr>'
    + `<pic:blipFill><a:blip r:embed="${ID_DA_IMAGEM}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
    + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(imagem.largura)}" cy="${emu(imagem.altura)}"/></a:xfrm>`
    + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>';
  if (!imagem.solta) return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">${tamanho}${nome}${figura}</wp:inline></w:drawing></w:r>`;
  return '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">'
    + '<wp:simplePos x="0" y="0"/>'
    + `<wp:positionH relativeFrom="column"><wp:posOffset>${emu(imagem.solta.x)}</wp:posOffset></wp:positionH>`
    + `<wp:positionV relativeFrom="paragraph"><wp:posOffset>${emu(imagem.solta.y)}</wp:posOffset></wp:positionV>`
    + `${tamanho}<wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>${nome}<wp:cNvGraphicFramePr/>${figura}</wp:anchor></w:drawing></w:r>`;
}

// Parágrafo vazio e baixinho (1 ponto): o Word exige um parágrafo em toda célula e entre duas tabelas.
const PARAGRAFO_MINIMO = paragrafoDocx({ tamanho: 1, alturaDaLinha: 1 });

const LADOS = ['top', 'left', 'bottom', 'right'];
const traco = (lado, cor, pontos) => `<w:${lado} w:val="single" w:sz="${Math.round(pontos * 8)}" w:space="0" w:color="${hexDaCor(cor)}"/>`;
const medida = (lado, pontos) => `<w:${lado} w:w="${vigesimos(pontos)}" w:type="dxa"/>`;

// Uma tabela.
//   colunas: a largura de cada coluna da grade, em pontos
//   linhas: [{ altura (mínima, em pontos), alturaExata, cabecalho (repete na página seguinte), celulas }]
//   cada célula: { colunas (quantas ocupa), juncao: 'inicio' | 'continua' (célula que ocupa várias linhas),
//                  fundo, contorno (cor de uma moldura grossa), margem: [em cima e embaixo, dos lados], paragrafos: [XML] }
//     Cada linha precisa fechar a grade: onde uma célula de cima continua, entra uma célula com juncao: 'continua'.
//   borda: a cor das linhas da tabela (sem ela, a tabela não tem linhas)
export function tabelaDocx({ colunas, linhas, borda = null, espessura = 0.75 }) {
  // Os cantos das colunas, em vigésimos de ponto. Arredondar os cantos (e não cada largura) evita que a soma desande.
  const cantos = colunas.reduce((lista, largura) => [...lista, lista[lista.length - 1] + largura], [0]).map(vigesimos);
  const bordas = borda
    ? [...LADOS, 'insideH', 'insideV'].map((lado) => traco(lado, borda, espessura)).join('')
    : [...LADOS, 'insideH', 'insideV'].map((lado) => `<w:${lado} w:val="nil"/>`).join('');

  const linhasXml = linhas.map((linha) => {
    let coluna = 0;
    const celulas = linha.celulas.map((celula) => {
      const ocupa = celula.colunas || 1;
      const largura = cantos[coluna + ocupa] - cantos[coluna];
      coluna += ocupa;
      const [emCima, doLado] = celula.margem || [0, 0];
      const juncao = { inicio: '<w:vMerge w:val="restart"/>', continua: '<w:vMerge/>' }[celula.juncao] || '';
      const propriedades = `<w:tcW w:w="${largura}" w:type="dxa"/>${ocupa > 1 ? `<w:gridSpan w:val="${ocupa}"/>` : ''}${juncao}`
        + `${celula.contorno ? `<w:tcBorders>${LADOS.map((lado) => traco(lado, celula.contorno, 1.5)).join('')}</w:tcBorders>` : ''}`
        + `${celula.fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${hexDaCor(celula.fundo)}"/>` : ''}`
        + `<w:tcMar>${medida('top', emCima)}${medida('left', doLado)}${medida('bottom', emCima)}${medida('right', doLado)}</w:tcMar>`
        + '<w:vAlign w:val="center"/>';
      const paragrafos = (celula.paragrafos || []).join('') || PARAGRAFO_MINIMO;
      return `<w:tc><w:tcPr>${propriedades}</w:tcPr>${paragrafos}</w:tc>`;
    }).join('');
    const altura = linha.altura ? `<w:trHeight w:val="${vigesimos(linha.altura)}" w:hRule="${linha.alturaExata ? 'exact' : 'atLeast'}"/>` : '';
    return `<w:tr><w:trPr><w:cantSplit/>${altura}${linha.cabecalho ? '<w:tblHeader/>' : ''}</w:trPr>${celulas}</w:tr>`;
  }).join('');

  return `<w:tbl><w:tblPr><w:tblW w:w="${cantos[cantos.length - 1]}" w:type="dxa"/><w:jc w:val="center"/>`
    + `<w:tblBorders>${bordas}</w:tblBorders><w:tblLayout w:type="fixed"/>`
    + `<w:tblCellMar>${LADOS.map((lado) => medida(lado, 0)).join('')}</w:tblCellMar></w:tblPr>`
    + `<w:tblGrid>${colunas.map((_, i) => `<w:gridCol w:w="${cantos[i + 1] - cantos[i]}"/>`).join('')}</w:tblGrid>`
    + `${linhasXml}</w:tbl>`;
}

// As partes fixas do .docx ---------------------------------------------------------------------------------------

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const PACOTE = 'http://schemas.openxmlformats.org/package/2006';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const TIPO_WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

// A lista do que há no zip e de que tipo é cada coisa.
const tipos = (temImagem, temCabecalho, temRodape) => `${XML}<Types xmlns="${PACOTE}/content-types">`
  + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
  + '<Default Extension="xml" ContentType="application/xml"/>'
  + `${temImagem ? '<Default Extension="png" ContentType="image/png"/>' : ''}`
  + `<Override PartName="/word/document.xml" ContentType="${TIPO_WORD}.document.main+xml"/>`
  + `<Override PartName="/word/styles.xml" ContentType="${TIPO_WORD}.styles+xml"/>`
  + `<Override PartName="/word/settings.xml" ContentType="${TIPO_WORD}.settings+xml"/>`
  + `${temCabecalho ? `<Override PartName="/word/header1.xml" ContentType="${TIPO_WORD}.header+xml"/>` : ''}`
  + `${temRodape ? `<Override PartName="/word/footer1.xml" ContentType="${TIPO_WORD}.footer+xml"/>` : ''}`
  + '</Types>';

// As ligações: do pacote com o documento; do documento com os estilos, as opções, a imagem, o cabeçalho e o rodapé;
// e do cabeçalho com a imagem (cada parte tem as suas ligações, então a logo do cabeçalho tem a dela).
const ID_DO_CABECALHO = 'rId4';
const ID_DO_RODAPE = 'rId5';
const ligacao = (id, tipo, alvo) => `<Relationship Id="${id}" Type="${OFFICE}/${tipo}" Target="${alvo}"/>`;
const ligacoesDoPacote = `${XML}<Relationships xmlns="${PACOTE}/relationships">${ligacao('rId1', 'officeDocument', 'word/document.xml')}</Relationships>`;
const ligacoesDoDocumento = (temImagem, temCabecalho, temRodape) => `${XML}<Relationships xmlns="${PACOTE}/relationships">`
  + `${ligacao('rId1', 'styles', 'styles.xml')}${ligacao('rId2', 'settings', 'settings.xml')}`
  + `${temImagem ? ligacao(ID_DA_IMAGEM, 'image', 'media/logo.png') : ''}`
  + `${temCabecalho ? ligacao(ID_DO_CABECALHO, 'header', 'header1.xml') : ''}`
  + `${temRodape ? ligacao(ID_DO_RODAPE, 'footer', 'footer1.xml') : ''}</Relationships>`;
const ligacoesDoCabecalho = `${XML}<Relationships xmlns="${PACOTE}/relationships">${ligacao(ID_DA_IMAGEM, 'image', 'media/logo.png')}</Relationships>`;

// Estilos: Arial em tudo (letra que todo computador tem), sem espaço entre parágrafos e sem corretor ortográfico
// (o documento é quase todo de nomes próprios em maiúsculas).
const ESTILOS = `${XML}<w:styles xmlns:w="${WORD}"><w:docDefaults>`
  + '<w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:noProof/>'
  + '<w:sz w:val="17"/><w:szCs w:val="17"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault>'
  + '<w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault>'
  + '</w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>';

// Opções: o documento usa as regras do Word atual (sem isto, ele abre em "modo de compatibilidade").
const OPCOES = `${XML}<w:settings xmlns:w="${WORD}"><w:compat>`
  + '<w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';

// Os nomes das línguas do Word usados nas partes com texto (documento, cabeçalho e rodapé).
const NOMES = ` xmlns:w="${WORD}" xmlns:r="${OFFICE}"`
  + ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'
  + ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
  + ' xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

// O documento: o corpo e, no fim, a folha (A4 em pé ou deitada; sem margens dadas, 15 mm: 850 vigésimos de ponto).
// margens: { superior, direita, inferior, esquerda, cabecalho, rodape }, em pontos (as duas últimas: a distância
// do cabeçalho e do rodapé até a borda da folha).
const documento = (corpo, margens = {}, orientacao = 'retrato', temCabecalho = false, temRodape = false) => {
  const pagina = orientacao === 'paisagem'
    ? '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>'
    : '<w:pgSz w:w="11906" w:h="16838"/>';
  const referencias = `${temCabecalho ? `<w:headerReference w:type="default" r:id="${ID_DO_CABECALHO}"/>` : ''}`
    + `${temRodape ? `<w:footerReference w:type="default" r:id="${ID_DO_RODAPE}"/>` : ''}`;
  return `${XML}<w:document${NOMES}>`
    + `<w:body>${corpo}${PARAGRAFO_MINIMO}<w:sectPr>${referencias}${pagina}`
    + `<w:pgMar w:top="${vigesimos(margens.superior ?? 42.5)}" w:right="${vigesimos(margens.direita ?? 42.5)}"`
    + ` w:bottom="${vigesimos(margens.inferior ?? 42.5)}" w:left="${vigesimos(margens.esquerda ?? 42.5)}"`
    + ` w:header="${vigesimos(margens.cabecalho ?? 0)}" w:footer="${vigesimos(margens.rodape ?? 0)}" w:gutter="0"/></w:sectPr></w:body></w:document>`;
};
const parteDeTexto = (tag, conteudo) => `${XML}<w:${tag}${NOMES}>${conteudo.join('') || PARAGRAFO_MINIMO}</w:${tag}>`;

const utf8 = (texto) => new TextEncoder().encode(texto);

// Devolve os bytes (Uint8Array) do .docx.
//   corpo: os parágrafos e as tabelas (o XML de paragrafoDocx e tabelaDocx), na ordem
//   cabecalho, rodape: parágrafos e tabelas que se repetem no alto e no pé de cada página (ou null)
//   imagem: os bytes de um arquivo PNG, para os parágrafos com "imagem", no corpo ou no cabeçalho (ou null)
//   margens, orientacao ('retrato' ou 'paisagem'): a folha (veja documento(), acima)
export function montarDocx({ corpo, cabecalho = null, rodape = null, imagem = null, margens = {}, orientacao = 'retrato' }) {
  const temImagem = Boolean(imagem);
  const temCabecalho = Array.isArray(cabecalho);
  const temRodape = Array.isArray(rodape);
  return montarZip([
    { nome: '[Content_Types].xml', bytes: utf8(tipos(temImagem, temCabecalho, temRodape)) },
    { nome: '_rels/.rels', bytes: utf8(ligacoesDoPacote) },
    { nome: 'word/document.xml', bytes: utf8(documento(corpo.join(''), margens, orientacao, temCabecalho, temRodape)) },
    { nome: 'word/styles.xml', bytes: utf8(ESTILOS) },
    { nome: 'word/settings.xml', bytes: utf8(OPCOES) },
    { nome: 'word/_rels/document.xml.rels', bytes: utf8(ligacoesDoDocumento(temImagem, temCabecalho, temRodape)) },
    ...(temCabecalho ? [{ nome: 'word/header1.xml', bytes: utf8(parteDeTexto('hdr', cabecalho)) }] : []),
    ...(temCabecalho && temImagem ? [{ nome: 'word/_rels/header1.xml.rels', bytes: utf8(ligacoesDoCabecalho) }] : []),
    ...(temRodape ? [{ nome: 'word/footer1.xml', bytes: utf8(parteDeTexto('ftr', rodape)) }] : []),
    ...(temImagem ? [{ nome: 'word/media/logo.png', bytes: imagem }] : []),
  ]);
}

// O zip ----------------------------------------------------------------------------------------------------------

// Código de conferência (CRC-32) de um arquivo: quem abre o zip refaz a conta para saber se o arquivo chegou inteiro.
const TABELA_DO_CRC = Array.from({ length: 256 }, (_, n) => {
  let valor = n;
  for (let volta = 0; volta < 8; volta += 1) valor = valor & 1 ? (valor >>> 1) ^ 0xEDB88320 : valor >>> 1;
  return valor >>> 0;
});
function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i += 1) crc = TABELA_DO_CRC[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Junta os arquivos ({ nome, bytes }) num zip, sem compactar. O zip tem cada arquivo com um cabeçalho na frente e,
// no fim, um índice com o endereço de todos.
export function montarZip(arquivos) {
  const DATA = 0x0021; // 1º de janeiro de 1980: a mesma sempre, para o mesmo ofício dar o mesmo arquivo
  const pedacos = [];
  let tamanho = 0;
  const escrever = (bytes) => {
    pedacos.push(bytes);
    tamanho += bytes.length;
  };
  // Um cabeçalho: a lista de [valor, quantos bytes ocupa], com os bytes do menor para o maior.
  const cabecalho = (campos) => {
    const bytes = new Uint8Array(campos.reduce((total, [, quantos]) => total + quantos, 0));
    let posicao = 0;
    campos.forEach(([valor, quantos]) => {
      for (let i = 0; i < quantos; i += 1) bytes[posicao + i] = (valor / 2 ** (8 * i)) & 0xFF;
      posicao += quantos;
    });
    return bytes;
  };

  const indice = arquivos.map(({ nome, bytes }) => {
    const nomeEmBytes = utf8(nome);
    const comuns = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [DATA, 2], [crc32(bytes), 4], [bytes.length, 4], [bytes.length, 4], [nomeEmBytes.length, 2], [0, 2]];
    const endereco = tamanho;
    escrever(cabecalho([[0x04034B50, 4], ...comuns]));
    escrever(nomeEmBytes);
    escrever(bytes);
    return { nomeEmBytes, comuns, endereco };
  });
  const inicioDoIndice = tamanho;
  indice.forEach(({ nomeEmBytes, comuns, endereco }) => {
    escrever(cabecalho([[0x02014B50, 4], [20, 2], ...comuns, [0, 2], [0, 2], [0, 2], [0, 4], [endereco, 4]]));
    escrever(nomeEmBytes);
  });
  const tamanhoDoIndice = tamanho - inicioDoIndice;
  escrever(cabecalho([[0x06054B50, 4], [0, 2], [0, 2], [arquivos.length, 2], [arquivos.length, 2], [tamanhoDoIndice, 4], [inicioDoIndice, 4], [0, 2]]));

  const zip = new Uint8Array(tamanho);
  let posicao = 0;
  pedacos.forEach((bytes) => {
    zip.set(bytes, posicao);
    posicao += bytes.length;
  });
  return zip;
}
