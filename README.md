# Estágio Hub

Protótipo do sistema de gestão dos campos de estágio do internato de Medicina do CEUMA. Ele organiza o semestre em rodízios, com os quatro períodos do internato (9º ao 12º) ao mesmo tempo, cadastra preceptores, turmas e grupos, monta as escalas sem conflito e gera, sem montar nada à mão, os ofícios (as escalas dos grupos, no formato dos documentos da coordenação) e a relação de alunos por grupo de cada preceptor.

> **Protótipo com dados fictícios.** Nomes, CPFs, CRMs e contatos são inventados. Os dados reais de alunos e preceptores são protegidos pela LGPD e não devem ser colocados neste repositório.

## Como abrir

Não precisa instalar nada, mas a página precisa ser aberta por um servidor local. O código está dividido em vários arquivos JavaScript, e o navegador não carrega esses arquivos se o `index.html` for aberto direto do disco.

No VS Code, com a extensão **Live Server**: abra o `index.html` e clique em **Go Live**, no canto inferior direito. A página abre em `http://127.0.0.1:5500` e recarrega sozinha a cada arquivo salvo.

Sem o VS Code, sirva a pasta e acesse `http://localhost:8080`:

```bash
npx serve . -l 8080
```

No PowerShell, se aparecer o erro de "execução de scripts desabilitada", use `npx.cmd` no lugar de `npx`.

As alterações feitas na tela ficam salvas só no navegador (`localStorage`). O link "Restaurar dados de exemplo", no rodapé, volta ao estado inicial. Isso também vale depois de mudar o `js/dados-exemplo.js`: sem restaurar, a página continua com os dados que já estavam salvos.

A proposta de arquitetura vai ficar em `docs/arquitetura.html` (o arquivo ainda não está no repositório).

## Testes

As regras do sistema e o empacotador (veja abaixo) têm testes com o executor nativo do Node (versão 18 ou mais recente):

```bash
node --test
```

O mesmo comando roda automaticamente no GitHub, em Windows e Linux e nas versões mínima e atual do Node, a cada push para `main` ou `development` e em todo pull request.

## Fluxo de desenvolvimento

- `AGENTS.md` guarda as regras do repositório usadas automaticamente pelo Codex; `CLAUDE.md` mantém as orientações equivalentes para o Claude.
- A skill `$estagio-hub`, em `.agents/skills/estagio-hub/`, reúne os fluxos repetíveis de revisão de código, revisão de front e implementação com testes.
- Os comandos em `.claude/commands/` mantêm esses fluxos disponíveis no Claude.
- Mudanças de comportamento no domínio começam por um teste; antes de concluir qualquer alteração de código, rode `node --test`.
- O workflow `.github/workflows/testes.yml` é a verificação compartilhada do repositório. Não há instalação de dependências nem etapa de build.

## Mandar o protótipo para alguém

Quem não tem o projeto (a coordenação, por exemplo) não consegue abrir o `index.html` sem um servidor. Para essas pessoas, gere um arquivo único, que abre com dois cliques no Chrome ou no Edge, sem instalar nada. Na pasta do projeto:

```bash
node ferramentas/empacotar.js
```

O arquivo é gravado na pasta de cima do projeto, fora do git, com a data no nome (`prototipo-estagios-medicina-AAAA-MM-DD.html`) e "versão de DD/MM/AAAA" no topo da página. No Windows, ao terminar, ele abre a página no navegador. Para abrir de novo, dê dois cliques no arquivo no Explorador de Arquivos: clicar no caminho que aparece no terminal do VS Code abre o arquivo no editor, e aí aparece só o código (o HTML), e não a página. Ele é uma cópia do protótipo naquele momento: depois de mudar o projeto, gere de novo. As mudanças que cada pessoa faz nele ficam salvas só no navegador dela.

## Estrutura

