// Atividades fixas do semestre: turnos reservados para os grupos de um ou mais módulos, sem preceptor
// (por exemplo, a prática simulada na UNICEUMA). Ficam em dados.atividades; dados salvos antes não têm a lista.
//
// Uma atividade: { id, nome, local, slot, horario, modulos: [moduloId...], contaNaCarga }
//  - slot: o turno da semana ('sex-t' é sexta à tarde);
//  - horario: texto livre ("13:00–17:00"); vazio quer dizer o horário do turno no módulo;
//  - contaNaCarga: se o turno soma horas na carga do grupo.
import { porId, copiar, novoId } from './comum.js';
import { SLOTS, rotuloSlot, slotPorExtenso, horarioCombinaComTurno } from './calendario.js';

export const atividadesDe = (dados) => (Array.isArray(dados.atividades) ? dados.atividades : []);

// Se a atividade tem horário próprio e ele é de outro turno, o texto do aviso; senão, null.
// "A atividade Prática simulada está na sexta à tarde, mas 08:00–12:00 é horário de manhã."
export function avisoDeHorario(atividade) {
  if (!SLOTS.includes(atividade.slot)) return null;
  const turnoId = atividade.slot.split('-')[1];
  if (horarioCombinaComTurno(atividade.horario, turnoId) !== false) return null;
  const outroTurno = turnoId === 'm' ? 'tarde' : 'manhã';
  return `A atividade ${atividade.nome} está na ${slotPorExtenso(atividade.slot)}, mas ${atividade.horario} é horário de ${outroTurno}.`;
}

// Atividades do módulo neste turno (em geral, nenhuma ou uma).
export const atividadesNoTurno = (dados, moduloId, slot) =>
  atividadesDe(dados).filter((atividade) => atividade.slot === slot && atividade.modulos.includes(moduloId));

export function adicionarAtividade(dados, atividade) {
  const nome = String(atividade.nome || '').trim();
  const local = String(atividade.local || '').trim();
  const horario = String(atividade.horario || '').trim();
  const modulos = (atividade.modulos || []).filter((id) => porId(dados.modulos, id));
  if (!nome) return { ok: false, dados, motivo: 'Informe o nome da atividade.' };
  if (!SLOTS.includes(atividade.slot)) return { ok: false, dados, motivo: 'Escolha o dia e o turno da atividade.' };
  if (!modulos.length) return { ok: false, dados, motivo: 'Escolha pelo menos um módulo.' };

  // Um módulo não tem duas atividades no mesmo turno.
  const lista = atividadesDe(dados);
  for (const moduloId of modulos) {
    const [jaExiste] = atividadesNoTurno(dados, moduloId, atividade.slot);
    if (jaExiste) {
      const modulo = porId(dados.modulos, moduloId);
      return { ok: false, dados, motivo: `Já existe uma atividade fixa em ${rotuloSlot(atividade.slot)} para ${modulo.nome}: ${jaExiste.nome}.` };
    }
  }

  const nova = {
    id: novoId(lista, 'at'), nome, local, slot: atividade.slot, horario, modulos, contaNaCarga: atividade.contaNaCarga !== false,
  };
  const novosDados = copiar(dados);
  novosDados.atividades = [...copiar(lista), nova];

  // Entra, mas avisa na hora (e o painel continua mostrando):
  //  - se já há grupos com preceptor nesse turno (em preceptores desses módulos, em qualquer rodízio);
  //  - se o horário digitado é de outro turno (por exemplo, 08:00–12:00 numa atividade da tarde).
  const alertas = [];
  const jaOcupados = dados.alocacoes.filter((a) =>
    a.slot === atividade.slot && modulos.includes(porId(dados.preceptores, a.preceptorId)?.moduloId)).length;
  if (jaOcupados) {
    alertas.push(`Nesse horário já há ${jaOcupados} turno(s) com grupo e preceptor, somando os rodízios do semestre. `
      + 'O painel mostra quais, rodízio por rodízio.');
  }
  const horarioErrado = avisoDeHorario(nova);
  if (horarioErrado) alertas.push(horarioErrado);
  if (alertas.length) return { ok: true, dados: novosDados, alerta: alertas.join(' ') };
  return { ok: true, dados: novosDados };
}

export function removerAtividade(dados, id) {
  const lista = atividadesDe(dados);
  if (!lista.some((atividade) => atividade.id === id)) return { ok: false, dados, motivo: 'Essa atividade não está na lista.' };
  const novosDados = copiar(dados);
  novosDados.atividades = copiar(lista).filter((atividade) => atividade.id !== id);
  return { ok: true, dados: novosDados };
}
