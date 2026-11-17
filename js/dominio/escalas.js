// Escalas: em cada rodízio, cada turno do horário de um preceptor recebe no máximo um grupo.
// Cada "alocação" guarda isso: { id, rodizioId, preceptorId, slot, grupoId }.
import { porId, copiar, novoId } from './comum.js';
import { moduloDaTurma, turmaNoModulo } from './rotacao.js';
import { alunosDoGrupo, gruposDaTurma, turmaDoGrupo } from './turmas.js';
import { preceptoresDoModulo } from './preceptores.js';
import { atividadesDe, atividadesNoTurno } from './atividades.js';
import { temVariosPeriodos, periodoDoModulo } from './periodos.js';
import { diasDaSemanaEntre } from './calendario.js';
import { feriadosDe } from './feriados.js';

export const alocacaoEm = (dados, rodizioId, preceptorId, slot) =>
  dados.alocacoes.find((a) => a.rodizioId === rodizioId && a.preceptorId === preceptorId && a.slot === slot);

export const alocacoesDoGrupo = (dados, rodizioId, grupoId) =>
  dados.alocacoes.filter((a) => a.rodizioId === rodizioId && a.grupoId === grupoId);

// Preceptores do módulo que atendem neste turno e ainda estão sem grupo nele.
export const preceptoresLivres = (dados, rodizioId, moduloId, slot) =>
  preceptoresDoModulo(dados, moduloId).filter((p) => p.horario.includes(slot) && !alocacaoEm(dados, rodizioId, p.id, slot));

// Número da escala no semestre, dentro do período do módulo: no rodízio 1 ficam as escalas 1, 2 e 3;
// no rodízio 2, as 4, 5 e 6... (cada período tem as suas escalas de 1 a 9).
export function numeroEscala(dados, rodizioId, moduloId) {
  const rodizio = porId(dados.rodizios, rodizioId);
  const periodo = periodoDoModulo(dados, moduloId);
  const modulos = temVariosPeriodos(dados) ? dados.modulos.filter((m) => periodo && m.periodoId === periodo.id) : dados.modulos;
  const posicaoDoModulo = modulos.findIndex((m) => m.id === moduloId);
  return (rodizio.ordem - 1) * modulos.length + posicaoDoModulo + 1;
}

// Confere se o grupo pode ocupar o turno do preceptor. Devolve uma lista de avisos:
// nivel 'bloqueia' não deixa colocar; nivel 'alerta' deixa, mas avisa.
// ignorarAlocacaoId é a alocação que está sendo trocada, para ela não contar como conflito consigo mesma.
export function avaliarGrupo(dados, rodizioId, preceptorId, slot, grupoId, ignorarAlocacaoId) {
  const preceptor = porId(dados.preceptores, preceptorId);
  const turmaId = turmaDoGrupo(dados, grupoId);
  const avisos = [];

  if (turmaId !== turmaNoModulo(dados, rodizioId, preceptor.moduloId)) {
    const turma = porId(dados.turmas, turmaId);
    const outroModulo = porId(dados.modulos, moduloDaTurma(dados, rodizioId, turmaId));
    avisos.push({
      nivel: 'bloqueia',
      texto: `A ${turma.nome} está em ${outroModulo ? outroModulo.nome : 'outro módulo'} neste rodízio.`,
    });
  }

  const ocupado = dados.alocacoes.find((a) =>
    a.rodizioId === rodizioId && a.grupoId === grupoId && a.slot === slot && a.id !== ignorarAlocacaoId);
  if (ocupado) {
    const outroPreceptor = porId(dados.preceptores, ocupado.preceptorId);
    avisos.push({ nivel: 'bloqueia', texto: `Já está com ${outroPreceptor.nome} neste horário.` });
  }

  // Turno reservado para uma atividade fixa do módulo do grupo (como a prática simulada): o grupo não está livre.
  atividadesNoTurno(dados, moduloDaTurma(dados, rodizioId, turmaId), slot).forEach((atividade) => {
    const onde = atividade.local ? ` (${atividade.local})` : '';
    avisos.push({ nivel: 'bloqueia', texto: `Neste horário o grupo tem ${atividade.nome}${onde}.` });
  });

  if (!preceptor.horario.includes(slot)) {
    avisos.push({ nivel: 'alerta', texto: 'Fora do horário de preceptoria cadastrado.' });
  }
  return avisos;
}

