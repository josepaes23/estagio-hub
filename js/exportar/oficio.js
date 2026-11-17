// Os ofícios como arquivo para baixar. O conteúdo vem pronto de oficio() (js/dominio/oficios.js), o mesmo que a
// aba Ofícios mostra; aqui ele é desenhado nas folhas A4 com as mesmas medidas do css/oficios.css, para o arquivo
// sair igual à prévia da tela.
//   folhasDoOficio()  → as folhas, cada uma como uma lista de comandos de desenho (veja js/exportar/pdf.js)
//   oficioEmPdf()     → os bytes do arquivo .pdf
//   oficioEmDocx()    → os bytes do arquivo .docx (Word), com as mesmas tabelas, para quem precisa ajustar algo à mão
// Nada aqui mexe na página nem nos dados.
import { DIAS, TURNOS } from '../dominio/index.js';
import { A4, mm, larguraDoTexto, montarPdf } from './pdf.js';
import { paragrafoDocx, tabelaDocx, montarDocx } from './docx.js';

// As cores do documento: as mesmas das variáveis --doc-... do css/base.css. A tela manda as que estão no CSS
// (opção "cores"); estas valem quando ela não manda.
export const CORES_DO_DOCUMENTO = { tinta: '#000000', linha: '#333333', azulClaro: '#8ed0ea', azul: '#12b5ea', folga: '#ff0000' };

// Medidas da folha, em pontos, iguais às do css/oficios.css.
const MARGEM = mm(15);
const LARGURA = A4.largura - 2 * MARGEM; // 180 mm
const FIM_DA_FOLHA = A4.altura - MARGEM;
const BORDA = 0.75; // a linha das tabelas (1px)
const ALTURA_DA_LINHA = 1.3; // cada linha de texto ocupa 1,3 vez o tamanho da letra
const LINHA_DE_BASE = 0.9965; // onde as letras "sentam", a partir do topo da linha (em tamanhos de letra)
const ENTRE_TABELAS = mm(5);
const ENTRE_PARAGRAFOS = mm(2); // numa célula com duas coisas no mesmo turno (conflito)

const soma = (numeros) => numeros.reduce((total, n) => total + n, 0);
const maiusculas = (texto) => String(texto ?? '').toLocaleUpperCase('pt-BR');

// Quebra um texto em linhas que cabem na largura. Quebra nos espaços e depois de um hífen ("PRONTO-" / "SOCORRO").
// O que está entre parênteses no fim, como o horário "(07-11H)", nunca se parte. Palavra maior que a linha é cortada.
function quebrar(texto, largura, tamanho, negrito) {
  const mede = (trecho) => larguraDoTexto(trecho, tamanho, negrito);
  const limpo = String(texto ?? '').trim();
  const horario = limpo.match(/\(([^)]*)\)$/);
  const pedacos = []; // { texto, colado: vem logo depois de um hífen, sem espaço antes }
  (horario ? limpo.slice(0, horario.index) : limpo).split(/\s+/).filter(Boolean).forEach((palavra) => {
    palavra.replace(/([^-]-)(?=[^-])/g, '$1\n').split('\n').forEach((parte, i) => pedacos.push({ texto: parte, colado: i > 0 }));
  });
  if (horario) pedacos.push({ texto: horario[0], colado: false });

  const linhas = [];
  let linha = '';
  pedacos.forEach((pedaco) => {
    const junto = linha ? `${linha}${pedaco.colado ? '' : ' '}${pedaco.texto}` : pedaco.texto;
    if (mede(junto) <= largura) {
      linha = junto;
      return;
    }
    if (linha) linhas.push(linha);
    linha = pedaco.texto;
    while (mede(linha) > largura && linha.length > 1) {
      let cabem = linha.length - 1;
      while (cabem > 1 && mede(linha.slice(0, cabem)) > largura) cabem -= 1;
      linhas.push(linha.slice(0, cabem));
      linha = linha.slice(cabem);
    }
  });
  if (linha) linhas.push(linha);
  return linhas;
}

