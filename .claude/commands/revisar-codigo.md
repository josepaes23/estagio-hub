---
description: Revisa o código do estagio-hub e lista melhorias, sem mudar nada
argument-hint: "[parte opcional, ex.: js/dominio ou aba Escalas]"
---

Faça uma revisão do código do estagio-hub. **Não altere nenhum arquivo**: é só leitura e um relatório.

Foco desta vez: $ARGUMENTS
(Se não tiver nada escrito acima, revise o projeto inteiro.)

1. Leia o README.md e o CLAUDE.md. As regras do CLAUDE.md são o padrão da revisão.
2. Rode `git status` e `node --test` e anote o resultado.
3. Leia o código: `js/dominio/`, `js/telas/`, `js/estado.js`, `js/app.js`, `js/componentes.js`, `js/util.js` e `testes/`.
4. Procure:
   - **Erros de lógica:** regra que não faz o que o README diz, ou caso que quebra (lista vazia, dado faltando, data no limite do rodízio).
   - **Segurança e LGPD:** dado entrando no HTML sem `escapar()`, CPF à mostra fora da relação de alunos, dados que parecem reais, senha ou chave no código.
   - **Regras do CLAUDE.md não seguidas:** regra de `js/dominio/` mexendo na página ou no `localStorage`, regra que altera os dados que recebe, ação fora do objeto `acoes`, cor solta no CSS.
   - **Testes faltando:** regra de `js/dominio/` sem teste, ou caso importante sem teste.
   - **Código difícil de entender:** código repetido, função grande demais, nome confuso, comentário desatualizado.
   - **Desempenho:** algo pesado que roda a cada letra digitada ou a cada vez que a página é desenhada.
5. Antes de colocar um problema na lista, confira no código que ele existe de verdade. Não invente problema.

Entregue em português simples:

- Uma tabela em ordem de importância (alta, média, baixa). Numere os itens como C1, C2, C3... Em cada item: arquivo e linha, o problema, por que importa, a sugestão e se é rápido ou trabalhoso.
- Os 3 itens que você faria primeiro, e por quê.
- O que está bom e deve continuar assim.

No fim, lembre que eu posso pedir as correções com `/melhorar` seguido dos itens (por exemplo, `/melhorar C1 C3`).
