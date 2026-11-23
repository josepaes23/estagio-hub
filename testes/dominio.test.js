// Testes das regras do sistema. Para rodar, na pasta do projeto: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sugerirDivisao, cpfValido, mascararCpf, moverAluno, adicionarAluno, validarRotacao,
  choques, foraDoHorario, alunosSemEscala, preceptoresOciosos, cargaGrupo, pendencias, alocacoesDoGrupo,
  preceptoresLivres, trocarPreceptor, alocacaoEm, definirGrupo, gruposParaSlot,
  validarPreceptor, salvarPreceptor, camposFaltando, camposExigidos, criarGrupo, resumoEscalas,
  rodizioNaData, atualizarRodizioAtual, emAndamento, conferirSemanas, diaDaSemana, semestreDe, metaPratica,
  FERIADOS, adicionarFeriado, removerFeriado, localDoTurno, rotuloSlot,
  atividadesDe, atividadesNoTurno, adicionarAtividade, removerAtividade, avaliarGrupo,
  relacaoPreceptor, descreverDias, emitirRelacao, emitirRelacoes, statusRelacao, relacoesDo, nomeDoArquivoDaRelacao,
  porId, porNome, alunosDoGrupo, grupoNoRodizio, alunosDoGrupoNoRodizio, donoDoCpf, atualizarAssinaturas,
  problemasNosDados, SLOTS, escalaDoGrupo, horarioCombinaComTurno, slotPorExtenso,
  periodosDe, dadosDoPeriodo, numeroEscala, diasDaSemanaEntre, definirCargaPeloCalendario,
  horarioCurto, oficio, areasDoModulo, areaDoGrupo, definirAreaDoGrupo, adicionarArea, removerArea,
  candidatosDeOficio, rascunhoDeOficio, validarOficio, emitirOficio, oficiosEmitidos,
  MODELO_SOLICITACAO_MUNICIPAL, oficioParaExportacao, MODELO_SOLICITACAO_ESCOLA, preceptoresDaSolicitacao,
  rascunhoDaSolicitacaoAEscola, camposParaOsOficios, faltaParaOsOficios,
} from '../js/dominio/index.js';
import { criarDadosExemplo, criarExemploInicial } from '../js/dados-exemplo.js';

const contar = (lista) => lista.reduce((c, n) => ({ ...c, [n]: (c[n] || 0) + 1 }), {});
const doModulo = (d, moduloId) => d.preceptores.filter((p) => p.moduloId === moduloId);

test('divide a turma em grupos de no máximo 4', () => {
  assert.deepEqual(contar(sugerirDivisao(31)), { 4: 7, 3: 1 });
  assert.deepEqual(contar(sugerirDivisao(34)), { 4: 7, 3: 2 });
  assert.deepEqual(sugerirDivisao(0), []);
});

test('os dados de exemplo usam e-mails e telefones que não existem', () => {
  const d = criarDadosExemplo();
  assert.ok(d.preceptores.every((p) => p.email.endsWith('@exemplo.test')));
  assert.ok(d.configuracaoOficios.emailContato.endsWith('@exemplo.test'));
  assert.ok(d.preceptores.every((p) => p.celular.startsWith('(00) ')));
  assert.ok(d.preceptores.every((p) => !p.fixo || p.fixo.startsWith('(00) ')));
});

test('valida CPF pelos dígitos verificadores', () => {
  const d = criarDadosExemplo();
  assert.ok(d.alunos.every((a) => cpfValido(a.cpf)));
  assert.ok(cpfValido('000.000.001-91'));
  assert.equal(cpfValido('111.111.111-11'), false);
  assert.equal(cpfValido('000.000.001-92'), false);
  assert.equal(mascararCpf('000.000.001-91'), '***.000.001-**');
});

test('o grupo tem 4 alunos de costume e aceita até 6 em casos especiais, com aviso', () => {
  const inicial = criarDadosExemplo();
  const semGrupo = inicial.alunos.find((a) => !a.grupoId); // aluno novo da Turma C
  assert.equal(alunosDoGrupo(inicial, 'C1').length, 4);
  assert.equal(moverAluno(inicial, semGrupo.id, 'C9').alerta, undefined); // C9 tem 3: fica com 4, sem aviso

  // 5º aluno: entra, com aviso na hora e no painel.
  const quinto = moverAluno(inicial, semGrupo.id, 'C1');
  assert.equal(quinto.ok, true);
  assert.equal(quinto.alerta, 'O grupo C1 ficou com 5 alunos, acima dos 4 de costume (caso especial).');
  assert.deepEqual(pendencias(quinto.dados, 'r3').find((p) => p.texto.startsWith('O grupo C1 está com')), {
    nivel: 'aviso',
    texto: 'O grupo C1 está com 5 alunos, acima dos 4 de costume (caso especial).',
    alvo: { aba: 'cadastros', sub: 'turmas', turmaId: 'C' },
    assunto: 'turmas',
  });

  // 6º entra; o 7º é recusado.
  const comNovo = (d, nome, ra) => adicionarAluno(d, { nome, matricula: ra, cpf: '' }, 'C').dados;
  let d = comNovo(quinto.dados, 'Aluno Seis', '20269998');
  const sexto = moverAluno(d, d.alunos.at(-1).id, 'C1');
  assert.equal(sexto.ok, true);
  d = comNovo(sexto.dados, 'Aluno Sete', '20269997');
  const setimo = moverAluno(d, d.alunos.at(-1).id, 'C1');
  assert.equal(setimo.ok, false);
  assert.equal(setimo.motivo, 'O grupo C1 já tem 6 alunos, o máximo.');

  assert.equal(adicionarAluno(inicial, { nome: 'Teste', cpf: '123' }, 'A').ok, false); // CPF inválido continua recusado
});

test('não aceita CPF ou R.A. repetidos no cadastro de aluno', () => {
  const d = criarDadosExemplo();
  const outro = d.alunos[0];
  const novo = { nome: 'Aluno Novo', matricula: '20269999', cpf: '000.000.001-91' };
  assert.equal(adicionarAluno(d, { ...novo, cpf: outro.cpf }, 'A').motivo, 'Já existe um aluno com este CPF.');
  assert.equal(adicionarAluno(d, { ...novo, cpf: outro.cpf.replace(/\D/g, '') }, 'A').motivo, 'Já existe um aluno com este CPF.');
  assert.equal(adicionarAluno(d, { ...novo, cpf: d.preceptores[0].cpf }, 'A').motivo, 'Este CPF já está cadastrado para um preceptor.');
  assert.equal(adicionarAluno(d, { ...novo, matricula: outro.matricula }, 'A').motivo, 'Já existe um aluno com este R.A.');
  assert.equal(adicionarAluno(d, novo, 'A').ok, true);
  assert.equal(adicionarAluno(d, { ...novo, matricula: '', cpf: '' }, 'A').ok, true); // vazio não conta como repetido
});

test('CPF inválido tem o mesmo texto no cadastro de aluno e na ficha do preceptor', () => {
  const d = criarDadosExemplo();
  const doAluno = adicionarAluno(d, { nome: 'Aluno Novo', matricula: '20269999', cpf: '123' }, 'A').motivo;
  const doPreceptor = validarPreceptor(d, { ...d.preceptores[0], id: undefined, cpf: '123' }).cpf;
  assert.equal(doAluno, 'CPF inválido. Confira os números.');
  assert.equal(doPreceptor, doAluno);
});

test('não deixa pôr o aluno num grupo de outra turma', () => {
  const d = criarDadosExemplo();
  const aluno = d.alunos.find((a) => a.grupoId === 'A1'); // Turma A
  const antes = JSON.stringify(d);
  const resultado = moverAluno(d, aluno.id, 'C9'); // grupo da Turma C
  assert.equal(resultado.ok, false);
  assert.equal(resultado.motivo, `O grupo C9 é da Turma C, e ${aluno.nome} é da Turma A.`);
  assert.equal(JSON.stringify(d), antes); // não alterou os dados recebidos
  assert.equal(moverAluno(d, aluno.id, 'A8').ok, true); // grupo da própria turma continua valendo
});

test('a troca de grupo vale do rodízio em andamento em diante', () => {
  const inicial = criarDadosExemplo(); // rodízio em andamento: r3
  const aluno = inicial.alunos.find((a) => a.grupoId === 'A1');
  const antes = JSON.stringify(inicial);
  const d = moverAluno(inicial, aluno.id, 'A8').dados; // A8 tem 3 alunos: há vaga
  assert.equal(JSON.stringify(inicial), antes); // não alterou os dados recebidos
  const movido = porId(d.alunos, aluno.id);
  assert.equal(grupoNoRodizio(movido, 'r1'), 'A1');
  assert.equal(grupoNoRodizio(movido, 'r2'), 'A1');
  assert.equal(grupoNoRodizio(movido, 'r3'), 'A8');
  const nomes = (grupoId, rodizioId) => alunosDoGrupoNoRodizio(d, grupoId, rodizioId).map((a) => a.nome);
  assert.ok(nomes('A1', 'r1').includes(aluno.nome));
  assert.ok(!nomes('A8', 'r1').includes(aluno.nome));
  assert.ok(nomes('A8', 'r3').includes(aluno.nome));
  // Na relação do preceptor que teve o A1 no rodízio 1, o aluno continua lá.
  const preceptorDoA1 = d.alocacoes.find((a) => a.rodizioId === 'r1' && a.grupoId === 'A1').preceptorId;
  const a1NoRodizio1 = relacaoPreceptor(d, preceptorDoA1).grupos.find((g) => g.rodizio === 1 && g.grupo === 'A1');
  assert.ok(a1NoRodizio1.alunos.some((a) => a.nome === aluno.nome));
});

test('trocar duas vezes no mesmo rodízio guarda o grupo de antes da primeira troca', () => {
  let d = criarDadosExemplo();
  const aluno = d.alunos.find((a) => a.grupoId === 'A1');
  d = moverAluno(d, aluno.id, 'A8').dados;
  d = moverAluno(d, aluno.id, '').dados;
  const movido = porId(d.alunos, aluno.id);
  assert.equal(grupoNoRodizio(movido, 'r1'), 'A1');
  assert.equal(grupoNoRodizio(movido, 'r2'), 'A1');
  assert.equal(grupoNoRodizio(movido, 'r3'), null);
});

test('aluno novo colocado num grupo não aparece nos rodízios que já terminaram', () => {
  let d = criarDadosExemplo();
  const novo = d.alunos.find((a) => !a.grupoId); // aluno novo da Turma C, ainda sem grupo
  d = moverAluno(d, novo.id, 'C9').dados;
  const colocado = porId(d.alunos, novo.id);
  assert.equal(grupoNoRodizio(colocado, 'r1'), null);
  assert.equal(grupoNoRodizio(colocado, 'r2'), null);
  assert.equal(grupoNoRodizio(colocado, 'r3'), 'C9');
  assert.ok(!alunosDoGrupoNoRodizio(d, 'C9', 'r1').some((a) => a.id === novo.id));
});

test('no primeiro rodízio, a troca de grupo não guarda histórico', () => {
  let d = criarDadosExemplo();
  d.rodizioAtual = 'r1';
  const aluno = d.alunos.find((a) => a.grupoId === 'A1');
  d = moverAluno(d, aluno.id, 'A8').dados;
  assert.equal(porId(d.alunos, aluno.id).gruposAnteriores, undefined);
});

test('dados sem histórico: o grupo de cada rodízio é o grupo de hoje', () => {
  const d = criarExemploInicial();
  assert.ok(d.alunos.every((a) => a.gruposAnteriores === undefined));
  for (const rodizio of d.rodizios) {
    for (const grupo of d.grupos) {
      const daEpoca = alunosDoGrupoNoRodizio(d, grupo.id, rodizio.id).map((a) => a.id);
      const deHoje = alunosDoGrupo(d, grupo.id).map((a) => a.id);
      assert.deepEqual(daEpoca, deHoje);
    }
  }
  assert.ok(d.preceptores.every((p) => statusRelacao(d, p.id) !== 'nao_emitida'));
});

test('cada turma passa uma vez por cada módulo', () => {
  const d = criarDadosExemplo();
  assert.deepEqual(validarRotacao(d), []);
  d.rotacao.find((x) => x.rodizioId === 'r2' && x.moduloId === 'go').turmaId = 'A';
  const erros = validarRotacao(d);
  assert.ok(erros.some((e) => e.includes('Turma A passa 2 vezes por Saúde da Mulher')));
  assert.ok(erros.some((e) => e.includes('Turma C não passa por Saúde da Mulher')));
});

test('o rodízio 3 de exemplo traz os problemas esperados', () => {
  const d = criarDadosExemplo();
  const ch = choques(d, 'r3');
  assert.equal(ch.length, 1);
  assert.equal(ch[0].grupoId, 'A2');
  assert.equal(foraDoHorario(d, 'r3').length, 1);
  assert.equal(alunosSemEscala(d, 'r3').length, 1);
  assert.equal(cargaGrupo(d, 'r3', 'C9').total, 144); // 5 turnos com preceptor + a prática simulada: 6 × 4 h × 6 semanas
  assert.equal(cargaGrupo(d, 'r3', 'A3').falta, 0); // 216 h: passa das 200 h práticas de Clínica Médica
  assert.equal(cargaGrupo(d, 'r3', 'B1').total, 240);
  assert.deepEqual(contar(pendencias(d, 'r3').map((p) => p.nivel)), { erro: 2, aviso: 7 }); // 3 avisos são de feriado
});

test('a carga conta cada turno uma vez, mesmo com o grupo em dois preceptores', () => {
  const d = criarDadosExemplo();
  // No exemplo, o A2 está com dois preceptores na qua-m do rodízio 3 (choque): são 10 turnos diferentes.
  assert.equal(cargaGrupo(d, 'r3', 'A2').turnos, 10);
  assert.equal(cargaGrupo(d, 'r3', 'A2').total, 240);
  // Sem a segunda (manhã e tarde), sobram 8 turnos de verdade: 192 h, faltam 8 h para as 200 h práticas
  // de Clínica Médica, e o painel avisa.
  const tirar = (dados, slot) => {
    const alocacao = alocacoesDoGrupo(dados, 'r3', 'A2').find((a) => a.slot === slot);
    return definirGrupo(dados, { rodizioId: 'r3', preceptorId: alocacao.preceptorId, slot }, '', 'agora').dados;
  };
  const semSegunda = tirar(tirar(d, 'seg-m'), 'seg-t');
  assert.equal(cargaGrupo(semSegunda, 'r3', 'A2').total, 192);
  assert.equal(cargaGrupo(semSegunda, 'r3', 'A2').falta, 8);
  assert.ok(pendencias(semSegunda, 'r3').some((p) => p.texto.startsWith('O grupo A2 fecha 192 h de 200 h práticas')));
});

test('mostra os preceptores livres e passa o grupo para um deles', () => {
  const d = criarDadosExemplo();
  const [regular] = doModulo(d, 'go').filter((p) => p.horario.includes('ter-m'));
  const [extraManha, extraTarde] = doModulo(d, 'go').slice(16);
  assert.deepEqual(preceptoresLivres(d, 'r3', 'go', 'ter-m').map((p) => p.id), [extraManha.id]);

  const cel = { rodizioId: 'r3', preceptorId: regular.id, slot: 'ter-m' };
  assert.equal(trocarPreceptor(d, cel, extraTarde.id, 'agora').ok, false);
  const outroRegular = doModulo(d, 'go').filter((p) => p.horario.includes('ter-m'))[1];
  assert.equal(trocarPreceptor(d, cel, outroRegular.id, 'agora').ok, false);

  const grupo = alocacaoEm(d, 'r3', regular.id, 'ter-m').grupoId;
  const r = trocarPreceptor(d, cel, extraManha.id, 'agora');
  assert.equal(r.ok, true);
  assert.equal(alocacaoEm(r.dados, 'r3', extraManha.id, 'ter-m').grupoId, grupo);
  assert.equal(alocacaoEm(r.dados, 'r3', regular.id, 'ter-m'), undefined);
  assert.equal(r.dados.trocas[0].tipo, 'preceptor');
});

