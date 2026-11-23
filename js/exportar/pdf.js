// Escritor de PDF: monta o arquivo .pdf aqui mesmo, sem biblioteca, para o navegador baixar direto
// (sem passar pela janela de impressão).
//
// Quem usa descreve cada página como uma lista de "comandos" de desenho, com as medidas em pontos
// (1 ponto = 1/72 de polegada; use mm() para converter) contadas a partir do canto de cima, à esquerda:
//   { tipo: 'retangulo', x, y, largura, altura, fundo: '#rrggbb', borda: '#rrggbb', espessura }
//   { tipo: 'texto', texto, x, y, tamanho, negrito, cor }    x = começo do texto; y = linha de base (onde as letras "sentam")
//   { tipo: 'imagem', x, y, largura, altura }                a imagem passada em "imagem" (a logo)
// montarPdf() devolve os bytes do arquivo. Nada aqui mexe na página nem nos dados.
//
// As letras são a Helvetica e a Helvetica-Bold, que todo leitor de PDF já tem (no Windows, ele mostra a Arial,
// que tem as mesmas larguras). Por isso o arquivo fica pequeno e o texto pode ser selecionado e pesquisado.

export const A4 = { largura: 595.28, altura: 841.89 }; // folha A4 em pé, em pontos
export const A4_PAISAGEM = { largura: A4.altura, altura: A4.largura };
export const mm = (milimetros) => milimetros * 72 / 25.4; // milímetros → pontos

// Tabela de letras do PDF (WinAnsi): os códigos 32 a 126 e 160 a 255 são os mesmos do Unicode;
// estes sinais ficam em códigos próprios. O que não está na tabela (emoji, grego...) sai como "?".
const SINAIS = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8A,
  '‹': 0x8B, 'Œ': 0x8C, 'Ž': 0x8E, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
  '˜': 0x98, '™': 0x99, 'š': 0x9A, '›': 0x9B, 'œ': 0x9C, 'ž': 0x9E, 'Ÿ': 0x9F,
};
const INTERROGACAO = 0x3F;

// Os códigos WinAnsi de um texto, letra por letra. Quebra de linha e tabulação viram espaço.
function codigos(texto) {
  return [...String(texto ?? '')].map((letra) => {
    const codigo = letra.codePointAt(0);
    if (codigo < 0x20) return 0x20;
    if (codigo <= 0x7E || (codigo >= 0xA0 && codigo <= 0xFF)) return codigo;
    return SINAIS[letra] || INTERROGACAO;
  });
}

// Largura de cada letra, do código 32 ao 255, em milésimos do tamanho da letra (tabela da Helvetica/Arial).
const LARGURAS = {
  normal: '278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,0,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500'
    .split(',').map(Number),
  negrito: '278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,0,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,556,333,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556'
    .split(',').map(Number),
};

// Largura de um texto, em pontos, no tamanho pedido. Serve para centralizar e para saber onde quebrar a linha.
export function larguraDoTexto(texto, tamanho, negrito = false) {
  const tabela = negrito ? LARGURAS.negrito : LARGURAS.normal;
  const milesimos = codigos(texto).reduce((soma, codigo) => soma + tabela[codigo - 32], 0);
  return milesimos * tamanho / 1000;
}

// Números no arquivo: com duas casas, sem zeros sobrando ("771.89", "10").
const numero = (valor) => String(Math.round(valor * 100) / 100 || 0);
const hex = (valor, casas = 2) => valor.toString(16).toUpperCase().padStart(casas, '0');
// '#ff0000' → "1 0 0" (vermelho, verde e azul, de 0 a 1)
const cor = (texto) => [1, 3, 5]
  .map((inicio) => Math.round(parseInt(String(texto).slice(inicio, inicio + 2), 16) / 255 * 1000) / 1000 || 0)
  .join(' ');