// Grupos da turma que podem ocupar o turno, em ordem de sugestão:
// primeiro os sem conflito e, entre eles, os que mais precisam de horas.
export function gruposParaSlot(dados, rodizioId, preceptorId, slot) {
  const preceptor = porId(dados.preceptores, preceptorId);
  const atual = alocacaoEm(dados, rodizioId, preceptorId, slot);
  const turmaId = turmaNoModulo(dados, rodizioId, preceptor.moduloId);

  return gruposDaTurma(dados, turmaId)
    .map((grupo) => {
      const avisos = avaliarGrupo(dados, rodizioId, preceptorId, slot, grupo.id, atual?.id);
      return {
        grupo,
        avisos,
        bloqueado: avisos.some((a) => a.nivel === 'bloqueia'),
        carga: cargaGrupo(dados, rodizioId, grupo.id),
      };
    })
    .sort((a, b) => (a.bloqueado - b.bloqueado) || (b.carga.falta - a.carga.falta) || (a.grupo.numero - b.grupo.numero));
}

// Coloca, troca ou retira o grupo de um turno do preceptor. Com grupoId vazio, o turno fica livre.
// "quando" é a data e hora da mudança, que vai para o histórico (dados.trocas).
export function definirGrupo(dados, { rodizioId, preceptorId, slot }, grupoId, quando) {
  if (!porId(dados.preceptores, preceptorId)) return { ok: false, dados, motivo: 'Esse preceptor não está no cadastro.' };
  if (grupoId && !porId(dados.grupos, grupoId)) return { ok: false, dados, motivo: 'Esse grupo não está no cadastro.' };
  const atual = alocacaoEm(dados, rodizioId, preceptorId, slot);
  const de = atual ? atual.grupoId : null;
  const para = grupoId || null;
  if (de === para) return { ok: true, dados, avisos: [] };

  const avisos = para ? avaliarGrupo(dados, rodizioId, preceptorId, slot, para, atual?.id) : [];
  const bloqueios = avisos.filter((a) => a.nivel === 'bloqueia');
  if (bloqueios.length) return { ok: false, dados, avisos, motivo: bloqueios.map((a) => a.texto).join(' ') };

  const novosDados = copiar(dados);
  if (!para) {
    novosDados.alocacoes = novosDados.alocacoes.filter((a) => a.id !== atual.id);
  } else if (atual) {
    porId(novosDados.alocacoes, atual.id).grupoId = para;
  } else {
    novosDados.alocacoes.push({ id: novoId(novosDados.alocacoes, 'x'), rodizioId, preceptorId, slot, grupoId: para });
  }
  novosDados.trocas.push({ quando, rodizioId, slot, tipo: 'grupo', preceptorId, de, para });
  return { ok: true, dados: novosDados, avisos };
}

// Passa o grupo de um turno para outro preceptor do mesmo módulo que esteja livre no mesmo horário.
export function trocarPreceptor(dados, { rodizioId, preceptorId, slot }, novoPreceptorId, quando) {
  const atual = alocacaoEm(dados, rodizioId, preceptorId, slot);
  if (!atual) return { ok: false, dados, motivo: 'Este turno não tem grupo.' };

  const novo = porId(dados.preceptores, novoPreceptorId);
  const antigo = porId(dados.preceptores, preceptorId);
  if (!novo || !antigo) return { ok: false, dados, motivo: 'Esse preceptor não está no cadastro.' };
  if (novo.moduloId !== antigo.moduloId) return { ok: false, dados, motivo: `${novo.nome} é de outro módulo.` };
  if (!novo.horario.includes(slot)) return { ok: false, dados, motivo: `${novo.nome} não atende neste horário.` };
  if (alocacaoEm(dados, rodizioId, novoPreceptorId, slot)) return { ok: false, dados, motivo: `${novo.nome} já tem grupo neste horário.` };

  const novosDados = copiar(dados);
  porId(novosDados.alocacoes, atual.id).preceptorId = novoPreceptorId;
  novosDados.trocas.push({ quando, rodizioId, slot, tipo: 'preceptor', grupoId: atual.grupoId, de: preceptorId, para: novoPreceptorId });
  return { ok: true, dados: novosDados };
}

// Opção da carga horária (dados.cargaPeloCalendario; dados salvos antes não têm: desligada).
//  - Desligada: turnos por semana × horas do turno × semanas do rodízio.
//  - Ligada: cada turno conta os dias de verdade daquele dia da semana no rodízio, sem os feriados.
// Vale para a carga dos grupos e para as horas da relação de alunos; por isso, mudar a opção muda as relações.
export function definirCargaPeloCalendario(dados, ligada) {
  if (Boolean(dados.cargaPeloCalendario) === Boolean(ligada)) return { ok: true, dados }; // já estava assim
  const novosDados = copiar(dados);
  novosDados.cargaPeloCalendario = Boolean(ligada);
  if (!dados.relacoes.length) return { ok: true, dados: novosDados };
  // As relações emitidas com a outra conta passam a ter horas diferentes (ao ligar, as emitidas por semanas;
  // ao desligar, as emitidas pelo calendário).
  const alerta = 'As horas mudaram: as relações de alunos emitidas com a outra conta aparecem como "Mudou" até serem emitidas de novo.';
  return { ok: true, dados: novosDados, alerta };
}

