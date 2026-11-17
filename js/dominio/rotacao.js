// Rotação: qual turma faz qual módulo em cada rodízio, e qual rodízio está em andamento.
// Cada turma precisa passar uma vez por cada módulo do período dela no semestre.
import { porId } from './comum.js';
import { semanasEntre, diaEMes } from './calendario.js';
import { temVariosPeriodos, periodoDoModulo } from './periodos.js';

// O rodízio de referência numa data: o que tem a data entre o início e o fim. Entre dois rodízios,
// vale o próximo; antes do semestre, o primeiro; depois do fim, o último.
export function rodizioNaData(rodizios, data) {
  const emOrdem = [...rodizios].sort((a, b) => a.inicio.localeCompare(b.inicio));
  return (emOrdem.find((rodizio) => data <= rodizio.fim) || emOrdem.at(-1)).id;
}

// O rodízio está acontecendo nesta data? (Fora das datas, o painel não diz "em andamento".)
export const emAndamento = (rodizio, data) => rodizio.inicio <= data && data <= rodizio.fim;

// Acerta o rodízio em andamento (dados.rodizioAtual) pela data de hoje.
export function atualizarRodizioAtual(dados, hoje) {
  const rodizioAtual = rodizioNaData(dados.rodizios, hoje);
  if (rodizioAtual === dados.rodizioAtual) return { ok: true, dados };
  return { ok: true, dados: { ...dados, rodizioAtual } };
}

// Rodízios em que as semanas cadastradas não batem com as datas de início e fim.
// As semanas entram na conta de horas, então um número errado muda a carga de todos os grupos.
export function conferirSemanas(dados) {
  return dados.rodizios
    .filter((rodizio) => rodizio.semanas !== semanasEntre(rodizio.inicio, rodizio.fim))
    .map((rodizio) => `O rodízio ${rodizio.ordem} está com ${rodizio.semanas} semanas, `
      + `mas as datas (${diaEMes(rodizio.inicio)} a ${diaEMes(rodizio.fim)}) dão ${semanasEntre(rodizio.inicio, rodizio.fim)}.`);
}

export function turmaNoModulo(dados, rodizioId, moduloId) {
  const linha = dados.rotacao.find((r) => r.rodizioId === rodizioId && r.moduloId === moduloId);
  return linha?.turmaId || null;
}

export function moduloDaTurma(dados, rodizioId, turmaId) {
  const linha = dados.rotacao.find((r) => r.rodizioId === rodizioId && r.turmaId === turmaId);
  return linha?.moduloId || null;
}

// Devolve a lista de problemas da rotação (vazia quando está tudo certo).
// Com vários períodos, cada turma só passa pelos módulos do período dela.
export function validarRotacao(dados) {
  const erros = [];
  const varios = temVariosPeriodos(dados);
  const doPeriodoDaTurma = (modulo, turma) => !varios || modulo.periodoId === turma.periodoId;

  dados.rodizios.forEach((rodizio) => dados.modulos.forEach((modulo) => {
    const turmas = dados.rotacao.filter((r) => r.rodizioId === rodizio.id && r.moduloId === modulo.id).length;
    if (turmas !== 1) erros.push(`${modulo.nome} está com ${turmas} turmas no rodízio ${rodizio.ordem}.`);
  }));

  dados.rotacao.forEach((linha) => {
    const turma = porId(dados.turmas, linha.turmaId);
    const modulo = porId(dados.modulos, linha.moduloId);
    if (!turma || !modulo || doPeriodoDaTurma(modulo, turma)) return;
    const rodizio = porId(dados.rodizios, linha.rodizioId);
    const periodo = periodoDoModulo(dados, modulo.id);
    erros.push(`A ${turma.nome} está em ${modulo.nome} no rodízio ${rodizio ? rodizio.ordem : '?'}, `
      + `mas esse módulo é do ${periodo ? periodo.nome : 'outro período'}.`);
  });

  dados.turmas.forEach((turma) => dados.modulos.filter((modulo) => doPeriodoDaTurma(modulo, turma)).forEach((modulo) => {
    const vezes = dados.rotacao.filter((r) => r.turmaId === turma.id && r.moduloId === modulo.id).length;
    if (vezes > 1) erros.push(`A ${turma.nome} passa ${vezes} vezes por ${modulo.nome}.`);
    if (vezes === 0) erros.push(`A ${turma.nome} não passa por ${modulo.nome} no semestre.`);
  }));

  return erros;
}
