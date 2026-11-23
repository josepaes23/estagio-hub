// Dados fictícios do protótipo, no formato do modelo da coordenação:
// Internato de Medicina, do 9º ao 12º período, semestre com 3 rodízios de 6 semanas (as mesmas datas para todos).
// Em cada período, 3 turmas passam pelos 3 módulos do período, uma por rodízio (no 9º, as Turmas A, B e C;
// no 10º, D, E e F; no 11º, G, H e I; no 12º, J, K e L). Cada preceptor tem um horário fixo de preceptoria
// (dias e turnos), e em cada rodízio os grupos da turma ocupam esses turnos.
//
// Nomes, CPFs, CRMs e contatos são inventados. De propósito, o 9º período já vem com alguns problemas
// para o painel mostrar: choque de horário, horário alterado, grupo abaixo da carga,
// aluno sem grupo e cadastro incompleto. Os outros períodos vêm sem problemas.
import { DIAS, SLOTS, FERIADOS, completarCpf, statusRelacao, emitirRelacoes, trocarPreceptor } from './dominio/index.js';
import { semAcento } from './util.js';

// O curso que aparece no topo da página ("Medicina · Internato") vem daqui.
const CURSO = {
  curso: 'Medicina',
};

export function criarDadosExemplo() {
  // Datas dos módulos do internato em 2026.2, do Calendário Acadêmico 2026 de Medicina do CEUMA.
  // (As escalas da coordenação começam o 3º rodízio em 02/11; o calendário diz 30/10. A confirmar.)
  const rodizios = [
    { id: 'r1', ordem: 1, inicio: '2026-08-03', fim: '2026-09-15', semanas: 6 },
    { id: 'r2', ordem: 2, inicio: '2026-09-17', fim: '2026-10-29', semanas: 6 },
    { id: 'r3', ordem: 3, inicio: '2026-10-30', fim: '2026-12-11', semanas: 6 },
  ];

  const periodos = [
    { id: 'p9', nome: '9º período' },
    { id: 'p10', nome: '10º período' },
    { id: 'p11', nome: '11º período' },
    { id: 'p12', nome: '12º período' },
  ];

  const horarios = { m: '07:00–11:00', t: '13:00–17:00' };
  // Os estágios do internato, pela matriz do curso (PPC 2025, campus Renascença): Estágio I a XII.
  // metaHoras é o total e horasTeoricas a parte teórica, que não entra nos turnos da escala.
  const modulo = (periodoId, id, nome, horasTeoricas, metaHoras, especialidade) =>
    ({ id, periodoId, nome, horasTurno: 4, metaHoras, horasTeoricas, horarios, especialidade });
  const modulos = [
    modulo('p9', 'go', 'Saúde da Mulher (GO)', 20, 240, 'Ginecologia e Obstetrícia'),
    modulo('p9', 'ab1', 'Atenção Básica 1', 0, 200, 'Medicina de Família e Comunidade'),
    modulo('p9', 'cm', 'Clínica Médica', 20, 220, 'Clínica Médica'),
    modulo('p10', 'sc', 'Saúde Coletiva', 20, 200, 'Medicina Preventiva e Social'),
    modulo('p10', 'ab2', 'Atenção Básica 2', 0, 200, 'Medicina de Família e Comunidade'),
    modulo('p10', 'cm2', 'Clínica Médica 2', 20, 240, 'Clínica Médica'),
    modulo('p11', 'ped', 'Pediatria', 20, 240, 'Pediatria'),
    modulo('p11', 'ab3', 'Atenção Básica 3', 0, 200, 'Medicina de Família e Comunidade'),
    modulo('p11', 'sm', 'Saúde Mental', 20, 220, 'Psiquiatria'),
    modulo('p12', 'ue', 'Urgência e Emergência', 0, 200, 'Medicina de Emergência'),
    modulo('p12', 'cc', 'Clínica Cirúrgica', 20, 260, 'Cirurgia Geral'),
    // O Eletivo, como nos ofícios da coordenação, é organizado por grupo: cada grupo fica numa área.
    { ...modulo('p12', 'el', 'Eletivo', 20, 200, 'Clínica Médica'), areas: ['Urgência e Emergência', 'Atenção Básica'] },
  ];

  const unidades = [
    { id: 'u1', nome: 'Maternidade Estadual', municipio: 'São Luís', esfera: 'Estadual', setores: ['Centro obstétrico', 'Alojamento conjunto', 'Ambulatório de pré-natal'] },
    { id: 'u2', nome: 'UBS Centro', municipio: 'São José de Ribamar', esfera: 'Municipal', setores: ['Consultórios', 'Acolhimento'] },
    { id: 'u3', nome: 'UBS Maiobão', municipio: 'Paço do Lumiar', esfera: 'Municipal', setores: ['Consultórios', 'Acolhimento'] },
    { id: 'u4', nome: 'Hospital Estadual', municipio: 'São Luís', esfera: 'Estadual', setores: ['Enfermaria', 'Ambulatório', 'Pronto atendimento'] },
    { id: 'u5', nome: 'Hospital Municipal', municipio: 'Paço do Lumiar', esfera: 'Municipal', setores: ['Enfermaria', 'Ambulatório'] },
    { id: 'u6', nome: 'Hospital Infantil', municipio: 'São Luís', esfera: 'Estadual', setores: ['Enfermaria pediátrica', 'Ambulatório de pediatria', 'Pronto-socorro infantil'] },
    { id: 'u7', nome: 'CAPS Centro', municipio: 'São Luís', esfera: 'Municipal', setores: ['Acolhimento', 'Atendimento individual', 'Oficinas'] },
    { id: 'u8', nome: 'UPA Norte', municipio: 'São Luís', esfera: 'Municipal', setores: ['Sala vermelha', 'Observação', 'Consultórios'] },
    { id: 'u9', nome: 'Hospital Geral', municipio: 'São Luís', esfera: 'Estadual', setores: ['Centro cirúrgico', 'Enfermaria cirúrgica', 'Ambulatório de cirurgia'] },
  ];

  const turmas = [
    ['A', 'p9'], ['B', 'p9'], ['C', 'p9'],
    ['D', 'p10'], ['E', 'p10'], ['F', 'p10'],
    ['G', 'p11'], ['H', 'p11'], ['I', 'p11'],
    ['J', 'p12'], ['K', 'p12'], ['L', 'p12'],
  ].map(([id, periodoId]) => ({ id, nome: `Turma ${id}`, periodoId }));
  const { grupos, alunos } = criarGruposEAlunos();

  // A área de cada grupo do 12º período no Eletivo (cada turma faz o Eletivo num rodízio):
  // os grupos 3 e 4 em Atenção Básica; os outros em Urgência e Emergência.
  const areasDosGrupos = grupos
    .filter((grupo) => ['J', 'K', 'L'].includes(grupo.turmaId))
    .map((grupo) => ({ moduloId: 'el', grupoId: grupo.id, area: [3, 4].includes(grupo.numero) ? 'Atenção Básica' : 'Urgência e Emergência' }));

  // Cada turma passa uma vez por cada módulo do período dela no semestre. No 9º, por exemplo:
  // rodízio 1: GO com a A, Atenção Básica com a B, Clínica Médica com a C; no rodízio 2, cada turma
  // vai para o módulo seguinte, e assim por diante.
  const rotacao = periodos.flatMap((periodo) => {
    const doPeriodo = modulos.filter((m) => m.periodoId === periodo.id);
    const turmasDoPeriodo = turmas.filter((t) => t.periodoId === periodo.id);
    return rodizios.flatMap((rodizio, r) => doPeriodo.map((m, i) =>
      ({ rodizioId: rodizio.id, moduloId: m.id, turmaId: turmasDoPeriodo[(i - r + 3) % 3].id })));
  });

  const preceptores = criarPreceptores(modulos, unidades);
  const alocacoes = criarEscalas(rotacao, preceptores, grupos);
  colocarProblemasDeProposito(preceptores, alocacoes);

  return {
    ...CURSO,
    rodizioAtual: 'r3',
    periodos,
    rodizios,
    feriados: FERIADOS.map((feriado) => ({ ...feriado })), // a coordenação muda na tela do Período
    // Atividade fixa: a prática simulada, na sexta à tarde, para os grupos de todos os módulos (como nas escalas reais).
    atividades: [{
      id: 'at1', nome: 'Prática simulada', local: 'UNICEUMA', slot: 'sex-t', horario: '13:00–17:00',
      modulos: modulos.map((modulo) => modulo.id), contaNaCarga: true,
    }],
    modulos,
    unidades,
    turmas,
    grupos,
    alunos,
    areasDosGrupos,
    rotacao,
    preceptores,
    alocacoes,
    trocas: [],
    relacoes: [],
    // Dados fictícios do modelo de autorização. Na implantação, a coordenação troca pelos dados institucionais.
    configuracaoOficios: {
      cidade: 'São Luís', uf: 'MA', modalidade: 'ESTÁGIO SUPERVISIONADO',
      assunto: 'Solicitação de autorização para realização de ESTÁGIO SUPERVISIONADO.',
      coordenador: 'Helena Martins (exemplo)', cargoCoordenador: 'Coordenadora do Curso de Medicina',
      remetente: 'COORDENAÇÃO DE MEDICINA',
      coordenadorEstagio: 'Paula Nascimento (exemplo)', cargoCoordenadorEstagio: 'Coordenadora de Estágio',
      temSeguro: true, seguradora: 'SEGURADORA EXEMPLO S.A.', apolice: '0000000', vencimento: '2026-12-31',
      emailContato: 'estagio.medicina@exemplo.test', // e-mail de contato da solicitação à Escola de Saúde Pública
      ano: 2026, proximoNumero: 31,
    },
    destinatariosOficios: [
      {
        id: 'dest-municipal', orgao: 'Secretaria Municipal de Saúde — demonstração',
        responsavel: 'Marina Exemplo', cargo: 'Secretária Municipal de Saúde', saudacao: 'Sra. Secretária,',
        saudacaoSolicitacao: 'Prezada Secretária Municipal de Saúde Marina Exemplo,',
        unidadeIds: ['u2', 'u3', 'u5', 'u7', 'u8'],
      },
      {
        id: 'dest-estadual', orgao: 'Secretaria Estadual de Saúde — demonstração',
        responsavel: 'Carlos Exemplo', cargo: 'Secretário Estadual de Saúde', saudacao: 'Sr. Secretário,',
        unidadeIds: ['u1', 'u4', 'u6', 'u9'],
      },
    ],
    oficios: [],
  };
}