// Tabelas ------------------------------------------------------------------------------------------------------
// Uma tabela é { colunas: [larguras], linhas: [[células]] }. Uma célula:
//   { paragrafos: [{ linhas: [textos], cor }], tamanho, negrito, alinhar: 'meio' | 'esquerda',
//     margem: [em cima e embaixo, dos lados], fundo, contorno, alturaMinima,
//     colunas: quantas colunas ocupa, linhasOcupadas: quantas linhas ocupa }

const celula = (texto, estilo) => ({ ...estilo, paragrafos: [{ linhas: [String(texto ?? '')] }] });

// Calcula onde cada célula fica na grade, quebra os textos e acha a altura de cada linha da tabela.
function medirTabela({ colunas, linhas }) {
  const ocupadas = linhas.map(() => []);
  const celulas = [];
  linhas.forEach((linha, l) => {
    let c = 0;
    linha.forEach((cel) => {
      while (ocupadas[l][c]) c += 1; // pula o lugar de uma célula que desce da linha de cima
      const nColunas = cel.colunas || 1;
      const nLinhas = cel.linhasOcupadas || 1;
      for (let dl = 0; dl < nLinhas && l + dl < linhas.length; dl += 1) {
        for (let dc = 0; dc < nColunas; dc += 1) ocupadas[l + dl][c + dc] = true;
      }
      const largura = soma(colunas.slice(c, c + nColunas));
      const [emCima, doLado] = cel.margem;
      // "quebrados": os parágrafos com os textos já partidos nas linhas que cabem na célula (para o PDF).
      const quebrados = cel.paragrafos.map((paragrafo) => ({
        cor: paragrafo.cor,
        linhas: paragrafo.linhas.flatMap((texto) => quebrar(texto, largura - 2 * doLado - BORDA, cel.tamanho, cel.negrito)),
      }));
      const alturaDoTexto = soma(quebrados.map((p) => p.linhas.length)) * cel.tamanho * ALTURA_DA_LINHA
        + Math.max(0, quebrados.length - 1) * ENTRE_PARAGRAFOS;
      const alturaPedida = Math.max(alturaDoTexto + 2 * emCima + BORDA, cel.alturaMinima || 0);
      celulas.push({ ...cel, l, c, nLinhas, nColunas, largura, quebrados, alturaDoTexto, alturaPedida });
      c += nColunas;
    });
  });
  const alturas = linhas.map((_, l) => Math.max(0, ...celulas.filter((cel) => cel.l === l && cel.nLinhas === 1).map((cel) => cel.alturaPedida)));
  return { colunas, alturas, celulas, altura: soma(alturas) + BORDA };
}

// Os comandos de desenho de uma tabela já medida, com o canto em (x, y): os fundos, as bordas e os textos.
function desenharTabela({ colunas, alturas, celulas }, x, y, cores) {
  const fundos = [];
  const bordas = [];
  const textos = [];
  const inicioDaColuna = (c) => x + BORDA / 2 + soma(colunas.slice(0, c));
  const inicioDaLinha = (l) => y + BORDA / 2 + soma(alturas.slice(0, l));
  celulas.forEach((cel) => {
    const caixa = { tipo: 'retangulo', x: inicioDaColuna(cel.c), y: inicioDaLinha(cel.l), largura: cel.largura, altura: soma(alturas.slice(cel.l, cel.l + cel.nLinhas)) };
    if (cel.fundo) fundos.push({ ...caixa, fundo: cel.fundo });
    bordas.push({ ...caixa, borda: cores.linha, espessura: BORDA });
    if (cel.contorno) { // moldura por dentro da célula, mais grossa
      bordas.push({ tipo: 'retangulo', x: caixa.x + 1.125, y: caixa.y + 1.125, largura: caixa.largura - 2.25, altura: caixa.altura - 2.25, borda: cel.contorno, espessura: 1.5 });
    }
    let topo = caixa.y + (caixa.altura - cel.alturaDoTexto) / 2; // o texto fica no meio da altura da célula
    cel.quebrados.forEach((paragrafo, i) => {
      if (i) topo += ENTRE_PARAGRAFOS;
      paragrafo.linhas.forEach((texto) => {
        const noMeio = caixa.x + (caixa.largura - larguraDoTexto(texto, cel.tamanho, cel.negrito)) / 2;
        textos.push({
          tipo: 'texto', texto, tamanho: cel.tamanho, negrito: Boolean(cel.negrito), cor: paragrafo.cor || cores.tinta,
          x: cel.alinhar === 'esquerda' ? caixa.x + BORDA / 2 + cel.margem[1] : noMeio,
          y: topo + LINHA_DE_BASE * cel.tamanho,
        });
        topo += cel.tamanho * ALTURA_DA_LINHA;
      });
    });
  });
  return [...fundos, ...bordas, ...textos];
}

