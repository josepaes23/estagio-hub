---
description: Faz as melhorias escolhidas da última revisão, com plano e testes
argument-hint: "[itens da revisão, ex.: C1 C3 F2]"
---

Quero fazer estes itens da última revisão (`/revisar-codigo` ou `/revisar-front`): $ARGUMENTS

Se a revisão não estiver nesta conversa, ou se eu não disse quais itens, me pergunte antes de começar.

1. Use a skill superpowers:brainstorming para entender bem cada item. Me faça uma pergunta por vez, e só se precisar.
2. Use a skill superpowers:writing-plans para escrever o plano e **espere eu aprovar** antes de mexer em qualquer arquivo.
3. Faça um item por vez:
   - Em regra de `js/dominio/`, escreva o teste primeiro (skill superpowers:test-driven-development).
   - Em mudança de visual, use a skill frontend-design:frontend-design e siga a parte de Design do CLAUDE.md.
4. Siga todas as regras do CLAUDE.md, principalmente as de segurança e LGPD.
5. Ao terminar cada item, rode `node --test` e me mostre o resultado. Antes de dizer que terminou, confira de verdade (skill superpowers:verification-before-completion).
6. No fim, me diga em linguagem simples o que mudou em cada arquivo e o que eu devo testar abrindo a página no Live Server.

**Não faça commit.**
