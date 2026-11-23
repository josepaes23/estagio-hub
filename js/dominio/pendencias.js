// Problemas do rodízio, para a lista "Precisa de atenção" do painel.
// Cada pendência tem um nivel, um texto, um alvo, que diz para onde o botão "Abrir" leva, e um assunto, pelo qual o
// painel agrupa a lista: 'periodo' (rodízios, semanas e horários), 'escalas' (turnos dos grupos), 'turmas' (alunos e
// grupos), 'carga' (carga horária e feriados), 'preceptores' (cadastro) ou 'relacoes' (relações de alunos).
// 'erro' é um problema que precisa ser resolvido (choque de horário, aluno sem escala, rotação errada);
// 'aviso' pede revisão.
import { porId } from './comum.js';
import { rotuloSlot, diaDaSemana, diaEMes, DIAS, TURNOS, horarioCombinaComTurno } from './calendario.js';
import { feriadosDe } from './feriados.js';
import { gruposDaTurma, alunosDoGrupo, turmaDoGrupo, ALUNOS_POR_GRUPO } from './turmas.js';
import { turmaNoModulo, moduloDaTurma, validarRotacao, conferirSemanas } from './rotacao.js';
import { atividadesDe, atividadesNoTurno, avisoDeHorario } from './atividades.js';
import { areasDoModulo, areaDoGrupo } from './areas.js';
import { camposFaltando } from './preceptores.js';
import { alocacoesDoGrupo, cargaGrupo } from './escalas.js';
import { statusRelacao } from './relacoes.js';

// Grupos que estão com dois preceptores no mesmo turno.
export function choques(dados, rodizioId) {
  const porTurno = new Map();
  dados.alocacoes
    .filter((a) => a.rodizioId === rodizioId)
    .forEach((a) => {
      const chave = `${a.grupoId}|${a.slot}`;
      if (!porTurno.has(chave)) porTurno.set(chave, []);
      porTurno.get(chave).push(a);
    });

  return [...porTurno.values()]
    .filter((alocacoes) => alocacoes.length > 1)
    .map((alocacoes) => ({ grupoId: alocacoes[0].grupoId, slot: alocacoes[0].slot, alocacoes }));
}

// Turnos com grupo que saíram do horário do preceptor (ele mudou o horário depois da escala pronta).
export const foraDoHorario = (dados, rodizioId) =>
  dados.alocacoes.filter((a) => a.rodizioId === rodizioId && !porId(dados.preceptores, a.preceptorId).horario.includes(a.slot));

// Preceptores sem nenhum grupo no rodízio.
export const preceptoresOciosos = (dados, rodizioId) =>
  dados.preceptores.filter((p) => !dados.alocacoes.some((a) => a.rodizioId === rodizioId && a.preceptorId === p.id));

// Alunos sem grupo, ou cujo grupo não tem nenhum turno no rodízio.
export const alunosSemEscala = (dados, rodizioId) =>
  dados.alunos.filter((a) => !a.grupoId || !alocacoesDoGrupo(dados, rodizioId, a.grupoId).length);

// Feriados do rodízio que caem em dia de semana com turno de grupo: quantos turnos e quantos grupos.
// Só avisa; a conta de horas não desconta feriados (a coordenação ainda vai decidir se a meta já desconta).
export function turnosEmFeriado(dados, rodizioId, feriados = feriadosDe(dados)) {
  const rodizio = porId(dados.rodizios, rodizioId);
  return feriados
    .filter((feriado) => rodizio.inicio <= feriado.data && feriado.data <= rodizio.fim && diaDaSemana(feriado.data))
    .map((feriado) => {
      const dia = diaDaSemana(feriado.data);
      const turnos = dados.alocacoes.filter((a) => a.rodizioId === rodizioId && a.slot.startsWith(`${dia}-`));
      return { feriado, dia, turnos: turnos.length, grupos: new Set(turnos.map((a) => a.grupoId)).size };
    })
    .filter((item) => item.turnos > 0);
}