// A semana: "ESCALA 01" e o título do módulo em cima, os dias, e a manhã e a tarde de cada dia.
function tabelaDaSemana(escala, cores) {
  const corpo = { tamanho: 7, negrito: true, alinhar: 'meio', margem: [mm(1.5), mm(1)] };
  const cabecalho = { ...corpo, margem: [mm(0.8), mm(0.8)] };
  const primeira = mm(19);
  const doTurno = ({ itens, conflito }) => ({
    ...corpo,
    alturaMinima: mm(15),
    contorno: conflito ? cores.folga : null,
    paragrafos: [...(conflito ? [{ linhas: ['CONFLITO'], cor: cores.folga }] : []), ...itens.map((linhas) => ({ linhas }))],
  });
  return {
    colunas: [primeira, ...DIAS.map(() => (LARGURA - BORDA - primeira) / DIAS.length)],
    linhas: [
      [
        celula(`ESCALA ${escala.numero}`, { ...cabecalho, linhasOcupadas: 2 }),
        celula(escala.titulo, { ...cabecalho, colunas: DIAS.length, fundo: cores.azulClaro }),
      ],
      DIAS.map((dia) => celula(maiusculas(dia.nome), cabecalho)),
      ...TURNOS.map((turno) => [
        celula(turno.id === 'm' ? 'MANHÃ' : 'TARDE', corpo),
        ...DIAS.map((dia) => doTurno(escala.semana[`${dia.id}-${turno.id}`])),
      ]),
    ],
  };
}

// A faixa do calendário: "ESCALA", os meses, as iniciais dos dias e os números; folgas com fundo vermelho.
function tabelaDoCalendario(escala, cores) {
  const base = { tamanho: 6, negrito: true, alinhar: 'meio', margem: [mm(0.5), 0] };
  const dias = escala.meses.flatMap((mes) => mes.dias);
  const primeira = mm(14);
  const doDia = (texto, dia) => celula(texto, { ...base, fundo: dia.folga ? cores.folga : null });
  return {
    colunas: [primeira, ...dias.map(() => (LARGURA - BORDA - primeira) / dias.length)],
    linhas: [
      [
        celula('ESCALA', { ...base, tamanho: 6.8, linhasOcupadas: 3, fundo: cores.azulClaro }),
        ...escala.meses.map((mes) => celula(mes.dias.length < 5 ? mes.nome.slice(0, 3) : mes.nome, { ...base, colunas: mes.dias.length })),
      ],
      dias.map((dia) => doDia(dia.inicial, dia)),
      dias.map((dia) => doDia(dia.dia, dia)),
    ],
  };
}

// Os alunos: "GRUPO A1" e a tabela N° / Nome Completo / R.A. As duas primeiras linhas são o cabeçalho.
function tabelaDosAlunos(escala) {
  const texto = { tamanho: 12, negrito: false, alinhar: 'esquerda', margem: [mm(1.2), mm(1.5)] };
  const destaque = { ...texto, negrito: true, alinhar: 'meio' };
  const alunos = escala.alunos.map((aluno, i) => [celula(i + 1, destaque), celula(aluno.nome, texto), celula(aluno.matricula, texto)]);
  return {
    colunas: [mm(15), LARGURA - BORDA - mm(15) - mm(38), mm(38)],
    cabecalho: 2,
    linhas: [
      [celula(escala.grupo, { ...texto, negrito: true, tamanho: 14, colunas: 3 })],
      [celula('N°', destaque), celula('Nome Completo', destaque), celula('R.A.', destaque)],
      ...(alunos.length ? alunos : [[celula('NENHUM ALUNO NESTE GRUPO', { ...texto, colunas: 3 })]]),
    ],
  };
}