```
AGENTS.md                 regras do repositório carregadas pelo Codex
CLAUDE.md                 regras equivalentes para trabalhar com o Claude
.agents/skills/
  estagio-hub/            revisão e implementação no padrão deste projeto
.claude/commands/         comandos de revisão e melhoria para o Claude
.github/workflows/
  testes.yml              testes automáticos em Windows e Linux
index.html                 a página: só a estrutura (cabeçalho, abas, rodapé)
css/
  base.css                 cores, texto, botões, tabelas, documentos para imprimir, formulários e gavetas
  painel.css               estilos da aba Painel
  escalas.css              grade da escala e gaveta do turno
  cadastros.css            lista e ficha de preceptores, turmas e grupos
  relacoes.css             tela da relação de alunos (lista de preceptores, versões, assinaturas)
  oficios.css              os ofícios: as folhas A4 no formato da coordenação e a impressão
img/
  logo-ceuma.png           logo do topo no modo claro
  logo-ceuma-branca.png    logo do topo no modo escuro
js/
  app.js                   ponto de partida: desenha a aba aberta e trata cliques e digitação
  estado.js                os dados e o estado da tela; salva no navegador
  componentes.js           pedaços de tela usados em mais de uma aba
  util.js                  datas, textos e proteção do HTML
  dados-exemplo.js         dados fictícios
  exportar/                escritores de PDF, Word e ZIP, sem bibliotecas
    pdf.js
    docx.js
    oficio.js              desenha nos arquivos o conteúdo vindo do domínio
  telas/                   uma tela por arquivo
    painel.js
    escalas.js             grade da escala, com atalhos para os ofícios
    oficios.js             aba Ofícios: prévia, download em PDF/Word e impressão
    turno.js               gaveta que abre ao clicar num turno da escala
    cadastros.js           troca entre as sub-abas de Cadastros
    preceptores.js         lista de preceptores
    ficha-preceptor.js     gaveta com o formulário do preceptor
    turmas.js
    unidades.js
    periodo.js
    relacoes.js
  dominio/                 regras do sistema, sem tela, um assunto por arquivo
    index.js               junta tudo; as telas e os testes importam daqui
    calendario.js          dias, turnos, datas e textos de horário
    periodos.js            os períodos do internato (9º ao 12º) e a "vista" de um período
    feriados.js            feriados do semestre: lista padrão, adicionar e remover
    atividades.js          atividades fixas (como a prática simulada): adicionar e remover
    areas.js               áreas de um módulo (como as do Eletivo) e a área de cada grupo
    cpf.js
    turmas.js              grupos e alunos
    rotacao.js             qual turma faz qual módulo em cada rodízio
    preceptores.js         validação e gravação da ficha
    escalas.js             alocação de grupos nos turnos e carga horária
    escala-do-grupo.js     o que entra na escala de cada grupo: turnos da semana, calendário e alunos
    oficios.js             os ofícios no formato da coordenação: capa, "ESCALA 01" de cada grupo, textos e nome do arquivo
    relacoes.js            relação de alunos e emissão de versões
    pendencias.js          problemas que aparecem no painel
    formato.js             confere se os dados salvos têm o formato esperado
    comum.js               ferramentas pequenas usadas pelas regras
ferramentas/
  empacotar.js             junta o protótipo num arquivo HTML só, para mandar a alguém (não faz parte da página)
testes/
  dominio.test.js          testes das regras
  empacotar.test.js        testes do empacotador
  exportar.test.js         testes dos arquivos PDF, Word e ZIP
docs/arquitetura.html      proposta de arquitetura do sistema definitivo (ainda não está no repositório)
```

As regras ficam separadas das telas de propósito. A pasta `js/dominio/` pode ser reaproveitada no sistema definitivo, enquanto as telas do protótipo servem só para validar o fluxo com a coordenação.

### Como o código funciona

1. O `js/estado.js` guarda tudo: os **dados** (preceptores, turmas, escalas...) e o estado da **tela** (aba aberta, período escolhido, filtros, gaveta aberta). As telas mostram um período de cada vez com `dadosNaTela()`, que serve só para ler; as ações que mudam os dados usam `estado.dados`, os dados inteiros.
2. O `js/app.js` desenha a aba aberta chamando a função da tela (por exemplo, `telaEscalas()` em `js/telas/escalas.js`).
3. Cada botão diz qual ação dispara, no próprio HTML: `data-acao="abrir-turno"`. A ação fica no arquivo da tela, no objeto `acoes`, com o mesmo nome.
4. A ação muda o estado, usando as regras de `js/dominio/` quando mexe nos dados, e a página é desenhada de novo.