// O exemplo que a tela mostra ao abrir: as relações de alunos já emitidas e uma troca feita depois,
// para aparecer uma relação desatualizada.
export function criarExemploInicial() {
  const novos = criarDadosExemplo();
  const comGrupos = novos.preceptores.filter((p) => statusRelacao(novos, p.id) === 'nao_emitida').map((p) => p.id);
  const dados = emitirRelacoes(novos, comGrupos, '2026-10-22T10:00').dados;
  const daGo = dados.preceptores.filter((p) => p.moduloId === 'go');
  const turno = { rodizioId: 'r3', preceptorId: daGo[0].id, slot: 'qua-m' };
  return trocarPreceptor(dados, turno, daGo[16].id, '2026-10-27T14:30').dados;
}

// Grupos e alunos

function criarGruposEAlunos() {
  const grupos = [];
  const alunos = [];

  const novoAluno = (turmaId, grupoId) => {
    const i = alunos.length;
    alunos.push({
      id: `al${i + 1}`,
      nome: nomeDeAluno(i),
      matricula: `2022${1001 + i}`,
      cpf: cpfFicticio(200001 + i),
      turmaId,
      grupoId,
    });
  };

  // Cada número da lista é o tamanho de um grupo.
  const montarTurma = (turmaId, tamanhos) => {
    tamanhos.forEach((tamanho, i) => {
      const id = `${turmaId}${i + 1}`;
      grupos.push({ id, turmaId, numero: i + 1 });
      for (let k = 0; k < tamanho; k++) novoAluno(turmaId, id);
    });
  };

  // 9º período.
  montarTurma('A', [4, 4, 4, 4, 4, 4, 4, 3]); // 31 alunos em 8 grupos
  montarTurma('B', [4, 4, 4, 4, 4, 4, 3, 3]); // 30 alunos em 8 grupos
  montarTurma('C', [4, 4, 4, 4, 4, 4, 3, 3, 3]); // 33 alunos em 9 grupos
  novoAluno('C', null); // aluno novo, ainda sem grupo

  // 10º ao 12º período: turmas de 8 grupos, sem problemas de propósito.
  ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'].forEach((turmaId, i) => {
    montarTurma(turmaId, i % 3 === 1 ? [4, 4, 4, 4, 4, 4, 3, 3] : [4, 4, 4, 4, 4, 4, 4, 3]);
  });

  return { grupos, alunos };
}