// Folhas -------------------------------------------------------------------------------------------------------

// A folha de um grupo: a semana, o calendário e os alunos, um embaixo do outro. Em geral é uma folha só;
// se a lista de alunos não couber, ela continua na folha seguinte, com o cabeçalho de novo.
function folhasDaEscala(escala, cores) {
  const folhas = [[]];
  let y = MARGEM;
  const novaFolha = () => {
    folhas.push([]);
    y = MARGEM;
  };
  const colocar = (tabela) => {
    const medida = medirTabela(tabela);
    if (y + medida.altura > FIM_DA_FOLHA && y > MARGEM) novaFolha();
    folhas.at(-1).push(...desenharTabela(medida, MARGEM, y, cores));
    y += medida.altura + ENTRE_TABELAS;
  };
  colocar(tabelaDaSemana(escala, cores));
  colocar(tabelaDoCalendario(escala, cores));

  const alunos = tabelaDosAlunos(escala);
  const { alturas } = medirTabela(alunos);
  const cabecalho = alunos.linhas.slice(0, alunos.cabecalho);
  const alturaDoCabecalho = soma(alturas.slice(0, alunos.cabecalho)) + BORDA;
  let inicio = alunos.cabecalho;
  while (inicio < alunos.linhas.length) {
    let fim = inicio;
    let altura = alturaDoCabecalho;
    while (fim < alunos.linhas.length && y + altura + alturas[fim] <= FIM_DA_FOLHA) {
      altura += alturas[fim];
      fim += 1;
    }
    if (fim === inicio && y > MARGEM) { // nem uma linha cabe no que sobrou da folha
      novaFolha();
    } else {
      fim = Math.max(fim, inicio + 1);
      colocar({ ...alunos, linhas: [...cabecalho, ...alunos.linhas.slice(inicio, fim)] });
      inicio = fim;
      if (inicio < alunos.linhas.length) novaFolha();
    }
  }
  return folhas;
}

// A sombra suave embaixo da faixa e da barra da capa (o box-shadow do css/oficios.css). O PDF não tem "desfoque":
// a sombra são camadas de cinza, da maior e mais clara para a menor e mais escura, desenhadas antes do retângulo azul.
function sombra(caixa, paraOLado, paraBaixo) {
  const DESFOQUE = 3; // 4px
  const CAMADAS = 6;
  return Array.from({ length: CAMADAS }, (_, k) => {
    const sobra = DESFOQUE - 2 * DESFOQUE * k / (CAMADAS - 1); // de 3 pontos para fora a 3 para dentro
    const cinza = Math.round(255 - 255 * 0.3 * (k + 1) / CAMADAS).toString(16).padStart(2, '0'); // até 30% de preto
    return {
      tipo: 'retangulo', sombra: true, fundo: `#${cinza}${cinza}${cinza}`,
      x: caixa.x + paraOLado - sobra, y: caixa.y + paraBaixo - sobra, largura: caixa.largura + 2 * sobra, altura: caixa.altura + 2 * sobra,
    };
  });
}

