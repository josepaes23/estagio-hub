// Dias da semana e turnos.
// Um "slot" é um turno de um dia: 'seg-m' é segunda de manhã, 'qui-t' é quinta à tarde.

export const DIAS = [
  { id: 'seg', nome: 'Segunda', abreviado: 'Seg' },
  { id: 'ter', nome: 'Terça', abreviado: 'Ter' },
  { id: 'qua', nome: 'Quarta', abreviado: 'Qua' },
  { id: 'qui', nome: 'Quinta', abreviado: 'Qui' },
  { id: 'sex', nome: 'Sexta', abreviado: 'Sex' },
];

// "apelido" é como se fala no dia a dia.
export const TURNOS = [
  { id: 'm', nome: 'Matutino', apelido: 'manhã' },
  { id: 't', nome: 'Vespertino', apelido: 'tarde' },
];

// Todos os slots da semana, em ordem: seg-m, seg-t, ter-m, ter-t...
export const SLOTS = DIAS.flatMap((dia) => TURNOS.map((turno) => `${dia.id}-${turno.id}`));

// 'seg-m' → "Seg manhã"
export function rotuloSlot(slot) {
  const [diaId, turnoId] = slot.split('-');
  const dia = DIAS.find((d) => d.id === diaId);
  const turno = TURNOS.find((t) => t.id === turnoId);
  return `${dia.abreviado} ${turno.apelido}`;
}

// Datas: sempre no formato 'AAAA-MM-DD'.

// Dia da semana da data: '2026-11-02' → 'seg'. No sábado e no domingo, null (não há turno).
export function diaDaSemana(data) {
  const [ano, mes, dia] = data.split('-').map(Number);
  const indice = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay(); // 0 é domingo, 1 é segunda...
  return DIAS[indice - 1]?.id ?? null;
}

// '2026-11-02' → "02/11"
export const diaEMes = (data) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;

// As datas de um dia da semana entre o início e o fim, contando os dois:
// ('2026-10-30', '2026-12-11', 'seg') → ['2026-11-02', '2026-11-09', ..., '2026-12-07']
export function diasDaSemanaEntre(inicio, fim, diaId) {
  const UM_DIA = 86400000;
  const datas = [];
  for (let instante = Date.parse(inicio); instante <= Date.parse(fim); instante += UM_DIA) {
    const data = new Date(instante).toISOString().slice(0, 10);
    if (diaDaSemana(data) === diaId) datas.push(data);
  }
  return datas;
}

// Semestre da data, no formato da coordenação: '2026-08-03' → "2026.2" (janeiro a junho é .1; julho a dezembro, .2).
export const semestreDe = (data) => `${data.slice(0, 4)}.${Number(data.slice(5, 7)) <= 6 ? 1 : 2}`;

// Quantas semanas o período tem, contando a do início e a do fim: 03/08 (segunda) a 11/09 (sexta) → 6.
export function semanasEntre(inicio, fim) {
  const dias = (Date.parse(fim) - Date.parse(inicio)) / 86400000;
  return Math.round((dias + 1) / 7);
}

// 'sex-t' → "sexta à tarde"; 'seg-m' → "segunda de manhã"
export function slotPorExtenso(slot) {
  const [diaId, turnoId] = slot.split('-');
  const dia = DIAS.find((d) => d.id === diaId);
  return `${dia.nome.toLowerCase()} ${turnoId === 'm' ? 'de manhã' : 'à tarde'}`;
}

// Horário do turno no módulo: 'seg-m' → "07:00–11:00"
export const horarioDoSlot = (modulo, slot) => modulo.horarios[slot.split('-')[1]];

// Hora em que o horário começa, em minutos desde a meia-noite. Lê a primeira hora do texto:
// "13:00–17:00" → 780; "8–12h" → 480; "7h30 às 11h30" → 450; "das 13h às 17h" → 780. Sem hora válida, null.
function inicioDoHorario(horario) {
  const achado = String(horario || '').match(/(\d{1,2})(?:\s*[:hH]\s*(\d{2}))?/);
  if (!achado) return null;
  const horas = Number(achado[1]);
  const minutos = Number(achado[2] || 0);
  if (horas > 23 || minutos > 59) return null;
  return horas * 60 + minutos;
}

// O horário combina com o turno? A manhã começa antes do meio-dia; a tarde, ao meio-dia ou depois.
// Devolve true ou false; null quando o texto não tem hora para conferir ("a combinar", vazio).
export function horarioCombinaComTurno(horario, turnoId) {
  const inicio = inicioDoHorario(horario);
  if (inicio === null) return null;
  const MEIO_DIA = 12 * 60;
  return turnoId === 'm' ? inicio < MEIO_DIA : inicio >= MEIO_DIA;
}

// Descreve os turnos no formato do documento da coordenação:
// ['ter-m', 'sex-m', 'qui-t'] → "Terça e sexta: matutino; Quinta: vespertino"
export function descreverDias(slots) {
  return TURNOS
    .map((turno) => {
      const dias = DIAS
        .filter((dia) => slots.includes(`${dia.id}-${turno.id}`))
        .map((dia) => dia.nome.toLowerCase());
      if (!dias.length) return null;
      return `${primeiraMaiuscula(juntarComE(dias))}: ${turno.nome.toLowerCase()}`;
    })
    .filter(Boolean)
    .join('; ');
}

// ['segunda', 'terça', 'quarta'] → "segunda, terça e quarta"
function juntarComE(itens) {
  if (itens.length === 1) return itens[0];
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

const primeiraMaiuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);
