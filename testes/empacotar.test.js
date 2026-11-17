// Testes do empacotador (ferramentas/empacotar.js), que junta o protótipo num HTML só para mandar a alguém.
// Para rodar, na pasta do projeto: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { empacotar } from '../ferramentas/empacotar.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Os arquivos .js da pasta js/, no formato "js/telas/painel.js".
const arquivosJs = (pasta = 'js') => fs.readdirSync(path.join(raiz, pasta), { withFileTypes: true })
  .flatMap((item) => (item.isDirectory() ? arquivosJs(`${pasta}/${item.name}`) : item.name.endsWith('.js') ? [`${pasta}/${item.name}`] : []));

test('o empacotador junta o protótipo num HTML só, sem depender de outros arquivos', () => {
  const { html, problemas } = empacotar(raiz, 'versão de teste');
  assert.deepEqual(problemas, []);

  // Nada vem da pasta do projeto: nem CSS, nem logo, nem o ícone da aba do navegador, nem módulo.
  assert.doesNotMatch(html, /href="css\/|(src|href)="img\/|src="js\/|<script type="module"/);
  assert.match(html, /<link rel="icon" href="data:image\/png;base64,/);

  // Todo arquivo JavaScript do projeto entra, uma vez cada.
  for (const arquivo of arquivosJs()) {
    assert.equal(html.split(`// ---- ${arquivo}\n`).length - 1, 1, `${arquivo} não entrou (ou entrou duas vezes)`);
  }

  // O script junto é JavaScript bem escrito (o teste só confere a escrita; não roda a página).
  const [, script] = html.match(/<script>\n([\s\S]*?)<\/script>\s*<\/body>/);
  assert.doesNotThrow(() => new vm.Script(script));

  // A versão aparece no topo, ao lado do aviso de dados fictícios.
  assert.ok(html.includes('Protótipo com dados fictícios · versão de teste'));
});

test('o arquivo único roda e desenha o painel', () => {
  const { html } = empacotar(raiz, '');
  const [, script] = html.match(/<script>\n([\s\S]*?)<\/script>\s*<\/body>/);

  // Um navegador de mentira, só com o que a página usa ao abrir.
  const elementos = new Map();
  const elemento = (id) => {
    if (!elementos.has(id)) {
      elementos.set(id, { id, innerHTML: '', textContent: '', dataset: {}, setAttribute() {}, focus() {} });
    }
    return elementos.get(id);
  };
  const semNada = { addEventListener() {} };
  const navegador = {
    document: {
      ...semNada, getElementById: elemento, querySelector: () => null, activeElement: null,
      documentElement: { dataset: {} }, body: { classList: { toggle() {} } },
    },
    window: { matchMedia: () => ({ ...semNada, matches: false }), scrollTo() {} },
    localStorage: { getItem: () => null, setItem() {} },
    location: { hash: '' },
    history: { replaceState() {} },
    console,
  };
  vm.runInNewContext(script, navegador);

  assert.match(elemento('conteudo').innerHTML, /Precisa de atenção/);
  assert.match(elemento('abas').innerHTML, /Relações de alunos/);
});

test('o empacotador avisa quando um arquivo usa um jeito de export que ele não sabe juntar', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'empacotar-'));
  try {
    fs.mkdirSync(path.join(pasta, 'js'));
    fs.writeFileSync(path.join(pasta, 'index.html'), '<p class="nota">Protótipo com dados fictícios</p>\n<script type="module" src="js/app.js"></script>\n</body>');
    fs.writeFileSync(path.join(pasta, 'js/app.js'), "import { valor } from './outro.js';\nconsole.log(valor);\n");
    fs.writeFileSync(path.join(pasta, 'js/outro.js'), 'export default 1;\n');
    assert.deepEqual(empacotar(pasta, '').problemas, ['sobrou import/export em js/outro.js']);
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});