// Os comandos de uma página, na língua do PDF. O PDF conta a altura de baixo para cima: por isso o "A4.altura - y".
function conteudoDaPagina(comandos, temImagem, tamanhoPagina) {
  return comandos.map((comando) => {
    if (comando.tipo === 'texto') {
      const letras = codigos(comando.texto);
      if (!letras.length) return '';
      const fonte = comando.negrito ? 'F2' : 'F1';
      return `${cor(comando.cor || '#000000')} rg BT /${fonte} ${numero(comando.tamanho)} Tf `
        + `${numero(comando.x)} ${numero(tamanhoPagina.altura - comando.y)} Td <${letras.map((codigo) => hex(codigo)).join('')}> Tj ET`;
    }
    const caixa = `${numero(comando.x)} ${numero(tamanhoPagina.altura - comando.y - comando.altura)}`;
    if (comando.tipo === 'retangulo') {
      const medidas = `${caixa} ${numero(comando.largura)} ${numero(comando.altura)} re`;
      return [
        comando.fundo ? `${cor(comando.fundo)} rg ${medidas} f` : '',
        comando.borda ? `${cor(comando.borda)} RG ${numero(comando.espessura || 1)} w ${medidas} S` : '',
      ].filter(Boolean).join('\n');
    }
    if (comando.tipo === 'imagem' && temImagem) {
      return `q ${numero(comando.largura)} 0 0 ${numero(comando.altura)} ${caixa} cm /Im1 Do Q`;
    }
    return '';
  }).filter(Boolean).join('\n');
}

// Devolve os bytes (Uint8Array) do PDF.
//   titulo: aparece na aba do leitor de PDF
//   paginas: uma lista de comandos para cada página
//   imagem: { jpeg (bytes de um arquivo JPEG), largura, altura (em pontos da imagem) }, para os comandos 'imagem'
export function montarPdf({ titulo = '', paginas, imagem = null, tamanhoPagina = A4 }) {
  // Um PDF é uma lista de "objetos" numerados: 1 o catálogo, 2 a lista de páginas, 3 e 4 as letras,
  // 5 os dados do arquivo (título), 6 a imagem (se houver) e, depois, dois por página (a página e o desenho dela).
  const primeiroDasPaginas = imagem ? 7 : 6;
  const numeroDaPagina = (i) => primeiroDasPaginas + i * 2;
  const tituloEmUtf16 = Array.from({ length: String(titulo).length }, (_, i) => hex(String(titulo).charCodeAt(i), 4)).join('');
  const recursos = `/Font << /F1 3 0 R /F2 4 0 R >>${imagem ? ' /XObject << /Im1 6 0 R >>' : ''}`;

  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) >>',
    `<< /Type /Pages /Kids [${paginas.map((_, i) => `${numeroDaPagina(i)} 0 R`).join(' ')}] /Count ${paginas.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title <FEFF${tituloEmUtf16}> /Producer (Estagio Hub) >>`,
  ];
  if (imagem) {
    objetos.push({
      dicionario: `/Type /XObject /Subtype /Image /Width ${imagem.largura} /Height ${imagem.altura} `
        + '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate true /Filter /DCTDecode',
      bytes: imagem.jpeg,
    });
  }
  paginas.forEach((comandos, i) => {
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${tamanhoPagina.largura} ${tamanhoPagina.altura}] `
      + `/Resources << ${recursos} >> /Contents ${numeroDaPagina(i) + 1} 0 R >>`);
    objetos.push({ dicionario: '', bytes: bytesDe(conteudoDaPagina(comandos, Boolean(imagem), tamanhoPagina)) });
  });

  // O arquivo: o cabeçalho, os objetos e, no fim, a tabela com o endereço (em bytes) de cada objeto.
  const pedacos = [];
  let tamanho = 0;
  const escrever = (pedaco) => {
    const bytes = typeof pedaco === 'string' ? bytesDe(pedaco) : pedaco;
    pedacos.push(bytes);
    tamanho += bytes.length;
  };
  escrever('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'); // a segunda linha avisa que o arquivo tem bytes, e não só texto
  const enderecos = objetos.map((objeto, i) => {
    const endereco = tamanho;
    if (typeof objeto === 'string') {
      escrever(`${i + 1} 0 obj\n${objeto}\nendobj\n`);
    } else {
      escrever(`${i + 1} 0 obj\n<< ${objeto.dicionario} /Length ${objeto.bytes.length} >>\nstream\n`);
      escrever(objeto.bytes);
      escrever('\nendstream\nendobj\n');
    }
    return endereco;
  });
  const enderecoDaTabela = tamanho;
  escrever(`xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`
    + enderecos.map((endereco) => `${String(endereco).padStart(10, '0')} 00000 n \n`).join('')
    + `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${enderecoDaTabela}\n%%EOF\n`);

  const arquivo = new Uint8Array(tamanho);
  let posicao = 0;
  pedacos.forEach((bytes) => {
    arquivo.set(bytes, posicao);
    posicao += bytes.length;
  });
  return arquivo;
}

// Texto → bytes. Tudo o que este arquivo escreve como texto usa só códigos até 255 (os textos das páginas
// vão em hexadecimal), então cada letra vira um byte.
function bytesDe(texto) {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) bytes[i] = texto.charCodeAt(i) & 0xFF;
  return bytes;
}
