# Revisão de código

Use este modo quando o pedido for revisar todo o código ou uma parte dele sem implementar mudanças.

1. Leia as seções relevantes do `README.md`, o `AGENTS.md` e os arquivos dentro do escopo pedido.
2. Rode `git status --short` e `node --test`; registre o resultado sem alterar arquivos.
3. Confira no código cada possível problema antes de relatá-lo.
4. Procure, conforme o escopo:
   - erro de lógica ou caso de borda;
   - quebra dos contratos do domínio ou mutação de entrada;
   - risco de segurança ou LGPD, inclusive HTML sem `escapar()`;
   - teste ausente para comportamento importante;
   - repetição, nomes confusos ou complexidade que dificulte manutenção;
   - trabalho pesado repetido durante renderização ou digitação;
   - divergência entre código e documentação.

## Entrega

- Liste achados reais em ordem de importância, identificados como C1, C2, C3...
- Para cada item, informe severidade, arquivo e linha, problema, impacto, sugestão e esforço aproximado.
- Aponte os três itens prioritários e explique por quê.
- Registre também o que está bom e deve ser preservado.
- Diga claramente se nenhuma falha material foi encontrada.
