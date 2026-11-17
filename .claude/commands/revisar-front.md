---
description: Revisa o visual, a usabilidade e a acessibilidade das telas do estagio-hub, sem mudar nada
argument-hint: "[tela opcional, ex.: Escalas]"
---

Use a skill frontend-design:frontend-design para revisar o front do estagio-hub. **Não altere nenhum arquivo**: é só leitura e um relatório.

Telas desta vez: $ARGUMENTS
(Se não tiver nada escrito acima, revise todas: Painel, Escalas, Cadastros e Relações de alunos, incluindo a gaveta do turno e a ficha do preceptor.)

1. Leia o README.md e a parte de Design do CLAUDE.md. Ela é o padrão da revisão: o visual de ferramenta de trabalho continua, não é para trocar de estilo.
2. Leia o `index.html`, a pasta `css/` e os arquivos das telas em `js/telas/`.
3. Se você tiver um navegador disponível, abra a página por um servidor local e veja cada tela de verdade: no computador, na largura de um celular e no modo escuro. Se não tiver, avise que a revisão foi feita só pelo código.
4. Avalie:
   - **Clareza:** alguém da coordenação entende a tela sem explicação? O mais importante aparece primeiro?
   - **Consistência:** cores (só as variáveis do `css/base.css`), espaçamentos, tamanhos de texto, botões e tabelas iguais entre as abas.
   - **Acessibilidade:** `<label>` em todo campo, foco visível, contraste suficiente, tudo funciona só com o teclado, `aria-` onde faz falta.
   - **Celular e modo escuro:** algo quebra, fica cortado ou ilegível?
   - **Mensagens:** os avisos e erros explicam o que aconteceu e o que fazer?
5. Antes de colocar um problema na lista, confira que ele existe de verdade. Não invente problema.

Entregue em português simples:

- Uma lista em ordem de importância. Numere os itens como F1, F2, F3... Em cada item: a tela, o problema, a sugestão e se é rápido ou trabalhoso.
- As 3 mudanças que mais melhorariam o uso, e por quê.

No fim, lembre que eu posso pedir as mudanças com `/melhorar` seguido dos itens (por exemplo, `/melhorar F1 F2`).