test('só aceita grupo da turma do módulo e sem outro preceptor no horário', () => {
  let d = criarDadosExemplo();
  const [regular] = doModulo(d, 'go').filter((p) => p.horario.includes('ter-m'));
  const extra = doModulo(d, 'go')[16];
  const celExtra = { rodizioId: 'r3', preceptorId: extra.id, slot: 'ter-m' };

  const outraTurma = definirGrupo(d, celExtra, 'A1', 'agora');
  assert.equal(outraTurma.ok, false);
  assert.match(outraTurma.avisos[0].texto, /Turma A está em Clínica Médica/);

  const grupo = alocacaoEm(d, 'r3', regular.id, 'ter-m').grupoId;
  assert.equal(definirGrupo(d, celExtra, grupo, 'agora').ok, false);

  d = definirGrupo(d, { rodizioId: 'r3', preceptorId: regular.id, slot: 'ter-m' }, null, 'agora').dados;
  const r = definirGrupo(d, celExtra, grupo, 'agora');
  assert.equal(r.ok, true);
  assert.equal(r.dados.trocas.length, 2);
  assert.ok(gruposParaSlot(d, 'r3', regular.id, 'ter-m').every((o) => o.grupo.turmaId === 'B'));
});

test('quando recusa um grupo, definirGrupo explica o motivo', () => {
  const d = criarDadosExemplo();
  const [regular] = doModulo(d, 'go').filter((p) => p.horario.includes('ter-m'));
  const outroDoMesmoHorario = doModulo(d, 'go').filter((p) => p.horario.includes('ter-m'))[1];
  const grupoDoOutro = alocacaoEm(d, 'r3', outroDoMesmoHorario.id, 'ter-m').grupoId;
  // O A1 tem dois motivos: a Turma A está em outro módulo, e o A1 já está com um preceptor de Clínica Médica na ter-m.
  const doisMotivos = definirGrupo(d, { rodizioId: 'r3', preceptorId: regular.id, slot: 'ter-m' }, 'A1', 'agora');
  assert.equal(doisMotivos.ok, false);
  assert.match(doisMotivos.motivo, /^A Turma A está em Clínica Médica neste rodízio\. Já está com .+ neste horário\.$/);
  // Grupo da turma certa, mas já com outro preceptor no horário.
  const ocupado = definirGrupo(d, { rodizioId: 'r3', preceptorId: regular.id, slot: 'ter-m' }, grupoDoOutro, 'agora');
  assert.equal(ocupado.motivo, `Já está com ${outroDoMesmoHorario.nome} neste horário.`);
});

test('os campos marcados como obrigatórios na ficha são exatamente os que a validação exige', () => {
  const d = criarDadosExemplo();
  const completo = d.preceptores.find((p) => !camposFaltando(p).length && !Object.keys(validarPreceptor(d, p)).length);
  assert.ok(completo, 'precisa de um preceptor com a ficha completa nos dados de exemplo');

  // Cada campo exigido, se ficar vazio, impede salvar.
  for (const campo of camposExigidos(completo)) {
    const ficha = structuredClone(completo);
    if (campo === 'sesUnidade') ficha.ses.unidade = '';
    else ficha[campo] = campo === 'horario' ? [] : '';
    assert.ok(validarPreceptor(d, ficha)[campo], `sem ${campo}, a validação deveria reclamar`);
  }

  // Só com os campos exigidos preenchidos, a ficha já é válida: nenhum outro campo é obrigatório.
  const soOExigido = { id: completo.id, ses: { trabalha: false } };
  camposExigidos(soOExigido).forEach((campo) => { soOExigido[campo] = completo[campo]; });
  assert.deepEqual(validarPreceptor(d, soOExigido), {});

  // A unidade da SES só é exigida de quem trabalha na SES.
  assert.ok(camposExigidos({ ses: { trabalha: true } }).includes('sesUnidade'));
  assert.ok(!camposExigidos({ ses: { trabalha: false } }).includes('sesUnidade'));
  const naSes = { ...structuredClone(completo), ses: { trabalha: true, unidade: '' } };
  assert.ok(validarPreceptor(d, naSes).sesUnidade);
});

test('valida o cadastro do preceptor', () => {
  const d = criarDadosExemplo();
  const p1 = d.preceptores[0];
  const base = { ...p1, id: undefined, cpf: '000.000.001-91', crm: '999999' };

  assert.ok(validarPreceptor(d, { ...base, cpf: '123' }).cpf);
  assert.equal(validarPreceptor(d, { ...base, cpf: p1.cpf }).cpf, 'Já existe um preceptor com este CPF.');
  assert.ok(validarPreceptor(d, { ...base, crm: '' }).crm);
  assert.ok(validarPreceptor(d, { ...base, setor: 'Enfermaria' }).setor);
  assert.ok(validarPreceptor(d, { ...base, horario: [] }).horario);
  assert.ok(validarPreceptor(d, { ...p1, moduloId: 'cm' }).moduloId);

  const novo = salvarPreceptor(d, base);
  assert.equal(novo.ok, true);
  assert.equal(novo.dados.preceptores.length, d.preceptores.length + 1);

  const editado = salvarPreceptor(d, { ...p1, horario: p1.horario.filter((s) => s !== 'seg-m') });
  assert.equal(editado.ok, true);
  assert.match(editado.alerta, /ficaram fora do novo horário/);
  assert.deepEqual(camposFaltando(doModulo(d, 'go')[3]), ['CRM']);
});

test('não aceita CRM repetido nem CPF de aluno no cadastro de preceptor', () => {
  const d = criarDadosExemplo();
  const [p1, p2] = d.preceptores;
  const base = { ...p1, id: undefined, cpf: '000.000.001-91', crm: '999999' };
  assert.equal(validarPreceptor(d, { ...base, crm: p2.crm }).crm, 'Já existe um preceptor com este CRM.');
  assert.equal(validarPreceptor(d, { ...base, cpf: d.alunos[0].cpf }).cpf, 'Este CPF já está cadastrado para um aluno.');
  assert.deepEqual(validarPreceptor(d, p1), {}); // editar sem mudar CPF e CRM continua valendo
  assert.equal(donoDoCpf(d, ''), null);
});

test('monta a relação de alunos por grupo do preceptor no semestre', () => {
  const d = criarDadosExemplo();
  const p = doModulo(d, 'go')[0];
  const rel = relacaoPreceptor(d, p.id);
  assert.equal(rel.inicio, '2026-08-03'); // datas do Calendário Acadêmico 2026 de Medicina (internato 2026.2)
  assert.equal(rel.fim, '2026-12-11');
  assert.equal(rel.semanas, 18);
  assert.equal(rel.cargaTotal, 5 * 4 * 6 * 3);
  assert.deepEqual([...new Set(rel.grupos.map((g) => g.rodizio))], [1, 2, 3]);
  assert.ok(rel.grupos.every((g) => g.dias && g.alunos.every((a) => a.matricula && a.cpf)));
  assert.equal(descreverDias(['ter-m', 'sex-m', 'qui-t', 'sex-t']), 'Terça e sexta: matutino; Quinta e sexta: vespertino');
  assert.equal(descreverDias(['seg-m', 'ter-m', 'qua-m']), 'Segunda, terça e quarta: matutino');
});

test('a relação fica desatualizada quando a escala muda', () => {
  let d = criarDadosExemplo();
  const p = doModulo(d, 'go')[0];
  const extra = doModulo(d, 'go')[16];
  d = emitirRelacao(d, p.id, 'ontem').dados;
  assert.equal(statusRelacao(d, p.id), 'em_dia');
  d = trocarPreceptor(d, { rodizioId: 'r3', preceptorId: p.id, slot: 'qua-m' }, extra.id, 'hoje').dados;
  assert.equal(statusRelacao(d, p.id), 'desatualizada');
  d = emitirRelacao(d, p.id, 'hoje').dados;
  assert.equal(statusRelacao(d, p.id), 'em_dia');
  assert.equal(relacoesDo(d, p.id).at(-1).versao, 2);
});

test('o arquivo da relação impressa leva o preceptor e a última versão emitida, sem caracteres que o Windows recusa', () => {
  let d = criarDadosExemplo();
  const p = doModulo(d, 'go')[0];
  d = { ...d, preceptores: d.preceptores.map((x) => (x.id === p.id ? { ...x, nome: 'Ana/Lima: "Teste"' } : x)) };
  assert.equal(nomeDoArquivoDaRelacao(d, p.id), 'Relação de alunos - Ana-Lima- -Teste-');
  d = emitirRelacao(d, p.id, 'ontem').dados;
  assert.equal(nomeDoArquivoDaRelacao(d, p.id), 'Relação de alunos - Ana-Lima- -Teste- - versão 1');
  d = emitirRelacao(d, p.id, 'hoje').dados;
  assert.equal(nomeDoArquivoDaRelacao(d, p.id), 'Relação de alunos - Ana-Lima- -Teste- - versão 2');
});

test('a relação emitida guarda só um resumo, sem dados pessoais', () => {
  let d = criarDadosExemplo();
  const p = doModulo(d, 'go')[1];
  d = emitirRelacao(d, p.id, 'agora').dados;
  const { assinatura } = relacoesDo(d, p.id).at(-1);
  assert.ok(assinatura.length <= 11);
  const alunos = relacaoPreceptor(d, p.id).grupos.flatMap((g) => g.alunos);
  assert.ok(alunos.every((a) => !assinatura.includes(a.nome) && !assinatura.includes(a.cpf)));
  assert.equal(statusRelacao(d, p.id), 'em_dia');
});

test('assinatura antiga, com o texto da relação, vira resumo sem mudar a situação', () => {
  let d = criarDadosExemplo();
  const p = doModulo(d, 'go')[1];
  d = emitirRelacao(d, p.id, 'ontem').dados;
  d.relacoes.at(-1).assinatura = JSON.stringify(relacaoPreceptor(d, p.id)); // como era guardado antes
  assert.equal(statusRelacao(d, p.id), 'desatualizada'); // sem converter, o código novo não reconhece
  const antes = JSON.stringify(d);
  const r = atualizarAssinaturas(d);
  assert.equal(JSON.stringify(d), antes); // não alterou os dados recebidos
  assert.equal(r.alteradas, 1);
  assert.equal(statusRelacao(r.dados, p.id), 'em_dia');
  assert.ok(r.dados.relacoes.at(-1).assinatura.length <= 11);
  assert.equal(atualizarAssinaturas(r.dados).alteradas, 0); // na segunda vez, nada muda
});

test('confere se os dados salvos têm o formato esperado', () => {
  assert.deepEqual(problemasNosDados(criarExemploInicial()), []);
  assert.ok(problemasNosDados(null).length);
  assert.ok(problemasNosDados([]).length);
  assert.ok(problemasNosDados({ a: 1 }).length);
  const semAlocacoes = { ...criarDadosExemplo(), alocacoes: undefined };
  assert.ok(problemasNosDados(semAlocacoes).some((p) => p.includes('alocacoes')));
  assert.ok(problemasNosDados({ ...criarDadosExemplo(), modulos: [] }).some((p) => p.includes('modulos')));
  assert.ok(problemasNosDados({ ...criarDadosExemplo(), rodizioAtual: 'r9' }).some((p) => p.includes('rodizioAtual')));
});

test('o semestre sai da data, no formato da coordenação', () => {
  assert.equal(semestreDe('2026-08-03'), '2026.2');
  assert.equal(semestreDe('2026-12-11'), '2026.2');
  assert.equal(semestreDe('2026-02-04'), '2026.1');
  assert.equal(semestreDe('2026-06-30'), '2026.1');
  // O semestre não entra na relação (nem na assinatura): as relações já emitidas não mudam de situação.
  const d = criarExemploInicial();
  assert.equal(relacaoPreceptor(d, d.preceptores[0].id).semestre, undefined);
});

test('o exemplo tem os 4 períodos do internato, com os módulos e as cargas da matriz (PPC 2025)', () => {
  const d = criarDadosExemplo();
  assert.deepEqual(periodosDe(d).map((p) => p.nome), ['9º período', '10º período', '11º período', '12º período']);
  // "teoria + prática = total", como na matriz do curso (Estágio I a XII).
  const cargas = Object.fromEntries(periodosDe(d).map((p) => [p.nome, dadosDoPeriodo(d, p.id).modulos
    .map((m) => `${m.nome}: ${m.horasTeoricas}+${metaPratica(m)}=${m.metaHoras}`)]));
  assert.deepEqual(cargas, {
    '9º período': ['Saúde da Mulher (GO): 20+220=240', 'Atenção Básica 1: 0+200=200', 'Clínica Médica: 20+200=220'],
    '10º período': ['Saúde Coletiva: 20+180=200', 'Atenção Básica 2: 0+200=200', 'Clínica Médica 2: 20+220=240'],
    '11º período': ['Pediatria: 20+220=240', 'Atenção Básica 3: 0+200=200', 'Saúde Mental: 20+200=220'],
    '12º período': ['Urgência e Emergência: 0+200=200', 'Clínica Cirúrgica: 20+240=260', 'Eletivo: 20+180=200'],
  });
});

test('a escala é comparada com a parte prática da carga horária', () => {
  const d = criarDadosExemplo();
  // Pela matriz: Clínica Médica tem 20 h teóricas e 200 práticas; Saúde da Mulher, 20 e 220; Atenção Básica, só prática.
  const pratica = Object.fromEntries(dadosDoPeriodo(d, 'p9').modulos.map((m) => [m.id, { teoricas: m.horasTeoricas, pratica: metaPratica(m) }]));
  assert.deepEqual(pratica, { go: { teoricas: 20, pratica: 220 }, ab1: { teoricas: 0, pratica: 200 }, cm: { teoricas: 20, pratica: 200 } });
  assert.equal(cargaGrupo(d, 'r3', 'A3').meta, 200); // Clínica Médica: a escala precisa de 200 h, não 220

  // Dados salvos antes, sem as horas teóricas: a meta continua sendo o total, como era.
  const antigos = { ...d, modulos: d.modulos.map(({ horasTeoricas, ...modulo }) => modulo) };
  assert.equal(cargaGrupo(antigos, 'r3', 'A3').meta, 220);
});

test('emite a relação de vários preceptores de uma vez, igual a emitir uma por uma', () => {
  const d = criarDadosExemplo();
  const [a, b] = d.preceptores.filter((p) => statusRelacao(d, p.id) === 'nao_emitida');
  const quando = '2026-11-12T09:00:00';
  const umaPorUma = emitirRelacao(emitirRelacao(emitirRelacao(d, a.id, quando).dados, b.id, quando).dados, a.id, quando).dados;
  const deUmaVez = emitirRelacoes(d, [a.id, b.id, a.id], quando).dados;
  assert.deepEqual(deUmaVez.relacoes, umaPorUma.relacoes);
  assert.deepEqual(relacoesDo(deUmaVez, a.id).map((r) => r.versao), [1, 2]);
  assert.equal(d.relacoes.length, 0); // não alterou os dados recebidos
});

test('o exemplo da tela já abre com as relações emitidas e uma troca depois', () => {
  const d = criarExemploInicial();
  const situacoes = contar(d.preceptores.map((p) => statusRelacao(d, p.id)));
  assert.equal(situacoes.nao_emitida, undefined);
  assert.ok(situacoes.desatualizada >= 1);
  assert.equal(d.trocas.length, 1);
});

// Datas do semestre (C10 da revisão).