// Preceptores

// Por módulo: 16 preceptores com 5 turnos, alternando manhã e tarde (assim sobram 8 livres em cada turno).
// No 9º período, mais 2 com horário reduzido, que cobrem o 9º grupo da Turma C.
function criarPreceptores(modulos, unidades) {
  const unidadesDoModulo = {
    go: ['u1'], ab1: ['u2', 'u3'], cm: ['u4', 'u5'],
    sc: ['u2', 'u3'], ab2: ['u3', 'u2'], cm2: ['u5', 'u4'],
    ped: ['u6'], ab3: ['u2', 'u3'], sm: ['u7'],
    ue: ['u8', 'u4'], cc: ['u9'], el: ['u4', 'u6', 'u9'],
  };
  const horariosReduzidos = [['ter-m', 'qua-m', 'qui-m'], ['seg-t', 'qua-t']];
  const preceptores = [];

  modulos.forEach((modulo) => {
    const quantos = modulo.periodoId === 'p9' ? 18 : 16;
    for (let k = 0; k < quantos; k++) {
      const n = preceptores.length;
      // Sexta à tarde fica de fora: é o turno da prática simulada (atividade fixa), como nas escalas reais.
      const horario = k < 16
        ? DIAS.map((dia, i) => `${dia.id}-${(k + i) % 2 === 0 ? 'm' : 't'}`).filter((slot) => slot !== 'sex-t')
        : [...horariosReduzidos[k - 16]];
      const opcoesDeUnidade = unidadesDoModulo[modulo.id];
      const unidade = unidades.find((u) => u.id === opcoesDeUnidade[k % opcoesDeUnidade.length]);
      const nome = nomeDePreceptor(n);
      const partesDoNome = nome.split(' ');

      preceptores.push({
        id: `p${n + 1}`,
        tratamento: TRATAMENTO_DO_PRIMEIRO_NOME[partesDoNome[0]], // "Dr." ou "Dra.", como nos ofícios
        nome,
        cpf: cpfFicticio(100001 + n),
        crm: String(4100 + n * 37),
        graduacao: 'Medicina',
        especialidade: modulo.especialidade,
        matricula: `D${10200 + n}`,
        // Contatos que não existem, para nenhuma mensagem de teste chegar a uma pessoa de verdade:
        // o final ".test" é reservado para testes, e não existe DDD 00 no Brasil.
        email: `${semAcento(partesDoNome[0])}.${semAcento(partesDoNome.at(-1))}@exemplo.test`,
        celular: `(00) 98800-${String(1000 + n * 13).slice(-4)}`,
        fixo: '',
        endereco: `Rua Exemplo, ${100 + n}`,
        bairro: 'Centro',
        cep: '65000-000',
        cidade: 'São Luís',
        uf: 'MA',
        ses: vinculoComSes(n, unidade),
        moduloId: modulo.id,
        unidadeId: unidade.id,
        setor: unidade.setores[k % unidade.setores.length],
        horario,
      });
    }
  });
  return preceptores;
}

