// Junta o protótipo num arquivo HTML só, para mandar a alguém (a coordenação, por exemplo).
// O arquivo abre com dois cliques, sem servidor e sem instalar nada:
//  - o CSS entra na própria página, em <style>;
//  - as logos viram imagens embutidas (data:);
//  - os módulos JavaScript viram um script comum. Cada módulo fica dentro de uma função (o "compartimento" dele),
//    na ordem em que um depende do outro, para os nomes iguais (como "acoes", que toda tela tem) não se misturarem.
// O projeto não muda: só o arquivo novo é gravado, na pasta de cima (fora do git).
//
// Na pasta do projeto, no terminal:
//   node ferramentas/empacotar.js
// Grava ..\prototipo-estagios-medicina-AAAA-MM-DD.html, com "versão de DD/MM/AAAA" no topo da página,
// e abre a página no navegador (no Windows).
// Para gravar em outro lugar: node ferramentas/empacotar.js "C:\caminho\arquivo.html"
//
// Ele só sabe juntar os jeitos de import e export que o projeto usa hoje: import { a, b as c } from './x.js',
// export const, export function, export * from e export { a } from. Outro jeito (export default, por exemplo)
// aparece como problema, e nada é gravado.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const IMPORT = /import\s*\{([^}]*)\}\s*from\s*'([^']+)';?/g;
const REEXPORTA_TUDO = /^export \* from '([^']+)';?$/gm;
const REEXPORTA_NOMES = /^export \{([^}]*)\} from '([^']+)';?$/gm;
const TAG_DO_MODULO = '<script type="module" src="js/app.js"></script>';
const AVISO_DO_TOPO = '<p class="nota">Protótipo com dados fictícios</p>';

// Caminho do módulo importado, a partir do arquivo que importa: ('js/telas/painel.js', '../util.js') → 'js/util.js'.
const resolver = (de, alvo) => path.posix.normalize(path.posix.join(path.posix.dirname(de), alvo));
const nomes = (lista) => lista.split(',').map((nome) => nome.trim()).filter(Boolean);