test('o rodízio em andamento vem da data de hoje', () => {
  const d = criarDadosExemplo();
  assert.equal(rodizioNaData(d.rodizios, '2026-08-10'), 'r1');
  assert.equal(rodizioNaData(d.rodizios, '2026-09-15'), 'r1'); // último dia do rodízio 1
  assert.equal(rodizioNaData(d.rodizios, '2026-09-16'), 'r2'); // dia entre dois rodízios: vale o próximo
  assert.equal(rodizioNaData(d.rodizios, '2026-11-10'), 'r3');
  assert.equal(rodizioNaData(d.rodizios, '2026-07-01'), 'r1'); // antes do semestre: o primeiro
  assert.equal(rodizioNaData(d.rodizios, '2027-01-15'), 'r3'); // depois do fim: o último

  const antes = JSON.stringify(d);
  assert.equal(atualizarRodizioAtual(d, '2026-09-20').dados.rodizioAtual, 'r2');
  assert.equal(JSON.stringify(d), antes); // não alterou os dados recebidos

  // "Em andamento" só entre o início e o fim: depois de 11/12, o rodízio 3 terminou.
  assert.equal(emAndamento(porId(d.rodizios, 'r3'), '2026-12-11'), true);
  assert.equal(emAndamento(porId(d.rodizios, 'r3'), '2026-12-12'), false);
});

test('avisa quando as semanas do rodízio não batem com as datas', () => {
  const d = criarDadosExemplo();
  assert.deepEqual(conferirSemanas(d), []); // no exemplo, os 3 rodízios têm 6 semanas e as datas dão 6
  const errado = { ...d, rodizios: d.rodizios.map((r) => (r.id === 'r2' ? { ...r, semanas: 5 } : r)) };
  assert.deepEqual(conferirSemanas(errado), ['O rodízio 2 está com 5 semanas, mas as datas (17/09 a 29/10) dão 6.']);
  const pendencia = pendencias(errado, 'r3').find((p) => p.texto.startsWith('O rodízio 2 está com'));
  assert.deepEqual({ nivel: pendencia.nivel, alvo: pendencia.alvo, assunto: pendencia.assunto }, { nivel: 'erro', alvo: { aba: 'cadastros', sub: 'periodo' }, assunto: 'periodo' });
});

test('avisa os turnos com grupo que caem em feriado, sem mudar a conta de horas', () => {
  const d = criarDadosExemplo();
  const avisos = pendencias(d, 'r3').filter((p) => p.texto.includes('feriado'));
  assert.deepEqual(avisos.map((p) => p.texto.split(' cai em ')[0]),
    ['Finados (seg 02/11)', 'Dia da Consciência Negra (sex 20/11)', 'Nossa Senhora da Conceição (ter 08/12)']);
  // Os feriados de cada rodízio seguem o Calendário Acadêmico 2026 de Medicina (inclui os de São Luís).
  const doRodizio = (rodizioId) => pendencias(d, rodizioId).filter((p) => p.texto.includes('feriado')).map((p) => p.texto.split(' cai em ')[0]);
  assert.deepEqual(doRodizio('r1'), ['Independência do Brasil (seg 07/09)', 'Aniversário de São Luís (ter 08/09)']);
  assert.deepEqual(doRodizio('r2'), ['Nossa Senhora Aparecida (seg 12/10)', 'Dia do Professor (qui 15/10)']);
  const naSegunda = d.alocacoes.filter((a) => a.rodizioId === 'r3' && a.slot.startsWith('seg-'));
  const gruposNaSegunda = new Set(naSegunda.map((a) => a.grupoId)).size;
  assert.equal(avisos[0].texto, `Finados (seg 02/11) cai em dia de estágio de ${gruposNaSegunda} grupos (${naSegunda.length} turnos). `
    + 'Confira se a meta de horas já desconta o feriado ou, em Cadastros → Período e rodízios, ligue “Contar a carga horária pelo calendário”.');
  // O "Abrir" leva a Cadastros → Período e rodízios, onde ficam os feriados e a opção da carga pelo calendário.
  assert.deepEqual({ nivel: avisos[0].nivel, alvo: avisos[0].alvo }, { nivel: 'aviso', alvo: { aba: 'cadastros', sub: 'periodo' } });
  // Com um grupo só, num turno só, no singular.
  const primeiro = naSegunda[0];
  const umSo = { ...d, alocacoes: d.alocacoes.filter((a) => a === primeiro || !(a.rodizioId === 'r3' && a.slot.startsWith('seg-'))) };
  assert.ok(pendencias(umSo, 'r3').some((p) => p.texto.startsWith('Finados (seg 02/11) cai em dia de estágio de 1 grupo (1 turno). ')));
  assert.equal(cargaGrupo(d, 'r3', 'B1').total, 240); // a conta de horas não muda
  assert.equal(diaDaSemana('2026-11-15'), null); // Proclamação da República cai num domingo: não tem turno
  assert.equal(diaDaSemana('2026-11-02'), 'seg');
});

test('os feriados ficam nos dados, e a coordenação adiciona e remove', () => {
  const d = criarDadosExemplo();
  assert.deepEqual(d.feriados, FERIADOS); // o exemplo começa com a lista do Calendário Acadêmico 2026
  const antes = JSON.stringify(d);

  // Adicionar: entra na ordem das datas e aparece no painel do rodízio (28/10 é quarta, no rodízio 2).
  const com = adicionarFeriado(d, { data: '2026-10-28', nome: '  Feriado de teste ' });
  assert.equal(com.ok, true);
  assert.equal(JSON.stringify(d), antes); // não alterou os dados recebidos
  assert.deepEqual(com.dados.feriados.find((f) => f.data === '2026-10-28'), { data: '2026-10-28', nome: 'Feriado de teste' });
  const datas = com.dados.feriados.map((f) => f.data);
  assert.deepEqual(datas, [...datas].sort());
  assert.ok(pendencias(com.dados, 'r2').some((p) => p.texto.startsWith('Feriado de teste (qua 28/10)')));

  // Recusas.
  assert.equal(adicionarFeriado(d, { data: '2026-11-02', nome: 'Outro' }).motivo, 'Já existe um feriado em 02/11/2026: Finados.');
  assert.equal(adicionarFeriado(d, { data: '', nome: 'Outro' }).motivo, 'Informe a data do feriado.');
  assert.equal(adicionarFeriado(d, { data: '2026-02-30', nome: 'Outro' }).motivo, 'Data inválida. Confira o dia, o mês e o ano.');
  assert.equal(adicionarFeriado(d, { data: '2026-10-28', nome: '   ' }).motivo, 'Informe o nome do feriado.');

  // Remover: o aviso some do painel.
  const sem = removerFeriado(d, '2026-11-02');
  assert.equal(sem.ok, true);
  assert.ok(!pendencias(sem.dados, 'r3').some((p) => p.texto.startsWith('Finados')));
  assert.equal(removerFeriado(d, '2026-01-01').motivo, 'Esse feriado não está na lista.');

  // Dados salvos antes, sem a lista: valem os feriados do calendário, e adicionar parte deles.
  const { feriados, ...antigos } = d;
  assert.ok(pendencias(antigos, 'r3').some((p) => p.texto.startsWith('Finados')));
  assert.equal(adicionarFeriado(antigos, { data: '2026-10-28', nome: 'Feriado de teste' }).dados.feriados.length, FERIADOS.length + 1);

  // Formato dos dados salvos: a lista é opcional, mas, se existir, precisa ser uma lista.
  assert.deepEqual(problemasNosDados(d), []);
  assert.deepEqual(problemasNosDados(antigos), []);
  assert.ok(problemasNosDados({ ...d, feriados: 'x' }).some((p) => p.includes('feriados')));
});

// Local por turno (item 8): o preceptor tem uma unidade principal e, em alguns turnos, pode atender em outro lugar.

// Um preceptor do exemplo com a ficha completa, e duas unidades diferentes da principal dele.
function preceptorParaLocais() {
  const d = criarDadosExemplo();
  const p = structuredClone(d.preceptores.find((x) => !Object.keys(validarPreceptor(d, x)).length));
  const [outra, terceira] = d.unidades.filter((u) => u.id !== p.unidadeId);
  return { d, p, outra, terceira, slot: p.horario[0] };
}

test('o preceptor pode atender em outro local em alguns turnos', () => {
  const { d, p, outra, slot } = preceptorParaLocais();
  const principal = { unidade: porId(d.unidades, p.unidadeId), setor: p.setor };
  assert.deepEqual(localDoTurno(d, p, slot), principal); // sem exceção: a unidade principal

  const comLocal = { ...p, locais: { [slot]: { unidadeId: outra.id, setor: outra.setores[0] } } };
  assert.deepEqual(localDoTurno(d, comLocal, slot), { unidade: outra, setor: outra.setores[0] });
  assert.deepEqual(localDoTurno(d, comLocal, p.horario[1]), principal); // os outros turnos continuam na principal

  // O setor é conferido com a unidade do turno.
  const setorDeOutra = { ...p, locais: { [slot]: { unidadeId: outra.id, setor: 'Setor que não existe' } } };
  assert.equal(validarPreceptor(d, setorDeOutra)[`local-${slot}`], 'Este setor não é da unidade escolhida.');
  assert.equal(validarPreceptor(d, { ...p, locais: { [slot]: { unidadeId: '', setor: '' } } })[`local-${slot}`], 'Escolha a unidade deste turno.');
  assert.equal(validarPreceptor(d, { ...p, locais: { [slot]: { unidadeId: outra.id, setor: '' } } })[`local-${slot}`], 'Escolha o setor deste turno.');

  // Salvar grava a exceção.
  const salvo = salvarPreceptor(d, comLocal);
  assert.equal(salvo.ok, true);
  assert.deepEqual(porId(salvo.dados.preceptores, p.id).locais, { [slot]: { unidadeId: outra.id, setor: outra.setores[0] } });
});

test('o local de um turno some quando o turno sai do horário ou fica igual ao principal', () => {
  const { d, p, outra, terceira, slot } = preceptorParaLocais();
  const comLocal = { ...p, locais: { [slot]: { unidadeId: outra.id, setor: outra.setores[0] } } };

  // Desmarcar o turno no horário apaga o local dele (inclusive se estiver com erro).
  const semTurno = { ...comLocal, horario: p.horario.filter((s) => s !== slot), locais: { [slot]: { unidadeId: '', setor: '' } } };
  assert.equal(validarPreceptor(d, semTurno)[`local-${slot}`], undefined);
  assert.equal(porId(salvarPreceptor(d, semTurno).dados.preceptores, p.id).locais, undefined);

  // Igual à unidade e ao setor principais: não é exceção, não grava.
  const igual = { ...p, locais: { [slot]: { unidadeId: p.unidadeId, setor: p.setor } } };
  assert.equal(porId(salvarPreceptor(d, igual).dados.preceptores, p.id).locais, undefined);

  // Trocar a unidade principal não mexe nos turnos com local próprio.
  const trocada = salvarPreceptor(d, { ...comLocal, unidadeId: terceira.id, setor: terceira.setores[0] });
  assert.deepEqual(porId(trocada.dados.preceptores, p.id).locais[slot], { unidadeId: outra.id, setor: outra.setores[0] });
});

test('a relação mostra os outros locais só de quem tem, sem mudar as relações já emitidas', () => {
  const d = criarExemploInicial();
  const p = d.preceptores[0];
  // Sem exceções, o campo nem aparece: a assinatura das relações emitidas continua a mesma.
  assert.ok(!('outrosLocais' in JSON.parse(JSON.stringify(relacaoPreceptor(d, p.id)))));

  const outra = d.unidades.find((u) => u.id !== p.unidadeId);
  const [s1, s2] = p.horario;
  const locais = { [s1]: { unidadeId: outra.id, setor: outra.setores[0] }, [s2]: { unidadeId: outra.id, setor: outra.setores[0] } };
  const comLocais = { ...d, preceptores: d.preceptores.map((x) => (x.id === p.id ? { ...x, locais } : x)) };
  assert.equal(relacaoPreceptor(comLocais, p.id).outrosLocais, `${outra.nome} · ${outra.setores[0]} (${rotuloSlot(s1)}, ${rotuloSlot(s2)})`);
});

// Atividades fixas (item 9): turnos reservados para os grupos de um ou mais módulos, sem preceptor
// (como a prática simulada). Os testes partem de dados sem atividades, para não depender do exemplo.

const semAtividades = () => ({ ...criarDadosExemplo(), atividades: [] });
const praticaSimulada = (slot, modulos, extra = {}) =>
  ({ nome: 'Prática simulada', local: 'UNICEUMA', slot, horario: '13:00–17:00', modulos, contaNaCarga: true, ...extra });

test('atividades fixas: adicionar, remover e recusas', () => {
  const d = semAtividades();
  const antes = JSON.stringify(d);
  const com = adicionarAtividade(d, praticaSimulada('qua-t', ['cm'], { nome: '  Prática simulada ' }));
  assert.equal(com.ok, true);
  assert.equal(JSON.stringify(d), antes); // não alterou os dados recebidos
  assert.deepEqual(com.dados.atividades, [{
    id: 'at1', nome: 'Prática simulada', local: 'UNICEUMA', slot: 'qua-t', horario: '13:00–17:00', modulos: ['cm'], contaNaCarga: true,
  }]);
  assert.equal(atividadesNoTurno(com.dados, 'cm', 'qua-t').length, 1);
  assert.equal(atividadesNoTurno(com.dados, 'go', 'qua-t').length, 0);

  // Recusas.
  assert.equal(adicionarAtividade(d, praticaSimulada('qua-t', ['cm'], { nome: ' ' })).motivo, 'Informe o nome da atividade.');
  assert.equal(adicionarAtividade(d, praticaSimulada('dom-m', ['cm'])).motivo, 'Escolha o dia e o turno da atividade.');
  assert.equal(adicionarAtividade(d, praticaSimulada('qua-t', [])).motivo, 'Escolha pelo menos um módulo.');
  assert.equal(adicionarAtividade(com.dados, praticaSimulada('qua-t', ['go', 'cm'], { nome: 'Outra' })).motivo,
    'Já existe uma atividade fixa em Qua tarde para Clínica Médica: Prática simulada.');
  assert.equal(adicionarAtividade(com.dados, praticaSimulada('qua-t', ['go'])).ok, true); // outro módulo no mesmo turno pode

  // Remover.
  assert.deepEqual(removerAtividade(com.dados, 'at1').dados.atividades, []);
  assert.equal(removerAtividade(com.dados, 'at9').motivo, 'Essa atividade não está na lista.');

  // Dados salvos antes, sem a lista: nenhuma atividade, e o formato continua aceito.
  const { atividades, ...antigos } = d;
  assert.deepEqual(atividadesDe(antigos), []);
  assert.deepEqual(problemasNosDados(antigos), []);
  assert.ok(problemasNosDados({ ...d, atividades: 'x' }).some((p) => p.includes('atividades')));
});

test('a atividade fixa bloqueia o turno para os grupos do módulo e conta na carga', () => {
  const quando = '2026-11-10T10:00:00';
  let d = semAtividades();
  // O A3 (Turma A, Clínica Médica no rodízio 3): tira o grupo de um turno dele e põe a atividade nesse turno.
  const turnoDoA3 = alocacoesDoGrupo(d, 'r3', 'A3')[0];
  const turno = { rodizioId: 'r3', preceptorId: turnoDoA3.preceptorId, slot: turnoDoA3.slot };
  d = definirGrupo(d, turno, '', quando).dados;
  const semAtividade = cargaGrupo(d, 'r3', 'A3');
  d = adicionarAtividade(d, praticaSimulada(turno.slot, ['cm'])).dados;

  const comAtividade = cargaGrupo(d, 'r3', 'A3');
  assert.equal(comAtividade.turnos, semAtividade.turnos + 1);
  assert.equal(comAtividade.turnosAtividade, 1);
  assert.equal(comAtividade.total, semAtividade.total + 4 * 6); // um turno de 4 h nas 6 semanas

  // Com "não conta na carga", a atividade bloqueia o turno, mas não soma horas.
  const naoConta = { ...d, atividades: d.atividades.map((a) => ({ ...a, contaNaCarga: false })) };
  assert.equal(cargaGrupo(naoConta, 'r3', 'A3').total, semAtividade.total);

  // Pôr o grupo de volta com o preceptor nesse turno é recusado, com o motivo.
  const devolta = definirGrupo(d, turno, 'A3', quando);
  assert.equal(devolta.ok, false);
  assert.equal(devolta.motivo, 'Neste horário o grupo tem Prática simulada (UNICEUMA).');

  // Grupos de outros módulos não são afetados.
  const deGo = doModulo(d, 'go').find((p) => p.horario.includes(turno.slot));
  assert.ok(!avaliarGrupo(d, 'r3', deGo.id, turno.slot, 'B1').some((a) => a.texto.includes('Prática simulada')));
});

