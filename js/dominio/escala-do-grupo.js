// Escala do grupo: o documento que a coordenação entrega a cada grupo no rodízio. Mostra o que o grupo faz
// em cada turno da semana (com qual preceptor, onde e em que horário, ou numa atividade fixa), o calendário
// do rodízio com os dias de folga e os alunos. Tudo sai dos mesmos dados da grade da escala.
import { porId, porNome } from './comum.js';
import { SLOTS, horarioDoSlot, semestreDe } from './calendario.js';
import { feriadosDe } from './feriados.js';
import { atividadesNoTurno } from './atividades.js';
import { alunosDoGrupoNoRodizio, turmaDoGrupo } from './turmas.js';
import { moduloDaTurma } from './rotacao.js';
import { localDoTurno } from './preceptores.js';
import { alocacoesDoGrupo, cargaGrupo } from './escalas.js';
import { temVariosPeriodos, periodoDoModulo } from './periodos.js';

// turnos: para cada turno da semana ('seg-m', 'seg-t'...), a lista do que o grupo faz nele. Em geral, uma coisa;
// vazia é turno sem nada; com duas ou mais, é conflito (dois preceptores, ou preceptor no horário de uma atividade).
export function escalaDoGrupo(dados, rodizioId, grupoId) {
  const rodizio = porId(dados.rodizios, rodizioId);
  const turma = porId(dados.turmas, turmaDoGrupo(dados, grupoId));
  const modulo = porId(dados.modulos, moduloDaTurma(dados, rodizioId, turma.id)) || null;
  const alocacoes = alocacoesDoGrupo(dados, rodizioId, grupoId);

  const turnos = Object.fromEntries(SLOTS.map((slot) => [slot, [
    ...(modulo ? atividadesNoTurno(dados, modulo.id, slot).map((atividade) => turnoDeAtividade(modulo, slot, atividade)) : []),
    ...alocacoes.filter((a) => a.slot === slot).map((a) => turnoComPreceptor(dados, a)),
  ]]));

  // O período só aparece no documento quando os dados têm vários (9º ao 12º).
  const periodo = modulo && temVariosPeriodos(dados) ? periodoDoModulo(dados, modulo.id) : null;
  return {
    grupo: grupoId,
    turma: turma.nome,
    modulo: modulo ? modulo.nome : null,
    periodo: periodo ? periodo.nome : null,
    rodizio: { ordem: rodizio.ordem, inicio: rodizio.inicio, fim: rodizio.fim, semanas: rodizio.semanas },
    semestre: dados.semestre || semestreDe(rodizio.inicio),
    turnos,
    dias: diasDoRodizio(rodizio, feriadosDe(dados)),
    // Os alunos que estavam no grupo naquele rodízio (uma troca de grupo não muda rodízios que já terminaram).
    // Só nome e R.A.: o CPF não vai para o documento.
    alunos: alunosDoGrupoNoRodizio(dados, grupoId, rodizioId)
      .sort(porNome)
      .map((aluno) => ({ nome: aluno.nome, matricula: aluno.matricula })),
    carga: cargaGrupo(dados, rodizioId, grupoId),
  };
}

// O horário vem do módulo do preceptor; o local, do turno (o preceptor pode atender em outro lugar nele).
function turnoComPreceptor(dados, alocacao) {
  const preceptor = porId(dados.preceptores, alocacao.preceptorId);
  const { unidade, setor } = localDoTurno(dados, preceptor, alocacao.slot);
  return {
    tipo: 'preceptor',
    tratamento: preceptor.tratamento || '', // "Dr.", "Dra." ou vazio
    preceptor: preceptor.nome,
    unidade: unidade ? unidade.nome : 'Unidade não encontrada',
    setor,
    horario: horarioDoSlot(porId(dados.modulos, preceptor.moduloId), alocacao.slot),
  };
}

// Sem horário próprio, a atividade tem o horário do turno no módulo.
const turnoDeAtividade = (modulo, slot, atividade) => ({
  tipo: 'atividade',
  nome: atividade.nome,
  local: atividade.local,
  horario: atividade.horario || horarioDoSlot(modulo, slot),
});

// Cada dia do rodízio, do início ao fim: { data, diaSemana (0 é domingo, 6 é sábado), feriado (nome ou null), folga }.
// Folga é sábado, domingo ou feriado.
function diasDoRodizio(rodizio, feriados) {
  const nomeDoFeriado = new Map(feriados.map((feriado) => [feriado.data, feriado.nome]));
  const UM_DIA = 86400000;
  const dias = [];
  for (let instante = Date.parse(rodizio.inicio); instante <= Date.parse(rodizio.fim); instante += UM_DIA) {
    const data = new Date(instante).toISOString().slice(0, 10);
    const diaSemana = new Date(instante).getUTCDay();
    const feriado = nomeDoFeriado.get(data) ?? null;
    dias.push({ data, diaSemana, feriado, folga: diaSemana === 0 || diaSemana === 6 || Boolean(feriado) });
  }
  return dias;
}