### Onde mudar cada coisa

| Quero mudar... | Arquivo |
|---|---|
| O curso que aparece no topo da página | `js/dados-exemplo.js` (no começo do arquivo) |
| O formato desse texto ("Medicina · Internato") | `descricaoDoCurso` em `js/componentes.js` |
| As cores | `css/base.css`, no começo |
| A logo do topo | os arquivos em `img/`; o tamanho e qual aparece em cada modo em `.logo`, no `css/base.css` |
| O botão sol/lua (modo claro ou escuro) | `aplicarTema` em `js/app.js`; a escolha salva é aplicada pelo script do `<head>` do `index.html` |
| Uma tela | `js/telas/<nome da tela>.js` e o CSS da aba em `css/` |
| O que acontece ao clicar num botão | `acoes`, no fim do arquivo da tela |
| Uma regra (conflito, carga horária, validação...) | `js/dominio/` |
| Os dados de exemplo | `js/dados-exemplo.js` |
| Os feriados do semestre | na própria página: Cadastros → Período e rodízios. A lista com que o exemplo começa é `FERIADOS`, em `js/dominio/feriados.js` |
| As atividades fixas (prática simulada) | na própria página: Cadastros → Período e rodízios. A do exemplo fica em `atividades`, em `js/dados-exemplo.js` |
| As áreas de um módulo (Urgência e Emergência e Atenção Básica, no Eletivo) | na própria página: Cadastros → Período e rodízios → Áreas dos módulos. As do exemplo ficam em `areas`, no Eletivo, em `js/dados-exemplo.js` |
| A área de cada grupo | na própria página: aba Escalas, na tabela dos grupos (coluna Área). A do exemplo fica em `areasDosGrupos`, em `js/dados-exemplo.js`; as regras, em `js/dominio/areas.js` |
| Os períodos (9º ao 12º) e os módulos de cada um | `periodos` e `modulos`, em `js/dados-exemplo.js` |
| O seletor de período (no começo das abas) | `seletorDePeriodo` em `js/componentes.js`; onde ele aparece, `barraDePeriodo` em `js/app.js` |
| O que muda ao trocar de período (módulo, turma e preceptor escolhidos) | `escolherPeriodo` em `js/estado.js` |
| A conta da carga horária (por semanas ou pelo calendário, sem os feriados) | `cargaGrupo` e `vezesNoRodizio` em `js/dominio/escalas.js`; a opção fica na própria página, em Cadastros → Período e rodízios → Feriados |
| A regra que confere se o horário é de manhã ou de tarde (o meio-dia) | `horarioCombinaComTurno` em `js/dominio/calendario.js` |
| Os textos dos ofícios (título do módulo, linhas da capa, "(07-11H)", nome do arquivo) | `js/dominio/oficios.js` |
| O desenho dos ofícios (tamanhos, tabelas, capa) e a impressão | `css/oficios.css`; o HTML das folhas em `js/telas/oficios.js` |
| As cores dos ofícios (azul dos títulos, vermelho das folgas) | as variáveis `--doc-...`, no começo do `css/base.css` |
| O cabeçalho dos documentos ("Universidade CEUMA", as coordenações) | `linhasDaInstituicao` em `js/componentes.js` (vale para a relação de alunos e para a capa dos ofícios) |
| O arquivo único para mandar a alguém (nome, versão, onde é gravado) | `ferramentas/empacotar.js` |
| A aparência dos documentos (moldura, cabeçalho, tabela de alunos) | "Documentos para imprimir", no `css/base.css` |

## Como o estágio está modelado