// Devolve { html, problemas }. Com problemas, o html não deve ser usado.
export function empacotar(raiz, versao = '') {
  const ler = (arquivo) => fs.readFileSync(path.join(raiz, arquivo), 'utf8');
  const problemas = [];

  // 1. Os módulos, a partir do app.js, seguindo os imports (e os "export ... from" do dominio/index.js).
  const modulos = new Map(); // arquivo → código
  const ordem = []; // cada módulo depois dos que ele usa
  const visitando = new Set();
  function visitar(arquivo) {
    if (modulos.has(arquivo)) return;
    if (visitando.has(arquivo)) {
      problemas.push(`dependência circular em ${arquivo}`);
      return;
    }
    visitando.add(arquivo);
    const codigo = ler(arquivo);
    [...codigo.matchAll(IMPORT), ...codigo.matchAll(REEXPORTA_TUDO), ...codigo.matchAll(REEXPORTA_NOMES)]
      .forEach((achado) => visitar(resolver(arquivo, achado.at(-1))));
    visitando.delete(arquivo);
    modulos.set(arquivo, codigo);
    ordem.push(arquivo);
  }
  visitar('js/app.js');

  const compartimento = (arquivo) => `__modulo${ordem.indexOf(arquivo)}`;
  function converter(arquivo) {
    const exportados = [];
    const codigo = modulos.get(arquivo)
      // import { a, b as c } from './x.js'  →  const { a, b: c } = __modulo3;
      .replace(IMPORT, (_, lista, alvo) =>
        `const { ${nomes(lista).map((nome) => nome.replace(/\s+as\s+/, ': ')).join(', ')} } = ${compartimento(resolver(arquivo, alvo))};`)
      // export * from './x.js'  e  export { a, b } from './x.js'  →  entram no que o módulo devolve
      .replace(REEXPORTA_TUDO, (_, alvo) => {
        exportados.push(`...${compartimento(resolver(arquivo, alvo))}`);
        return '';
      })
      .replace(REEXPORTA_NOMES, (_, lista, alvo) => {
        nomes(lista).forEach((nome) => exportados.push(`${nome}: ${compartimento(resolver(arquivo, alvo))}.${nome}`));
        return '';
      })
      // export const x / export function x  →  const x / function x, e x entra no que o módulo devolve
      .replace(/^export (const|function) (\w+)/gm, (_, tipo, nome) => {
        exportados.push(nome);
        return `${tipo} ${nome}`;
      });
    if (/^\s*(import|export)\b/m.test(codigo)) problemas.push(`sobrou import/export em ${arquivo}`);
    return `// ---- ${arquivo}\nconst ${compartimento(arquivo)} = (() => {\n${codigo}\nreturn { ${exportados.join(', ')} };\n})();\n`;
  }
  const script = `'use strict';\n${ordem.map(converter).join('\n')}`;
  // Dentro de uma <script>, estes textos atrapalham o navegador a achar o fim do script.
  if (/<\/script/i.test(script)) problemas.push('o JavaScript tem "</script"');
  if (/<!--/.test(script)) problemas.push('o JavaScript tem "<!--"');

  // 2. A página: o CSS por dentro, o script no lugar do módulo e as logos embutidas. As logos são embutidas
  //    depois de pôr o script, para valer também as que as telas desenham (como a da capa do ofício).
  let html = ler('index.html')
    .replace(/<link rel="stylesheet" href="(css\/[\w-]+\.css)">/g, (_, arquivo) => `<style>/* ${arquivo} */\n${ler(arquivo)}\n</style>`);
  if (!html.includes(TAG_DO_MODULO)) problemas.push('não achei a tag do js/app.js no index.html');
  html = html.replace(TAG_DO_MODULO, () => `<script>\n${script}</script>`);
  // As imagens (src) e o ícone da aba do navegador (href).
  html = html.replace(/(src|href)="(img\/[\w-]+\.png)"/g, (_, atributo, arquivo) =>
    `${atributo}="data:image/png;base64,${fs.readFileSync(path.join(raiz, arquivo)).toString('base64')}"`);
  if (versao) html = html.replace(AVISO_DO_TOPO, () => `<p class="nota">Protótipo com dados fictícios · ${versao}</p>`);
  if (/href="css\/|(src|href)="img\/|src="js\//.test(html)) problemas.push('sobrou referência a um arquivo da pasta (css/, img/ ou js/)');

  return { html, problemas };
}

// Rodando pelo terminal (e não importado pelos testes): grava o arquivo.
const esteArquivo = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === esteArquivo.toLowerCase()) {
  const raiz = path.join(path.dirname(esteArquivo), '..');
  const doisDigitos = (numero) => String(numero).padStart(2, '0');
  const hoje = new Date();
  const data = `${hoje.getFullYear()}-${doisDigitos(hoje.getMonth() + 1)}-${doisDigitos(hoje.getDate())}`;
  const saida = path.resolve(process.argv[2] || path.join(raiz, '..', `prototipo-estagios-medicina-${data}.html`));

  const { html, problemas } = empacotar(raiz, `versão de ${data.split('-').reverse().join('/')}`);
  if (problemas.length) {
    console.log(`Não gravei nada. Problemas:\n  ${problemas.join('\n  ')}`);
    process.exit(1);
  }
  fs.writeFileSync(saida, html);
  console.log(`Pronto: ${saida} (${Math.round(Buffer.byteLength(html) / 1024)} KB).`);
  // Abre a página no navegador. Clicar no caminho acima, no terminal do VS Code, abre o arquivo no editor,
  // e aí aparece só o código (o HTML), e não a página.
  if (process.platform === 'win32') {
    spawn('explorer.exe', [saida], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
    console.log('Abri a página no navegador. Para mandar a alguém, mande esse arquivo.');
  }
  console.log('Para abrir de novo: dois cliques no arquivo, no Explorador de Arquivos. '
    + 'Clicar no caminho aqui no terminal abre o código no VS Code, e não a página.');
}
