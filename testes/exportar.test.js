// Testes dos arquivos para baixar (js/exportar/): o PDF e o Word dos ofícios.
// Para rodar, na pasta do projeto: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarPdf, larguraDoTexto, A4, mm } from '../js/exportar/pdf.js';
import { montarZip } from '../js/exportar/docx.js';
import { folhasDoOficio, oficioEmPdf, oficioEmDocx, CORES_DO_DOCUMENTO } from '../js/exportar/oficio.js';
import { oficio, dadosDoPeriodo } from '../js/dominio/index.js';
import { criarExemploInicial } from '../js/dados-exemplo.js';

// Leitor de PDF dos testes ----------------------------------------------------------------------------------
// Lê o arquivo como um leitor de PDF faz: acha a tabela de endereços pelo fim do arquivo, confere que cada
// objeto está no endereço anotado e segue do catálogo até as páginas. Qualquer coisa fora do lugar falha o teste.

const WINANSI_ESPECIAIS = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰', 0x8A: 'Š',
  0x8B: '‹', 0x8C: 'Œ', 0x8E: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—',
  0x98: '˜', 0x99: '™', 0x9A: 'š', 0x9B: '›', 0x9C: 'œ', 0x9E: 'ž', 0x9F: 'Ÿ',
};
const deWinAnsi = (hex) => (hex.match(/../g) || [])
  .map((par) => parseInt(par, 16))
  .map((codigo) => WINANSI_ESPECIAIS[codigo] || String.fromCharCode(codigo))
  .join('');

function lerPdf(bytes) {
  assert.ok(bytes instanceof Uint8Array, 'o PDF vem em bytes (Uint8Array)');
  const texto = Buffer.from(bytes).toString('latin1');
  assert.match(texto, /^%PDF-1\.\d\n/);
  const fim = texto.match(/startxref\n(\d+)\n%%EOF\n$/);
  assert.ok(fim, 'o arquivo termina com startxref, o endereço e %%EOF');
  const tabela = texto.slice(Number(fim[1]));
  const cabecalho = tabela.match(/^xref\n0 (\d+)\n/);
  assert.ok(cabecalho, 'o endereço do fim aponta para a tabela (xref)');
  const quantos = Number(cabecalho[1]);
  const entradas = tabela.slice(cabecalho[0].length, cabecalho[0].length + quantos * 20);
  assert.match(entradas.slice(0, 20), /^0000000000 65535 f \n$/);
  assert.match(tabela.slice(cabecalho[0].length + quantos * 20), /^trailer\n/);

  const objetos = new Map();
  for (let numero = 1; numero < quantos; numero += 1) {
    const entrada = entradas.slice(numero * 20, numero * 20 + 20);
    assert.match(entrada, /^\d{10} 00000 n \n$/, `entrada ${numero} da tabela`);
    const endereco = Number(entrada.slice(0, 10));
    assert.ok(texto.startsWith(`${numero} 0 obj\n`, endereco), `o objeto ${numero} não está no endereço anotado`);
    objetos.set(numero, texto.slice(endereco, texto.indexOf('\nendobj\n', endereco)));
  }
  const final = tabela.slice(tabela.indexOf('trailer\n'));
  assert.equal(Number(final.match(/\/Size (\d+)/)[1]), quantos);

  // O conteúdo de um objeto com "stream": confere que o /Length bate com o que está entre stream e endstream.
  const conteudoDe = (numero) => {
    const objeto = objetos.get(numero);
    const tamanho = Number(objeto.match(/\/Length (\d+)/)[1]);
    const inicio = objeto.indexOf('stream\n') + 'stream\n'.length;
    assert.equal(objeto.slice(inicio + tamanho), '\nendstream', `o /Length do objeto ${numero} não bate`);
    return objeto.slice(inicio, inicio + tamanho);
  };
  const referencia = (objeto, nome) => Number(objeto.match(new RegExp(`/${nome} (\\d+) 0 R`))[1]);

  const catalogo = objetos.get(referencia(final, 'Root'));
  assert.match(catalogo, /\/Type \/Catalog/);
  const arvore = objetos.get(referencia(catalogo, 'Pages'));
  const filhas = [...arvore.match(/\/Kids \[([^\]]*)\]/)[1].matchAll(/(\d+) 0 R/g)].map((achado) => Number(achado[1]));
  assert.equal(Number(arvore.match(/\/Count (\d+)/)[1]), filhas.length);
  const paginas = filhas.map((numero) => {
    const pagina = objetos.get(numero);
    assert.match(pagina, /\/Type \/Page\b/);
    const conteudo = conteudoDe(referencia(pagina, 'Contents'));
    // Cada texto: "BT /F1 12 Tf 10 821.89 Td <4F4CC1> Tj ET"
    const textos = [...conteudo.matchAll(/\/(F\d) ([\d.]+) Tf ([\d.-]+) ([\d.-]+) Td <([0-9A-F]*)> Tj/g)]
      .map(([, fonte, tamanho, x, y, hex]) => ({ texto: deWinAnsi(hex), fonte, tamanho: Number(tamanho), x: Number(x), y: Number(y) }));
    return { pagina, conteudo, textos };
  });
  return { texto, objetos, final, catalogo, paginas, conteudoDe, referencia };
}

// O escritor de PDF -----------------------------------------------------------------------------------------

test('o PDF tem uma página por folha, e um leitor acha todos os objetos pelo endereço', () => {
  const pdf = lerPdf(montarPdf({
    titulo: 'Teste',
    paginas: [
      [{ tipo: 'texto', texto: 'PRIMEIRA', x: 10, y: 20, tamanho: 12 }],
      [],
      [{ tipo: 'texto', texto: 'TERCEIRA', x: 10, y: 20, tamanho: 12, negrito: true }],
    ],
  }));
  assert.equal(pdf.paginas.length, 3);
  assert.deepEqual(pdf.paginas.map((p) => p.textos.map((t) => t.texto)), [['PRIMEIRA'], [], ['TERCEIRA']]);
  // Folha A4 em pé, em pontos.
  assert.match(pdf.paginas[0].pagina, /\/MediaBox \[0 0 595\.28 841\.89\]/);
  assert.deepEqual([A4.largura, A4.altura], [595.28, 841.89]);
  // Letra normal (Helvetica) e negrito (Helvetica-Bold), com os acentos do português (WinAnsi).
  const fontes = [...pdf.objetos.values()].filter((objeto) => /\/Type \/Font/.test(objeto));
  assert.deepEqual(fontes.map((f) => f.match(/\/BaseFont \/([\w-]+)/)[1]).sort(), ['Helvetica', 'Helvetica-Bold']);
  fontes.forEach((fonte) => assert.match(fonte, /\/Encoding \/WinAnsiEncoding/));
  assert.equal(pdf.paginas[0].textos[0].fonte, 'F1');
  assert.equal(pdf.paginas[2].textos[0].fonte, 'F2');
});