- **Períodos:** os quatro períodos do internato (9º ao 12º) ficam no sistema ao mesmo tempo, cada um com os seus módulos, turmas, grupos, preceptores e escalas. As telas mostram um período de cada vez (o seletor no começo de cada aba mostra quantos erros cada período tem). Rodízios, feriados, unidades e atividades fixas valem para todos. Dados salvos antes de existirem períodos continuam abrindo, como um período só.
- **Semestre:** 3 rodízios de 6 semanas, com as mesmas datas para todos os períodos. Em cada período, as turmas passam por todos os módulos do período, um por rodízio, sem repetir (no exemplo: 9º, Turmas A, B e C; 10º, D, E e F; 11º, G, H e I; 12º, J, K e L).
- **Rodízio em andamento:** vem da data de hoje. Entre dois rodízios, vale o próximo; o painel só mostra "em andamento" entre o início e o fim.
- **Grupos:** 4 alunos de costume (até 6 em casos especiais), fixos no semestre (A1, B8, C9…). Se um aluno troca de grupo, a troca vale do rodízio em andamento em diante: nos rodízios que já terminaram, ele continua no grupo antigo.
- **Preceptor:** pode ter um tratamento (Dr. ou Dra.), que os ofícios usam antes do nome ("DRA. NOME"), como nos documentos da coordenação; a relação de alunos não usa. Tem um horário fixo de preceptoria (dias × turnos), numa unidade e num setor principais. Se em algum turno ele atende em outro lugar, esse turno tem o seu próprio local (unidade e setor), marcado na ficha. Em cada rodízio, cada turno desse horário recebe no máximo um grupo.
- **Turnos:** matutino 07:00–11:00 e vespertino 13:00–17:00. A duração e a meta de horas são definidas por módulo. No exemplo, as cargas seguem a matriz do curso (PPC 2025, Estágio I a XII; teoria + prática):
  - 9º: Atenção Básica I 200 h (só prática), Clínica Médica 220 h (20 + 200), Saúde da Mulher 240 h (20 + 220);
  - 10º: Saúde Coletiva 200 h (20 + 180), Atenção Básica II 200 h (só prática), Clínica Médica II 240 h (20 + 220);
  - 11º: Pediatria 240 h (20 + 220), Atenção Básica III 200 h (só prática), Saúde Mental 220 h (20 + 200);
  - 12º: Urgência e Emergência 200 h (só prática), Clínica Cirúrgica 260 h (20 + 240), Eletivo 200 h (20 + 180). No Eletivo, como nos ofícios da coordenação, cada grupo fica numa área (no exemplo, Urgência e Emergência ou Atenção Básica).
- **Áreas de um módulo:** um módulo pode ter áreas, como o Eletivo. Aí cada grupo do módulo fica numa área, escolhida na aba Escalas, e a área entra no título do ofício ("12º - MÓDULO ELETIVO - ATENÇÃO BÁSICA - RODÍZIO III – 2026.2"). As áreas de cada módulo são cadastradas na tela do Período. Módulo sem áreas funciona como antes.
- **Atividades fixas:** turnos reservados para todos os grupos de um ou mais módulos, sem preceptor, como a prática simulada (no exemplo, sexta à tarde na UNICEUMA). Nesse turno nenhum grupo do módulo fica com preceptor.
- **Carga horária do grupo:** turnos na semana × horas do turno × semanas do rodízio, contando os turnos com preceptor e os das atividades fixas que contam na carga (cada turno uma vez só). É comparada com a parte prática da carga do módulo, porque a teoria não acontece nos turnos da escala. Há uma opção, desligada de início, para **contar pelo calendário, descontando os feriados** (Cadastros → Período e rodízios → Feriados): cada turno conta os dias de verdade daquele dia da semana no rodízio, sem os feriados. Por exemplo, no rodízio 3 (de sexta 30/10 a sexta 11/12), a segunda de manhã conta 5 vezes (6 segundas, menos Finados) e a sexta de manhã, 6 (7 sextas, menos o dia 20/11). A opção vale também para as horas da relação de alunos. A coordenação ainda vai dizer se a meta já desconta os feriados; com a opção desligada, o painel avisa quais turnos com grupo caem em feriado.

## Regras implementadas