// Horários que não combinam com o turno (a manhã começa antes do meio-dia; a tarde, ao meio-dia ou depois):
// o da manhã e o da tarde de cada módulo, e o horário próprio de cada atividade fixa. Só avisa.
export function conferirHorarios(dados) {
  const avisos = [];
  dados.modulos.forEach((modulo) => {
    TURNOS.forEach((turno) => {
      const horario = modulo.horarios && modulo.horarios[turno.id];
      if (horarioCombinaComTurno(horario, turno.id) !== false) return;
      const outroTurno = turno.id === 'm' ? 'tarde' : 'manhã';
      avisos.push(`Em ${modulo.nome}, o horário da ${turno.apelido} é ${horario}, que é horário de ${outroTurno}.`);
    });
  });
  atividadesDe(dados).forEach((atividade) => {
    const aviso = avisoDeHorario(atividade);
    if (aviso) avisos.push(aviso);
  });
  return avisos;
}

export function pendencias(dados, rodizioId) {
  const nomeDe = (preceptorId) => porId(dados.preceptores, preceptorId).nome;
  const turnoNaEscala = (preceptorId, slot) => ({
    aba: 'escalas',
    rodizioId,
    moduloId: porId(dados.preceptores, preceptorId).moduloId,
    preceptorId,
    slot,
  });
  const lista = [];

  [...validarRotacao(dados), ...conferirSemanas(dados)].forEach((texto) => {
    lista.push({ nivel: 'erro', texto, alvo: { aba: 'cadastros', sub: 'periodo' }, assunto: 'periodo' });
  });

  choques(dados, rodizioId).forEach((choque) => {
    const nomes = choque.alocacoes.map((a) => nomeDe(a.preceptorId)).join(' e ');
    lista.push({
      nivel: 'erro',
      texto: `O grupo ${choque.grupoId} está com ${nomes} ao mesmo tempo (${rotuloSlot(choque.slot)}).`,
      alvo: turnoNaEscala(choque.alocacoes.at(-1).preceptorId, choque.slot),
      assunto: 'escalas',
    });
  });

  // Grupo com preceptor num turno reservado para uma atividade fixa do módulo dele (a atividade foi
  // criada depois da escala pronta, por exemplo): o grupo não pode estar nos dois lugares.
  dados.alocacoes.filter((a) => a.rodizioId === rodizioId).forEach((a) => {
    const moduloDoGrupo = moduloDaTurma(dados, rodizioId, turmaDoGrupo(dados, a.grupoId));
    atividadesNoTurno(dados, moduloDoGrupo, a.slot).forEach((atividade) => {
      lista.push({
        nivel: 'erro',
        texto: `O grupo ${a.grupoId} está com ${nomeDe(a.preceptorId)} no horário de ${atividade.nome} (${rotuloSlot(a.slot)}).`,
        alvo: turnoNaEscala(a.preceptorId, a.slot),
        assunto: 'escalas',
      });
    });
  });

  const semEscala = alunosSemEscala(dados, rodizioId);
  if (semEscala.length) {
    const quantos = semEscala.length === 1 ? '1 aluno está' : `${semEscala.length} alunos estão`;
    lista.push({
      nivel: 'erro',
      texto: `${quantos} sem escala: ${semEscala.map((a) => a.nome).join(', ')}.`,
      alvo: { aba: 'cadastros', sub: 'turmas', turmaId: semEscala[0].turmaId },
      assunto: 'turmas',
    });
  }

  // Grupo acima do tamanho de costume: é permitido em caso especial, mas fica à vista no painel.
  dados.grupos.forEach((grupo) => {
    const quantos = alunosDoGrupo(dados, grupo.id).length;
    if (quantos <= ALUNOS_POR_GRUPO) return;
    lista.push({
      nivel: 'aviso',
      texto: `O grupo ${grupo.id} está com ${quantos} alunos, acima dos ${ALUNOS_POR_GRUPO} de costume (caso especial).`,
      alvo: { aba: 'cadastros', sub: 'turmas', turmaId: grupo.turmaId },
      assunto: 'turmas',
    });
  });

  foraDoHorario(dados, rodizioId).forEach((a) => {
    lista.push({
      nivel: 'aviso',
      texto: `${nomeDe(a.preceptorId)} tem o grupo ${a.grupoId} num turno que saiu do horário de preceptoria (${rotuloSlot(a.slot)}).`,
      alvo: turnoNaEscala(a.preceptorId, a.slot),
      assunto: 'escalas',
    });
  });

  dados.modulos.forEach((modulo) => {
    const turmaId = turmaNoModulo(dados, rodizioId, modulo.id);
    if (!turmaId) return;
    gruposDaTurma(dados, turmaId).forEach((grupo) => {
      const carga = cargaGrupo(dados, rodizioId, grupo.id);
      if (carga.falta <= 0) return;
      lista.push({
        nivel: 'aviso',
        texto: `O grupo ${grupo.id} fecha ${carga.total} h de ${carga.meta} h práticas em ${modulo.nome} (faltam ${carga.falta} h).`,
        alvo: { aba: 'escalas', rodizioId, moduloId: modulo.id },
        assunto: 'carga',
      });
    });
  });

  // Com a carga pelo calendário, os turnos em feriado já ficam fora da conta; sem ela, pede para conferir a meta ou
  // ligar a opção (em Cadastros → Período e rodízios, onde o "Abrir" leva).
  const sobreAMeta = dados.cargaPeloCalendario
    ? 'Esses turnos já estão fora da carga horária.'
    : 'Confira se a meta de horas já desconta o feriado ou, em Cadastros → Período e rodízios, ligue “Contar a carga horária pelo calendário”.';
  // Módulo com áreas (Eletivo): todo grupo da turma precisa de uma área, que vai no título do documento da escala.
  dados.modulos.filter((modulo) => areasDoModulo(modulo).length).forEach((modulo) => {
    const turmaId = turmaNoModulo(dados, rodizioId, modulo.id);
    if (!turmaId) return;
    gruposDaTurma(dados, turmaId).filter((grupo) => !areaDoGrupo(dados, modulo.id, grupo.id)).forEach((grupo) => {
      lista.push({
        nivel: 'aviso',
        texto: `O grupo ${grupo.id} está no ${modulo.nome} sem área escolhida.`,
        alvo: { aba: 'escalas', rodizioId, moduloId: modulo.id },
        assunto: 'escalas',
      });
    });
  });

  // "Finados (seg 02/11) cai em dia de estágio de 25 grupos (49 turnos). Confira…"
  turnosEmFeriado(dados, rodizioId).forEach(({ feriado, dia, turnos, grupos }) => {
    const abreviado = DIAS.find((d) => d.id === dia).abreviado.toLowerCase();
    const quantos = `${grupos} ${grupos === 1 ? 'grupo' : 'grupos'} (${turnos} ${turnos === 1 ? 'turno' : 'turnos'})`;
    lista.push({
      nivel: 'aviso',
      texto: `${feriado.nome} (${abreviado} ${diaEMes(feriado.data)}) cai em dia de estágio de ${quantos}. ${sobreAMeta}`,
      alvo: { aba: 'cadastros', sub: 'periodo' },
      assunto: 'carga',
    });
  });

  conferirHorarios(dados).forEach((texto) => {
    lista.push({ nivel: 'aviso', texto, alvo: { aba: 'cadastros', sub: 'periodo' }, assunto: 'periodo' });
  });

  dados.preceptores.forEach((preceptor) => {
    const faltam = camposFaltando(preceptor);
    if (faltam.length) {
      lista.push({
        nivel: 'aviso',
        texto: `Cadastro de ${preceptor.nome} incompleto: falta ${faltam.join(', ')}.`,
        alvo: { aba: 'cadastros', sub: 'preceptores', ficha: preceptor.id },
        assunto: 'preceptores',
      });
    }
    if (statusRelacao(dados, preceptor.id) === 'desatualizada') {
      lista.push({
        nivel: 'aviso',
        texto: `A relação de alunos de ${preceptor.nome} mudou depois da última emissão.`,
        alvo: { aba: 'relacoes', preceptorId: preceptor.id },
        assunto: 'relacoes',
      });
    }
  });

  return lista;
}