// A capa: a logo, a faixa azul com as linhas da instituição, as linhas do ofício e a barra azul. Tudo no meio.
function folhaDaCapa(capa, instituicao, logo, cores) {
  const TAMANHO = 15;
  const alturaDaLinha = TAMANHO * ALTURA_DA_LINHA;
  const meio = A4.largura / 2;
  const comandos = [];
  let y = MARGEM;
  // Escreve um texto no meio da folha, a partir de y, e desce y. Texto que não cabe na largura continua na linha de baixo.
  const escrever = (texto) => quebrar(texto, LARGURA, TAMANHO, true).forEach((linha) => {
    comandos.push({
      tipo: 'texto', texto: linha, tamanho: TAMANHO, negrito: true, cor: cores.tinta,
      x: meio - larguraDoTexto(linha, TAMANHO, true) / 2, y: y + LINHA_DE_BASE * TAMANHO,
    });
    y += alturaDaLinha;
  });

  const alturaDaLogo = mm(30);
  if (logo) {
    const largura = Math.min(LARGURA, alturaDaLogo * logo.largura / logo.altura);
    comandos.push({ tipo: 'imagem', x: meio - largura / 2, y, largura, altura: alturaDaLogo });
  }
  y += alturaDaLogo + mm(8);

  const linhasDaFaixa = instituicao.map(maiusculas);
  const quantas = soma(linhasDaFaixa.map((linha) => quebrar(linha, LARGURA, TAMANHO, true).length));
  const faixa = { tipo: 'retangulo', x: MARGEM, y, largura: LARGURA, altura: mm(6) + quantas * alturaDaLinha, fundo: cores.azul };
  comandos.push(...sombra(faixa, 0, 1.5), faixa);
  y += mm(3);
  linhasDaFaixa.forEach(escrever);
  y += mm(3) + mm(4);

  capa.linhas.forEach((linha) => {
    escrever(linha);
    y += mm(5);
  });
  y += mm(14) - mm(5);
  const barra = { tipo: 'retangulo', x: meio - mm(115) / 2, y, largura: mm(115), altura: mm(8), fundo: cores.azul };
  comandos.push(...sombra(barra, 2.25, 3), barra);
  return comandos;
}

// As folhas do ofício, na ordem: para cada módulo, a capa (se houver) e uma folha por grupo.
//   resultado: o que oficio() devolve
//   opcoes: { instituicao: as linhas da faixa da capa, logo: { largura, altura, jpeg, png } ou null, cores }
export function folhasDoOficio(resultado, { instituicao = [], logo = null, cores = {} } = {}) {
  const doDocumento = { ...CORES_DO_DOCUMENTO, ...cores };
  return resultado.modulos.flatMap((documento) => [
    ...(documento.capa ? [folhaDaCapa(documento.capa, instituicao, logo, doDocumento)] : []),
    ...documento.escalas.flatMap((escala) => folhasDaEscala(escala, doDocumento)),
  ]);
}

// Os bytes do PDF do ofício. O título do arquivo é o nome do ofício ("12º PERÍODO - URGÊNCIA E EMERGÊNCIA - RODÍZIO III").
export function oficioEmPdf(resultado, opcoes = {}) {
  const { logo } = opcoes;
  return montarPdf({
    titulo: resultado.arquivo,
    paginas: folhasDoOficio(resultado, opcoes),
    imagem: logo && logo.jpeg ? { jpeg: logo.jpeg, largura: logo.largura, altura: logo.altura } : null,
  });
}

// O Word --------------------------------------------------------------------------------------------------------
// As mesmas tabelas do PDF, escritas como tabelas do Word. As linhas ficam com a altura calculada para o PDF
// (como altura mínima), e é o Word que quebra os textos: assim dá para editar um nome sem desarrumar a célula.

function tabelaNoWord(tabela, cores) {
  const { alturas, celulas } = medirTabela(tabela);
  const linhas = tabela.linhas.map((_, l) => ({
    altura: alturas[l],
    cabecalho: l < (tabela.cabecalho || 0),
    // As células que passam por esta linha, da esquerda para a direita: as que começam nela e as que descem de cima.
    celulas: celulas.filter((cel) => cel.l <= l && l < cel.l + cel.nLinhas).sort((a, b) => a.c - b.c).map((cel) => ({
      colunas: cel.nColunas,
      juncao: cel.nLinhas > 1 ? (cel.l === l ? 'inicio' : 'continua') : null,
      fundo: cel.fundo,
      contorno: cel.contorno,
      margem: [cel.margem[0] + BORDA / 2, cel.margem[1] + BORDA / 2], // no Word, a linha da tabela fica por cima da margem
      paragrafos: cel.l === l ? cel.paragrafos.map((paragrafo, i) => paragrafoDocx({
        linhas: paragrafo.linhas, tamanho: cel.tamanho, negrito: cel.negrito, cor: paragrafo.cor || null,
        alinhar: cel.alinhar, alturaDaLinha: cel.tamanho * ALTURA_DA_LINHA, antes: i ? ENTRE_PARAGRAFOS : 0,
      })) : [],
    })),
  }));
  return tabelaDocx({ colunas: tabela.colunas, linhas, borda: cores.linha, espessura: BORDA });
}

