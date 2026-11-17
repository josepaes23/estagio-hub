// Áreas de um módulo: no Eletivo, cada grupo fica numa área (no exemplo, "Urgência e Emergência" ou
// "Atenção Básica"), como no PDF da coordenação ("12º - MÓDULO ELETIVO - ATENÇÃO BÁSICA - RODÍZIO III").
//  - modulo.areas: as áreas que o módulo oferece (só os módulos que têm áreas; os outros não têm o campo);
//  - dados.areasDosGrupos: [{ moduloId, grupoId, area }], a área de cada grupo no módulo.
// Dados salvos antes não têm nenhum dos dois: nenhum módulo tem áreas.
import { porId, copiar } from './comum.js';

export const areasDoModulo = (modulo) => (modulo && Array.isArray(modulo.areas) ? modulo.areas : []);

const areasDosGrupos = (dados) => (Array.isArray(dados.areasDosGrupos) ? dados.areasDosGrupos : []);

// A área do grupo no módulo, ou null (sem área escolhida).
export function areaDoGrupo(dados, moduloId, grupoId) {
  const registro = areasDosGrupos(dados).find((a) => a.moduloId === moduloId && a.grupoId === grupoId);
  return registro ? registro.area : null;
}

// Escolhe a área do grupo no módulo. Com area vazia, o grupo fica sem área.
export function definirAreaDoGrupo(dados, moduloId, grupoId, area) {
  const modulo = porId(dados.modulos, moduloId);
  if (!modulo) return { ok: false, dados, motivo: 'Esse módulo não está no cadastro.' };
  if (!areasDoModulo(modulo).length) return { ok: false, dados, motivo: `O módulo ${modulo.nome} não tem áreas.` };
  if (!porId(dados.grupos, grupoId)) return { ok: false, dados, motivo: 'Esse grupo não está no cadastro.' };
  if (area && !areasDoModulo(modulo).includes(area)) return { ok: false, dados, motivo: `Escolha uma das áreas do módulo ${modulo.nome}.` };

  const novosDados = copiar(dados);
  const outros = areasDosGrupos(novosDados).filter((a) => !(a.moduloId === moduloId && a.grupoId === grupoId));
  novosDados.areasDosGrupos = area ? [...outros, { moduloId, grupoId, area }] : outros;
  return { ok: true, dados: novosDados };
}

// Acrescenta uma área ao módulo (sem repetir, sem ligar para maiúsculas e minúsculas).
export function adicionarArea(dados, moduloId, nome) {
  const modulo = porId(dados.modulos, moduloId);
  if (!modulo) return { ok: false, dados, motivo: 'Esse módulo não está no cadastro.' };
  const area = String(nome || '').trim().replace(/\s+/g, ' ');
  if (!area) return { ok: false, dados, motivo: 'Informe o nome da área.' };
  const igual = areasDoModulo(modulo).find((a) => a.toLocaleLowerCase('pt-BR') === area.toLocaleLowerCase('pt-BR'));
  if (igual) return { ok: false, dados, motivo: `O módulo ${modulo.nome} já tem a área ${igual}.` };

  const novosDados = copiar(dados);
  const novo = porId(novosDados.modulos, moduloId);
  novo.areas = [...areasDoModulo(novo), area];
  return { ok: true, dados: novosDados };
}

// Tira a área do módulo. Só sai se nenhum grupo estiver nela.
export function removerArea(dados, moduloId, area) {
  const modulo = porId(dados.modulos, moduloId);
  if (!modulo || !areasDoModulo(modulo).includes(area)) return { ok: false, dados, motivo: 'Essa área não está no módulo.' };
  const emUso = areasDosGrupos(dados).filter((a) => a.moduloId === moduloId && a.area === area).length;
  if (emUso) {
    const quantos = emUso === 1 ? '1 grupo está' : `${emUso} grupos estão`;
    return { ok: false, dados, motivo: `${quantos} nessa área. Mude a área deles antes de remover.` };
  }
  const novosDados = copiar(dados);
  const novo = porId(novosDados.modulos, moduloId);
  novo.areas = areasDoModulo(novo).filter((a) => a !== area);
  return { ok: true, dados: novosDados };
}
