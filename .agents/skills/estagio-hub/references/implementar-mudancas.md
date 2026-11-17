# Implementar mudanças

Use este modo para funcionalidades, correções e itens C/F escolhidos de uma revisão.

## Antes de editar

1. Rode `git status --short`, registre o baseline e identifique alterações preexistentes que precisam ser preservadas. No relatório final, diferencie o que já existia do que foi alterado pela tarefa.
2. Confirme o comportamento desejado pelo pedido e pelo código atual. Se o usuário citar itens C/F sem fornecer a revisão e eles não puderem ser identificados, peça o contexto.
3. Para uma mudança grande, arquitetural ou com decisão de produto material, apresente um plano curto e espere aprovação. Para uma mudança pequena e inequívoca, implemente diretamente.

## Implementação

- Trabalhe um comportamento coerente por vez.
- Em regra de `js/dominio/`, escreva primeiro um teste que demonstre o comportamento ou a falha e confirme que ele falha pela razão esperada.
- Faça a menor alteração que resolva o comportamento e preserve os contratos de imutabilidade e retorno.
- Nas telas, use o sistema de ações por atributos e `aplicar()` para gravações.
- Escape dados em HTML, reuse componentes e mantenha as variáveis de design.
- Se criar ou mover arquivos, ou mudar um fluxo documentado, atualize o README.
- Se mudar a sintaxe de módulos, atualize também o empacotador e seus testes.

## Verificação e entrega

1. Rode os testes afetados durante o trabalho e `node --test` antes de concluir.
2. Faça `git diff --check` e inspecione o diff final para evitar alterações não relacionadas.
3. Em mudanças visuais, confira o que estiver disponível entre desktop, celular, claro, escuro e teclado; informe o que não pôde ser verificado.
4. Resuma o resultado por arquivo, os testes executados e o que o usuário deve conferir no Live Server.
5. Só faça commit, push, merge ou publicação se a solicitação atual autorizar explicitamente.