// A folha de um grupo no Word: as três tabelas, com 5 mm entre elas. "novaPagina" começa a folha numa página nova.
function escalaNoWord(escala, cores, novaPagina) {
  const espaco = () => paragrafoDocx({ tamanho: 1, alturaDaLinha: ENTRE_TABELAS });
  return [
    ...(novaPagina ? [paragrafoDocx({ tamanho: 1, alturaDaLinha: 1, novaPagina: true })] : []),
    tabelaNoWord(tabelaDaSemana(escala, cores), cores),
    espaco(),
    tabelaNoWord(tabelaDoCalendario(escala, cores), cores),
    espaco(),
    tabelaNoWord(tabelaDosAlunos(escala), cores),
  ];
}

// A capa no Word: a logo, a faixa e a barra (tabelas de uma célula só, sem linhas, com fundo azul) e os textos.
// A sombra da faixa e da barra não entra: tabela do Word não tem sombra.
function capaNoWord(capa, instituicao, logo, cores, novaPagina) {
  const TAMANHO = 15;
  const titulo = (texto, depois = 0) => paragrafoDocx({
    linhas: [texto], tamanho: TAMANHO, negrito: true, alinhar: 'meio', alturaDaLinha: TAMANHO * ALTURA_DA_LINHA, depois,
  });
  const alturaDaLogo = mm(30);
  return [
    logo
      ? paragrafoDocx({
        alinhar: 'meio', depois: mm(8), novaPagina,
        imagem: { largura: Math.min(LARGURA, alturaDaLogo * logo.largura / logo.altura), altura: alturaDaLogo, descricao: 'Logo do CEUMA' },
      })
      : paragrafoDocx({ tamanho: 1, alturaDaLinha: alturaDaLogo, depois: mm(8), novaPagina }),
    tabelaDocx({
      colunas: [LARGURA],
      linhas: [{ celulas: [{ fundo: cores.azul, margem: [mm(3), 0], paragrafos: instituicao.map((linha) => titulo(maiusculas(linha))) }] }],
    }),
    paragrafoDocx({ tamanho: 1, alturaDaLinha: mm(4) }),
    ...capa.linhas.map((linha, i) => titulo(linha, i === capa.linhas.length - 1 ? mm(14) : mm(5))),
    tabelaDocx({ colunas: [mm(115)], linhas: [{ altura: mm(8), alturaExata: true, celulas: [{ fundo: cores.azul }] }] }),
  ];
}

// Os bytes do Word (.docx) do ofício: uma página por folha, na mesma ordem do PDF.
export function oficioEmDocx(resultado, { instituicao = [], logo = null, cores = {} } = {}) {
  const doDocumento = { ...CORES_DO_DOCUMENTO, ...cores };
  const comLogo = logo && logo.png ? logo : null;
  const folhas = resultado.modulos.flatMap((documento) => [
    ...(documento.capa ? [(novaPagina) => capaNoWord(documento.capa, instituicao, comLogo, doDocumento, novaPagina)] : []),
    ...documento.escalas.map((escala) => (novaPagina) => escalaNoWord(escala, doDocumento, novaPagina)),
  ]);
  const temCapa = resultado.modulos.some((documento) => documento.capa);
  return montarDocx({
    corpo: folhas.flatMap((folha, i) => folha(i > 0)),
    imagem: comLogo && temCapa ? comLogo.png : null,
  });
}
