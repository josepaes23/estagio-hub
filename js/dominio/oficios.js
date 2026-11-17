// Ofícios: as escalas dos grupos no formato dos documentos da coordenação (os PDFs que eles montavam à mão).
// Um ofício por módulo no rodízio: a capa e uma página por grupo ("ESCALA 01", "ESCALA 02"...), cada uma com a
// semana do grupo, a faixa do calendário (folgas em vermelho) e os alunos. Esta regra monta os textos já no padrão
// (maiúsculas, "SETOR (07-11H)", "12º - MÓDULO ... - RODÍZIO III – 2026.2"); a tela (telas/oficios.js) só desenha.
import { porId } from './comum.js';
import { SLOTS, semestreDe, slotPorExtenso } from './calendario.js';
import { gruposDaTurma } from './turmas.js';
import { turmaNoModulo } from './rotacao.js';
import { escalaDoGrupo } from './escala-do-grupo.js';
import { temVariosPeriodos, periodoDoModulo } from './periodos.js';
import { areasDoModulo, areaDoGrupo } from './areas.js';

const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
const INICIAIS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']; // domingo a sábado
const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const maiusculas = (texto) => String(texto ?? '').toLocaleUpperCase('pt-BR');
const romano = (numero) => ROMANOS[numero] || String(numero);
const dataPorExtenso = (data) => data.split('-').reverse().join('/'); // '2026-10-30' → "30/10/2026"
const doisDigitos = (numero) => String(numero).padStart(2, '0');

// Horário no padrão da coordenação: "07:00–11:00" → "07-11H"; "7h30 às 11h30" → "07H30-11H30".
// Sem duas horas para ler, devolve o próprio texto em maiúsculas.
export function horarioCurto(horario) {
  const horas = [...String(horario || '').matchAll(/(\d{1,2})(?:\s*[:hH]\s*(\d{2}))?/g)]
    .map(([, h, m]) => ({ h: Number(h), m: Number(m || 0) }))
    .filter(({ h, m }) => h <= 23 && m <= 59);
  if (horas.length < 2) return maiusculas(String(horario || '').trim());
  const hora = ({ h, m }) => (m ? `${doisDigitos(h)}H${doisDigitos(m)}` : doisDigitos(h));
  const [inicio, fim] = horas;
  return `${hora(inicio)}-${hora(fim)}${fim.m ? '' : 'H'}`;
}

// "12º" (do nome "12º período"); sem vários períodos nos dados, null.
function rotuloDoPeriodo(dados, moduloId) {
  if (!temVariosPeriodos(dados)) return null;
  const periodo = periodoDoModulo(dados, moduloId);
  if (!periodo) return null;
  const numero = periodo.nome.match(/^\s*(\d+\s*º)/);
  return numero ? numero[1].replace(/\s/g, '') : maiusculas(periodo.nome);
}

