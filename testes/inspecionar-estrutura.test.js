import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { montarZip } from '../js/exportar/docx.js';
import { inspecionarCaminho } from '../ferramentas/inspecionar-estrutura.js';

const bytes = (texto) => new TextEncoder().encode(texto);

function zipComDeflate(arquivos) {
  const locais = [];
  const centrais = [];
  let deslocamento = 0;

  arquivos.forEach(({ nome, conteudo }) => {
    const nomeBytes = Buffer.from(nome, 'utf8');
    const original = Buffer.from(conteudo);
    const comprimido = deflateRawSync(original);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(0, 10);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(comprimido.length, 18);
    local.writeUInt32LE(original.length, 22);
    local.writeUInt16LE(nomeBytes.length, 26);
    local.writeUInt16LE(0, 28);
    const parteLocal = Buffer.concat([local, nomeBytes, comprimido]);
    locais.push(parteLocal);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(0, 12);
    central.writeUInt32LE(0, 16);
    central.writeUInt32LE(comprimido.length, 20);
    central.writeUInt32LE(original.length, 24);
    central.writeUInt16LE(nomeBytes.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(deslocamento, 42);
    centrais.push(Buffer.concat([central, nomeBytes]));
    deslocamento += parteLocal.length;
  });

  const diretorio = Buffer.concat(centrais);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(arquivos.length, 8);
  eocd.writeUInt16LE(arquivos.length, 10);
  eocd.writeUInt32LE(diretorio.length, 12);
  eocd.writeUInt32LE(deslocamento, 16);
  return Buffer.concat([...locais, diretorio, eocd]);
}

test('inspeciona DOCX e XLSX sem expor conteúdo, nomes internos ou caminhos', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'estagio-estrutura-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));

  const docx = montarZip([
    { nome: '[Content_Types].xml', bytes: bytes('<Types/>') },
    { nome: 'word/document.xml', bytes: bytes(`
      <w:document xmlns:w="w"><w:body>
        <w:p><w:r><w:t>NOME CONFIDENCIAL DOCX</w:t></w:r></w:p>
        <w:tbl><w:tr><w:tc><w:p/></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl>
        <w:sectPr/><w:hyperlink/><w:fldSimple/><w:sdt/><w:br w:type="page"/>
      </w:body></w:document>`),
    },
    { nome: 'word/styles.xml', bytes: bytes('<w:styles xmlns:w="w"><w:style/><w:style/></w:styles>') },
    { nome: 'word/header1.xml', bytes: bytes('<w:hdr xmlns:w="w"><w:p><w:r><w:t>CABEÇALHO SECRETO</w:t></w:r></w:p></w:hdr>') },
    { nome: 'word/footer1.xml', bytes: bytes('<w:ftr xmlns:w="w"><w:p/></w:ftr>') },
    { nome: 'word/comments.xml', bytes: bytes('<w:comments xmlns:w="w"><w:comment><w:p/></w:comment></w:comments>') },
    { nome: 'word/footnotes.xml', bytes: bytes('<w:footnotes xmlns:w="w"><w:footnote/><w:footnote/></w:footnotes>') },
    { nome: 'word/media/image1.png', bytes: new Uint8Array([1, 2, 3]) },
  ]);
  fs.writeFileSync(path.join(pasta, 'paciente-confidencial.docx'), docx);

  const xlsx = zipComDeflate([
    { nome: '[Content_Types].xml', conteudo: bytes('<Types/>') },
    { nome: 'xl/workbook.xml', conteudo: bytes(`
      <workbook><sheets><sheet name="PACIENTES SECRETOS"/><sheet name="CPFS" state="hidden"/></sheets></workbook>`),
    },
    { nome: 'xl/worksheets/sheet1.xml', conteudo: bytes(`
      <worksheet><dimension ref="A1:D20"/><sheetData>
        <row><c s="1"><v>CPF CONFIDENCIAL</v></c><c><f>SOMA_SECRETA</f></c></row>
        <row><c/></row>
      </sheetData><mergeCells><mergeCell ref="A1:B1"/></mergeCells>
      <dataValidations><dataValidation/></dataValidations><hyperlinks><hyperlink/></hyperlinks><drawing/>
      </worksheet>`),
    },
    { nome: 'xl/worksheets/sheet2.xml', conteudo: bytes('<worksheet><dimension ref="A1"/><sheetData><row><c/></row></sheetData></worksheet>') },
    { nome: 'xl/styles.xml', conteudo: bytes('<styleSheet><fonts><font/></fonts><fills><fill/></fills><borders><border/></borders><cellXfs><xf/><xf/></cellXfs></styleSheet>') },
    { nome: 'xl/sharedStrings.xml', conteudo: bytes('<sst count="2" uniqueCount="2"><si><t>SEGREDO XLSX</t></si><si><t>OUTRO SEGREDO</t></si></sst>') },
    { nome: 'xl/charts/chart1.xml', conteudo: bytes('<chart/>') },
    { nome: 'xl/tables/table1.xml', conteudo: bytes('<table/>') },
    { nome: 'xl/pivotTables/pivotTable1.xml', conteudo: bytes('<pivotTable/>') },
    { nome: 'xl/media/image1.jpeg', conteudo: new Uint8Array([4, 5, 6]) },
  ]);
  fs.writeFileSync(path.join(pasta, 'dados-reais.xlsx'), xlsx);

  const relatorio = inspecionarCaminho(pasta);
  assert.equal(relatorio.conteudoExposto, false);
  assert.equal(relatorio.arquivos.length, 2);
  assert.deepEqual(relatorio.arquivos.map((arquivo) => arquivo.id), ['arquivo_1', 'arquivo_2']);

  const documento = relatorio.arquivos.find((arquivo) => arquivo.formato === 'DOCX');
  assert.equal(documento.estrutura.tabelas, 1);
  assert.equal(documento.estrutura.celulasDeTabela, 2);
  assert.equal(documento.estrutura.estilos, 2);
  assert.equal(documento.estrutura.imagens.quantidade, 1);

  const planilha = relatorio.arquivos.find((arquivo) => arquivo.formato === 'XLSX');
  assert.equal(planilha.estrutura.planilhas.length, 2);
  assert.equal(planilha.estrutura.planilhasOcultas, 1);
  assert.deepEqual(planilha.estrutura.planilhas[0].dimensao, { linhas: 20, colunas: 4 });
  assert.equal(planilha.estrutura.planilhas[0].formulas, 1);
  assert.equal(planilha.estrutura.formatosDeCelula, 2);

  const saida = JSON.stringify(relatorio);
  ['NOME CONFIDENCIAL', 'CABEÇALHO SECRETO', 'PACIENTES SECRETOS', 'CPF CONFIDENCIAL',
    'SEGREDO XLSX', 'paciente-confidencial', pasta].forEach((segredo) => assert.equal(saida.includes(segredo), false));

  const script = fileURLToPath(new URL('../ferramentas/inspecionar-estrutura.js', import.meta.url));
  const arquivoDoRelatorio = path.join(pasta, 'estrutura-sanitizada.json');
  const executado = spawnSync(process.execPath, [script, pasta, '--saida', arquivoDoRelatorio], { encoding: 'utf8' });
  assert.equal(executado.status, 0, executado.stderr);
  assert.equal(executado.stdout.trim(), 'Relatório estrutural sanitizado gravado.');
  const relatorioGravado = fs.readFileSync(arquivoDoRelatorio, 'utf8');
  ['NOME CONFIDENCIAL', 'PACIENTES SECRETOS', 'SEGREDO XLSX', 'paciente-confidencial', pasta]
    .forEach((segredo) => assert.equal(relatorioGravado.includes(segredo), false));
});