// Um em cada três preceptores também trabalha numa unidade da SES.
function vinculoComSes(n, unidade) {
  if (n % 3 !== 0) return { trabalha: false, unidade: '', dias: '', horario: '' };
  return {
    trabalha: true,
    unidade: unidade.esfera === 'Estadual' ? unidade.nome : 'Hospital Estadual',
    dias: 'Segunda a sexta',
    horario: '07:00–13:00',
  };
}

// Escalas

// Distribui os grupos nos turnos dos preceptores, rodízio por rodízio.
function criarEscalas(rotacao, preceptores, grupos) {
  const alocacoes = [];
  const alocar = (rodizioId, preceptorId, slot, grupoId) =>
    alocacoes.push({ id: `x${alocacoes.length + 1}`, rodizioId, preceptorId, slot, grupoId });

  rotacao.forEach(({ rodizioId, moduloId, turmaId }) => {
    const doModulo = preceptores.filter((p) => p.moduloId === moduloId);
    const regulares = doModulo.slice(0, 16);
    const deHorarioReduzido = doModulo.slice(16);
    const daTurma = grupos.filter((g) => g.turmaId === turmaId);

    // Os 8 primeiros grupos ficam com os preceptores regulares, girando a cada dia da semana.
    SLOTS.forEach((slot, posicao) => {
      const dia = Math.floor(posicao / 2);
      const livres = regulares.filter((p) => p.horario.includes(slot));
      if (!livres.length) return; // turno sem preceptor (sexta à tarde: é a prática simulada)
      daTurma.slice(0, 8).forEach((grupo, g) => alocar(rodizioId, livres[(g + dia) % livres.length].id, slot, grupo.id));
    });

    // O 9º grupo (só a Turma C tem) fica com os preceptores de horário reduzido.
    if (daTurma.length > 8) {
      deHorarioReduzido.forEach((p) => p.horario.forEach((slot) => alocar(rodizioId, p.id, slot, daTurma[8].id)));
    }
  });
  return alocacoes;
}