// O Windows não aceita estes caracteres em nome de arquivo.
const nomeDeArquivo = (texto) => texto.replace(/[\\/:*?"<>|]/g, '-');

// O que exportar: rodizioId, os módulos (um ou todos do período) e, se quiser, um grupo só (sem capa).
// Devolve { arquivo: nome sugerido para o PDF, modulos: [{ moduloId, capa, escalas, problemas }] }.
export function oficio(dados, { rodizioId, moduloIds, grupoId = null }) {
  const rodizio = porId(dados.rodizios, rodizioId);
  const modulos = moduloIds.map((id) => porId(dados.modulos, id)).filter(Boolean);
  const documentos = modulos.map((modulo) => oficioDoModulo(dados, rodizio, modulo, grupoId));

  // "12º PERÍODO - URGÊNCIA E EMERGÊNCIA - RODÍZIO III" (+ " - ESCALA 02" para um grupo só;
  // com vários módulos, "12º PERÍODO - RODÍZIO III").
  const periodo = modulos.length ? rotuloDoPeriodo(dados, modulos[0].id) : null;
  const partes = [periodo ? `${periodo} PERÍODO` : null];
  if (modulos.length === 1) partes.push(maiusculas(modulos[0].nome));
  partes.push(`RODÍZIO ${romano(rodizio.ordem)}`);
  const unica = documentos.length === 1 && grupoId && documentos[0].escalas[0];
  if (unica) partes.push(`ESCALA ${unica.numero}`);
  return { arquivo: nomeDeArquivo(partes.filter(Boolean).join(' - ')), modulos: documentos };
}

function oficioDoModulo(dados, rodizio, modulo, grupoId) {
  const turma = porId(dados.turmas, turmaNoModulo(dados, rodizio.id, modulo.id));
  const grupos = turma ? gruposDaTurma(dados, turma.id) : [];
  const escolhidos = grupoId ? grupos.filter((grupo) => grupo.id === grupoId) : grupos;
  const periodo = rotuloDoPeriodo(dados, modulo.id);
  const semestre = dados.semestre || semestreDe(rodizio.inicio);
  // "12º - MÓDULO URGÊNCIA E EMERGÊNCIA - RODÍZIO III – 2026.2"; no módulo com áreas (Eletivo), com a área do grupo:
  // "12º - MÓDULO ELETIVO - ATENÇÃO BÁSICA - RODÍZIO III – 2026.2".
  const titulo = (area) => `${periodo ? `${periodo} - ` : ''}MÓDULO ${maiusculas(modulo.nome)}${area ? ` - ${maiusculas(area)}` : ''}`
    + ` - RODÍZIO ${romano(rodizio.ordem)} – ${semestre}`;
  const comAreas = areasDoModulo(modulo).length > 0;

  // Capa: só no ofício do módulo inteiro (um grupo sozinho sai sem capa).
  const capa = grupoId ? null : {
    linhas: [
      `${periodo ? `${periodo} PERÍODO ` : ''}${rodizio.ordem}º RODÍZIO`,
      `ESTÁGIO ${maiusculas(modulo.nome)}`,
      turma ? maiusculas(turma.nome) : 'SEM TURMA NESTE RODÍZIO',
      `PERÍODO ${dataPorExtenso(rodizio.inicio)} À ${dataPorExtenso(rodizio.fim)}`,
    ],
  };
  const areaDe = (grupo) => (comAreas ? areaDoGrupo(dados, modulo.id, grupo.id) : null);
  const escalas = escolhidos.map((grupo) => escalaNoOficio(dados, rodizio, grupo, titulo(areaDe(grupo))));

  // Problemas que não podem ir para o papel sem conferir: o grupo em dois lugares no mesmo turno e,
  // no módulo com áreas, o grupo sem área.
  const problemas = escolhidos.flatMap((grupo, i) => {
    const escala = escalas[i];
    const conflitos = SLOTS
      .filter((slot) => escala.semana[slot].conflito)
      .map((slot) => `Escala ${escala.numero} (grupo ${grupo.id}): conflito na ${slotPorExtenso(slot)}.`);
    const semArea = comAreas && !areaDe(grupo) ? [`Escala ${escala.numero} (grupo ${grupo.id}): sem área escolhida no ${modulo.nome}.`] : [];
    return [...conflitos, ...semArea];
  });
  return { moduloId: modulo.id, capa, escalas, problemas };
}

// A página de um grupo: "ESCALA 01", o título, a semana, a faixa do calendário e os alunos.
function escalaNoOficio(dados, rodizio, grupo, titulo) {
  const escala = escalaDoGrupo(dados, rodizio.id, grupo.id);
  return {
    grupoId: grupo.id,
    numero: doisDigitos(grupo.numero),
    titulo,
    semana: Object.fromEntries(SLOTS.map((slot) => [slot, celula(escala.turnos[slot])])),
    meses: mesesDoCalendario(escala.dias),
    grupo: `GRUPO ${maiusculas(grupo.id)}`,
    alunos: escala.alunos.map((aluno) => ({ nome: maiusculas(aluno.nome), matricula: aluno.matricula })),
  };
}

// Uma célula da semana: as linhas de cada coisa que o grupo faz no turno (em geral, uma).
// Com duas ou mais, é conflito.
const celula = (itens) => ({ itens: itens.map(linhasDoItem), conflito: itens.length > 1 });

function linhasDoItem(item) {
  const horario = horarioCurto(item.horario);
  if (item.tipo === 'atividade') {
    return [maiusculas(item.nome), item.local ? `${maiusculas(item.local)} (${horario})` : `(${horario})`];
  }
  // "DRA. NOME" (o tratamento, quando o preceptor tem), "SETOR (07-11H)", "UNIDADE"
  const nome = [item.tratamento, item.preceptor].filter(Boolean).join(' ');
  return [maiusculas(nome), `${maiusculas(item.setor)} (${horario})`, maiusculas(item.unidade)];
}

// A faixa do calendário: os dias do rodízio, mês a mês, com a inicial do dia da semana.
function mesesDoCalendario(dias) {
  const meses = [];
  dias.forEach((dia) => {
    const nome = MESES[Number(dia.data.slice(5, 7)) - 1];
    if (!meses.length || meses.at(-1).nome !== nome) meses.push({ nome, dias: [] });
    meses.at(-1).dias.push({ dia: Number(dia.data.slice(8, 10)), inicial: INICIAIS[dia.diaSemana], folga: dia.folga, feriado: dia.feriado });
  });
  return meses;
}
