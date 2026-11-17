// Períodos do internato (9º ao 12º), todos ao mesmo tempo. Cada módulo e cada turma é de um período
// (modulo.periodoId, turma.periodoId); os grupos, alunos, preceptores e escalas vêm junto com eles.
// Rodízios, feriados e unidades valem para todos os períodos.
//
// Dados salvos antes de existirem períodos não têm dados.periodos: viram um período só, com tudo dentro.
import { atividadesDe } from './atividades.js';

export const PERIODO_UNICO = 'unico';

// [{ id, nome }, ...]. Sem períodos nos dados, um só.
export function periodosDe(dados) {
  if (Array.isArray(dados.periodos) && dados.periodos.length) return dados.periodos;
  return [{ id: PERIODO_UNICO, nome: 'Período único' }];
}

// Os dados têm mais de um período? (Com um só, as telas nem mostram a escolha de período.)
export const temVariosPeriodos = (dados) => periodosDe(dados).length > 1;

// Período do módulo (dados sem períodos: o período único).
export function periodoDoModulo(dados, moduloId) {
  if (!temVariosPeriodos(dados)) return periodosDe(dados)[0];
  const modulo = dados.modulos.find((m) => m.id === moduloId);
  return periodosDe(dados).find((p) => modulo && p.id === modulo.periodoId) || null;
}

// "Vista" de um período: os mesmos dados, só com os módulos, turmas, grupos, alunos, preceptores, escalas,
// relações, trocas e atividades daquele período. Serve para as telas e o painel mostrarem um período de cada vez,
// usando as mesmas regras de sempre. Só para ler: as regras que mudam os dados recebem os dados inteiros
// (por isso a vista leva a marca vistaDoPeriodo, que o estado.js recusa gravar).
export function dadosDoPeriodo(dados, periodoId) {
  if (!temVariosPeriodos(dados)) return dados;
  const modulos = dados.modulos.filter((m) => m.periodoId === periodoId);
  const turmas = dados.turmas.filter((t) => t.periodoId === periodoId);
  const idsDosModulos = new Set(modulos.map((m) => m.id));
  const idsDasTurmas = new Set(turmas.map((t) => t.id));
  const preceptores = dados.preceptores.filter((p) => idsDosModulos.has(p.moduloId));
  const idsDosPreceptores = new Set(preceptores.map((p) => p.id));
  const envolvePreceptor = (troca) => [troca.preceptorId, troca.de, troca.para].some((id) => idsDosPreceptores.has(id));
  return {
    ...dados,
    vistaDoPeriodo: periodoId,
    modulos,
    turmas,
    grupos: dados.grupos.filter((g) => idsDasTurmas.has(g.turmaId)),
    alunos: dados.alunos.filter((a) => idsDasTurmas.has(a.turmaId)),
    rotacao: dados.rotacao.filter((r) => idsDosModulos.has(r.moduloId)),
    preceptores,
    alocacoes: dados.alocacoes.filter((a) => idsDosPreceptores.has(a.preceptorId)),
    trocas: dados.trocas.filter(envolvePreceptor),
    relacoes: dados.relacoes.filter((r) => idsDosPreceptores.has(r.preceptorId)),
    // Cada atividade fica só com os módulos deste período (e some se não tiver nenhum).
    atividades: atividadesDe(dados)
      .map((atividade) => ({ ...atividade, modulos: atividade.modulos.filter((id) => idsDosModulos.has(id)) }))
      .filter((atividade) => atividade.modulos.length),
  };
}