// Problemas de propósito no rodízio 3, para o painel ter o que mostrar.
function colocarProblemasDeProposito(preceptores, alocacoes) {
  // 1. Clínica Médica (Turma A): o A2 foi colocado também na quarta de manhã que era do A3 (choque).
  const turnoDoA3 = alocacoes.find((a) => a.rodizioId === 'r3' && a.grupoId === 'A3' && a.slot === 'qua-m');
  turnoDoA3.grupoId = 'A2';

  // 2. Um preceptor de GO deixou de atender sexta de manhã, mas a escala ainda tem grupo nesse turno.
  const daGo = preceptores.filter((p) => p.moduloId === 'go');
  daGo[0].horario = daGo[0].horario.filter((slot) => slot !== 'sex-m');

  // 3. Cadastros incompletos.
  daGo[3].crm = '';
  preceptores.filter((p) => p.moduloId === 'cm')[5].cpf = '';
}

// Nomes e CPFs fictícios

const PRIMEIROS_NOMES = ['Ana', 'Bruno', 'Camila', 'Daniel', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique', 'Isabela', 'João',
  'Karina', 'Lucas', 'Mariana', 'Nícolas', 'Olívia', 'Pedro', 'Rafaela', 'Samuel', 'Tatiane', 'Vinícius', 'Yasmin',
  'André', 'Beatriz', 'Caio', 'Débora', 'Enzo', 'Fernanda', 'Gustavo', 'Helena', 'Igor', 'Júlia'];
const SOBRENOMES = ['Almeida', 'Barros', 'Costa', 'Diniz', 'Ferreira', 'Gomes', 'Lima', 'Martins', 'Nogueira', 'Oliveira',
  'Pereira', 'Ribeiro', 'Santos', 'Teixeira', 'Vieira', 'Moraes', 'Carvalho', 'Sousa', 'Rocha', 'Mendes'];
const PRIMEIROS_NOMES_PRECEPTORES = ['Cláudia', 'Marcos', 'Simone', 'Raimundo', 'Luciana', 'Jorge', 'Patrícia', 'Fernando',
  'Renata', 'Alexandre', 'Márcia', 'Ricardo', 'Vanessa', 'Sérgio', 'Juliana', 'Otávio', 'Carla', 'Paulo'];
// O tratamento de cada primeiro nome inventado acima (os nomes do exemplo são fictícios, escolhidos aqui).
const TRATAMENTO_DO_PRIMEIRO_NOME = {
  Cláudia: 'Dra.', Marcos: 'Dr.', Simone: 'Dra.', Raimundo: 'Dr.', Luciana: 'Dra.', Jorge: 'Dr.', Patrícia: 'Dra.',
  Fernando: 'Dr.', Renata: 'Dra.', Alexandre: 'Dr.', Márcia: 'Dra.', Ricardo: 'Dr.', Vanessa: 'Dra.', Sérgio: 'Dr.',
  Juliana: 'Dra.', Otávio: 'Dr.', Carla: 'Dra.', Paulo: 'Dr.',
};
const SOBRENOMES_PRECEPTORES = ['Serra', 'Lobato', 'Furtado', 'Belo', 'Araújo', 'Viana', 'Melo', 'Castelo', 'Ramos', 'Sá',
  'Coelho', 'Pinto', 'Duarte', 'Brandão', 'Lago', 'Campos', 'Frota', 'Neves'];

// Combina as listas de um jeito fixo, para o exemplo sair sempre igual.
const nomeDeAluno = (i) => [
  PRIMEIROS_NOMES[i % PRIMEIROS_NOMES.length],
  SOBRENOMES[(i * 7 + 3) % SOBRENOMES.length],
  SOBRENOMES[(i * 3 + 11) % SOBRENOMES.length],
].join(' ');

const nomeDePreceptor = (i) => [
  PRIMEIROS_NOMES_PRECEPTORES[i % PRIMEIROS_NOMES_PRECEPTORES.length],
  SOBRENOMES_PRECEPTORES[(i * 5 + Math.floor(i / PRIMEIROS_NOMES_PRECEPTORES.length)) % SOBRENOMES_PRECEPTORES.length],
].join(' ');

// CPF inventado, mas com dígitos verificadores válidos. Sempre começa com 000.
const cpfFicticio = (numero) => completarCpf(String(numero).padStart(9, '0'));