// Quantas vezes o turno ('seg-m') acontece no rodízio: com a opção ligada, os dias daquele dia da semana
// no rodízio que não são feriado; desligada, o número de semanas do rodízio.
export function vezesNoRodizio(dados, rodizio, slot) {
  if (!dados.cargaPeloCalendario) return rodizio.semanas;
  const feriados = new Set(feriadosDe(dados).map((feriado) => feriado.data));
  return diasDaSemanaEntre(rodizio.inicio, rodizio.fim, slot.split('-')[0]).filter((data) => !feriados.has(data)).length;
}

// Horas que a escala precisa cobrir no módulo: a parte prática da carga horária. A parte teórica
// (modulo.horasTeoricas, 20 h em vários estágios da matriz) não acontece nos turnos da escala.
// Dados salvos sem horasTeoricas: a meta é o total, como antes.
export const metaPratica = (modulo) => modulo.metaHoras - (modulo.horasTeoricas || 0);

// Carga horária do grupo no rodízio: turnos na semana × horas do turno × semanas do rodízio
// (com a opção cargaPeloCalendario, cada turno conta os dias de verdade, sem os feriados: veja vezesNoRodizio).
// Entram os turnos com preceptor e os das atividades fixas do módulo que contam na carga (turnosAtividade).
// Cada turno conta uma vez: se o grupo está com dois preceptores no mesmo horário (choque), ou com preceptor
// no horário de uma atividade, ele não ganha horas a mais por isso.
export function cargaGrupo(dados, rodizioId, grupoId) {
  const modulo = porId(dados.modulos, moduloDaTurma(dados, rodizioId, turmaDoGrupo(dados, grupoId)));
  const rodizio = porId(dados.rodizios, rodizioId);
  const comPreceptor = new Set(alocacoesDoGrupo(dados, rodizioId, grupoId).map((a) => a.slot));
  const peloCalendario = Boolean(dados.cargaPeloCalendario);
  if (!modulo) return { turnos: comPreceptor.size, turnosAtividade: 0, horasSemana: 0, total: 0, meta: 0, falta: 0, peloCalendario };

  const deAtividade = new Set(atividadesDe(dados)
    .filter((atividade) => atividade.contaNaCarga && atividade.modulos.includes(modulo.id))
    .map((atividade) => atividade.slot));
  const slots = new Set([...comPreceptor, ...deAtividade]);
  const turnos = slots.size;
  const horasSemana = turnos * modulo.horasTurno;
  const total = [...slots].reduce((soma, slot) => soma + vezesNoRodizio(dados, rodizio, slot), 0) * modulo.horasTurno;
  const meta = metaPratica(modulo);
  return { turnos, turnosAtividade: deAtividade.size, horasSemana, total, meta, falta: Math.max(0, meta - total), peloCalendario };
}

// Resumo de cada escala do rodízio, para a tabela do painel.
export function resumoEscalas(dados, rodizioId) {
  return dados.modulos.map((modulo) => {
    const turmaId = turmaNoModulo(dados, rodizioId, modulo.id);
    const grupos = turmaId ? gruposDaTurma(dados, turmaId) : [];
    const preceptores = preceptoresDoModulo(dados, modulo.id);
    const alocacoes = dados.alocacoes.filter((a) =>
      a.rodizioId === rodizioId && preceptores.some((p) => p.id === a.preceptorId));

    return {
      modulo,
      numero: numeroEscala(dados, rodizioId, modulo.id),
      turma: turmaId && porId(dados.turmas, turmaId),
      grupos: grupos.length,
      alunos: grupos.reduce((total, g) => total + alunosDoGrupo(dados, g.id).length, 0),
      preceptoresComGrupo: new Set(alocacoes.map((a) => a.preceptorId)).size,
      turnosOcupados: alocacoes.length,
      turnosOferecidos: preceptores.reduce((total, p) => total + p.horario.length, 0),
      abaixo: grupos.filter((g) => cargaGrupo(dados, rodizioId, g.id).falta > 0).length,
    };
  });
}
