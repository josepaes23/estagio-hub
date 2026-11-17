// Confere se os dados (por exemplo, os salvos no navegador) têm o formato que o sistema espera.
// Devolve a lista de problemas encontrados; lista vazia quer dizer que os dados podem ser usados.

const LISTAS = ['rodizios', 'modulos', 'unidades', 'turmas', 'grupos', 'alunos', 'rotacao', 'preceptores', 'alocacoes', 'trocas', 'relacoes'];

// Sem rodízio, módulo ou turma, nenhuma tela consegue ser desenhada.
const LISTAS_QUE_NAO_PODEM_FICAR_VAZIAS = ['rodizios', 'modulos', 'turmas'];

export function problemasNosDados(dados) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return ['Os dados não são um objeto.'];

  const problemas = [];
  LISTAS.forEach((nome) => {
    if (!Array.isArray(dados[nome])) problemas.push(`Falta a lista "${nome}".`);
  });
  LISTAS_QUE_NAO_PODEM_FICAR_VAZIAS.forEach((nome) => {
    if (Array.isArray(dados[nome]) && !dados[nome].length) problemas.push(`A lista "${nome}" está vazia.`);
  });
  if (Array.isArray(dados.rodizios) && !dados.rodizios.some((rodizio) => rodizio && rodizio.id === dados.rodizioAtual)) {
    problemas.push('O rodízio em andamento (rodizioAtual) não existe.');
  }
  // Os feriados são opcionais (dados salvos antes não têm a lista), mas, se existirem, são uma lista de { data, nome }.
  const feriadosValidos = (lista) => lista.every((f) => f && typeof f.data === 'string' && typeof f.nome === 'string');
  if (dados.feriados !== undefined && !(Array.isArray(dados.feriados) && feriadosValidos(dados.feriados))) {
    problemas.push('A lista "feriados" não está no formato esperado.');
  }
  // As atividades fixas também são opcionais; se existirem, cada uma tem nome, turno e lista de módulos.
  const atividadesValidas = (lista) => lista.every((a) => a && typeof a.nome === 'string' && typeof a.slot === 'string' && Array.isArray(a.modulos));
  if (dados.atividades !== undefined && !(Array.isArray(dados.atividades) && atividadesValidas(dados.atividades))) {
    problemas.push('A lista "atividades" não está no formato esperado.');
  }
  // As áreas também são opcionais: a lista de cada módulo (modulo.areas) e a área de cada grupo (areasDosGrupos).
  const textos = (lista) => Array.isArray(lista) && lista.every((item) => typeof item === 'string');
  (Array.isArray(dados.modulos) ? dados.modulos : [])
    .filter((m) => m && m.areas !== undefined && !textos(m.areas))
    .forEach((m) => problemas.push(`As áreas do módulo "${m.nome}" não estão no formato esperado.`));
  const areasValidas = (lista) => Array.isArray(lista)
    && lista.every((a) => a && typeof a.moduloId === 'string' && typeof a.grupoId === 'string' && typeof a.area === 'string');
  if (dados.areasDosGrupos !== undefined && !areasValidas(dados.areasDosGrupos)) {
    problemas.push('A lista "areasDosGrupos" não está no formato esperado.');
  }
  // A opção da carga pelo calendário também é opcional; se existir, é sim ou não.
  if (dados.cargaPeloCalendario !== undefined && typeof dados.cargaPeloCalendario !== 'boolean') {
    problemas.push('A opção "cargaPeloCalendario" não está no formato esperado.');
  }
  // Os períodos também são opcionais (dados salvos antes não têm). Se existirem, cada um tem id e nome,
  // e todo módulo e toda turma é de um deles (senão, eles não apareceriam em nenhuma tela).
  if (dados.periodos !== undefined) {
    const periodosValidos = Array.isArray(dados.periodos)
      && dados.periodos.every((p) => p && typeof p.id === 'string' && typeof p.nome === 'string');
    if (!periodosValidos) {
      problemas.push('A lista "periodos" não está no formato esperado.');
    } else if (dados.periodos.length) {
      const existe = (periodoId) => dados.periodos.some((p) => p.id === periodoId);
      const listaDe = (nome) => (Array.isArray(dados[nome]) ? dados[nome] : []);
      listaDe('modulos').filter((m) => !existe(m && m.periodoId))
        .forEach((m) => problemas.push(`O módulo "${m && m.nome}" está num período que não existe.`));
      listaDe('turmas').filter((t) => !existe(t && t.periodoId))
        .forEach((t) => problemas.push(`A turma "${t && t.nome}" está num período que não existe.`));
      dados.periodos
        .filter((p) => !listaDe('modulos').some((m) => m && m.periodoId === p.id) || !listaDe('turmas').some((t) => t && t.periodoId === p.id))
        .forEach((p) => problemas.push(`O ${p.nome} precisa de pelo menos um módulo e uma turma.`));
    }
  }
  return problemas;
}
