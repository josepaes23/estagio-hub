// Feriados do semestre. A lista fica nos dados (dados.feriados) e a coordenação mantém na tela do Período.
// Os turnos com grupo em dia de feriado viram aviso no painel (veja turnosEmFeriado em pendencias.js).
import { copiar } from './comum.js';

// Lista padrão: os feriados do 2º semestre de 2026 em São Luís, como estão no Calendário Acadêmico 2026 de
// Medicina do CEUMA (os nacionais, os municipais de São Luís e o Dia do Professor). O exemplo começa com ela,
// e dados salvos antes de existir a lista usam ela.
export const FERIADOS = [
  { data: '2026-09-07', nome: 'Independência do Brasil' },
  { data: '2026-09-08', nome: 'Aniversário de São Luís' },
  { data: '2026-10-12', nome: 'Nossa Senhora Aparecida' },
  { data: '2026-10-15', nome: 'Dia do Professor' },
  { data: '2026-11-02', nome: 'Finados' },
  { data: '2026-11-15', nome: 'Proclamação da República' },
  { data: '2026-11-20', nome: 'Dia da Consciência Negra' },
  { data: '2026-12-08', nome: 'Nossa Senhora da Conceição' },
];

// Os feriados que valem para estes dados.
export const feriadosDe = (dados) => (Array.isArray(dados.feriados) ? dados.feriados : FERIADOS);

// '2026-11-02' → "02/11/2026"
const dataPorExtenso = (data) => data.split('-').reverse().join('/');

// A data existe no calendário? ('2026-02-30' não existe.)
function dataExiste(data) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const [ano, mes, dia] = data.split('-').map(Number);
  const instante = new Date(Date.UTC(ano, mes - 1, dia));
  return instante.getUTCFullYear() === ano && instante.getUTCMonth() === mes - 1 && instante.getUTCDate() === dia;
}

// Acrescenta um feriado ({ data: 'AAAA-MM-DD', nome }). A lista fica em ordem de data.
export function adicionarFeriado(dados, { data, nome }) {
  const dataLimpa = String(data || '').trim();
  const nomeLimpo = String(nome || '').trim();
  if (!dataLimpa) return { ok: false, dados, motivo: 'Informe a data do feriado.' };
  if (!dataExiste(dataLimpa)) return { ok: false, dados, motivo: 'Data inválida. Confira o dia, o mês e o ano.' };
  if (!nomeLimpo) return { ok: false, dados, motivo: 'Informe o nome do feriado.' };

  const lista = feriadosDe(dados);
  const mesmoDia = lista.find((feriado) => feriado.data === dataLimpa);
  if (mesmoDia) return { ok: false, dados, motivo: `Já existe um feriado em ${dataPorExtenso(dataLimpa)}: ${mesmoDia.nome}.` };

  const novosDados = copiar(dados);
  novosDados.feriados = [...copiar(lista), { data: dataLimpa, nome: nomeLimpo }]
    .sort((a, b) => a.data.localeCompare(b.data));
  return { ok: true, dados: novosDados };
}

// Tira o feriado da data informada.
export function removerFeriado(dados, data) {
  const lista = feriadosDe(dados);
  if (!lista.some((feriado) => feriado.data === data)) return { ok: false, dados, motivo: 'Esse feriado não está na lista.' };
  const novosDados = copiar(dados);
  novosDados.feriados = copiar(lista).filter((feriado) => feriado.data !== data);
  return { ok: true, dados: novosDados };
}