- Um grupo não pode estar com dois preceptores no mesmo horário.
- Só entram na escala grupos da turma que faz aquele módulo no rodízio.
- A rotação confere se cada turma passa uma vez por cada módulo do período dela, e acusa turma colocada num módulo de outro período.
- As escalas são numeradas dentro de cada período: no rodízio 1, as escalas 1, 2 e 3; no rodízio 2, as 4, 5 e 6; no rodízio 3, as 7, 8 e 9.
- Um grupo tem 4 alunos de costume e no máximo 6. Acima de 4 é caso especial: o sistema deixa, mas avisa na hora e no painel.
- A troca de grupo de um aluno não muda a relação de alunos dos rodízios que já terminaram.
- Na troca, o grupo só passa para um preceptor do módulo livre naquele horário.
- O local de um turno precisa de unidade e de um setor dessa unidade; ao desmarcar o turno no horário, o local dele é apagado.
- O CPF é validado pelos dígitos verificadores e não pode repetir entre alunos e preceptores. O R.A. do aluno e o CRM do preceptor também não podem repetir.
- O painel avisa sobre turnos fora do horário do preceptor, grupos abaixo da meta de horas práticas, grupos acima de 4 alunos, turnos com grupo em feriado, horários que não combinam com o turno, cadastros incompletos e relações de alunos que mudaram depois da emissão.
- Horário de cada turno: a manhã começa antes do meio-dia; a tarde, ao meio-dia ou depois (vale "13:00–17:00", "13-17h", "das 13h às 17h"...). Atividade fixa com horário de outro turno entra, mas avisa na hora e no painel; o painel também avisa se o horário da manhã ou da tarde de um módulo estiver trocado.
- A coordenação cadastra e remove feriados na tela do Período; sem data repetida e sem data inválida.
- Com a opção "contar a carga pelo calendário", os turnos em feriado saem da carga do grupo e das horas da relação de alunos. Ligar ou desligar a opção muda as horas, e as relações já emitidas aparecem como "Mudou" até serem emitidas de novo.
- Atividade fixa: o turno fica bloqueado para os grupos dos módulos dela; grupo com preceptor nesse turno é erro no painel. Um módulo não tem duas atividades no mesmo turno.
- O painel também acusa rodízio com semanas que não batem com as datas de início e fim.
- Um aluno só entra num grupo da própria turma.
- Áreas: num módulo com áreas, o grupo só pode ficar numa das áreas desse módulo; não entra área repetida (nem com maiúsculas diferentes); uma área com grupos não pode ser removida antes de os grupos mudarem de área. Grupo sem área num módulo com áreas aparece como aviso no painel e na aba Ofícios.
- **Ofícios** (aba Ofícios): as escalas dos grupos saem sozinhas, no mesmo formato dos documentos que a coordenação montava à mão. Uma capa (logo, faixa azul com a instituição, período e rodízio, estágio, turma e datas) e uma página por grupo: "ESCALA 01" com o título do módulo ("12º - MÓDULO URGÊNCIA E EMERGÊNCIA - RODÍZIO III – 2026.2"), a semana (em cada turno, o preceptor, o setor com o horário e a unidade daquele turno, ou a atividade fixa), a faixa do calendário com sábados, domingos e feriados em vermelho, e os alunos que estavam no grupo naquele rodízio, só com nome e R.A. Dá para exportar um grupo, um módulo inteiro ou o período inteiro, baixar diretamente em PDF ou Word e abrir a impressão com o nome do arquivo no padrão ("12º PERÍODO - URGÊNCIA E EMERGÊNCIA - RODÍZIO III"). Turno com duas coisas ao mesmo tempo aparece como conflito, na folha e num aviso antes dos botões.

## Próximos passos

1. Validar o fluxo e as perguntas em aberto com a coordenação (ver `docs/arquitetura.html`, quando estiver no repositório).
2. Escolher o backend definitivo (Django ou NestJS + PostgreSQL) e a hospedagem aprovada pela CEUMA.
3. Gerar a relação de alunos em PDF a partir do modelo `.docx` da coordenação.
4. Login com perfis e registro de acesso aos dados pessoais.