test('turno de preceptor no horário de uma atividade fixa vira erro no painel, sem contar horas duas vezes', () => {
  const base = semAtividades();
  const turnoDoA3 = alocacoesDoGrupo(base, 'r3', 'A3')[0];
  // Sem horário próprio (vale o do turno): o turno do A3 é de manhã, e o 13:00–17:00 de praticaSimulada daria outro aviso.
  const resultado = adicionarAtividade(base, praticaSimulada(turnoDoA3.slot, ['cm'], { horario: '' }));
  // A atividade entra, mas já avisa na hora que há grupos com preceptor nesse turno.
  const jaOcupados = base.alocacoes.filter((a) => a.slot === turnoDoA3.slot && porId(base.preceptores, a.preceptorId).moduloId === 'cm').length;
  assert.equal(resultado.alerta,
    `Nesse horário já há ${jaOcupados} turno(s) com grupo e preceptor, somando os rodízios do semestre. O painel mostra quais, rodízio por rodízio.`);
  // No exemplo, ninguém atende sexta à tarde: uma atividade nesse turno não tem nada a avisar.
  assert.equal(adicionarAtividade(semAtividades(), praticaSimulada('sex-t', ['cm'])).alerta, undefined);
  const d = resultado.dados;
  const preceptor = porId(d.preceptores, turnoDoA3.preceptorId);
  assert.deepEqual(pendencias(d, 'r3').find((p) => p.texto.startsWith('O grupo A3 está com')), {
    nivel: 'erro',
    texto: `O grupo A3 está com ${preceptor.nome} no horário de Prática simulada (${rotuloSlot(turnoDoA3.slot)}).`,
    alvo: { aba: 'escalas', rodizioId: 'r3', moduloId: 'cm', preceptorId: preceptor.id, slot: turnoDoA3.slot },
    assunto: 'escalas',
  });
  // O turno que tem preceptor e atividade ao mesmo tempo conta uma vez só.
  assert.equal(cargaGrupo(d, 'r3', 'A3').turnos, cargaGrupo(base, 'r3', 'A3').turnos);
});

// Escala do grupo (item 10): o documento de cada grupo no rodízio, no formato da coordenação.

test('a escala do grupo junta o cabeçalho, os turnos da semana e a carga', () => {
  const d = criarExemploInicial();
  const escala = escalaDoGrupo(d, 'r3', 'A1');
  assert.equal(escala.grupo, 'A1');
  assert.equal(escala.turma, 'Turma A');
  assert.equal(escala.modulo, 'Clínica Médica');
  assert.deepEqual(escala.rodizio, { ordem: 3, inicio: '2026-10-30', fim: '2026-12-11', semanas: 6 });
  assert.equal(escala.semestre, '2026.2');
  assert.equal(escala.periodo, '9º período');
  assert.deepEqual(escala.carga, cargaGrupo(d, 'r3', 'A1'));

  // Os 10 turnos da semana, cada um com o que o grupo faz nele: 9 com preceptor e a prática simulada.
  assert.deepEqual(Object.keys(escala.turnos), SLOTS);
  assert.equal(SLOTS.filter((slot) => escala.turnos[slot][0]?.tipo === 'preceptor').length, 9);
  alocacoesDoGrupo(d, 'r3', 'A1').forEach((a) => {
    const preceptor = porId(d.preceptores, a.preceptorId);
    const { unidade, setor } = localDoTurno(d, preceptor, a.slot);
    assert.deepEqual(escala.turnos[a.slot], [{
      tipo: 'preceptor', tratamento: preceptor.tratamento, preceptor: preceptor.nome, unidade: unidade.nome, setor,
      horario: a.slot.endsWith('-m') ? '07:00–11:00' : '13:00–17:00',
    }]);
  });
  assert.deepEqual(escala.turnos['sex-t'], [{ tipo: 'atividade', nome: 'Prática simulada', local: 'UNICEUMA', horario: '13:00–17:00' }]);
});

test('a escala do grupo mostra o local de cada turno e os turnos em conflito', () => {
  const d = criarExemploInicial();
  // O A2 está com dois preceptores na quarta de manhã (o choque de propósito do exemplo); o A3 ficou sem esse turno.
  assert.equal(escalaDoGrupo(d, 'r3', 'A2').turnos['qua-m'].length, 2);
  assert.deepEqual(escalaDoGrupo(d, 'r3', 'A3').turnos['qua-m'], []);

  // O preceptor do A1 na segunda de manhã atende em outro local nesse turno: a escala mostra esse local.
  const turno = alocacoesDoGrupo(d, 'r3', 'A1').find((a) => a.slot === 'seg-m');
  const preceptor = porId(d.preceptores, turno.preceptorId);
  const outra = d.unidades.find((u) => u.id !== preceptor.unidadeId);
  const locais = { 'seg-m': { unidadeId: outra.id, setor: outra.setores[0] } };
  const comLocal = { ...d, preceptores: d.preceptores.map((p) => (p.id === preceptor.id ? { ...p, locais } : p)) };
  const [segManha] = escalaDoGrupo(comLocal, 'r3', 'A1').turnos['seg-m'];
  assert.equal(segManha.unidade, outra.nome);
  assert.equal(segManha.setor, outra.setores[0]);

  // Atividade fixa num turno em que o grupo tem preceptor: aparecem as duas coisas (a atividade primeiro).
  const comAtividade = adicionarAtividade(d, praticaSimulada('seg-m', ['cm'], { nome: 'Plantão' })).dados;
  assert.deepEqual(escalaDoGrupo(comAtividade, 'r3', 'A1').turnos['seg-m'].map((t) => t.tipo), ['atividade', 'preceptor']);
});

test('o calendário da escala marca os fins de semana e os feriados do rodízio', () => {
  const d = criarExemploInicial();
  const { dias } = escalaDoGrupo(d, 'r3', 'A1');
  const dia = (data) => dias.find((x) => x.data === data);
  assert.equal(dias.length, 43); // de 30/10 a 11/12, todos os dias
  assert.deepEqual(dias[0], { data: '2026-10-30', diaSemana: 5, feriado: null, folga: false }); // sexta
  assert.deepEqual(dia('2026-10-31'), { data: '2026-10-31', diaSemana: 6, feriado: null, folga: true }); // sábado
  assert.deepEqual(dia('2026-11-02'), { data: '2026-11-02', diaSemana: 1, feriado: 'Finados', folga: true });
  assert.equal(dia('2026-11-15').feriado, 'Proclamação da República'); // cai num domingo
  assert.equal(dias.at(-1).data, '2026-12-11');
  assert.equal(dias.filter((x) => x.folga).length, 15); // 12 dias de fim de semana e 3 feriados em dia de semana

  // Os feriados são os dos dados: sem nenhum, só os fins de semana ficam de folga.
  assert.equal(escalaDoGrupo({ ...d, feriados: [] }, 'r3', 'A1').dias.filter((x) => x.folga).length, 12);
});

test('os alunos da escala são os do grupo naquele rodízio, só com nome e R.A.', () => {
  const d = criarExemploInicial(); // rodízio em andamento: o 3
  const aluno = d.alunos.find((a) => a.grupoId === 'A1');
  const movido = moverAluno(d, aluno.id, 'A8').dados;
  const nomes = (rodizioId, grupoId) => escalaDoGrupo(movido, rodizioId, grupoId).alunos.map((a) => a.nome);
  assert.ok(nomes('r1', 'A1').includes(aluno.nome)); // no rodízio que já terminou, continua no A1
  assert.ok(!nomes('r3', 'A1').includes(aluno.nome));
  assert.ok(nomes('r3', 'A8').includes(aluno.nome));

  // Em ordem de nome: um aluno cadastrado por último, com nome que vem antes, aparece em primeiro.
  const comNovo = adicionarAluno(d, { nome: 'Abel Fictício Teste', matricula: '20269998', cpf: '' }, 'A').dados;
  const noA8 = moverAluno(comNovo, comNovo.alunos.at(-1).id, 'A8').dados;
  assert.equal(escalaDoGrupo(noA8, 'r3', 'A8').alunos[0].nome, 'Abel Fictício Teste');

  // Só nome e R.A.: o CPF não entra no documento.
  const esperado = alunosDoGrupo(d, 'A1').sort(porNome).map((a) => ({ nome: a.nome, matricula: a.matricula }));
  assert.deepEqual(escalaDoGrupo(d, 'r3', 'A1').alunos, esperado);
});

test('a escala do grupo não quebra quando a turma está sem módulo no rodízio', () => {
  const d = criarExemploInicial();
  const semModulo = { ...d, rotacao: d.rotacao.filter((r) => !(r.rodizioId === 'r3' && r.turmaId === 'A')) };
  const escala = escalaDoGrupo(semModulo, 'r3', 'A1');
  assert.equal(escala.modulo, null);
  assert.deepEqual(escala.turnos['sex-t'], []); // sem módulo, sem atividade fixa
  assert.equal(escala.turnos['seg-m'][0].horario, '07:00–11:00'); // o horário vem do módulo do preceptor
});

// Horário de cada turno (item 11): a manhã começa antes do meio-dia; a tarde, ao meio-dia ou depois.

test('confere se o horário combina com o turno, em vários jeitos de escrever', () => {
  // Combina.
  assert.equal(horarioCombinaComTurno('07:00–11:00', 'm'), true);
  assert.equal(horarioCombinaComTurno('13:00–17:00', 't'), true);
  assert.equal(horarioCombinaComTurno('13-17h', 't'), true);
  assert.equal(horarioCombinaComTurno('8–12h', 'm'), true);
  assert.equal(horarioCombinaComTurno('11:30–15:30', 'm'), true); // começa antes do meio-dia
  assert.equal(horarioCombinaComTurno('12:00–16:00', 't'), true); // ao meio-dia já é tarde
  assert.equal(horarioCombinaComTurno('7h30 às 11h30', 'm'), true);
  assert.equal(horarioCombinaComTurno('das 13h às 17h', 't'), true);
  // Não combina.
  assert.equal(horarioCombinaComTurno('08:00–12:00', 't'), false);
  assert.equal(horarioCombinaComTurno('13:00–17:00', 'm'), false);
  assert.equal(horarioCombinaComTurno('12:00–16:00', 'm'), false);
  assert.equal(horarioCombinaComTurno('7-11H', 't'), false);
  // Sem hora para conferir: nem sim, nem não.
  assert.equal(horarioCombinaComTurno('', 't'), null);
  assert.equal(horarioCombinaComTurno('a combinar', 'm'), null);
  assert.equal(horarioCombinaComTurno('25:00–26:00', 'm'), null);

  assert.equal(slotPorExtenso('sex-t'), 'sexta à tarde');
  assert.equal(slotPorExtenso('seg-m'), 'segunda de manhã');
});

test('atividade fixa com horário de outro turno entra, mas avisa na hora e no painel', () => {
  const d = semAtividades();
  const texto = 'A atividade Prática simulada está na sexta à tarde, mas 08:00–12:00 é horário de manhã.';
  const errada = adicionarAtividade(d, praticaSimulada('sex-t', ['cm'], { horario: '08:00–12:00' }));
  assert.equal(errada.ok, true);
  assert.equal(errada.alerta, texto);
  assert.deepEqual(pendencias(errada.dados, 'r3').find((p) => p.texto.startsWith('A atividade')), {
    nivel: 'aviso', texto, alvo: { aba: 'cadastros', sub: 'periodo' }, assunto: 'periodo',
  });

  // Horário certo, ou sem horário (vale o do turno no módulo): sem aviso.
  assert.equal(adicionarAtividade(d, praticaSimulada('sex-t', ['cm'], { horario: '13-17h' })).alerta, undefined);
  assert.equal(adicionarAtividade(d, praticaSimulada('sex-t', ['cm'], { horario: '' })).alerta, undefined);

  // Num turno que já tem grupos com preceptor, os dois avisos aparecem juntos.
  const ocupada = adicionarAtividade(d, praticaSimulada('qua-t', ['cm'], { horario: '08:00–12:00' }));
  assert.ok(ocupada.alerta.startsWith('Nesse horário já há'));
  assert.ok(ocupada.alerta.endsWith('A atividade Prática simulada está na quarta à tarde, mas 08:00–12:00 é horário de manhã.'));
});

test('o painel avisa quando o horário da manhã ou da tarde de um módulo está trocado', () => {
  const d = criarExemploInicial();
  const doHorario = (dados) => pendencias(dados, 'r3').filter((p) => p.texto.includes('é horário de'));
  assert.deepEqual(doHorario(d), []); // o exemplo está certo

  const trocado = { ...d, modulos: d.modulos.map((m) => (m.id === 'cm' ? { ...m, horarios: { m: '13:00–17:00', t: '07:00–11:00' } } : m)) };
  assert.deepEqual(doHorario(trocado), [
    { nivel: 'aviso', texto: 'Em Clínica Médica, o horário da manhã é 13:00–17:00, que é horário de tarde.', alvo: { aba: 'cadastros', sub: 'periodo' }, assunto: 'periodo' },
    { nivel: 'aviso', texto: 'Em Clínica Médica, o horário da tarde é 07:00–11:00, que é horário de manhã.', alvo: { aba: 'cadastros', sub: 'periodo' }, assunto: 'periodo' },
  ]);
});

// Vários períodos ao mesmo tempo (item 12): cada módulo e cada turma é de um período (9º ao 12º).
// Rodízios, feriados e unidades valem para todos.

test('a rotação passa cada turma pelos módulos do período dela', () => {
  const d = criarDadosExemplo();
  assert.deepEqual(validarRotacao(d), []); // a Turma A (9º) não "falta" em Saúde Coletiva (10º)

  // A Turma A colocada num módulo do 10º período: erro, e a Turma D fica sem esse módulo.
  const errada = { ...d, rotacao: d.rotacao.map((r) => (r.rodizioId === 'r1' && r.moduloId === 'sc' ? { ...r, turmaId: 'A' } : r)) };
  const erros = validarRotacao(errada);
  assert.ok(erros.includes('A Turma A está em Saúde Coletiva no rodízio 1, mas esse módulo é do 10º período.'));
  assert.ok(erros.includes('A Turma D não passa por Saúde Coletiva no semestre.'));
});