test('no PDF, a posição é contada a partir do canto de cima da folha', () => {
  const pdf = lerPdf(montarPdf({ paginas: [[{ tipo: 'texto', texto: 'A', x: 42.5, y: 100, tamanho: 7 }]] }));
  const [texto] = pdf.paginas[0].textos;
  assert.equal(texto.x, 42.5);
  assert.equal(texto.y, 741.89); // 841,89 − 100: o PDF conta de baixo para cima
  assert.equal(texto.tamanho, 7);
});

test('o PDF guarda acentos e sinais, e nenhum texto consegue quebrar o arquivo', () => {
  const textos = [
    'ATENÇÃO BÁSICA – 12º PERÍODO', 'N° 1 (07-11H)', 'conta \\ barra ) parêntese (', '"<x>&', 'Coração: çãõéíóú ÇÃÕÉÍÓÚ',
    'endobj\nstream', '',
  ];
  const pdf = lerPdf(montarPdf({ paginas: [textos.map((texto, i) => ({ tipo: 'texto', texto, x: 10, y: 20 + i * 10, tamanho: 8 }))] }));
  assert.deepEqual(pdf.paginas[0].textos.map((t) => t.texto), ['ATENÇÃO BÁSICA – 12º PERÍODO', 'N° 1 (07-11H)',
    'conta \\ barra ) parêntese (', '"<x>&', 'Coração: çãõéíóú ÇÃÕÉÍÓÚ', 'endobj stream']);
  // Letra que a tabela do PDF não tem (emoji, grego) vira "?", em vez de estragar o texto ao lado.
  const estranho = lerPdf(montarPdf({ paginas: [[{ tipo: 'texto', texto: 'Ω mega 😀 ok', x: 0, y: 10, tamanho: 8 }]] }));
  assert.deepEqual(estranho.paginas[0].textos.map((t) => t.texto), ['? mega ? ok']);
});

test('o título do PDF aceita acentos', () => {
  const pdf = lerPdf(montarPdf({ titulo: '12º PERÍODO - RODÍZIO III', paginas: [[]] }));
  const info = pdf.objetos.get(pdf.referencia(pdf.final, 'Info'));
  const hex = info.match(/\/Title <([0-9A-F]+)>/)[1];
  assert.equal(hex.slice(0, 4), 'FEFF'); // UTF-16, que é como o PDF guarda título com acento
  const letras = hex.slice(4).match(/..../g).map((codigo) => String.fromCharCode(parseInt(codigo, 16))).join('');
  assert.equal(letras, '12º PERÍODO - RODÍZIO III');
});

test('retângulos: fundo, borda e espessura', () => {
  const pdf = lerPdf(montarPdf({
    paginas: [[
      { tipo: 'retangulo', x: 10, y: 20, largura: 100, altura: 50, fundo: '#ff0000' },
      { tipo: 'retangulo', x: 10, y: 20, largura: 100, altura: 50, borda: '#333333', espessura: 0.75 },
    ]],
  }));
  const { conteudo } = pdf.paginas[0];
  assert.match(conteudo, /1 0 0 rg 10 771\.89 100 50 re f/); // vermelho; 841,89 − 20 − 50 = 771,89
  assert.match(conteudo, /0\.2 0\.2 0\.2 RG 0\.75 w 10 771\.89 100 50 re S/);
});

test('a imagem (logo) entra inteira no PDF e é desenhada na página', () => {
  // Bytes de mentira no lugar de um JPEG, com valores altos e com textos que confundiriam um leitor descuidado.
  const jpeg = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x80, 0xC3, 0xA7, ...Buffer.from('endstream endobj'), 0xFF, 0xD9]);
  const pdf = lerPdf(montarPdf({
    paginas: [[{ tipo: 'imagem', x: 50, y: 40, largura: 85, altura: 85 }], [{ tipo: 'imagem', x: 0, y: 0, largura: 10, altura: 10 }]],
    imagem: { jpeg, largura: 160, altura: 160 },
  }));
  const [numero, objeto] = [...pdf.objetos].find(([, o]) => /\/Subtype \/Image/.test(o));
  assert.match(objeto, /\/Width 160 \/Height 160/);
  assert.match(objeto, /\/Filter \/DCTDecode/);
  assert.deepEqual([...Buffer.from(pdf.conteudoDe(numero), 'latin1')], [...jpeg]);
  // Na página: largura e altura, e o canto de baixo (841,89 − 40 − 85).
  assert.match(pdf.paginas[0].conteudo, /q 85 0 0 85 50 716\.89 cm \/Im1 Do Q/);
  assert.match(pdf.paginas[0].pagina, /\/XObject << \/Im1 \d+ 0 R >>/);
  // Sem imagem, o comando é ignorado (e o arquivo continua certo).
  const sem = lerPdf(montarPdf({ paginas: [[{ tipo: 'imagem', x: 0, y: 0, largura: 10, altura: 10 }]] }));
  assert.doesNotMatch(sem.paginas[0].conteudo, /Do/);
});

test('a largura do texto segue a tabela da Helvetica', () => {
  assert.equal(larguraDoTexto('', 10), 0);
  assert.equal(larguraDoTexto('Hello', 10), 22.78); // 722 + 556 + 222 + 222 + 556 milésimos
  assert.equal(larguraDoTexto('ESCALA 01', 7, true), Math.round((667 + 667 + 722 + 722 + 611 + 722 + 278 + 556 + 556) * 7) / 1000);
  // Com acento, a letra tem a largura da letra sem acento; o negrito é mais largo.
  assert.equal(larguraDoTexto('ÇÃÉ', 10), larguraDoTexto('CAE', 10));
  assert.ok(larguraDoTexto('Atenção', 10, true) > larguraDoTexto('Atenção', 10));
  // Letra fora da tabela conta como "?", que é o que sai no arquivo.
  assert.equal(larguraDoTexto('Ω', 10), larguraDoTexto('?', 10));
});

