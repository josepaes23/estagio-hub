// Teste de privacidade da leitura mascarada (ferramentas/ler-modelo-mascarado.js): ela mostra o texto e a
// formatação de um modelo .docx, mas troca nomes, números e contatos por marcadores antes de mostrar.
// O documento do teste é de mentira, montado aqui, com nomes e números inventados no lugar dos dados pessoais.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { montarZip } from '../js/exportar/docx.js';
import { mascarar, lerModeloMascarado } from '../ferramentas/ler-modelo-mascarado.js';

test('a máscara troca nomes, números e contatos e mantém o texto da instituição', () => {
  assert.equal(mascarar('Prezada Secretária Municipal de Saúde Joana Quixabeira,'), 'Prezada Secretária Municipal de Saúde [NOME] [NOME],');
  assert.equal(mascarar('sob a orientação da DRA. ZEBEDEIA TAL, CRM 54321.'), 'sob a orientação da DRA. [NOME] [NOME], CRM [NÚMERO #####].');
  assert.equal(mascarar('COORDENAÇÃO DE MEDICINA'), 'COORDENAÇÃO DE MEDICINA');
  assert.equal(mascarar('solicitamos a autorização para o estágio supervisionado'), 'solicitamos a autorização para o estágio supervisionado');
  // Num nome completo, some tudo; inclusive palavra conhecida que também é sobrenome ("Dias", "Campos").
  assert.equal(mascarar('Maria Clara Quixabeira'), '[NOME] [NOME] [NOME]');
  assert.equal(mascarar('com a Dra. Ana Campos Dias, nos dias e campos'), 'com a Dra. [NOME] [NOME] [NOME], nos dias e campos');
  assert.equal(mascarar('Informamos o contato joana@exemplo.com ou (98) 99999-0000, até 19/11/2026.'),
    'Informamos o contato [CONTATO] ou ([NÚMERO ##]) [NÚMERO #####-####], até [NÚMERO ##/##/####].');
  // O número mostra só o formato: os algarismos viram #. Letras de unidade (h, º) ficam; outras letras somem com ele.
  assert.equal(mascarar('das 07h às 11h, 12º PERÍODO, CRM/MA 1234, usuário joao2026'), 'das [NÚMERO ##h] às [NÚMERO ##h], [NÚMERO ##º] PERÍODO, CRM/MA [NÚMERO ####], usuário [NÚMERO]');
  // Abreviações e palavras com o acento guardado separado (como o Word às vezes grava) ficam.
  assert.equal(mascarar('Solicitamos a V. Sª o MÓDULO'), 'Solicitamos a V. Sª o MÓDULO');
  // Linha de assinatura e itálico.
  assert.equal(mascarar('______________________'), '______________________');
  // Palavra com maiúscula que não está na lista da instituição some, por cautela (pode ser um nome).
  assert.equal(mascarar('Escreva para nós'), '[NOME] para nós');
  assert.equal(mascarar('Nome do aluno | R.A. | CH TOTAL'), 'Nome do aluno | R.A. | CH TOTAL');
});

// Monta um .docx de mentira com: título em negrito, saudação com um nome partido em dois pedaços (o Word faz isso),
// campo do Word com número, imagem com descrição, tabela de alunos, cabeçalho com contatos e folha deitada.
function documentoDeMentira(pasta) {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const corpo = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W}" xmlns:wp="x" xmlns:a="y"><w:body>
<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="24"/></w:rPr><w:t>COORDENAÇÃO DE MEDICINA</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">Ofício Nº </w:t></w:r><w:sdt><w:sdtPr><w:alias w:val="Número do ofício"/></w:sdtPr><w:sdtContent><w:r><w:t>031/2026</w:t></w:r></w:sdtContent></w:sdt></w:p>
<w:p><w:r><w:t xml:space="preserve">Prezada Secretária Municipal de Saúde </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>Joa</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>na Quixabeira</w:t></w:r><w:r><w:t>,</w:t></w:r></w:p>
<w:p><w:pPr><w:jc w:val="both"/><w:ind w:firstLine="709"/><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr><w:r><w:t xml:space="preserve">sob a orientação da preceptora DRA. ZEBEDEIA TAL, CRM 54321, nos dias </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>SEGUNDA A SEXTA</w:t></w:r></w:p>
<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>____________</w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve"> itálico de exemplo</w:t></w:r></w:p>
<w:p><w:r><w:drawing><wp:inline><wp:extent cx="1009650" cy="1009650"/><wp:docPr id="1" name="Foto Joana Quixabeira" descr="Joana Quixabeira"/></wp:inline></w:drawing></w:r></w:p>
<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="5000"/><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid>
<w:tr><w:tc><w:tcPr><w:shd w:val="clear" w:fill="D9D9D9"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Nome do aluno</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>R.A.</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>CH TOTAL</w:t></w:r></w:p></w:tc></w:tr>
<w:tr><w:tc><w:p><w:r><w:t>Ana Quixabeira Moura</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>20221234</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>200</w:t></w:r></w:p></w:tc></w:tr>
</w:tbl>
<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1417" w:right="1105" w:bottom="1134" w:left="1417" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr>
</w:body></w:document>`;
  const cabecalho = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="${W}"><w:p><w:r><w:t>joana.quixabeira@exemplo.com · (98) 99999-0000</w:t></w:r></w:p></w:hdr>`;
  const arquivo = path.join(pasta, 'Solicitação Joana Quixabeira.docx');
  fs.writeFileSync(arquivo, montarZip([
    { nome: 'word/document.xml', bytes: new TextEncoder().encode(corpo) },
    { nome: 'word/header1.xml', bytes: new TextEncoder().encode(cabecalho) },
  ]));
}

test('a leitura mascarada mostra o modelo sem nenhum nome, número ou contato do documento', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'mascarado-'));
  try {
    documentoDeMentira(pasta);
    const saida = lerModeloMascarado(pasta, 1);

    // Nada pessoal, nem o nome do arquivo.
    ['Joana', 'Joa', 'Quixabeira', 'Zebedeia', 'ZEBEDEIA', 'Moura', '54321', '20221234', '031', 'exemplo.com', '99999', 'Solicitação Joana']
      .forEach((segredo) => assert.ok(!saida.includes(segredo), `apareceu "${segredo}"`));
    assert.doesNotMatch(saida, /\bTAL\b|\bAna\b|\b200\b/);

    // O texto da instituição, a formatação e a estrutura aparecem.
    ['arquivo_1', '**COORDENAÇÃO DE MEDICINA**', 'Prezada Secretária Municipal de Saúde **[NOME] [NOME]**,',
      'sob a orientação da preceptora DRA. [NOME] [NOME], CRM [NÚMERO #####], nos dias **SEGUNDA A SEXTA**', '**____________**', '⟪itálico de exemplo⟫',
      'Número do ofício', 'Nome do aluno', 'R.A.', 'CH TOTAL', 'D9D9D9', 'deitada', 'centro', 'justificado', '12 pt', '[IMAGEM']
      .forEach((trecho) => assert.ok(saida.includes(trecho), `falta "${trecho}"`));
    assert.ok(saida.includes('3 colunas'));
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});