test('a vista de um período tem só o que é dele, e as regras do painel funcionam nela', () => {
  const d = criarExemploInicial();
  const v = dadosDoPeriodo(d, 'p10');
  const modulos = ['sc', 'ab2', 'cm2'];
  const turmas = ['D', 'E', 'F'];
  assert.deepEqual(v.modulos.map((m) => m.id), modulos);
  assert.deepEqual(v.turmas.map((t) => t.id), turmas);
  assert.ok(v.grupos.length && v.grupos.every((g) => turmas.includes(g.turmaId)));
  assert.ok(v.alunos.length && v.alunos.every((a) => turmas.includes(a.turmaId)));
  assert.ok(v.preceptores.length && v.preceptores.every((p) => modulos.includes(p.moduloId)));
  const doPeriodo = new Set(v.preceptores.map((p) => p.id));
  assert.ok(v.alocacoes.length && v.alocacoes.every((a) => doPeriodo.has(a.preceptorId)));
  assert.ok(v.relacoes.length && v.relacoes.every((r) => doPeriodo.has(r.preceptorId)));
  assert.ok(v.rotacao.every((r) => modulos.includes(r.moduloId)));
  assert.deepEqual(v.atividades.map((a) => a.modulos), [modulos]); // a prática simulada, só com os módulos do 10º
  // Uma atividade só de módulos do 9º nem aparece na vista do 10º.
  const soDo9 = adicionarAtividade(d, praticaSimulada('qua-t', ['cm'], { nome: 'Só do 9º' })).dados;
  assert.deepEqual(dadosDoPeriodo(soDo9, 'p10').atividades.map((a) => a.nome), ['Prática simulada']);
  // Fora do 9º (onde o exemplo tem problemas de propósito), todo preceptor tem grupo.
  assert.deepEqual(preceptoresOciosos(v, 'r3'), []);
  // Valem para todos os períodos.
  assert.equal(v.rodizios, d.rodizios);
  assert.equal(v.feriados, d.feriados);
  assert.equal(v.unidades, d.unidades);

  // Os erros de propósito do exemplo são do 9º; o 10º não tem nenhum. Nos dados inteiros, são os mesmos 2.
  const erros = (dados) => pendencias(dados, 'r3').filter((p) => p.nivel === 'erro').length;
  assert.equal(erros(v), 0);
  assert.equal(erros(dadosDoPeriodo(d, 'p9')), 2);
  assert.equal(erros(d), 2);

  // As escalas são numeradas dentro do período: 7, 8 e 9 no rodízio 3, em cada período.
  assert.deepEqual(resumoEscalas(v, 'r3').map((e) => e.numero), [7, 8, 9]);
  assert.equal(numeroEscala(d, 'r3', 'cm2'), 9);
  assert.equal(numeroEscala(d, 'r1', 'ped'), 1);
});

test('o exemplo não repete CPF, R.A., CRM nem código de grupo entre os períodos', () => {
  const d = criarDadosExemplo();
  const repetidos = (lista) => lista.filter((x, i) => x && lista.indexOf(x) !== i);
  assert.deepEqual(repetidos([...d.alunos.map((a) => a.cpf), ...d.preceptores.map((p) => p.cpf)]), []);
  assert.deepEqual(repetidos(d.alunos.map((a) => a.matricula)), []);
  assert.deepEqual(repetidos(d.preceptores.map((p) => p.crm)), []);
  assert.deepEqual(repetidos(d.grupos.map((g) => g.id)), []);
  assert.deepEqual(repetidos(d.preceptores.map((p) => p.nome)), []);
});

test('dados salvos antes de existirem períodos viram um período só', () => {
  const v = dadosDoPeriodo(criarExemploInicial(), 'p9');
  const { periodos, ...semPeriodos } = v;
  const antigos = {
    ...semPeriodos,
    modulos: v.modulos.map(({ periodoId, ...modulo }) => modulo),
    turmas: v.turmas.map(({ periodoId, ...turma }) => turma),
  };
  const [unico, ...outros] = periodosDe(antigos);
  assert.equal(outros.length, 0);
  assert.equal(dadosDoPeriodo(antigos, unico.id), antigos); // a vista é os próprios dados
  assert.equal(periodosDe({ ...antigos, periodos: [] }).length, 1); // lista vazia: como se não houvesse
  assert.deepEqual(problemasNosDados(antigos), []);
  assert.deepEqual(validarRotacao(antigos), []);
  assert.equal(numeroEscala(antigos, 'r3', 'cm'), 9);
  assert.equal(escalaDoGrupo(antigos, 'r3', 'A1').periodo, null); // sem períodos, o documento não fala em período
});

test('confere o formato dos períodos nos dados salvos', () => {
  const d = criarDadosExemplo();
  assert.ok(problemasNosDados({ ...d, periodos: 'x' }).some((p) => p.includes('"periodos"')));
  const moduloSemPeriodo = { ...d, modulos: d.modulos.map((m, i) => (i === 0 ? { ...m, periodoId: 'p99' } : m)) };
  assert.ok(problemasNosDados(moduloSemPeriodo).includes('O módulo "Saúde da Mulher (GO)" está num período que não existe.'));
  const turmaSemPeriodo = { ...d, turmas: d.turmas.map((t, i) => (i === 0 ? { ...t, periodoId: undefined } : t)) };
  assert.ok(problemasNosDados(turmaSemPeriodo).includes('A turma "Turma A" está num período que não existe.'));
  // Um período sem módulos ou sem turmas não teria o que mostrar nas telas.
  const periodoVazio = { ...d, periodos: [...d.periodos, { id: 'p13', nome: '13º período' }] };
  assert.ok(problemasNosDados(periodoVazio).includes('O 13º período precisa de pelo menos um módulo e uma turma.'));
});

// Carga pelo calendário (item 15): uma opção, desligada de início. Ligada, cada turno conta os dias de verdade
// daquele dia da semana no rodízio, sem os feriados. Rodízio 3: de sexta 30/10 a sexta 11/12.