// O ofício desenhado nas folhas --------------------------------------------------------------------------------

const INSTITUICAO = ['Universidade CEUMA', 'Coordenação de Estágio', 'Coordenação do Curso de Medicina', 'Coordenação do Internato'];
const exemplo = criarExemploInicial();
const MARGEM = mm(15);

// O ofício do exemplo no rodízio 3: um módulo (com capa), um grupo só (sem capa) ou, sem módulo, o período inteiro.
function oficioDeExemplo(periodoId, moduloId = null, grupoId = null) {
  const dados = dadosDoPeriodo(exemplo, periodoId);
  return oficio(dados, { rodizioId: 'r3', moduloIds: moduloId ? [moduloId] : dados.modulos.map((m) => m.id), grupoId });
}
const textosDe = (comandos) => comandos.filter((c) => c.tipo === 'texto');
const semEspacos = (texto) => texto.replace(/\s+/g, '');
const tudoJunto = (comandos) => semEspacos(textosDe(comandos).map((c) => c.texto).join(' '));
const perto = (a, b, folga = 0.01) => Math.abs(a - b) <= folga;
const fimDoTexto = (c) => c.x + larguraDoTexto(c.texto, c.tamanho, c.negrito);

// Confere uma folha: nada passa das margens, e cada texto cabe na célula onde está
// (a célula é o menor retângulo com borda em volta do começo do texto).
function conferirQueCabe(comandos, onde = '') {
  const celulas = comandos.filter((c) => c.tipo === 'retangulo' && c.borda);
  comandos.filter((c) => !c.sombra).forEach((c) => { // a sombra da capa pode passar um pouco da margem, como na tela
    const direita = c.tipo === 'texto' ? fimDoTexto(c) : c.x + c.largura;
    const embaixo = c.tipo === 'texto' ? c.y : c.y + c.altura;
    const nome = `${onde} ${c.tipo} "${c.texto || ''}"`;
    assert.ok(c.x >= MARGEM - 0.01 && direita <= A4.largura - MARGEM + 0.01, `${nome} passa da margem do lado`);
    assert.ok(c.y >= MARGEM - 0.01 && embaixo <= A4.altura - MARGEM + 0.01, `${nome} passa da margem de cima ou de baixo`);
    if (c.tipo !== 'texto') return;
    const emVolta = celulas.filter((r) => c.x >= r.x && c.x <= r.x + r.largura && c.y >= r.y && c.y <= r.y + r.altura);
    if (!emVolta.length) return; // texto fora de tabela (as linhas da capa)
    const celula = emVolta.reduce((menor, r) => (r.largura * r.altura < menor.largura * menor.altura ? r : menor));
    assert.ok(direita <= celula.x + celula.largura + 0.01, `${nome} passa da célula`);
    assert.ok(c.y - c.tamanho * 0.72 >= celula.y, `${nome} sobe além da célula`);
  });
}

test('o ofício de um módulo vira uma capa e uma folha por grupo; um grupo sozinho sai sem capa', () => {
  const doModulo = oficioDeExemplo('p12', 'ue');
  assert.equal(folhasDoOficio(doModulo, { instituicao: INSTITUICAO }).length, 1 + doModulo.modulos[0].escalas.length);

  const doGrupo = oficioDeExemplo('p12', 'ue', 'K1');
  const [folha, ...outras] = folhasDoOficio(doGrupo, { instituicao: INSTITUICAO });
  assert.equal(outras.length, 0);
  assert.ok(tudoJunto(folha).includes('GRUPOK1'));
  assert.ok(!tudoJunto(folha).includes('UNIVERSIDADECEUMA'));

  const doPeriodo = oficioDeExemplo('p12');
  assert.equal(folhasDoOficio(doPeriodo, { instituicao: INSTITUICAO }).length,
    doPeriodo.modulos.reduce((soma, m) => soma + 1 + m.escalas.length, 0));
  assert.deepEqual(folhasDoOficio({ arquivo: 'vazio', modulos: [] }), []);
});

