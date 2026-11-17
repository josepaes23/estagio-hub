# Revisão de front

Use este modo para revisar visual, clareza, responsividade, acessibilidade ou experiência de uso sem implementar mudanças.

1. Leia a parte de interface do `AGENTS.md`, os estilos e as telas no escopo. Inclua `index.html`, `css/base.css`, `js/app.js` e os componentes compartilhados quando eles afetarem o comportamento analisado.
2. Quando houver navegador disponível, confira as telas em largura de computador e celular, nos modos claro e escuro e com navegação por teclado.
3. Quando não houver navegador, declare que a análise foi feita somente pelo código.
4. Avalie:
   - clareza e hierarquia das informações;
   - consistência de componentes, espaços e variáveis de cor;
   - `label`, foco, contraste, semântica e ARIA;
   - comportamento em telas pequenas e impressão quando aplicável;
   - mensagens de erro, aviso e sucesso;
   - alinhamento com o visual de ferramenta de trabalho já adotado.

## Entrega

- Liste achados confirmados em ordem de importância, identificados como F1, F2, F3...
- Para cada item, informe tela, arquivo e linha quando o achado vier do código, problema, sugestão e esforço aproximado.
- Destaque as três mudanças com maior impacto de uso.
- Não proponha uma troca completa de estilo quando o problema puder ser resolvido dentro do sistema visual atual.