test('lista os dias de um dia da semana entre duas datas', () => {
  assert.deepEqual(diasDaSemanaEntre('2026-10-30', '2026-12-11', 'seg'),
    ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']);
  assert.equal(diasDaSemanaEntre('2026-10-30', '2026-12-11', 'sex').length, 7); // começa e termina numa sexta
  assert.deepEqual(diasDaSemanaEntre('2026-12-11', '2026-10-30', 'seg'), []); // fim antes do início
});

test('com a opção ligada, a carga do grupo é contada pelo calendário, sem os feriados', () => {
  const d = criarDadosExemplo();
  assert.equal(cargaGrupo(d, 'r3', 'A1').total, 240); // desligada: 10 turnos × 4 h × 6 semanas
  assert.equal(cargaGrupo(d, 'r3', 'A1').peloCalendario, false);

  const ligada = definirCargaPeloCalendario(d, true);
  assert.equal(ligada.ok, true);
  assert.equal(d.cargaPeloCalendario, undefined); // não alterou os dados recebidos
  // O A1 tem manhã e tarde em todos os dias. Segundas: 6 − Finados = 5; terças: 6 − 08/12 = 5; quartas: 6;
  // quintas: 6; sextas: 7 − Consciência Negra = 6. (5 + 5 + 6 + 6 + 6) × 2 turnos × 4 h = 224 h.
  const carga = cargaGrupo(ligada.dados, 'r3', 'A1');
  assert.equal(carga.total, 224);
  assert.equal(carga.peloCalendario, true);
  assert.equal(carga.falta, 0); // a meta de Clínica Médica é 200 h práticas
  // Sem feriados nos dados, só o calendário: (6 + 6 + 6 + 6 + 7) × 2 × 4 = 248 h.
  assert.equal(cargaGrupo({ ...ligada.dados, feriados: [] }, 'r3', 'A1').total, 248);

  // O C9 (5 turnos com preceptor e a prática simulada) fica mais abaixo da meta, e o painel mostra.
  // Terça, quarta e quinta de manhã; segunda e quarta à tarde; sexta à tarde: 5 + 6 + 6 + 5 + 6 + 6 = 34 turnos × 4 h.
  assert.ok(pendencias(ligada.dados, 'r3').some((p) => p.texto === 'O grupo C9 fecha 136 h de 200 h práticas em Atenção Básica 1 (faltam 64 h).'));
  // O aviso de feriado passa a dizer que os turnos já estão fora da carga.
  assert.ok(pendencias(ligada.dados, 'r3').some((p) => p.texto === `Finados (seg 02/11) cai em dia de estágio de ${new Set(ligada.dados.alocacoes.filter((a) => a.rodizioId === 'r3' && a.slot.startsWith('seg-')).map((a) => a.grupoId)).size} grupos (${ligada.dados.alocacoes.filter((a) => a.rodizioId === 'r3' && a.slot.startsWith('seg-')).length} turnos). Esses turnos já estão fora da carga horária.`));

  // Desligar volta à conta por semanas.
  assert.equal(cargaGrupo(definirCargaPeloCalendario(ligada.dados, false).dados, 'r3', 'A1').total, 240);
});

test('a relação de alunos também conta pelo calendário, e as já emitidas aparecem como mudadas', () => {
  const d = criarExemploInicial();
  // O preceptor do A1 na segunda de manhã do rodízio 3 só tem esse turno com o A1.
  const turno = alocacoesDoGrupo(d, 'r3', 'A1').find((a) => a.slot === 'seg-m');
  const p = porId(d.preceptores, turno.preceptorId);
  assert.deepEqual(d.alocacoes.filter((a) => a.rodizioId === 'r3' && a.preceptorId === p.id && a.grupoId === 'A1').map((a) => a.slot), ['seg-m']);
  const horasDoA1 = (dados) => relacaoPreceptor(dados, p.id).grupos.find((g) => g.rodizio === 3 && g.grupo === 'A1').horas;
  assert.equal(horasDoA1(d), 24); // 1 turno × 4 h × 6 semanas
  assert.equal(statusRelacao(d, p.id), 'em_dia');

  const ligada = definirCargaPeloCalendario(d, true);
  assert.equal(horasDoA1(ligada.dados), 20); // 6 segundas − Finados = 5 × 4 h
  assert.equal(statusRelacao(ligada.dados, p.id), 'desatualizada');
  const AVISO = 'As horas mudaram: as relações de alunos emitidas com a outra conta aparecem como "Mudou" até serem emitidas de novo.';
  assert.equal(ligada.alerta, AVISO);
  // Desligada de novo, a relação volta a bater com a emitida (e o aviso é o mesmo: vale para as emitidas com a opção ligada).
  const desligada = definirCargaPeloCalendario(ligada.dados, false);
  assert.equal(statusRelacao(desligada.dados, p.id), 'em_dia');
  assert.equal(desligada.alerta, AVISO);
  // Sem mudança (já estava desligada) ou sem relações emitidas, não há o que avisar.
  assert.equal(definirCargaPeloCalendario(d, false).alerta, undefined);
  assert.equal(definirCargaPeloCalendario(criarDadosExemplo(), true).alerta, undefined);
  // Formato: a opção é opcional, mas, se existir, é sim ou não.
  assert.deepEqual(problemasNosDados(ligada.dados), []);
  assert.ok(problemasNosDados({ ...d, cargaPeloCalendario: 'sim' }).some((x) => x.includes('"cargaPeloCalendario"')));
});

// Documentos da escala: folhas dos grupos no formato da coordenação (capa + "ESCALA 01" por grupo).

test('o horário do ofício sai no padrão da coordenação', () => {
  assert.equal(horarioCurto('07:00–11:00'), '07-11H');
  assert.equal(horarioCurto('13:00–17:00'), '13-17H');
  assert.equal(horarioCurto('8-12h'), '08-12H');
  assert.equal(horarioCurto('7h30 às 11h30'), '07H30-11H30');
  assert.equal(horarioCurto('a combinar'), 'A COMBINAR'); // sem hora: o texto, em maiúsculas
});

test('o ofício de um módulo tem a capa e uma escala por grupo, no padrão da coordenação', () => {
  const d = criarExemploInicial();
  // Urgência e Emergência (12º período) no rodízio 3: é a Turma K.
  const resultado = oficio(d, { rodizioId: 'r3', moduloIds: ['ue'] });
  assert.equal(resultado.arquivo, '12º PERÍODO - URGÊNCIA E EMERGÊNCIA - RODÍZIO III');
  const [documento] = resultado.modulos;
  assert.deepEqual(documento.capa.linhas,
    ['12º PERÍODO 3º RODÍZIO', 'ESTÁGIO URGÊNCIA E EMERGÊNCIA', 'TURMA K', 'PERÍODO 30/10/2026 À 11/12/2026']);
  assert.deepEqual(documento.escalas.map((e) => e.numero), ['01', '02', '03', '04', '05', '06', '07', '08']);
  assert.deepEqual(documento.problemas, []);

  const [primeira] = documento.escalas;
  assert.equal(primeira.titulo, '12º - MÓDULO URGÊNCIA E EMERGÊNCIA - RODÍZIO III – 2026.2');
  assert.equal(primeira.grupo, 'GRUPO K1');
  // Cada turno: "DR./DRA. NOME", "SETOR (07-11H)", "UNIDADE", em maiúsculas. Sexta à tarde: a prática simulada.
  const [segManha] = escalaDoGrupo(d, 'r3', 'K1').turnos['seg-m'];
  const M = (texto) => texto.toLocaleUpperCase('pt-BR');
  assert.deepEqual(primeira.semana['seg-m'],
    { itens: [[M(`${segManha.tratamento} ${segManha.preceptor}`), `${M(segManha.setor)} (07-11H)`, M(segManha.unidade)]], conflito: false });
  assert.deepEqual(primeira.semana['sex-t'], { itens: [['PRÁTICA SIMULADA', 'UNICEUMA (13-17H)']], conflito: false });
  // A faixa do calendário: os meses do rodízio, com a inicial do dia e as folgas (sábado, domingo e feriado).
  assert.deepEqual(primeira.meses.map((m) => `${m.nome} ${m.dias.length}`), ['OUTUBRO 2', 'NOVEMBRO 30', 'DEZEMBRO 11']);
  assert.deepEqual(primeira.meses[0].dias, [
    { dia: 30, inicial: 'S', folga: false, feriado: null },
    { dia: 31, inicial: 'S', folga: true, feriado: null },
  ]);
  assert.deepEqual(primeira.meses[1].dias[1], { dia: 2, inicial: 'S', folga: true, feriado: 'Finados' });
  // Alunos em maiúsculas, com o R.A.
  const alunos = escalaDoGrupo(d, 'r3', 'K1').alunos;
  assert.deepEqual(primeira.alunos, alunos.map((a) => ({ nome: M(a.nome), matricula: a.matricula })));
});

test('exporta um grupo só ou o período inteiro, cada um com o nome de arquivo certo', () => {
  const d = criarExemploInicial();
  const umGrupo = oficio(d, { rodizioId: 'r3', moduloIds: ['ue'], grupoId: 'K2' });
  assert.equal(umGrupo.arquivo, '12º PERÍODO - URGÊNCIA E EMERGÊNCIA - RODÍZIO III - ESCALA 02');
  assert.equal(umGrupo.modulos[0].capa, null); // um grupo só: sem capa
  assert.deepEqual(umGrupo.modulos[0].escalas.map((e) => e.grupo), ['GRUPO K2']);

  const periodo = oficio(d, { rodizioId: 'r3', moduloIds: ['ue', 'cc', 'el'] });
  assert.equal(periodo.arquivo, '12º PERÍODO - RODÍZIO III');
  assert.deepEqual(periodo.modulos.map((m) => m.capa.linhas[1]), ['ESTÁGIO URGÊNCIA E EMERGÊNCIA', 'ESTÁGIO CLÍNICA CIRÚRGICA', 'ESTÁGIO ELETIVO']);

  // O nome do arquivo não leva caracteres que o Windows não aceita.
  const comBarra = { ...d, modulos: d.modulos.map((m) => (m.id === 'ue' ? { ...m, nome: 'Urgência/Emergência: "SUS"' } : m)) };
  assert.equal(oficio(comBarra, { rodizioId: 'r3', moduloIds: ['ue'] }).arquivo, '12º PERÍODO - URGÊNCIA-EMERGÊNCIA- -SUS- - RODÍZIO III');
});

test('o ofício aponta os conflitos, e sem períodos o título não fala em período', () => {
  const d = criarExemploInicial();
  // No 9º, o A2 está com dois preceptores na quarta de manhã (o choque de propósito do exemplo).
  const [cm] = oficio(d, { rodizioId: 'r3', moduloIds: ['cm'] }).modulos;
  assert.deepEqual(cm.problemas, ['Escala 02 (grupo A2): conflito na quarta de manhã.']);
  assert.equal(cm.escalas[1].semana['qua-m'].conflito, true);
  assert.equal(cm.escalas[1].semana['qua-m'].itens.length, 2);

  // Dados salvos antes de existirem períodos.
  const v = dadosDoPeriodo(d, 'p9');
  const { periodos, vistaDoPeriodo, ...semPeriodos } = v;
  const antigos = { ...semPeriodos, modulos: v.modulos.map(({ periodoId, ...m }) => m), turmas: v.turmas.map(({ periodoId, ...t }) => t) };
  const [semPeriodo] = oficio(antigos, { rodizioId: 'r3', moduloIds: ['cm'] }).modulos;
  assert.equal(semPeriodo.escalas[0].titulo, 'MÓDULO CLÍNICA MÉDICA - RODÍZIO III – 2026.2');
  assert.equal(semPeriodo.capa.linhas[0], '3º RODÍZIO');
  assert.equal(oficio(antigos, { rodizioId: 'r3', moduloIds: ['cm'] }).arquivo, 'CLÍNICA MÉDICA - RODÍZIO III');
});

// "DR." e "DRA." (fase 2 dos ofícios): o tratamento do preceptor, que os documentos da coordenação usam.

test('o preceptor pode ter Dr. ou Dra. antes do nome, e o ofício usa', () => {
  const d = criarExemploInicial();
  // No exemplo, todo preceptor tem tratamento.
  assert.ok(d.preceptores.every((p) => ['Dr.', 'Dra.'].includes(p.tratamento)));

  // Na ficha: Dr., Dra. ou nenhum (vazio). Outra coisa é recusada.
  const p = structuredClone(d.preceptores.find((x) => !Object.keys(validarPreceptor(d, x)).length));
  assert.equal(validarPreceptor(d, { ...p, tratamento: 'Prof.' }).tratamento, 'Escolha Dr., Dra. ou nenhum.');
  assert.equal(validarPreceptor(d, { ...p, tratamento: '' }).tratamento, undefined);
  assert.equal(validarPreceptor(d, { ...p, tratamento: undefined }).tratamento, undefined); // dados salvos antes
  const salvo = salvarPreceptor(d, { ...p, tratamento: 'Dra.' });
  assert.equal(porId(salvo.dados.preceptores, p.id).tratamento, 'Dra.');

  // No ofício: "DRA. NOME". Sem tratamento, só o nome.
  const turno = alocacoesDoGrupo(d, 'r3', 'A1').find((a) => a.slot === 'seg-m');
  const doTurno = porId(d.preceptores, turno.preceptorId);
  const linhaDoNome = (dados) => oficio(dados, { rodizioId: 'r3', moduloIds: ['cm'] }).modulos[0].escalas[0].semana['seg-m'].itens[0][0];
  const comTratamento = (tratamento) => ({ ...d, preceptores: d.preceptores.map((x) => (x.id === doTurno.id ? { ...x, tratamento } : x)) });
  const M = (texto) => texto.toLocaleUpperCase('pt-BR');
  assert.equal(linhaDoNome(comTratamento('Dra.')), `DRA. ${M(doTurno.nome)}`);
  assert.equal(linhaDoNome(comTratamento('Dr.')), `DR. ${M(doTurno.nome)}`);
  assert.equal(linhaDoNome(comTratamento('')), M(doTurno.nome));
  // A relação de alunos não muda (o tratamento não entra nela): as relações emitidas continuam em dia.
  assert.equal(statusRelacao(comTratamento('Dra.'), doTurno.id), statusRelacao(d, doTurno.id));
});

// Áreas do Eletivo (fase 3 dos ofícios, item 14): como no PDF da coordenação, cada grupo do Eletivo fica numa área
// ("MÓDULO ELETIVO - URGÊNCIA E EMERGÊNCIA", "MÓDULO ELETIVO - ATENÇÃO BÁSICA").

test('cada grupo do Eletivo fica numa das áreas do módulo', () => {
  const d = criarDadosExemplo();
  const eletivo = porId(d.modulos, 'el');
  assert.deepEqual(areasDoModulo(eletivo), ['Urgência e Emergência', 'Atenção Básica']);
  assert.deepEqual(areasDoModulo(porId(d.modulos, 'cm')), []); // os outros módulos não têm áreas
  assert.equal(areaDoGrupo(d, 'el', 'K1'), 'Urgência e Emergência');
  assert.equal(areaDoGrupo(d, 'el', 'K3'), 'Atenção Básica');

  const trocada = definirAreaDoGrupo(d, 'el', 'K1', 'Atenção Básica');
  assert.equal(trocada.ok, true);
  assert.equal(areaDoGrupo(trocada.dados, 'el', 'K1'), 'Atenção Básica');
  assert.equal(areaDoGrupo(d, 'el', 'K1'), 'Urgência e Emergência'); // não alterou os dados recebidos
  assert.equal(areaDoGrupo(definirAreaDoGrupo(d, 'el', 'K1', '').dados, 'el', 'K1'), null); // vazio: sem área

  // Recusas.
  assert.equal(definirAreaDoGrupo(d, 'el', 'K1', 'Cardiologia').motivo, 'Escolha uma das áreas do módulo Eletivo.');
  assert.equal(definirAreaDoGrupo(d, 'cm', 'A1', 'Atenção Básica').motivo, 'O módulo Clínica Médica não tem áreas.');
  assert.equal(definirAreaDoGrupo(d, 'el', 'Z9', 'Atenção Básica').motivo, 'Esse grupo não está no cadastro.');
});

test('a coordenação acrescenta e remove áreas de um módulo', () => {
  const d = criarDadosExemplo();
  const com = adicionarArea(d, 'el', '  Pediatria ');
  assert.equal(com.ok, true);
  assert.deepEqual(areasDoModulo(porId(com.dados.modulos, 'el')), ['Urgência e Emergência', 'Atenção Básica', 'Pediatria']);
  assert.deepEqual(areasDoModulo(porId(d.modulos, 'el')), ['Urgência e Emergência', 'Atenção Básica']); // não alterou
  assert.equal(adicionarArea(com.dados, 'el', 'pediatria').motivo, 'O módulo Eletivo já tem a área Pediatria.');
  assert.equal(adicionarArea(d, 'el', ' ').motivo, 'Informe o nome da área.');
  assert.deepEqual(areasDoModulo(porId(adicionarArea(d, 'cm', 'Cardiologia').dados.modulos, 'cm')), ['Cardiologia']);

  // Remover: só área que nenhum grupo usa.
  assert.deepEqual(areasDoModulo(porId(removerArea(com.dados, 'el', 'Pediatria').dados.modulos, 'el')), ['Urgência e Emergência', 'Atenção Básica']);
  assert.equal(removerArea(d, 'el', 'Atenção Básica').motivo, '6 grupos estão nessa área. Mude a área deles antes de remover.');
  assert.equal(removerArea(d, 'el', 'Cardiologia').motivo, 'Essa área não está no módulo.');

  // Formato: as áreas são opcionais, mas, se existirem, são listas.
  assert.deepEqual(problemasNosDados(com.dados), []);
  assert.ok(problemasNosDados({ ...d, areasDosGrupos: 'x' }).some((p) => p.includes('"areasDosGrupos"')));
  assert.ok(problemasNosDados({ ...d, modulos: d.modulos.map((m) => (m.id === 'el' ? { ...m, areas: 'x' } : m)) })
    .some((p) => p.includes('áreas do módulo "Eletivo"')));
});

test('o ofício do Eletivo mostra a área de cada grupo no título, e o painel avisa grupo sem área', () => {
  const d = criarExemploInicial();
  // Eletivo no rodízio 3: Turma J. Os grupos 3 e 4 estão em Atenção Básica; os outros, em Urgência e Emergência.
  const [eletivo] = oficio(d, { rodizioId: 'r3', moduloIds: ['el'] }).modulos;
  assert.equal(eletivo.escalas[0].titulo, '12º - MÓDULO ELETIVO - URGÊNCIA E EMERGÊNCIA - RODÍZIO III – 2026.2');
  assert.equal(eletivo.escalas[2].titulo, '12º - MÓDULO ELETIVO - ATENÇÃO BÁSICA - RODÍZIO III – 2026.2');
  assert.deepEqual(eletivo.problemas, []);
  // Os módulos sem áreas continuam com o título de sempre.
  assert.equal(oficio(d, { rodizioId: 'r3', moduloIds: ['ue'] }).modulos[0].escalas[0].titulo, '12º - MÓDULO URGÊNCIA E EMERGÊNCIA - RODÍZIO III – 2026.2');

  // Grupo sem área: o título fica sem área, e o ofício e o painel avisam.
  const semArea = definirAreaDoGrupo(d, 'el', 'J5', '').dados;
  const [eletivoSemArea] = oficio(semArea, { rodizioId: 'r3', moduloIds: ['el'] }).modulos;
  assert.equal(eletivoSemArea.escalas[4].titulo, '12º - MÓDULO ELETIVO - RODÍZIO III – 2026.2');
  assert.deepEqual(eletivoSemArea.problemas, ['Escala 05 (grupo J5): sem área escolhida no Eletivo.']);
  assert.deepEqual(pendencias(semArea, 'r3').find((p) => p.texto.includes('sem área')), {
    nivel: 'aviso', texto: 'O grupo J5 está no Eletivo sem área escolhida.', alvo: { aba: 'escalas', rodizioId: 'r3', moduloId: 'el' },
    assunto: 'escalas',
  });
});

// Ids que não existem (item 16): as regras que gravam recusam, com o motivo, em vez de quebrar ou gravar dados tortos.

test('as regras que gravam recusam um id que não existe, sem quebrar e sem mudar nada', () => {
  const d = criarExemploInicial();
  const alocacao = d.alocacoes.find((a) => a.rodizioId === 'r3');
  const turno = { rodizioId: 'r3', preceptorId: alocacao.preceptorId, slot: alocacao.slot };
  const quando = '2026-11-12T10:00:00';
  const casos = [
    [() => trocarPreceptor(d, turno, 'p999', quando), 'Esse preceptor não está no cadastro.'],
    [() => definirGrupo(d, turno, 'Z9', quando), 'Esse grupo não está no cadastro.'],
    [() => definirGrupo(d, { ...turno, preceptorId: 'p999' }, 'A1', quando), 'Esse preceptor não está no cadastro.'],
    [() => moverAluno(d, 'al9999', 'A1'), 'Esse aluno não está no cadastro.'],
    [() => moverAluno(d, d.alunos[0].id, 'Z9'), 'Esse grupo não está no cadastro.'],
    [() => criarGrupo(d, 'Z'), 'Essa turma não está no cadastro.'],
    [() => adicionarAluno(d, { nome: 'Aluno Teste', matricula: '20269997', cpf: '' }, 'Z'), 'Essa turma não está no cadastro.'],
    [() => emitirRelacao(d, 'p999', quando), 'Esse preceptor não está no cadastro.'],
  ];
  for (const [chamar, motivo] of casos) {
    const resultado = chamar();
    assert.equal(resultado.ok, false, motivo);
    assert.equal(resultado.motivo, motivo);
    assert.equal(resultado.dados, d); // devolve os mesmos dados, sem mudança
  }
});

// Testes que faltavam (C8 da revisão).

test('as regras não alteram os dados que recebem', () => {
  // Congela os dados: se uma regra tentar escrever neles, o JavaScript dá erro na hora.
  const congelar = (valor) => {
    if (valor && typeof valor === 'object' && !Object.isFrozen(valor)) {
      Object.freeze(valor);
      Object.values(valor).forEach(congelar);
    }
    return valor;
  };
  const d = congelar(criarExemploInicial());
  const aluno = d.alunos.find((a) => a.grupoId === 'A1');
  const alocacao = d.alocacoes.find((a) => a.rodizioId === 'r3');
  const turno = { rodizioId: 'r3', preceptorId: alocacao.preceptorId, slot: alocacao.slot };
  const quando = '2026-11-10T10:00:00';
  // Um turno com grupo em que outro preceptor do módulo está livre, para a troca de preceptor dar certo.
  const livreDe = (a) => preceptoresLivres(d, 'r3', porId(d.preceptores, a.preceptorId).moduloId, a.slot).find((p) => p.id !== a.preceptorId);
  const comLivre = d.alocacoes.find((a) => a.rodizioId === 'r3' && livreDe(a));
  const turnoComLivre = { rodizioId: 'r3', preceptorId: comLivre.preceptorId, slot: comLivre.slot };
  const regras = {
    moverAluno: () => moverAluno(d, aluno.id, 'A8'),
    adicionarAluno: () => adicionarAluno(d, { nome: 'Aluno Novo', matricula: '20269999', cpf: '000.000.001-91' }, 'A'),
    criarGrupo: () => criarGrupo(d, 'A'),
    definirGrupo: () => definirGrupo(d, turno, '', quando),
    trocarPreceptor: () => assert.equal(trocarPreceptor(d, turnoComLivre, livreDe(comLivre).id, quando).ok, true),
    salvarPreceptor: () => salvarPreceptor(d, { ...d.preceptores[0], nome: 'Outro Nome' }),
    emitirRelacao: () => emitirRelacao(d, d.preceptores[0].id, quando),
    atualizarAssinaturas: () => atualizarAssinaturas(d),
    pendencias: () => pendencias(d, 'r3'),
    resumoEscalas: () => resumoEscalas(d, 'r3'),
    relacaoPreceptor: () => relacaoPreceptor(d, d.preceptores[0].id),
    gruposParaSlot: () => gruposParaSlot(d, 'r3', turno.preceptorId, turno.slot),
    adicionarFeriado: () => adicionarFeriado(d, { data: '2026-10-28', nome: 'Feriado de teste' }),
    removerFeriado: () => removerFeriado(d, '2026-11-02'),
    adicionarAtividade: () => adicionarAtividade(d, { nome: 'Teste', local: '', slot: 'qua-t', horario: '', modulos: ['cm'], contaNaCarga: true }),
    removerAtividade: () => removerAtividade(d, 'at1'),
    escalaDoGrupo: () => escalaDoGrupo(d, 'r3', 'A1'),
    dadosDoPeriodo: () => pendencias(dadosDoPeriodo(d, 'p10'), 'r3'),
    definirCargaPeloCalendario: () => pendencias(definirCargaPeloCalendario(d, true).dados, 'r3'),
    oficio: () => oficio(d, { rodizioId: 'r3', moduloIds: ['go', 'ab1', 'cm'] }),
    definirAreaDoGrupo: () => definirAreaDoGrupo(d, 'el', 'K1', 'Atenção Básica'),
    adicionarArea: () => adicionarArea(d, 'el', 'Pediatria'),
    removerArea: () => removerArea(adicionarArea(d, 'el', 'Pediatria').dados, 'el', 'Pediatria'),
  };
  for (const [nome, chamar] of Object.entries(regras)) {
    assert.doesNotThrow(chamar, `${nome} tentou alterar os dados que recebeu`);
  }
});

test('cria o próximo grupo da turma, vazio', () => {
  const d = criarDadosExemplo();
  const resultado = criarGrupo(d, 'A');
  assert.equal(resultado.ok, true);
  assert.equal(resultado.grupoId, 'A9');
  assert.deepEqual(porId(resultado.dados.grupos, 'A9'), { id: 'A9', turmaId: 'A', numero: 9 });
  assert.equal(alunosDoGrupo(resultado.dados, 'A9').length, 0);
  assert.equal(resultado.dados.grupos.length, d.grupos.length + 1);
  assert.equal(criarGrupo(d, 'C').grupoId, 'C10'); // segue a numeração da própria turma
});

test('cadastra o aluno na turma, sem grupo, com nome e R.A. sem espaços e o CPF formatado', () => {
  const d = criarDadosExemplo();
  const resultado = adicionarAluno(d, { nome: '  Aluno Novo  ', matricula: ' 20269999 ', cpf: '00000000191' }, 'B');
  assert.equal(resultado.ok, true);
  assert.equal(resultado.dados.alunos.length, d.alunos.length + 1);
  const novo = resultado.dados.alunos.at(-1);
  assert.deepEqual(
    { nome: novo.nome, matricula: novo.matricula, cpf: novo.cpf, turmaId: novo.turmaId, grupoId: novo.grupoId },
    { nome: 'Aluno Novo', matricula: '20269999', cpf: '000.000.001-91', turmaId: 'B', grupoId: null },
  );
});

test('resume as escalas do rodízio para a tabela do painel', () => {
  const d = dadosDoPeriodo(criarDadosExemplo(), 'p9'); // o painel mostra um período de cada vez
  const resumo = resumoEscalas(d, 'r3').map((e) => ({
    modulo: e.modulo.id, numero: e.numero, turma: e.turma.id, grupos: e.grupos, alunos: e.alunos,
    turnosOcupados: e.turnosOcupados, turnosOferecidos: e.turnosOferecidos, abaixo: e.abaixo,
  }));
  assert.deepEqual(resumo, [
    // Sexta à tarde é da prática simulada: os preceptores não oferecem esse turno (8 a menos em cada módulo).
    { modulo: 'go', numero: 7, turma: 'B', grupos: 8, alunos: 30, turnosOcupados: 72, turnosOferecidos: 76, abaixo: 0 },
    { modulo: 'ab1', numero: 8, turma: 'C', grupos: 9, alunos: 33, turnosOcupados: 77, turnosOferecidos: 77, abaixo: 1 },
    { modulo: 'cm', numero: 9, turma: 'A', grupos: 8, alunos: 31, turnosOcupados: 72, turnosOferecidos: 77, abaixo: 0 },
  ]);
});

test('deixa pôr o grupo fora do horário do preceptor, mas avisa', () => {
  const quando = '2026-11-10T10:00:00';
  // Libera o B2 da segunda à tarde (estava com o Raimundo Campos, p4).
  let d = definirGrupo(criarDadosExemplo(), { rodizioId: 'r3', preceptorId: 'p4', slot: 'seg-t' }, '', quando).dados;
  assert.ok(!porId(d.preceptores, 'p1').horario.includes('seg-t')); // a Cláudia Serra (p1) não atende segunda à tarde
  const resultado = definirGrupo(d, { rodizioId: 'r3', preceptorId: 'p1', slot: 'seg-t' }, 'B2', quando);
  assert.equal(resultado.ok, true);
  assert.deepEqual(resultado.avisos, [{ nivel: 'alerta', texto: 'Fora do horário de preceptoria cadastrado.' }]);
  assert.equal(alocacaoEm(resultado.dados, 'r3', 'p1', 'seg-t').grupoId, 'B2');
});

test('não passa o grupo para um preceptor de outro módulo', () => {
  const d = criarDadosExemplo();
  const turno = { rodizioId: 'r3', preceptorId: 'p1', slot: 'seg-m' }; // a Cláudia Serra (Saúde da Mulher) tem o B1 aqui
  const resultado = trocarPreceptor(d, turno, 'p19', '2026-11-10T10:00:00'); // p19 é da Atenção Básica 1
  assert.equal(resultado.ok, false);
  assert.equal(resultado.motivo, 'Cláudia Lobato é de outro módulo.');
  assert.equal(resultado.dados, d);
});

test('cada pendência diz o problema e leva ao lugar certo', () => {
  const d = criarDadosExemplo();
  const lista = pendencias(d, 'r3');
  const achar = (inicio) => lista.find((p) => p.texto.startsWith(inicio));
  assert.deepEqual(achar('O grupo A2 está'), {
    nivel: 'erro',
    texto: 'O grupo A2 está com Patrícia Lago e Renata Melo ao mesmo tempo (Qua manhã).',
    alvo: { aba: 'escalas', rodizioId: 'r3', moduloId: 'cm', preceptorId: 'p45', slot: 'qua-m' },
    assunto: 'escalas',
  });
  assert.deepEqual(achar('1 aluno está sem escala'), {
    nivel: 'erro',
    texto: '1 aluno está sem escala: Bruno Barros Teixeira.',
    alvo: { aba: 'cadastros', sub: 'turmas', turmaId: 'C' },
    assunto: 'turmas',
  });
  assert.deepEqual(achar('Cláudia Serra tem o grupo B5').alvo, { aba: 'escalas', rodizioId: 'r3', moduloId: 'go', preceptorId: 'p1', slot: 'sex-m' });
  assert.equal(achar('O grupo C9 fecha').texto, 'O grupo C9 fecha 144 h de 200 h práticas em Atenção Básica 1 (faltam 56 h).');
  assert.deepEqual(achar('Cadastro de Raimundo Campos').alvo, { aba: 'cadastros', sub: 'preceptores', ficha: 'p4' });
});

test('cada pendência traz o assunto, para o painel agrupar a lista', () => {
  let d = criarDadosExemplo();
  // Uma relação emitida e depois mudada, para aparecer o aviso da relação.
  const p = doModulo(d, 'go')[0];
  d = emitirRelacao(d, p.id, 'ontem').dados;
  d = trocarPreceptor(d, { rodizioId: 'r3', preceptorId: p.id, slot: 'qua-m' }, doModulo(d, 'go')[16].id, 'hoje').dados;
  const lista = pendencias(d, 'r3');
  const assuntoDe = (inicio) => lista.find((p2) => p2.texto.startsWith(inicio))?.assunto;
  assert.equal(assuntoDe('Cláudia Serra tem o grupo B5'), 'escalas'); // turno fora do horário do preceptor
  assert.equal(assuntoDe('O grupo C9 fecha'), 'carga');
  assert.equal(assuntoDe('Finados'), 'carga');
  assert.equal(assuntoDe('Cadastro de Raimundo Campos'), 'preceptores');
  assert.equal(assuntoDe('A relação de alunos de'), 'relacoes');
  const ASSUNTOS = ['periodo', 'escalas', 'turmas', 'carga', 'preceptores', 'relacoes'];
  assert.deepEqual(lista.filter((p2) => !ASSUNTOS.includes(p2.assunto)), []);
});

test('separa os ofícios administrativos por preceptor e local do grupo', () => {
  const d = criarDadosExemplo();
  const candidatos = candidatosDeOficio(d, 'r3', 'B1');

  assert.ok(candidatos.length > 1);
  assert.equal(new Set(candidatos.map((c) => c.id)).size, candidatos.length);
  assert.ok(candidatos.every((c) => c.grupoId === 'B1'));
  assert.ok(candidatos.every((c) => c.preceptorId && c.unidadeId && c.setor));
  assert.ok(candidatos.every((c) => c.totalAlunos === alunosDoGrupoNoRodizio(d, 'B1', 'r3').length));
  assert.ok(candidatos.every((c) => ['MATUTINO', 'VESPERTINO', 'MATUTINO E VESPERTINO'].includes(c.turno)));
});

test('monta o rascunho do ofício de autorização com dados da escala e da configuração', () => {
  const d = criarDadosExemplo();
  const candidato = candidatosDeOficio(d, 'r3', 'B1')[0];
  const rascunho = rascunhoDeOficio(d, {
    rodizioId: 'r3', grupoId: 'B1', candidatoId: candidato.id, data: '2026-11-17',
  });

  assert.equal(rascunho.modelo, 'autorizacao-estagio');
  assert.match(rascunho.numero, /^\d{3}\/2026$/);
  assert.equal(rascunho.data, '2026-11-17');
  assert.equal(rascunho.grupoId, 'B1');
  assert.equal(rascunho.preceptor, candidato.preceptor);
  assert.equal(rascunho.crm, candidato.crm);
  assert.equal(rascunho.unidade, candidato.unidade);
  assert.equal(rascunho.setor, candidato.setor);
  assert.equal(rascunho.totalAlunos, candidato.totalAlunos);
  assert.equal(rascunho.inicio, '2026-10-30');
  assert.equal(rascunho.fim, '2026-12-11');
  assert.equal(rascunho.curso, 'MEDICINA');
  assert.deepEqual(validarOficio(rascunho), {});
});

test('valida e registra uma emissão sem alterar os dados recebidos', () => {
  const d = criarDadosExemplo();
  const original = JSON.stringify(d);
  const candidato = candidatosDeOficio(d, 'r3', 'B1')[0];
  const rascunho = rascunhoDeOficio(d, {
    rodizioId: 'r3', grupoId: 'B1', candidatoId: candidato.id, data: '2026-11-17',
  });

  assert.equal(emitirOficio(d, { ...rascunho, destinatarioOrgao: '' }, '2026-11-17T12:00:00').ok, false);
  const resultado = emitirOficio(d, rascunho, '2026-11-17T12:00:00');
  assert.equal(resultado.ok, true);
  assert.equal(JSON.stringify(d), original);
  assert.equal(oficiosEmitidos(d).length, 0);
  assert.equal(oficiosEmitidos(resultado.dados).length, 1);
  assert.equal(resultado.oficio.emitidoEm, '2026-11-17T12:00:00');
  assert.equal(resultado.oficio.totalAlunos, rascunho.totalAlunos);
  assert.equal(resultado.oficio.alunos, undefined); // o histórico não duplica nomes nem R.A.
  assert.equal(resultado.dados.configuracaoOficios.proximoNumero, d.configuracaoOficios.proximoNumero + 1);
  assert.equal(resultado.dados.configuracaoOficios.coordenador, rascunho.coordenador);
  assert.equal(resultado.dados.destinatariosOficios.find((item) => item.id === rascunho.destinatarioId).responsavel, rascunho.destinatarioNome);

  const repetido = emitirOficio(resultado.dados, rascunho, '2026-11-17T13:00:00');
  assert.equal(repetido.ok, false);
  assert.equal(repetido.erros.numero, 'O ofício 031/2026 já foi emitido.');
  assert.equal(repetido.dados, resultado.dados);
});

test('a numeração dos ofícios recomeça quando muda o ano', () => {
  const d = criarDadosExemplo();
  const candidato = candidatosDeOficio(d, 'r3', 'B1')[0];
  const rascunho = rascunhoDeOficio(d, {
    rodizioId: 'r3', grupoId: 'B1', candidatoId: candidato.id, data: '2027-01-10',
  });
  assert.equal(rascunho.numero, '001/2027');
  const emitido = emitirOficio(d, rascunho, '2027-01-10T10:00:00');
  assert.equal(emitido.ok, true);
  assert.equal(emitido.dados.configuracaoOficios.ano, 2027);
  assert.equal(emitido.dados.configuracaoOficios.proximoNumero, 2);
});

test('monta a solicitação municipal com grupo, alunos, horários e carga da escala', () => {
  const d = criarDadosExemplo();
  const candidato = candidatosDeOficio(d, 'r3', 'B1')[0];
  const rascunho = rascunhoDeOficio(d, {
    modelo: MODELO_SOLICITACAO_MUNICIPAL,
    rodizioId: 'r3', grupoId: 'B1', candidatoId: candidato.id, data: '2026-11-19',
  });

  assert.equal(rascunho.modelo, MODELO_SOLICITACAO_MUNICIPAL);
  assert.equal(rascunho.grupo, 'B1');
  assert.ok(rascunho.modulo);
  assert.ok(rascunho.dias);
  assert.ok(rascunho.horario);
  assert.ok(rascunho.cargaTotal > 0);
  assert.ok(rascunho.cargaMatutina >= 0);
  assert.ok(rascunho.cargaVespertina >= 0);
  assert.deepEqual(rascunho.alunos, alunosDoGrupoNoRodizio(d, 'B1', 'r3').map((aluno) => ({
    id: aluno.id, nome: aluno.nome, matricula: aluno.matricula,
  })));
  assert.deepEqual(validarOficio(rascunho), {});
});

test('a solicitação municipal num rodízio sem escala monta o rascunho vazio, sem alunos soltos, e não deixa emitir', () => {
  const exemplo = criarDadosExemplo();
  // Rodízio sem nenhum grupo na escala, e um aluno ainda sem grupo (grupoId vazio).
  const d = { ...exemplo, alocacoes: [], alunos: [...exemplo.alunos, { ...exemplo.alunos[0], id: 'sem-grupo', grupoId: '' }] };
  const rascunho = rascunhoDeOficio(d, {
    modelo: MODELO_SOLICITACAO_MUNICIPAL, rodizioId: 'r3', grupoId: '', data: '2026-11-19',
  });

  assert.equal(rascunho.modelo, MODELO_SOLICITACAO_MUNICIPAL);
  assert.equal(rascunho.grupo, '');
  assert.deepEqual(rascunho.alunos, []);
  assert.equal(rascunho.cargaTotal, 0);
  assert.equal(rascunho.dias, '');
  assert.ok(Object.keys(validarOficio(rascunho)).length > 0);
});

test('a solicitação municipal não pede o que não sai no papel, e a emissão não apaga os nomes salvos', () => {
  const d = criarDadosExemplo();
  const candidato = candidatosDeOficio(d, 'r3', 'B1')[0];
  const rascunho = rascunhoDeOficio(d, {
    modelo: MODELO_SOLICITACAO_MUNICIPAL, rodizioId: 'r3', grupoId: 'B1', candidatoId: candidato.id, data: '2026-11-19',
  });
  // As assinaturas da solicitação têm só o cargo (como no modelo), e o destinatário vai na saudação.
  const semNomes = { ...rascunho, coordenador: '', coordenadorEstagio: '', destinatarioNome: '', destinatarioCargo: '' };
  assert.deepEqual(validarOficio(semNomes), {});
  // A tabela mostra o número da apólice (obrigatório); a seguradora e o vencimento não são exigidos.
  assert.deepEqual(validarOficio({ ...semNomes, seguradora: '', vencimento: '' }), {});
  assert.ok(validarOficio({ ...semNomes, apolice: '' }).apolice);
  // Os cargos saem no papel: continuam obrigatórios.
  assert.ok(validarOficio({ ...rascunho, cargoCoordenadorEstagio: '' }).cargoCoordenadorEstagio);

  const emitido = emitirOficio(d, semNomes, '2026-11-19T10:00:00');
  assert.equal(emitido.ok, true);
  assert.equal(emitido.dados.configuracaoOficios.coordenador, d.configuracaoOficios.coordenador);
  assert.equal(emitido.dados.configuracaoOficios.coordenadorEstagio, d.configuracaoOficios.coordenadorEstagio);
  const destino = emitido.dados.destinatariosOficios.find((item) => item.id === rascunho.destinatarioId);
  const antes = d.destinatariosOficios.find((item) => item.id === rascunho.destinatarioId);
  assert.deepEqual([destino.responsavel, destino.cargo], [antes.responsavel, antes.cargo]);
});

test('o horário da solicitação vem sempre na ordem do dia: manhã antes da tarde', () => {
  const d = criarDadosExemplo();
  // Um preceptor com o grupo na tarde de segunda e na manhã de terça (a ordem dos turnos no texto não pode inverter).
  const candidato = candidatosDeOficio(d, 'r3', 'B1').find((c) => c.slots.length === 1);
  const comDois = { ...candidato, slots: ['seg-t', 'ter-m'] };
  const preceptor = d.preceptores.find((p) => p.id === candidato.preceptorId);
  const outros = d.alocacoes.filter((a) => !(a.rodizioId === 'r3' && a.preceptorId === preceptor.id));
  const dados = {
    ...d,
    preceptores: d.preceptores.map((p) => (p.id === preceptor.id ? { ...p, horario: [...new Set([...p.horario, ...comDois.slots])], locais: undefined } : p)),
    alocacoes: [...outros, ...comDois.slots.map((slot) => ({ rodizioId: 'r3', preceptorId: preceptor.id, slot, grupoId: 'B1' }))],
  };
  const [escolhido] = candidatosDeOficio(dados, 'r3', 'B1').filter((c) => c.preceptorId === preceptor.id);
  const rascunho = rascunhoDeOficio(dados, {
    modelo: MODELO_SOLICITACAO_MUNICIPAL, rodizioId: 'r3', grupoId: 'B1', candidatoId: escolhido.id, data: '2026-11-19',
  });
  assert.equal(rascunho.turno, 'MATUTINO E VESPERTINO');
  const modulo = dados.modulos.find((m) => m.nome.toLocaleUpperCase('pt-BR') === rascunho.modulo);
  assert.equal(rascunho.horario, `${modulo.horarios.m} / ${modulo.horarios.t}`);
});

// Solicitação à Escola de Saúde Pública (modelo do arquivo 3): um preceptor e todos os grupos dele no semestre.
function solicitacaoAEscolaDeExemplo(dados = criarDadosExemplo()) {
  const vista = dadosDoPeriodo(dados, 'p9');
  const escolhido = preceptoresDaSolicitacao(vista).find((p) => vista.preceptores.find((x) => x.id === p.id).cpf);
  return { dados, vista, preceptorId: escolhido.id, rascunho: rascunhoDaSolicitacaoAEscola(vista, { preceptorId: escolhido.id, data: '2026-11-20' }) };
}

test('a solicitação à Escola de Saúde Pública junta os grupos do preceptor no semestre', () => {
  const { vista, preceptorId, rascunho } = solicitacaoAEscolaDeExemplo();
  const lista = preceptoresDaSolicitacao(vista);
  assert.ok(lista.length > 0 && lista.every((p) => p.totalGrupos > 0));
  assert.deepEqual(lista.map((p) => p.nome), lista.map((p) => p.nome).sort((a, b) => a.localeCompare(b, 'pt-BR')));

  // Os grupos, as datas, as horas e os totais batem com a relação de alunos do preceptor.
  const relacao = relacaoPreceptor(vista, preceptorId);
  assert.equal(rascunho.modelo, MODELO_SOLICITACAO_ESCOLA);
  assert.deepEqual(rascunho.grupos.map((g) => g.grupoId), relacao.grupos.map((g) => g.grupo));
  assert.deepEqual(rascunho.grupos.map((g) => [g.inicio, g.fim, g.horas]), relacao.grupos.map((g) => [g.inicio, g.fim, g.horas]));
  rascunho.grupos.forEach((grupo, i) => {
    assert.deepEqual(grupo.alunos.map((a) => [a.nome, a.matricula, a.cpf]), relacao.grupos[i].alunos.map((a) => [a.nome, a.matricula, a.cpf]));
    assert.ok(grupo.alunos.every((a) => a.id), 'cada aluno com o id, para o histórico');
    assert.match(grupo.dias, /^[A-ZÇ ,]+: (MATUTINO|VESPERTINO)(; [A-ZÇ ,]+: VESPERTINO)?$/);
  });
  assert.deepEqual([rascunho.totalGrupos, rascunho.totalAlunos, rascunho.inicio, rascunho.fim, rascunho.semanas],
    [relacao.totalGrupos, relacao.totalAlunos, relacao.inicio, relacao.fim, relacao.semanas]);
  // A carga total é a soma das horas de todos os alunos; a individual, a de cada aluno.
  assert.equal(rascunho.cargaTotal, relacao.grupos.reduce((soma, g) => soma + g.horas * g.alunos.length, 0));
  const { min, max } = relacao.cargaIndividual;
  assert.equal(rascunho.cargaIndividual, min === max ? `${max}h` : `${min}h a ${max}h`);

  // A carta: o horário de cada turno no padrão do modelo ("07:00hs às 11:00hs").
  const modulo = vista.modulos.find((m) => m.id === vista.preceptores.find((p) => p.id === preceptorId).moduloId);
  const [inicioManha, fimManha] = modulo.horarios.m.split(/[–-]/);
  if (rascunho.diasManha) assert.equal(rascunho.horarioManha, `${inicioManha}hs às ${fimManha}hs`);
  assert.ok(rascunho.diasManha || rascunho.diasTarde);

  // O docente vem da ficha do preceptor.
  const ficha = vista.preceptores.find((p) => p.id === preceptorId);
  ['nome', 'cpf', 'graduacao', 'crm', 'matricula', 'especialidade', 'endereco', 'bairro', 'cep', 'cidade', 'uf', 'fixo', 'celular', 'email']
    .forEach((campo) => assert.equal(rascunho.docente[campo], ficha[campo] || '', campo));
  assert.deepEqual(rascunho.docente.ses, ficha.ses);

  // O kit da Portaria da SES/MA, como no modelo.
  assert.equal(rascunho.kit.length, 8);
  assert.deepEqual(rascunho.kit[3], { material: 'Face Shield', quantidade: '01 unidade – entregar para o aluno (se necessário)' });
  assert.deepEqual(validarOficio(rascunho), {});

  // Dados salvos antes (sem os padrões dos ofícios) também montam o rascunho, com o kit e o destinatário padrão.
  const antigos = criarDadosExemplo();
  delete antigos.configuracaoOficios;
  const semPadroes = solicitacaoAEscolaDeExemplo(antigos).rascunho;
  assert.equal(semPadroes.kit.length, 8);
  assert.equal(semPadroes.destinatarioOrgao, 'À Direção da Escola de Saúde Pública do Estado do Maranhão');
});

test('a ficha diz o que falta para os ofícios, sem repetir o que ela já exige para salvar', () => {
  assert.deepEqual(camposParaOsOficios(), ['graduacao', 'matricula', 'endereco', 'bairro', 'cep', 'cidade', 'uf']);
  const { dados, vista, preceptorId } = solicitacaoAEscolaDeExemplo();
  const completo = vista.preceptores.find((p) => p.id === preceptorId);
  assert.deepEqual(faltaParaOsOficios(completo), []);
  assert.deepEqual(faltaParaOsOficios({ ...completo, matricula: '', endereco: '  ' }), ['matrícula', 'endereço']);
  // O CPF a ficha já exige para salvar: quem avisa é camposFaltando, e não este aviso.
  assert.deepEqual(faltaParaOsOficios({ ...completo, cpf: '' }), []);
  // Cada um desses campos, apagado na ficha, faz o ofício da Escola recusar.
  camposParaOsOficios().forEach((campo) => {
    const outro = { ...dados, preceptores: dados.preceptores.map((p) => (p.id === preceptorId ? { ...p, [campo]: '' } : p)) };
    const rascunho = rascunhoDaSolicitacaoAEscola(dadosDoPeriodo(outro, 'p9'), { preceptorId, data: '2026-11-21' });
    assert.ok(validarOficio(rascunho).docente, `${campo} apagado e o ofício da Escola não recusou`);
  });
});

test('a solicitação à Escola já vem com a Portaria do kit, também onde o padrão salvo era o texto em branco', () => {
  const PORTARIA = 'Portaria n° 1327, de 09 de julho de 2024 da SES/MA, Art. 10º';
  assert.equal(solicitacaoAEscolaDeExemplo().rascunho.portaria, PORTARIA);
  // Um ofício emitido antes desta mudança deixou salvo o texto com espaços em branco: ele dá lugar à Portaria.
  const comBranco = criarDadosExemplo();
  comBranco.configuracaoOficios = { ...comBranco.configuracaoOficios, portaria: 'Portaria n° ____, de __ de julho de ____ da SES/MA, Art. __º' };
  assert.equal(solicitacaoAEscolaDeExemplo(comBranco).rascunho.portaria, PORTARIA);
  // Uma Portaria editada no formulário e emitida continua sendo o padrão.
  const outra = 'Portaria n° 2000, de 01 de março de 2027 da SES/MA, Art. 3º';
  const editada = criarDadosExemplo();
  editada.configuracaoOficios = { ...editada.configuracaoOficios, portaria: outra };
  assert.equal(solicitacaoAEscolaDeExemplo(editada).rascunho.portaria, outra);
});

test('na solicitação à Escola, os alunos saem por nome e os dias de cada grupo na ordem do dia', () => {
  const { vista, preceptorId } = solicitacaoAEscolaDeExemplo();
  // Cadastro fora da ordem alfabética: a relação continua por nome.
  const invertido = { ...vista, alunos: [...vista.alunos].reverse() };
  const porNomeNoGrupo = rascunhoDaSolicitacaoAEscola(invertido, { preceptorId, data: '2026-11-20' }).grupos
    .map((grupo) => grupo.alunos.map((aluno) => aluno.nome));
  porNomeNoGrupo.forEach((nomes) => assert.deepEqual(nomes, [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR'))));

  // Um grupo com o preceptor na tarde de sexta e na manhã de segunda: a manhã vem primeiro.
  const rodizioId = vista.rodizios[0].id;
  const grupoId = vista.grupos[0].id;
  const alocacoes = [...vista.alocacoes.filter((a) => a.preceptorId !== preceptorId),
    { id: 'z1', rodizioId, preceptorId, slot: 'sex-t', grupoId }, { id: 'z2', rodizioId, preceptorId, slot: 'seg-m', grupoId }];
  const rascunho = rascunhoDaSolicitacaoAEscola({ ...vista, alocacoes }, { preceptorId, data: '2026-11-20' });
  assert.equal(rascunho.grupos[0].dias, 'SEGUNDA: MATUTINO; SEXTA: VESPERTINO');
  assert.deepEqual([rascunho.diasManha, rascunho.diasTarde], ['SEGUNDA', 'SEXTA']);
});

test('a solicitação à Escola avisa o que falta na ficha do preceptor e no cadastro dos alunos', () => {
  const { vista, preceptorId, rascunho } = solicitacaoAEscolaDeExemplo();
  const semDados = { ...vista, preceptores: vista.preceptores.map((p) => (p.id === preceptorId ? { ...p, cpf: '', endereco: '' } : p)) };
  const erroDoDocente = validarOficio(rascunhoDaSolicitacaoAEscola(semDados, { preceptorId, data: '2026-11-20' })).docente;
  assert.match(erroDoDocente, /CPF/);
  assert.match(erroDoDocente, /endereço/);

  const aluno = rascunho.grupos[0].alunos[0];
  const alunoSemCpf = { ...vista, alunos: vista.alunos.map((a) => (a.id === aluno.id ? { ...a, cpf: '' } : a)) };
  assert.match(validarOficio(rascunhoDaSolicitacaoAEscola(alunoSemCpf, { preceptorId, data: '2026-11-20' })).alunos, new RegExp(aluno.nome));

  assert.ok(validarOficio({ ...rascunho, grupos: [] }).grupos);
  assert.ok(validarOficio({ ...rascunho, emailContato: '' }).emailContato);
});

test('o histórico da solicitação à Escola não guarda CPF, endereço nem nomes, e o arquivo os busca no cadastro', () => {
  const { dados, rascunho } = solicitacaoAEscolaDeExemplo();
  const original = JSON.stringify(dados);
  const editado = { ...rascunho, portaria: 'Portaria n° 1234, de 10 de julho de 2025 da SES/MA, Art. 5º', emailContato: 'novo@exemplo.com',
    kit: [...rascunho.kit.slice(0, 7), { material: 'Touca', quantidade: '02 unidades/dia – entregar para o aluno' }] };
  const resultado = emitirOficio(dados, editado, '2026-11-20T10:00:00');
  assert.equal(resultado.ok, true);
  assert.equal(JSON.stringify(dados), original);

  const registro = resultado.oficio;
  assert.equal(registro.modelo, MODELO_SOLICITACAO_ESCOLA);
  assert.deepEqual(registro.grupos.map((g) => g.alunoIds), rascunho.grupos.map((g) => g.alunos.map((a) => a.id)));
  assert.equal(registro.docente, undefined);
  const texto = JSON.stringify(registro);
  const pessoais = [
    ...rascunho.grupos.flatMap((g) => g.alunos.flatMap((a) => [a.nome, a.cpf, a.matricula])),
    rascunho.docente.cpf, rascunho.docente.endereco, rascunho.docente.email, rascunho.docente.celular,
  ].filter(Boolean);
  pessoais.forEach((dado) => assert.ok(!texto.includes(dado), 'o histórico não guarda dados pessoais'));
  // As edições viram os padrões do próximo ofício; os destinatários das unidades não mudam.
  assert.equal(resultado.dados.configuracaoOficios.portaria, editado.portaria);
  assert.equal(resultado.dados.configuracaoOficios.emailContato, 'novo@exemplo.com');
  assert.equal(resultado.dados.configuracaoOficios.kit[7].quantidade, '02 unidades/dia – entregar para o aluno');
  assert.deepEqual(resultado.dados.destinatariosOficios, dados.destinatariosOficios);

  // Na hora de gerar o arquivo, o docente e os alunos vêm do cadastro.
  const paraArquivo = oficioParaExportacao(resultado.dados, registro);
  assert.equal(paraArquivo.docente.cpf, rascunho.docente.cpf);
  assert.deepEqual(paraArquivo.grupos.map((g) => g.alunos.map((a) => [a.nome, a.cpf])), rascunho.grupos.map((g) => g.alunos.map((a) => [a.nome, a.cpf])));
});

test('os dados salvos dos ofícios precisam ter o formato esperado', () => {
  const d = criarExemploInicial();
  assert.deepEqual(problemasNosDados(d), []);
  // Dados salvos antes dos ofícios (sem nenhum dos três campos) continuam abrindo.
  const antigos = { ...d };
  delete antigos.oficios;
  delete antigos.configuracaoOficios;
  delete antigos.destinatariosOficios;
  assert.deepEqual(problemasNosDados(antigos), []);

  const com = (campo, valor) => problemasNosDados({ ...d, [campo]: valor });
  const avisa = (problemas, campo) => problemas.some((p) => p.includes(`"${campo}"`));
  ['x', {}, [null], [{ id: 'of1' }], [{ id: 'of1', numero: 31 }], [{ id: 'of1', numero: '031/2026', alunoIds: 'a1' }]]
    .forEach((valor) => assert.ok(avisa(com('oficios', valor), 'oficios'), JSON.stringify(valor)));
  assert.deepEqual(com('oficios', [{ id: 'of1', numero: '031/2026', alunoIds: ['a1'] }]), []);
  ['x', [], null].forEach((valor) => assert.ok(avisa(com('configuracaoOficios', valor), 'configuracaoOficios'), JSON.stringify(valor)));
  ['x', {}, [null], [{ orgao: 'Sem id' }], [{ id: 'd1', unidadeIds: 'u1' }]]
    .forEach((valor) => assert.ok(avisa(com('destinatariosOficios', valor), 'destinatariosOficios'), JSON.stringify(valor)));
});

test('o histórico da solicitação municipal guarda referências, sem copiar nomes nem R.A.', () => {
  const d = criarDadosExemplo();
  const candidato = candidatosDeOficio(d, 'r3', 'B1')[0];
  const rascunho = rascunhoDeOficio(d, {
    modelo: MODELO_SOLICITACAO_MUNICIPAL,
    rodizioId: 'r3', grupoId: 'B1', candidatoId: candidato.id, data: '2026-11-19',
  });
  const resultado = emitirOficio(d, rascunho, '2026-11-19T12:00:00.000Z');

  assert.equal(resultado.ok, true);
  assert.equal(resultado.oficio.alunos, undefined);
  assert.deepEqual(resultado.oficio.alunoIds, rascunho.alunos.map((aluno) => aluno.id));
  const registro = JSON.stringify(resultado.oficio);
  rascunho.alunos.forEach((aluno) => {
    assert.ok(!registro.includes(aluno.nome));
    assert.ok(!registro.includes(aluno.matricula));
  });
  assert.deepEqual(oficioParaExportacao(resultado.dados, resultado.oficio).alunos, rascunho.alunos);
});