test('a capa tem a logo, a faixa com a instituição em maiúsculas, as linhas do ofício e a barra', () => {
  const resultado = oficioDeExemplo('p12', 'ue');
  const logo = { jpeg: Uint8Array.of(1, 2, 3), largura: 160, altura: 80 };
  const [capa] = folhasDoOficio(resultado, { instituicao: INSTITUICAO, logo });
  assert.deepEqual(textosDe(capa).map((c) => c.texto), [
    'UNIVERSIDADE CEUMA', 'COORDENAÇÃO DE ESTÁGIO', 'COORDENAÇÃO DO CURSO DE MEDICINA', 'COORDENAÇÃO DO INTERNATO',
    ...resultado.modulos[0].capa.linhas,
  ]);
  // Tudo no meio da folha, em negrito de 15 pontos.
  textosDe(capa).forEach((c) => {
    assert.ok(perto((c.x + fimDoTexto(c)) / 2, A4.largura / 2), `"${c.texto}" não está no meio`);
    assert.deepEqual([c.tamanho, c.negrito], [15, true]);
  });
  // A logo: 30 mm de altura, a largura na mesma proporção (aqui, o dobro), no meio e encostada na margem de cima.
  const [imagem] = capa.filter((c) => c.tipo === 'imagem');
  assert.ok(perto(imagem.altura, mm(30)) && perto(imagem.largura, mm(60)));
  assert.ok(perto(imagem.x, (A4.largura - mm(60)) / 2) && perto(imagem.y, MARGEM));
  // A faixa (da margem à margem, atrás das linhas da instituição) e a barra (115 × 8 mm, no meio), em azul.
  const [faixa, barra, ...mais] = capa.filter((c) => c.tipo === 'retangulo' && c.fundo === CORES_DO_DOCUMENTO.azul);
  assert.equal(mais.length, 0);
  assert.ok(perto(faixa.x, MARGEM) && perto(faixa.largura, mm(180)));
  textosDe(capa).slice(0, 4).forEach((c) => assert.ok(c.y > faixa.y && c.y < faixa.y + faixa.altura));
  textosDe(capa).slice(4).forEach((c) => assert.ok(c.y > faixa.y + faixa.altura && c.y < barra.y));
  assert.ok(perto(barra.largura, mm(115)) && perto(barra.altura, mm(8)) && perto(barra.x + barra.largura / 2, A4.largura / 2));
  // A sombra da faixa e da barra, como na tela: camadas de cinza, desenhadas antes do azul que fica por cima.
  const sombras = capa.filter((c) => c.sombra);
  assert.ok(sombras.length >= 8, 'a faixa e a barra têm sombra');
  sombras.forEach((c) => assert.match(`${c.tipo} ${c.fundo}`, /^retangulo #([0-9a-f]{2})\1\1$/));
  assert.ok(capa.findIndex((c) => c.sombra) < capa.indexOf(faixa) && capa.findLastIndex((c) => c.sombra) < capa.indexOf(barra));
  // A sombra da barra cai para a direita e para baixo; a da faixa, só para baixo.
  const daBarra = sombras.filter((c) => c.y > faixa.y + faixa.altura);
  assert.ok(daBarra.some((c) => c.x + c.largura > barra.x + barra.largura && c.y + c.altura > barra.y + barra.altura));
  assert.ok(sombras.every((c) => c.y + c.altura < A4.altura - MARGEM));
  conferirQueCabe(capa, 'capa');

  // Sem a logo, o resto fica no mesmo lugar.
  const [semLogo] = folhasDoOficio(resultado, { instituicao: INSTITUICAO });
  assert.equal(semLogo.filter((c) => c.tipo === 'imagem').length, 0);
  assert.deepEqual(textosDe(semLogo), textosDe(capa));
});

test('a folha de cada grupo tem a semana, o calendário e os alunos do ofício', () => {
  const resultado = oficioDeExemplo('p12', 'el'); // o Eletivo: o título leva a área do grupo
  const folhas = folhasDoOficio(resultado, { instituicao: INSTITUICAO }).slice(1);
  resultado.modulos[0].escalas.forEach((escala, i) => {
    const junto = tudoJunto(folhas[i]);
    [
      `ESCALA ${escala.numero}`, escala.titulo, 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'MANHÃ', 'TARDE',
      escala.grupo, 'N°', 'Nome Completo', 'R.A.',
      ...Object.values(escala.semana).flatMap((celula) => celula.itens.flat()),
      ...escala.alunos.flatMap((aluno) => [aluno.nome, aluno.matricula]),
    ].forEach((texto) => assert.ok(junto.includes(semEspacos(texto)), `falta "${texto}" na folha da escala ${escala.numero}`));

    // O calendário: os meses, e as iniciais e os números dos dias, na ordem.
    const textos = textosDe(folhas[i]).map((c) => c.texto);
    const dias = escala.meses.flatMap((mes) => mes.dias);
    escala.meses.forEach((mes) => assert.ok(textos.includes(mes.dias.length < 5 ? mes.nome.slice(0, 3) : mes.nome)));
    assert.ok(textos.join('|').includes(dias.map((dia) => dia.inicial).join('|')));
    assert.ok(textos.join('|').includes(dias.map((dia) => dia.dia).join('|')));
  });
  // Os alunos: o nome e o R.A. em letra normal de 12 pontos.
  const aluno = resultado.modulos[0].escalas[0].alunos[0];
  const doAluno = textosDe(folhas[0]).filter((c) => [aluno.nome, aluno.matricula].includes(c.texto));
  assert.deepEqual(doAluno.map((c) => [c.tamanho, Boolean(c.negrito)]), [[12, false], [12, false]]);
});

test('nenhum texto passa da célula nem da folha, em todos os períodos', () => {
  for (const periodoId of ['p9', 'p10', 'p11', 'p12']) {
    folhasDoOficio(oficioDeExemplo(periodoId), { instituicao: INSTITUICAO })
      .forEach((comandos, i) => conferirQueCabe(comandos, `${periodoId}, folha ${i + 1}:`));
  }
});

test('sábados, domingos e feriados ficam com fundo vermelho no calendário', () => {
  const resultado = oficioDeExemplo('p12', 'ue', 'K1');
  const [folha] = folhasDoOficio(resultado, { instituicao: INSTITUICAO });
  const folgas = resultado.modulos[0].escalas[0].meses.flatMap((mes) => mes.dias).filter((dia) => dia.folga);
  assert.ok(folgas.some((dia) => dia.feriado), 'o rodízio 3 do exemplo tem feriado');
  const vermelhos = folha.filter((c) => c.tipo === 'retangulo' && c.fundo === CORES_DO_DOCUMENTO.folga);
  assert.equal(vermelhos.length, folgas.length * 2); // a inicial e o número de cada dia de folga
  const dentro = (r) => textosDe(folha)
    .filter((t) => t.x > r.x && t.x < r.x + r.largura && t.y > r.y && t.y < r.y + r.altura)
    .map((t) => t.texto);
  const conteudos = vermelhos.map(dentro);
  conteudos.forEach((textos) => assert.equal(textos.length, 1));
  assert.deepEqual(conteudos.flat().filter((t) => /^\d+$/.test(t)).map(Number), folgas.map((dia) => dia.dia));
  assert.deepEqual(conteudos.flat().filter((t) => !/^\d+$/.test(t)), folgas.map((dia) => dia.inicial));
});

test('o conflito aparece marcado em vermelho na célula', () => {
  const resultado = oficioDeExemplo('p9', 'cm', 'A2');
  assert.equal(resultado.modulos[0].escalas[0].semana['qua-m'].conflito, true);
  const [folha] = folhasDoOficio(resultado, { instituicao: INSTITUICAO });
  const avisos = textosDe(folha).filter((c) => c.texto === 'CONFLITO');
  assert.deepEqual(avisos.map((c) => c.cor), [CORES_DO_DOCUMENTO.folga]);
  const [contorno, ...outros] = folha.filter((c) => c.tipo === 'retangulo' && c.borda === CORES_DO_DOCUMENTO.folga);
  assert.equal(outros.length, 0);
  const dentro = textosDe(folha)
    .filter((t) => t.x > contorno.x && t.x < contorno.x + contorno.largura && t.y > contorno.y && t.y < contorno.y + contorno.altura)
    .map((t) => t.texto);
  ['CONFLITO', 'DRA. PATRÍCIA LAGO', 'DRA. RENATA MELO'].forEach((texto) => assert.ok(dentro.includes(texto), `falta ${texto}`));
  conferirQueCabe(folha, 'conflito:');
});

test('as cores do documento podem vir de fora (as do css/base.css)', () => {
  const cores = { linha: '#0a0b0c', azulClaro: '#040506', azul: '#010203', folga: '#070809' };
  const usadas = new Set(folhasDoOficio(oficioDeExemplo('p12', 'ue'), { instituicao: INSTITUICAO, cores })
    .flat().filter((c) => !c.sombra).flatMap((c) => [c.fundo, c.borda]).filter(Boolean));
  assert.deepEqual([...usadas].sort(), Object.values(cores).sort());
});

test('nome comprido quebra em linhas, palavra maior que a célula é cortada e o horário não se parte', () => {
  const resultado = structuredClone(oficioDeExemplo('p12', 'ue', 'K1'));
  const comprido = 'DRA. MARIA APARECIDA DOS SANTOS OLIVEIRA DE ALBUQUERQUE';
  const colado = 'X'.repeat(80);
  resultado.modulos[0].escalas[0].semana['seg-m'] = { itens: [[comprido, `${colado} (07-11H)`, 'PRONTO-SOCORRO']], conflito: false };
  const [folha, ...outras] = folhasDoOficio(resultado, { instituicao: INSTITUICAO });
  assert.equal(outras.length, 0);
  conferirQueCabe(folha, 'textos compridos:');
  const textos = textosDe(folha).map((c) => c.texto);
  assert.ok(tudoJunto(folha).includes(semEspacos(comprido)) && tudoJunto(folha).includes(colado));
  assert.ok(textos.filter((t) => comprido.includes(t)).length >= 2, 'o nome comprido ocupa mais de uma linha');
  const comHorario = textos.filter((t) => t.includes('(07-') || t.includes('11H)'));
  assert.ok(comHorario.length > 0 && comHorario.every((t) => t.includes('(07-11H)')), 'o horário fica inteiro, na mesma linha');
  assert.ok(textos.includes('PRONTO-SOCORRO'));
});

test('grupo que não cabe numa folha continua na seguinte, com o cabeçalho de novo', () => {
  const resultado = structuredClone(oficioDeExemplo('p12', 'ue', 'K1'));
  resultado.modulos[0].escalas[0].alunos = Array.from({ length: 70 }, (_, i) => ({ nome: `ALUNO NÚMERO ${i + 1}`, matricula: String(5000 + i) }));
  const folhas = folhasDoOficio(resultado, { instituicao: INSTITUICAO });
  assert.ok(folhas.length > 1);
  folhas.forEach((comandos, i) => {
    conferirQueCabe(comandos, `folha ${i + 1}:`);
    const textos = textosDe(comandos).map((c) => c.texto);
    assert.ok(textos.includes('GRUPO K1') && textos.includes('Nome Completo'));
  });
  const nomes = folhas.flatMap((comandos) => textosDe(comandos).map((c) => c.texto)).filter((t) => t.startsWith('ALUNO NÚMERO'));
  assert.deepEqual(nomes, resultado.modulos[0].escalas[0].alunos.map((aluno) => aluno.nome));

  // Sem aluno nenhum, a tabela diz isso.
  resultado.modulos[0].escalas[0].alunos = [];
  const [vazia] = folhasDoOficio(resultado, { instituicao: INSTITUICAO });
  assert.ok(textosDe(vazia).some((c) => c.texto === 'NENHUM ALUNO NESTE GRUPO'));
});

test('o PDF do ofício tem as mesmas folhas e textos, o nome do ofício no título e a logo', () => {
  const resultado = oficioDeExemplo('p12', 'el');
  const opcoes = { instituicao: INSTITUICAO, logo: { jpeg: Uint8Array.of(0xFF, 0xD8, 0xFF, 0xD9), largura: 160, altura: 160 } };
  const pdf = lerPdf(oficioEmPdf(resultado, opcoes));
  const folhas = folhasDoOficio(resultado, opcoes);
  assert.deepEqual(pdf.paginas.map((p) => p.textos.map((t) => t.texto)), folhas.map((comandos) => textosDe(comandos).map((c) => c.texto)));
  assert.match(pdf.paginas[0].conteudo, /\/Im1 Do/);
  const titulo = pdf.objetos.get(pdf.referencia(pdf.final, 'Info')).match(/\/Title <FEFF([0-9A-F]+)>/)[1];
  assert.equal(titulo.match(/..../g).map((codigo) => String.fromCharCode(parseInt(codigo, 16))).join(''), resultado.arquivo);
  // Sem a logo (por exemplo, um grupo só, que não tem capa), o arquivo sai sem imagem.
  const semLogo = lerPdf(oficioEmPdf(oficioDeExemplo('p12', 'el', 'J3'), { instituicao: INSTITUICAO }));
  assert.equal(semLogo.paginas.length, 1);
  assert.ok(![...semLogo.objetos.values()].some((objeto) => /\/Subtype \/Image/.test(objeto)));
});

// O Word (.docx) --------------------------------------------------------------------------------------------------
// Um .docx é um zip com arquivos XML dentro. O leitor dos testes abre o zip pelo índice que fica no fim do arquivo,
// como o Word faz, e confere endereços, tamanhos e o código de conferência (CRC) de cada arquivo, com uma conta
// própria (diferente da do programa). Depois confere que cada XML está bem formado.

function crcDosTestes(bytes) {
  let crc = 0xFFFFFFFF;
  for (const byte of bytes) {
    crc ^= byte;
    for (let volta = 0; volta < 8; volta += 1) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function lerZip(bytes) {
  assert.ok(bytes instanceof Uint8Array, 'o zip vem em bytes (Uint8Array)');
  const b = Buffer.from(bytes);
  const fim = b.lastIndexOf(Buffer.from([0x50, 0x4B, 0x05, 0x06]));
  assert.equal(fim, b.length - 22, 'o zip termina com o registro final');
  const quantos = b.readUInt16LE(fim + 10);
  assert.equal(b.readUInt16LE(fim + 8), quantos);
  let posicao = b.readUInt32LE(fim + 16);
  assert.equal(posicao + b.readUInt32LE(fim + 12), fim, 'o índice vai até o registro final');
  const arquivos = new Map();
  for (let i = 0; i < quantos; i += 1) {
    assert.equal(b.readUInt32LE(posicao), 0x02014B50, `entrada ${i + 1} do índice`);
    const [metodo, crc, guardado, tamanho] = [b.readUInt16LE(posicao + 10), b.readUInt32LE(posicao + 16), b.readUInt32LE(posicao + 20), b.readUInt32LE(posicao + 24)];
    const [tamanhoDoNome, extra, comentario, endereco] = [b.readUInt16LE(posicao + 28), b.readUInt16LE(posicao + 30), b.readUInt16LE(posicao + 32), b.readUInt32LE(posicao + 42)];
    const nome = b.toString('utf8', posicao + 46, posicao + 46 + tamanhoDoNome);
    assert.deepEqual([metodo, guardado], [0, tamanho], `${nome}: guardado sem compactar`);
    // O cabeçalho que fica antes do próprio arquivo repete os mesmos dados.
    assert.equal(b.readUInt32LE(endereco), 0x04034B50, `${nome}: cabeçalho no endereço anotado`);
    assert.deepEqual([b.readUInt32LE(endereco + 14), b.readUInt32LE(endereco + 18), b.readUInt32LE(endereco + 22)], [crc, tamanho, tamanho]);
    assert.equal(b.toString('utf8', endereco + 30, endereco + 30 + b.readUInt16LE(endereco + 26)), nome);
    const inicio = endereco + 30 + b.readUInt16LE(endereco + 26) + b.readUInt16LE(endereco + 28);
    const conteudo = b.subarray(inicio, inicio + tamanho);
    assert.equal(crcDosTestes(conteudo), crc, `${nome}: código de conferência`);
    arquivos.set(nome, conteudo);
    posicao += 46 + tamanhoDoNome + extra + comentario;
  }
  assert.equal(posicao, fim);
  return arquivos;
}

const DE_XML = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };
const deXml = (texto) => texto.replace(/&(amp|lt|gt|quot|apos);/g, (entidade) => DE_XML[entidade]);

// XML bem formado: começa com a declaração, as tags abrem e fecham na ordem, os atributos vêm entre aspas,
// e não há "<" nem "&" soltos, nem letra de controle (que o Word recusa).
function conferirXml(texto, nome) {
  const declaracao = texto.match(/^<\?xml version="1\.0" encoding="UTF-8" standalone="yes"\?>\n?/);
  assert.ok(declaracao, `${nome}: começa com a declaração de XML`);
  const pedaco = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|([^<]+)/y;
  const abertas = [];
  let posicao = declaracao[0].length;
  while (posicao < texto.length) {
    pedaco.lastIndex = posicao;
    const achado = pedaco.exec(texto);
    assert.ok(achado, `${nome}: XML quebrado perto de "${texto.slice(posicao, posicao + 70)}"`);
    posicao = pedaco.lastIndex;
    const [, fecha, tag, atributos, sozinha, solto] = achado;
    const escrito = solto !== undefined ? solto : atributos;
    assert.doesNotMatch(escrito.replace(/&(amp|lt|gt|quot|apos);/g, ''), /&/, `${nome}: "&" solto em "${escrito.slice(0, 60)}"`);
    // eslint-disable-next-line no-control-regex
    assert.doesNotMatch(escrito, /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/, `${nome}: letra de controle`);
    if (solto !== undefined) continue;
    if (fecha) assert.equal(abertas.pop(), tag, `${nome}: </${tag}> fora de ordem`);
    else if (!sozinha) abertas.push(tag);
  }
  assert.deepEqual(abertas, [], `${nome}: tags sem fechar`);
}

// Abre o .docx (conferindo o zip e os XML) e separa o que os testes olham: parágrafos e tabelas.
function lerDocx(bytes) {
  const arquivos = lerZip(bytes);
  const textoDe = (nome) => Buffer.from(arquivos.get(nome)).toString('utf8');
  [...arquivos.keys()].filter((nome) => /\.(xml|rels)$/.test(nome)).forEach((nome) => conferirXml(textoDe(nome), nome));
  const documento = textoDe('word/document.xml');
  // As linhas de texto de um trecho: <w:br/> e o fim do parágrafo separam as linhas; o hífen e o espaço "que não quebram" contam como os comuns.
  const linhasDe = (xml) => deXml(xml.replace(/<w:br\/>|<\/w:p>/g, '\n').replace(/<w:noBreakHyphen\/>/g, '-').replace(/<[^>]+>/g, ''))
    .replace(/ /g, ' ').split('\n');
  const paragrafos = [...documento.matchAll(/<w:p>([\s\S]*?)<\/w:p>/g)].map(([, xml]) => ({ xml, linhas: linhasDe(xml) }));
  const tabelas = [...documento.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g)].map(([, xml]) => ({
    xml,
    largura: Number(xml.match(/<w:tblW w:w="(\d+)" w:type="dxa"\/>/)[1]),
    colunas: [...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((achado) => Number(achado[1])),
    linhas: [...xml.matchAll(/<w:tr>([\s\S]*?)<\/w:tr>/g)].map(([, linha]) => [...linha.matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map(([, celula]) => ({
      xml: celula,
      largura: Number(celula.match(/<w:tcW w:w="(\d+)" w:type="dxa"\/>/)[1]),
      colunas: Number((celula.match(/<w:gridSpan w:val="(\d+)"\/>/) || [0, 1])[1]),
      juncao: /<w:vMerge w:val="restart"\/>/.test(celula) ? 'inicio' : /<w:vMerge\/>/.test(celula) ? 'continua' : null,
      fundo: (celula.match(/<w:shd [^>]*w:fill="([0-9A-F]{6})"/) || [])[1] || null,
      linhas: linhasDe(celula).filter(Boolean),
    }))),
  }));
  return { arquivos, textoDe, documento, paragrafos, tabelas };
}

const somar = (numeros) => numeros.reduce((total, n) => total + n, 0);
const PNG_DE_MENTIRA = Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3, 255]);
const comLogo = { instituicao: INSTITUICAO, logo: { png: PNG_DE_MENTIRA, largura: 160, altura: 160 } };

test('o zip guarda os arquivos inteiros, com o índice e o código de conferência certos', () => {
  assert.equal(crcDosTestes(Buffer.from('123456789')), 0xCBF43926); // valor conhecido: dá para confiar na conta dos testes
  const comMarca = Uint8Array.from([0, 255, 128, 0x50, 0x4B, 0x05, 0x06, 1, 2]); // tem, no meio, a marca do fim de um zip
  const arquivos = lerZip(montarZip([
    { nome: '[Content_Types].xml', bytes: Uint8Array.from(Buffer.from('<a>ção</a>')) },
    { nome: 'word/media/logo.png', bytes: comMarca },
    { nome: 'vazio.txt', bytes: new Uint8Array(0) },
  ]));
  assert.deepEqual([...arquivos.keys()], ['[Content_Types].xml', 'word/media/logo.png', 'vazio.txt']);
  assert.equal(arquivos.get('[Content_Types].xml').toString('utf8'), '<a>ção</a>');
  assert.deepEqual([...arquivos.get('word/media/logo.png')], [...comMarca]);
  assert.equal(arquivos.get('vazio.txt').length, 0);
});

test('o Word do ofício é um zip com as partes que o Word espera, a folha A4 e a letra Arial', () => {
  const docx = lerDocx(oficioEmDocx(oficioDeExemplo('p12', 'el'), comLogo));
  assert.deepEqual([...docx.arquivos.keys()], ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml',
    'word/settings.xml', 'word/_rels/document.xml.rels', 'word/media/logo.png']);
  assert.deepEqual([...docx.arquivos.get('word/media/logo.png')], [...PNG_DE_MENTIRA]);
  const tipos = docx.textoDe('[Content_Types].xml');
  ['Extension="png" ContentType="image/png"', 'PartName="/word/document.xml"', 'PartName="/word/styles.xml"', 'PartName="/word/settings.xml"']
    .forEach((trecho) => assert.ok(tipos.includes(trecho), `falta ${trecho}`));
  assert.match(docx.textoDe('_rels/.rels'), /officeDocument" Target="word\/document\.xml"/);
  // A imagem usada no documento é a que as ligações apontam.
  const ligacoes = docx.textoDe('word/_rels/document.xml.rels');
  const [, idDaImagem] = docx.documento.match(/<a:blip r:embed="(\w+)"\/>/);
  assert.match(ligacoes, new RegExp(`Id="${idDaImagem}" Type="[^"]*/image" Target="media/logo\\.png"`));
  assert.match(ligacoes, /\/styles" Target="styles\.xml"/);
  // Folha A4 em pé, com 15 mm de margem (em vigésimos de ponto), e Arial como letra do documento.
  assert.match(docx.documento, /<w:pgSz w:w="11906" w:h="16838"\/>/);
  assert.match(docx.documento, /<w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" /);
  assert.match(docx.textoDe('word/styles.xml'), /<w:rFonts w:ascii="Arial" w:hAnsi="Arial"/);

  // Sem a logo (um grupo só não tem capa), o arquivo sai sem imagem e sem a ligação para ela.
  const semLogo = lerDocx(oficioEmDocx(oficioDeExemplo('p12', 'el', 'J3'), { instituicao: INSTITUICAO }));
  assert.ok(!semLogo.arquivos.has('word/media/logo.png'));
  assert.doesNotMatch(semLogo.documento, /<w:drawing>/);
  assert.doesNotMatch(semLogo.textoDe('word/_rels/document.xml.rels'), /image/);
});

test('no Word, cada folha começa numa página nova e as tabelas têm a grade inteira', () => {
  const resultado = oficioDeExemplo('p12', 'el');
  const docx = lerDocx(oficioEmDocx(resultado, comLogo));
  const { escalas } = resultado.modulos[0];
  assert.equal((docx.documento.match(/<w:pageBreakBefore\/>/g) || []).length, folhasDoOficio(resultado, comLogo).length - 1);
  assert.equal(docx.tabelas.length, 2 + escalas.length * 3); // capa: a faixa e a barra; cada grupo: semana, calendário e alunos

  // O Word recusa (ou desarruma) tabela em que alguma linha não fecha a grade: confere todas.
  docx.tabelas.forEach((tabela, t) => {
    assert.equal(somar(tabela.colunas), tabela.largura, `tabela ${t + 1}: as colunas somam a largura`);
    assert.ok(tabela.largura <= 10205, `tabela ${t + 1}: cabe entre as margens (180 mm)`);
    tabela.linhas.forEach((linha, l) => {
      assert.equal(somar(linha.map((c) => c.colunas)), tabela.colunas.length, `tabela ${t + 1}, linha ${l + 1}: fecha a grade`);
      assert.equal(somar(linha.map((c) => c.largura)), tabela.largura, `tabela ${t + 1}, linha ${l + 1}: larguras`);
      linha.forEach((celula) => assert.match(celula.xml, /<w:p>/, 'toda célula tem um parágrafo'));
    });
  });
  // "ESCALA 01" ocupa duas linhas; "ESCALA", na faixa do calendário, três.
  const [semana, calendario, alunos] = docx.tabelas.slice(2);
  assert.deepEqual(semana.linhas.map((linha) => linha.map((c) => c.juncao || '-').join('')),
    ['inicio-', 'continua-----', '------', '------']);
  assert.deepEqual(semana.linhas[0].map((c) => c.colunas), [1, 5]);
  assert.deepEqual(calendario.linhas.map((linha) => linha[0].juncao), ['inicio', 'continua', 'continua']);
  assert.ok(perto(semana.largura, 10205, 20) && perto(calendario.largura, 10205, 20) && perto(alunos.largura, 10205, 20));
  // Se a lista de alunos passar da folha, o Word repete as duas linhas de cabeçalho na folha seguinte.
  assert.equal((alunos.xml.match(/<w:tblHeader\/>/g) || []).length, 2);
});

test('o Word tem todos os textos do ofício', () => {
  const resultado = oficioDeExemplo('p12', 'el');
  const docx = lerDocx(oficioEmDocx(resultado, comLogo));
  const linhas = new Set(docx.paragrafos.flatMap((p) => p.linhas));
  const esperadas = [
    'UNIVERSIDADE CEUMA', 'COORDENAÇÃO DE ESTÁGIO', 'COORDENAÇÃO DO CURSO DE MEDICINA', 'COORDENAÇÃO DO INTERNATO',
    ...resultado.modulos[0].capa.linhas,
    ...resultado.modulos[0].escalas.flatMap((escala) => [
      `ESCALA ${escala.numero}`, escala.titulo, 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'MANHÃ', 'TARDE', 'ESCALA',
      escala.grupo, 'N°', 'Nome Completo', 'R.A.',
      ...Object.values(escala.semana).flatMap((celula) => celula.itens.flat()),
      ...escala.alunos.flatMap((aluno) => [aluno.nome, aluno.matricula]),
      ...escala.meses.map((mes) => (mes.dias.length < 5 ? mes.nome.slice(0, 3) : mes.nome)),
    ]),
  ];
  esperadas.forEach((texto) => assert.ok(linhas.has(texto), `falta "${texto}" no Word`));
  // O calendário do primeiro grupo: as iniciais e os números dos dias, na ordem.
  const [, inicial, numeros] = docx.tabelas[3].linhas;
  const dias = resultado.modulos[0].escalas[0].meses.flatMap((mes) => mes.dias);
  assert.deepEqual(inicial.slice(1).map((c) => c.linhas.join('')), dias.map((dia) => dia.inicial));
  assert.deepEqual(numeros.slice(1).map((c) => c.linhas.join('')), dias.map((dia) => String(dia.dia)));
  // O horário entre parênteses não se parte: o hífen dele é o "hífen que não quebra" do Word.
  assert.match(docx.documento, /\(07<\/w:t><w:noBreakHyphen\/><w:t xml:space="preserve">11H\)<\/w:t>/);
});

test('no Word, as folgas, o título e o conflito têm as cores do documento', () => {
  const resultado = oficioDeExemplo('p12', 'ue', 'K1');
  const [semana, calendario] = lerDocx(oficioEmDocx(resultado, { instituicao: INSTITUICAO })).tabelas;
  const dias = resultado.modulos[0].escalas[0].meses.flatMap((mes) => mes.dias);
  const pintadas = (linha) => linha.slice(1).map((c) => c.fundo === 'FF0000');
  assert.deepEqual(pintadas(calendario.linhas[1]), dias.map((dia) => dia.folga));
  assert.deepEqual(pintadas(calendario.linhas[2]), dias.map((dia) => dia.folga));
  assert.deepEqual([semana.linhas[0][0].fundo, semana.linhas[0][1].fundo, calendario.linhas[0][0].fundo], [null, '8ED0EA', '8ED0EA']);

  // O conflito do exemplo (grupo A2, quarta de manhã): moldura e aviso em vermelho.
  const [comConflito] = lerDocx(oficioEmDocx(oficioDeExemplo('p9', 'cm', 'A2'), { instituicao: INSTITUICAO })).tabelas;
  const celula = comConflito.linhas[2][3];
  assert.deepEqual(celula.linhas, ['CONFLITO', 'DRA. PATRÍCIA LAGO', 'ENFERMARIA (07-11H)', 'HOSPITAL ESTADUAL',
    'DRA. RENATA MELO', 'PRONTO ATENDIMENTO (07-11H)', 'HOSPITAL ESTADUAL']);
  assert.match(celula.xml, /<w:tcBorders>(<w:(top|left|bottom|right) w:val="single" w:sz="12" w:space="0" w:color="FF0000"\/>){4}<\/w:tcBorders>/);
  assert.match(celula.xml, /<w:color w:val="FF0000"\/>(?:(?!<w:t).)*<w:t[^>]*>CONFLITO/);
  assert.equal((comConflito.xml.match(/w:color="FF0000"/g) || []).length, 4, 'só a célula do conflito tem moldura vermelha');

  // As cores podem vir de fora (as do css/base.css).
  const cores = { linha: '#0a0b0c', azulClaro: '#040506', azul: '#010203', folga: '#070809' };
  const { documento } = lerDocx(oficioEmDocx(oficioDeExemplo('p12', 'ue'), { instituicao: INSTITUICAO, cores }));
  ['w:color="0A0B0C"', 'w:fill="040506"', 'w:fill="010203"', 'w:fill="070809"'].forEach((trecho) => assert.ok(documento.includes(trecho), `falta ${trecho}`));
  ['333333', '8ED0EA', '12B5EA', 'FF0000'].forEach((cor) => assert.ok(!documento.includes(cor), `sobrou a cor padrão ${cor}`));
});

test('texto com sinais de XML ou letra de controle não estraga o Word', () => {
  const resultado = structuredClone(oficioDeExemplo('p12', 'ue', 'K1'));
  const [escala] = resultado.modulos[0].escalas;
  escala.alunos[0].nome = 'ANA "<x>& </w:t></w:p> \u0001\u000B FIM';
  escala.titulo = 'MÓDULO <b>&amp;</b>';
  escala.semana['seg-m'] = { itens: [['DR. O\'NEILL & CIA', 'SALA <1> (07-11H)', ']]>']], conflito: false };
  escala.alunos = [...escala.alunos, { nome: '', matricula: null }];
  const docx = lerDocx(oficioEmDocx(resultado, { instituicao: ['A & B <c>'] })); // lerDocx falha se algum XML quebrar
  const linhas = new Set(docx.paragrafos.flatMap((p) => p.linhas));
  ['ANA "<x>& </w:t></w:p>  FIM', 'MÓDULO <b>&amp;</b>', 'DR. O\'NEILL & CIA', 'SALA <1> (07-11H)', ']]>']
    .forEach((texto) => assert.ok(linhas.has(texto), `falta "${texto}"`));
  // Grupo sem aluno nenhum.
  escala.alunos = [];
  const vazio = lerDocx(oficioEmDocx(resultado, { instituicao: INSTITUICAO }));
  assert.ok(vazio.paragrafos.some((p) => p.linhas.includes('NENHUM ALUNO NESTE GRUPO')));
  // Ofício sem folha nenhuma ainda é um Word que abre (uma página em branco).
  lerDocx(oficioEmDocx({ arquivo: 'vazio', modulos: [] }));
});
