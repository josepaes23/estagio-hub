# Estágio Hub

Protótipo local de gestão dos estágios do internato de Medicina do CEUMA. Responda em português simples; o ambiente principal do usuário é Windows com PowerShell.

Use o `README.md` quando a tarefa envolver a estrutura, as regras de negócio ou o fluxo funcional. Use o `CLAUDE.md` quando precisar das preferências detalhadas do usuário. Não leia documentação extensa que não seja relevante para a mudança atual.

## Trabalho seguro

- Rode `git status --short` antes de editar e preserve todas as alterações existentes.
- Faça mudanças pequenas e focadas. Para mudanças grandes, arquiteturais ou que alterem o fluxo do produto, apresente o plano e espere aprovação.
- Não faça commit, push, merge nem troque de branch sem pedido explícito.
- Não adicione pacotes, frameworks, etapa de build ou scripts de CDN sem aprovação. O projeto é HTML, CSS e JavaScript puro.
- O empacotador só aceita os formatos de `import` e `export` documentados em `ferramentas/empacotar.js`; ajuste-o e teste-o se introduzir outra sintaxe.
- Atualize o README quando mudar a estrutura ou um fluxo documentado.

## Arquitetura

- Regras ficam em `js/dominio/`, sem DOM ou `localStorage` e sem alterar os dados recebidos. Elas retornam `{ ok: true, dados }` ou `{ ok: false, motivo }` e são reexportadas por `js/dominio/index.js`.
- Toda regra nova ou alterada recebe teste. Em mudanças de comportamento do domínio, escreva primeiro um teste que falhe.
- O estado persistente fica em `js/estado.js`. Ações gravam por `aplicar()` e usam `estado.dados`, nunca a vista parcial devolvida por `dadosNaTela()`.
- Telas ficam em `js/telas/`. Controles usam `data-acao`, `data-mudar`, `data-digitar` ou `data-form`, e suas ações ficam no objeto `acoes` da tela.
- Reuse `js/componentes.js`, `js/util.js` e classes existentes antes de criar abstrações novas.
- Use nomes, comentários e mensagens em português.

## Segurança e LGPD

- Use somente dados fictícios. Nunca versione documentos ou identificadores reais e não afrouxe as exclusões de dados do `.gitignore`.
- Para analisar a estrutura de DOCX ou XLSX reais, não abra nem leia os originais. Execute `ferramentas/inspecionar-estrutura.js` sobre `dados-reais/` e leia somente o relatório sanitizado gerado por ele. Para reproduzir o texto e a formatação de um modelo DOCX, use `node ferramentas/ler-modelo-mascarado.js dados-reais <número>`, que mascara nomes, números e contatos antes de mostrar.
- Passe todo texto vindo dos dados por `escapar()` antes de interpolá-lo em HTML.
- Não exponha CPF. Se uma exibição for realmente necessária, use `mascararCpf()`.
- Nunca grave senhas, tokens, chaves ou outros segredos no repositório.

## Interface

- Preserve o visual de ferramenta de trabalho, a fonte Public Sans e o azul CEUMA como destaque.
- Use as variáveis de `css/base.css`; não introduza cores soltas.
- Verifique modo claro e escuro, largura de celular, foco visível, `label` nos campos e atributos ARIA relevantes.

## Verificação

Os testes locais usam somente dados fictícios e arquivos temporários, sem acesso a produção. Rode `node --test` depois de alterar `js/dominio/`, `js/dados-exemplo.js`, `js/exportar/` ou `ferramentas/`, e antes de concluir qualquer mudança de código. Corrija falhas causadas pela tarefa e execute novamente os testes afetados sem pedir autorização a cada tentativa.
