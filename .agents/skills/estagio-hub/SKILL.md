---
name: estagio-hub
description: Revisar ou implementar mudanças no Estágio Hub seguindo seu fluxo de revisão numerada, domínio testado e verificação da interface. Use em revisões do código ou do front e em alterações funcionais deste repositório.
---

# Estágio Hub

Siga o `AGENTS.md` do repositório e preserve o estado atual da árvore de trabalho. Leia somente a referência ou as referências dos modos necessários:

- Para uma revisão de lógica, arquitetura, segurança ou testes, leia [references/revisar-codigo.md](references/revisar-codigo.md).
- Para uma revisão de visual, usabilidade ou acessibilidade, leia [references/revisar-front.md](references/revisar-front.md).
- Para implementar uma funcionalidade, corrigir um problema ou executar itens C/F já escolhidos, leia [references/implementar-mudancas.md](references/implementar-mudancas.md).

## Regras comuns

- Baseie-se no código e nos testes observados, não apenas na documentação ou em uma revisão anterior.
- Uma revisão é somente leitura, salvo se o usuário pedir também a implementação.
- Não transforme preferências locais em dependências obrigatórias de plugins; este fluxo deve funcionar sozinho.
- Mantenha falhas, verificações não executadas e limitações visíveis no resultado final.
- Não faça commit ou ação remota sem autorização explícita na solicitação atual.
