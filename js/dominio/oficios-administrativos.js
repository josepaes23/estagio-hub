// Ofícios administrativos: pedidos e autorizações enviados às instituições concedentes. Três modelos:
//   autorização de estágio (arquivo 2) e solicitação à Secretaria Municipal (arquivo 4): um grupo, um preceptor e
//   um local por ofício;
//   solicitação à Escola de Saúde Pública (arquivo 3): um preceptor e todos os grupos dele no semestre, com a ficha
//   do preceptor (docente de estágio), o kit da Portaria da SES/MA e a relação de alunos por grupo.
// O histórico guarda uma fotografia do documento emitido, mas não duplica nomes, R.A., CPF nem os dados pessoais
// do preceptor: guarda os ids, e o arquivo busca o resto no cadastro na hora de ser gerado.
import { copiar, novoId, porId, porNome, vazio } from './comum.js';
import { DIAS, SLOTS } from './calendario.js';
import { alocacoesDoGrupo, cargaGrupo, vezesNoRodizio } from './escalas.js';
import { camposExigidos, localDoTurno } from './preceptores.js';
import { moduloDaTurma } from './rotacao.js';
import { alunosDoGrupoNoRodizio, turmaDoGrupo } from './turmas.js';
import { periodoDoModulo } from './periodos.js';

export const MODELO_AUTORIZACAO = 'autorizacao-estagio';
export const MODELO_SOLICITACAO_MUNICIPAL = 'solicitacao-municipal';
export const MODELO_SOLICITACAO_ESCOLA = 'solicitacao-escola';

// O kit da Portaria da SES/MA (EPI e materiais de consumo), como no modelo da coordenação. É o padrão do primeiro
// ofício; a cada emissão, o kit usado vira o padrão do próximo.
export const KIT_ESTAGIO = [
  { material: 'Luva de procedimento', quantidade: '01 caixa/semana – entregar para a Unidade de Saúde' },
  { material: 'Luva Cirúrgica', quantidade: '01 caixa/semana – entregar para a Unidade de Saúde' },
  { material: 'Máscara cirúrgica', quantidade: '03 unidades/dia – entregar para o aluno' },
  { material: 'Face Shield', quantidade: '01 unidade – entregar para o aluno (se necessário)' },
  { material: 'Máscara N95', quantidade: '01 unidade/quinzenal – entregar para o aluno (se necessário)' },
  { material: 'Avental descartável', quantidade: '01 unidade/dia – entregar para o aluno (se necessário)' },
  { material: 'Propé', quantidade: '01 unidade/dia – entregar para o aluno (se necessário)' },
  { material: 'Touca', quantidade: '01 unidade/dia – entregar para o aluno' },
];
// A Portaria da SES/MA que trata do kit, como no modelo da coordenação. O texto em branco que vinha antes
// (e pode ter ficado salvo como padrão ao emitir) dá lugar a ela.
const PORTARIA_DO_KIT = 'Portaria n° 1327, de 09 de julho de 2024 da SES/MA, Art. 10º';
const PORTARIA_EM_BRANCO = 'Portaria n° ____, de __ de julho de ____ da SES/MA, Art. __º';

const texto = (valor) => String(valor ?? '').trim();
const maiusculas = (valor) => texto(valor).toLocaleUpperCase('pt-BR');

export const oficiosEmitidos = (dados) => (Array.isArray(dados.oficios) ? dados.oficios : []);

function rotuloDoTurno(slots) {
  const partes = new Set(slots.map((slot) => slot.split('-').at(-1)));
  if (partes.has('m') && partes.has('t')) return 'MATUTINO E VESPERTINO';
  if (partes.has('m')) return 'MATUTINO';
  return 'VESPERTINO';
}

// Um grupo pode passar por vários preceptores e locais no mesmo rodízio. Cada combinação vira um candidato
// separado, porque o modelo institucional tem apenas uma unidade, um setor e um preceptor por ofício.
export function candidatosDeOficio(dados, rodizioId, grupoId) {
  const totalAlunos = alunosDoGrupoNoRodizio(dados, grupoId, rodizioId).length;
  const agrupados = new Map();

  alocacoesDoGrupo(dados, rodizioId, grupoId).forEach((alocacao) => {
    const preceptor = porId(dados.preceptores, alocacao.preceptorId);
    if (!preceptor) return;
    const { unidade, setor } = localDoTurno(dados, preceptor, alocacao.slot);
    const chave = [preceptor.id, unidade?.id || '', texto(setor)].join('|');
    if (!agrupados.has(chave)) {
      agrupados.set(chave, {
        id: chave,
        rodizioId,
        grupoId,
        preceptorId: preceptor.id,
        preceptor: preceptor.nome,
        tratamento: texto(preceptor.tratamento),
        crm: texto(preceptor.crm),
        rqe: texto(preceptor.rqe),
        unidadeId: unidade?.id || '',
        unidade: unidade?.nome || '',
        setor: texto(setor),
        totalAlunos,
        slots: [],
      });
    }
    agrupados.get(chave).slots.push(alocacao.slot);
  });

  return [...agrupados.values()]
    .map((candidato) => ({
      ...candidato,
      slots: [...new Set(candidato.slots)].sort(),
      turno: rotuloDoTurno(candidato.slots),
    }))
    .sort((a, b) => a.preceptor.localeCompare(b.preceptor, 'pt-BR')
      || a.unidade.localeCompare(b.unidade, 'pt-BR') || a.setor.localeCompare(b.setor, 'pt-BR'));
}

function configuracao(dados, ano) {
  const salva = dados.configuracaoOficios || {};
  const anoSalvo = Number(salva.ano);
  const mesmoAno = anoSalvo === ano;
  return {
    cidade: salva.cidade || 'São Luís',
    uf: salva.uf || 'MA',
    modalidade: salva.modalidade || 'ESTÁGIO SUPERVISIONADO',
    assunto: salva.assunto || 'Solicitação de autorização para realização de ESTÁGIO SUPERVISIONADO.',
    coordenador: salva.coordenador || '',
    cargoCoordenador: salva.cargoCoordenador || 'Coordenador de Curso da IES',
    remetente: salva.remetente || 'COORDENAÇÃO DE MEDICINA',
    coordenadorEstagio: salva.coordenadorEstagio || '',
    cargoCoordenadorEstagio: salva.cargoCoordenadorEstagio || 'Coordenador de Estágio',
    temSeguro: salva.temSeguro !== false,
    seguradora: salva.seguradora || '',
    apolice: salva.apolice || '',
    vencimento: salva.vencimento || '',
    // Solicitação à Escola de Saúde Pública
    destinatarioEscola: salva.destinatarioEscola || 'À Direção da Escola de Saúde Pública do Estado do Maranhão',
    saudacaoEscola: salva.saudacaoEscola || 'Senhor (a) Diretor (a),',
    assuntoEscola: salva.assuntoEscola || 'Solicitação de autorização para campo de estágio',
    turnoDoCurso: salva.turnoDoCurso || 'INTEGRAL',
    portaria: salva.portaria && salva.portaria !== PORTARIA_EM_BRANCO ? salva.portaria : PORTARIA_DO_KIT,
    kit: kitValido(salva.kit) ? salva.kit.map(({ material, quantidade }) => ({ material: texto(material), quantidade: texto(quantidade) }))
      : KIT_ESTAGIO.map((item) => ({ ...item })),
    emailContato: salva.emailContato || '',
    ano,
    proximoNumero: mesmoAno ? (Number(salva.proximoNumero) || 1) : 1,
  };
}

const kitValido = (kit) => Array.isArray(kit) && kit.length > 0 && kit.every((item) => item && !vazio(item.material));

function destinatarioPara(dados, unidadeId) {
  const lista = Array.isArray(dados.destinatariosOficios) ? dados.destinatariosOficios : [];
  return lista.find((destinatario) => (destinatario.unidadeIds || []).includes(unidadeId)) || lista[0] || {};
}

function periodoCurto(nome) {
  return texto(nome).match(/\d+\s*º/)?.[0].replace(/\s/g, '') || texto(nome);
}

function diasDosSlots(slots) {
  const indices = [...new Set((slots || []).map((slot) => DIAS.findIndex((dia) => dia.id === slot.split('-')[0])))].filter((i) => i >= 0).sort();
  if (!indices.length) return '';
  const nomes = indices.map((indice) => maiusculas(DIAS[indice].nome));
  const consecutivos = indices.every((indice, posicao) => posicao === 0 || indice === indices[posicao - 1] + 1);
  if (consecutivos && nomes.length > 1) return `${nomes[0]} A ${nomes.at(-1)}`;
  if (nomes.length === 1) return nomes[0];
  return `${nomes.slice(0, -1).join(', ')} E ${nomes.at(-1)}`;
}

// O horário de cada turno do candidato, na ordem do dia: "07:00–11:00 / 13:00–17:00".
function horarioDosSlots(modulo, slots) {
  const turnos = ['m', 't'].filter((turno) => (slots || []).some((slot) => slot.endsWith(`-${turno}`)));
  return turnos.map((turno) => texto(modulo?.horarios?.[turno])).filter(Boolean).join(' / ');
}

function cargaDosSlots(dados, rodizio, modulo, slots, turno) {
  if (!rodizio || !modulo) return 0;
  return [...new Set(slots || [])]
    .filter((slot) => slot.endsWith(`-${turno}`))
    .reduce((total, slot) => total + vezesNoRodizio(dados, rodizio, slot) * modulo.horasTurno, 0);
}

function saudacaoMunicipal(destinatario) {
  if (destinatario.saudacaoSolicitacao) return destinatario.saudacaoSolicitacao;
  const cargo = texto(destinatario.cargo) || 'Responsável';
  const feminina = /secretária|diretora|coordenadora/i.test(cargo);
  return `${feminina ? 'Prezada' : 'Prezado'} ${cargo}${destinatario.responsavel ? ` ${destinatario.responsavel}` : ''},`;
}

// Monta os campos iniciais do formulário a partir da escala e das configurações institucionais.
export function rascunhoDeOficio(dados, {
  rodizioId, grupoId, candidatoId = null, data = '', modelo = MODELO_AUTORIZACAO,
}) {
  const rodizio = porId(dados.rodizios, rodizioId);
  const grupo = porId(dados.grupos, grupoId);
  const turma = grupo ? porId(dados.turmas, turmaDoGrupo(dados, grupo.id)) : null;
  const modulo = turma ? porId(dados.modulos, moduloDaTurma(dados, rodizioId, turma.id)) : null;
  const periodo = modulo ? periodoDoModulo(dados, modulo.id) : null;
  const candidatos = candidatosDeOficio(dados, rodizioId, grupoId);
  const candidato = candidatos.find((item) => item.id === candidatoId) || candidatos[0] || {};
  const anoDaData = Number(texto(data || rodizio?.inicio).slice(0, 4)) || new Date().getUTCFullYear();
  const opcoes = configuracao(dados, anoDaData);
  const destinatario = destinatarioPara(dados, candidato.unidadeId);
  const ano = opcoes.ano || anoDaData;

  const base = {
    modelo,
    numero: `${String(opcoes.proximoNumero).padStart(3, '0')}/${ano}`,
    data: data || rodizio?.inicio || '',
    cidade: opcoes.cidade,
    uf: opcoes.uf,
    destinatarioId: destinatario.id || '',
    destinatarioOrgao: destinatario.orgao || '',
    destinatarioNome: destinatario.responsavel || '',
    destinatarioCargo: destinatario.cargo || '',
    saudacao: destinatario.saudacao || 'Sr. Secretário,',
    assunto: opcoes.assunto,
    modalidade: opcoes.modalidade,
    curso: maiusculas(dados.curso),
    periodo: periodoCurto(periodo?.nome),
    unidade: candidato.unidade || '',
    setor: candidato.setor || '',
    preceptor: candidato.preceptor || '',
    crm: candidato.crm || '',
    inicio: rodizio?.inicio || '',
    fim: rodizio?.fim || '',
    totalAlunos: candidato.totalAlunos || 0,
    turno: candidato.turno || '',
    temSeguro: opcoes.temSeguro,
    seguradora: opcoes.seguradora,
    apolice: opcoes.apolice,
    vencimento: opcoes.vencimento,
    coordenador: opcoes.coordenador,
    cargoCoordenador: opcoes.cargoCoordenador,
    rodizioId,
    grupoId,
    candidatoId: candidato.id || '',
    preceptorId: candidato.preceptorId || '',
    unidadeId: candidato.unidadeId || '',
  };

  if (modelo !== MODELO_SOLICITACAO_MUNICIPAL) return base;
  // Sem grupo (rodízio ainda sem escala), o rascunho sai vazio: sem alunos (nem os que estão sem grupo) e sem carga.
  const alunos = grupo
    ? alunosDoGrupoNoRodizio(dados, grupo.id, rodizioId).map((aluno) => ({ id: aluno.id, nome: aluno.nome, matricula: aluno.matricula }))
    : [];
  const preceptorComTratamento = [candidato.tratamento, candidato.preceptor].filter(Boolean).join(' ');
  return {
    ...base,
    saudacao: saudacaoMunicipal(destinatario),
    remetente: opcoes.remetente,
    modulo: maiusculas(modulo?.nome),
    grupo: texto(grupo?.id),
    preceptor: maiusculas(preceptorComTratamento || candidato.preceptor),
    rqe: candidato.rqe || '',
    dias: diasDosSlots(candidato.slots),
    horario: horarioDosSlots(modulo, candidato.slots),
    cargaTotal: grupo ? cargaGrupo(dados, rodizioId, grupo.id).total : 0,
    cargaMatutina: cargaDosSlots(dados, rodizio, modulo, candidato.slots, 'm'),
    cargaVespertina: cargaDosSlots(dados, rodizio, modulo, candidato.slots, 't'),
    coordenadorEstagio: opcoes.coordenadorEstagio,
    cargoCoordenadorEstagio: opcoes.cargoCoordenadorEstagio,
    alunos,
  };
}

// Solicitação à Escola de Saúde Pública -------------------------------------------------------------------------

// Os dias de um grupo, por turno: "TERÇA E SEXTA: MATUTINO" ou "SEGUNDA: MATUTINO; QUINTA: VESPERTINO".
function diasPorTurno(slots) {
  return [['m', 'MATUTINO'], ['t', 'VESPERTINO']]
    .map(([turno, nome]) => [diasDosSlots(slots.filter((slot) => slot.endsWith(`-${turno}`))), nome])
    .filter(([dias]) => dias)
    .map(([dias, nome]) => `${dias}: ${nome}`)
    .join('; ');
}

// Os grupos que o preceptor recebe no semestre, rodízio por rodízio, como na relação de alunos: as datas do rodízio,
// os turnos com ele, as horas de cada aluno e os alunos (os que estavam no grupo naquele rodízio), com o id.
function gruposDoPreceptor(dados, preceptor) {
  const modulo = porId(dados.modulos, preceptor.moduloId);
  return dados.rodizios.flatMap((rodizio) => {
    const alocacoes = dados.alocacoes.filter((a) => a.rodizioId === rodizio.id && a.preceptorId === preceptor.id);
    return [...new Set(alocacoes.map((a) => a.grupoId))]
      .map((id) => porId(dados.grupos, id)).filter(Boolean)
      .sort((a, b) => a.numero - b.numero)
      .map((grupo) => {
        const slots = SLOTS.filter((slot) => alocacoes.some((a) => a.grupoId === grupo.id && a.slot === slot));
        return {
          grupoId: grupo.id,
          rodizioId: rodizio.id,
          inicio: rodizio.inicio,
          fim: rodizio.fim,
          slots,
          dias: diasPorTurno(slots),
          horas: slots.reduce((soma, slot) => soma + vezesNoRodizio(dados, rodizio, slot), 0) * (modulo ? modulo.horasTurno : 0),
          alunos: alunosDoGrupoNoRodizio(dados, grupo.id, rodizio.id).sort(porNome)
            .map((aluno) => ({ id: aluno.id, nome: aluno.nome, matricula: aluno.matricula, cpf: aluno.cpf })),
        };
      });
  });
}

// Os dados do preceptor que a Escola pede ("docente de estágio"), tirados da ficha.
const CAMPOS_DO_DOCENTE = ['nome', 'cpf', 'graduacao', 'crm', 'rqe', 'matricula', 'especialidade', 'endereco', 'bairro',
  'cep', 'cidade', 'uf', 'fixo', 'celular', 'email'];
function docenteDe(preceptor) {
  if (!preceptor) return null;
  return {
    ...Object.fromEntries(CAMPOS_DO_DOCENTE.map((campo) => [campo, texto(preceptor[campo])])),
    ses: preceptor.ses ? { ...preceptor.ses } : { trabalha: false },
  };
}

// Os preceptores do período que têm grupos no semestre (os que podem receber a solicitação), por nome.
export function preceptoresDaSolicitacao(dados) {
  return dados.preceptores
    .map((preceptor) => ({ preceptor, grupos: gruposDoPreceptor(dados, preceptor) }))
    .filter(({ grupos }) => grupos.length)
    .map(({ preceptor, grupos }) => ({
      id: preceptor.id, nome: preceptor.nome, unidade: porId(dados.unidades, preceptor.unidadeId)?.nome || '', totalGrupos: grupos.length,
    }))
    .sort(porNome);
}

const listaComE = (itens) => (itens.length > 1 ? `${itens.slice(0, -1).join(', ')} E ${itens.at(-1)}` : itens[0] || '');
// "07:00–11:00" → "07:00hs às 11:00hs", como no modelo.
const horarioComHs = (faixa) => {
  const [inicio, fim] = texto(faixa).split(/\s*[–-]\s*/);
  return inicio && fim ? `${inicio}hs às ${fim}hs` : texto(faixa);
};

// O rascunho da solicitação à Escola: a carta, os dados do estágio, o docente (da ficha), o kit e os grupos com os
// alunos (com CPF, para o arquivo; a tela mostra o CPF mascarado e o histórico guarda só os ids).
export function rascunhoDaSolicitacaoAEscola(dados, { preceptorId, data = '' }) {
  const preceptor = porId(dados.preceptores, preceptorId);
  const modulo = preceptor ? porId(dados.modulos, preceptor.moduloId) : null;
  const unidade = preceptor ? porId(dados.unidades, preceptor.unidadeId) : null;
  const periodo = modulo ? periodoDoModulo(dados, modulo.id) : null;
  const grupos = preceptor ? gruposDoPreceptor(dados, preceptor) : [];
  const rodizios = dados.rodizios.filter((rodizio) => grupos.some((grupo) => grupo.rodizioId === rodizio.id));
  const usados = SLOTS.filter((slot) => grupos.some((grupo) => grupo.slots.includes(slot)));
  const manha = usados.filter((slot) => slot.endsWith('-m'));
  const tarde = usados.filter((slot) => slot.endsWith('-t'));
  const horas = grupos.map((grupo) => grupo.horas);
  const inicio = rodizios.length ? rodizios[0].inicio : '';
  const anoDaData = Number(texto(data || inicio).slice(0, 4)) || new Date().getUTCFullYear();
  const opcoes = configuracao(dados, anoDaData);
  const setores = [...new Set(usados.map((slot) => texto(localDoTurno(dados, preceptor, slot).setor)).filter(Boolean))];

  return {
    modelo: MODELO_SOLICITACAO_ESCOLA,
    numero: `${String(opcoes.proximoNumero).padStart(3, '0')}/${opcoes.ano}`,
    data: data || inicio,
    cidade: opcoes.cidade,
    uf: opcoes.uf,
    destinatarioOrgao: opcoes.destinatarioEscola,
    saudacao: opcoes.saudacaoEscola,
    assunto: opcoes.assuntoEscola,
    curso: maiusculas(dados.curso),
    periodo: periodoCurto(periodo?.nome),
    modulo: maiusculas(modulo?.nome),
    unidade: maiusculas(unidade?.nome),
    setores: listaComE(setores.map(maiusculas)),
    preceptorId: preceptor ? preceptor.id : '',
    preceptor: maiusculas(preceptor?.nome),
    tratamento: texto(preceptor?.tratamento),
    crm: texto(preceptor?.crm),
    rqe: texto(preceptor?.rqe),
    diasManha: diasDosSlots(manha),
    diasTarde: diasDosSlots(tarde),
    horarioManha: manha.length ? horarioComHs(modulo?.horarios?.m) : '',
    horarioTarde: tarde.length ? horarioComHs(modulo?.horarios?.t) : '',
    turnoDoCurso: opcoes.turnoDoCurso,
    ano: inicio ? inicio.slice(0, 4) : String(opcoes.ano),
    inicio,
    fim: rodizios.length ? rodizios.at(-1).fim : '',
    totalGrupos: grupos.length,
    totalAlunos: grupos.reduce((soma, grupo) => soma + grupo.alunos.length, 0),
    cargaIndividual: horas.length
      ? (Math.min(...horas) === Math.max(...horas) ? `${Math.max(...horas)}h` : `${Math.min(...horas)}h a ${Math.max(...horas)}h`) : '',
    cargaTotal: grupos.reduce((soma, grupo) => soma + grupo.horas * grupo.alunos.length, 0),
    semanas: rodizios.reduce((soma, rodizio) => soma + rodizio.semanas, 0),
    temSeguro: opcoes.temSeguro,
    seguradora: opcoes.seguradora,
    apolice: opcoes.apolice,
    vencimento: opcoes.vencimento,
    portaria: opcoes.portaria,
    kit: opcoes.kit,
    emailContato: opcoes.emailContato,
    coordenador: opcoes.coordenador,
    cargoCoordenador: opcoes.cargoCoordenador,
    coordenadorEstagio: opcoes.coordenadorEstagio,
    cargoCoordenadorEstagio: opcoes.cargoCoordenadorEstagio,
    docente: docenteDe(preceptor),
    grupos: grupos.map(({ slots, ...grupo }) => grupo),
  };
}

const OBRIGATORIOS = {
  numero: 'Informe o número do ofício.',
  data: 'Informe a data do ofício.',
  cidade: 'Informe a cidade de emissão.',
  uf: 'Informe a UF.',
  destinatarioOrgao: 'Informe o órgão destinatário.',
  destinatarioNome: 'Informe o nome do destinatário.',
  destinatarioCargo: 'Informe o cargo do destinatário.',
  saudacao: 'Informe a saudação.',
  assunto: 'Informe o assunto.',
  modalidade: 'Informe a modalidade.',
  curso: 'Informe o curso.',
  periodo: 'Informe o período.',
  unidade: 'Informe a unidade de saúde.',
  setor: 'Informe o setor.',
  preceptor: 'Informe o preceptor.',
  crm: 'Informe o registro profissional.',
  inicio: 'Informe o início do estágio.',
  fim: 'Informe o fim do estágio.',
  turno: 'Informe o turno.',
  coordenador: 'Informe o coordenador do curso.',
  cargoCoordenador: 'Informe o cargo do coordenador.',
};

// Na solicitação, as assinaturas têm só o cargo (como no modelo) e o destinatário aparece na saudação:
// os nomes dos coordenadores e do destinatário não são pedidos.
const OBRIGATORIOS_SOLICITACAO = {
  numero: 'Informe o número do ofício.',
  data: 'Informe a data do ofício.',
  cidade: 'Informe a cidade de emissão.',
  remetente: 'Informe o setor remetente.',
  destinatarioOrgao: 'Informe o órgão destinatário.',
  saudacao: 'Informe a saudação.',
  curso: 'Informe o curso.',
  periodo: 'Informe o período.',
  modulo: 'Informe o módulo.',
  unidade: 'Informe a unidade de saúde.',
  preceptor: 'Informe o preceptor.',
  crm: 'Informe o registro profissional.',
  inicio: 'Informe o início do estágio.',
  fim: 'Informe o fim do estágio.',
  dias: 'Informe os dias das atividades.',
  turno: 'Informe o turno.',
  horario: 'Informe o horário.',
  apolice: 'Informe o número da apólice.',
  cargoCoordenadorEstagio: 'Informe o cargo da coordenação de estágio.',
  cargoCoordenador: 'Informe o cargo do coordenador do curso.',
};

const OBRIGATORIOS_ESCOLA = {
  numero: 'Informe o número do ofício.',
  data: 'Informe a data do ofício.',
  cidade: 'Informe a cidade de emissão.',
  uf: 'Informe a UF.',
  destinatarioOrgao: 'Informe o destinatário.',
  saudacao: 'Informe a saudação.',
  assunto: 'Informe o assunto.',
  curso: 'Informe o curso.',
  periodo: 'Informe o período.',
  modulo: 'Informe o módulo.',
  unidade: 'Informe a unidade de saúde.',
  setores: 'Informe os setores.',
  preceptor: 'Informe o preceptor.',
  crm: 'Informe o CRM do preceptor.',
  inicio: 'Informe o início do estágio.',
  fim: 'Informe o fim do estágio.',
  turnoDoCurso: 'Informe o turno do curso.',
  apolice: 'Informe o número da apólice.',
  portaria: 'Informe a Portaria da SES/MA.',
  emailContato: 'Informe o e-mail de contato.',
  cargoCoordenadorEstagio: 'Informe o cargo na primeira assinatura.',
  cargoCoordenador: 'Informe o cargo na segunda assinatura.',
};
// O que a Escola pede do docente de estágio e precisa estar na ficha do preceptor.
const DOCENTE_EXIGIDO = [['cpf', 'CPF'], ['graduacao', 'graduação'], ['crm', 'CRM'], ['matricula', 'matrícula'],
  ['endereco', 'endereço'], ['bairro', 'bairro'], ['cep', 'CEP'], ['cidade', 'cidade'], ['uf', 'UF'], ['celular', 'celular'], ['email', 'e-mail']];

// Os campos que o ofício da Escola pede e a ficha não exige para salvar (a coordenação nem sempre os tem ao cadastrar).
// A lista de preceptores mostra o que falta deles; a ficha marca esses campos com "(para os ofícios)".
const PARA_OS_OFICIOS = DOCENTE_EXIGIDO.filter(([campo]) => !camposExigidos({}).includes(campo));
export const camposParaOsOficios = () => PARA_OS_OFICIOS.map(([campo]) => campo);
export const faltaParaOsOficios = (preceptor) => PARA_OS_OFICIOS
  .filter(([campo]) => vazio(preceptor?.[campo])).map(([, rotulo]) => rotulo);

export function validarOficio(oficio) {
  const erros = {};
  const municipal = oficio.modelo === MODELO_SOLICITACAO_MUNICIPAL;
  const escola = oficio.modelo === MODELO_SOLICITACAO_ESCOLA;
  if (escola) {
    if (!Array.isArray(oficio.grupos) || !oficio.grupos.length) erros.grupos = 'O preceptor não tem grupos no semestre.';
    const faltam = DOCENTE_EXIGIDO.filter(([campo]) => oficio.docente && vazio(oficio.docente[campo])).map(([, rotulo]) => rotulo);
    if (faltam.length) erros.docente = `Complete a ficha do preceptor: falta ${listaComE(faltam).replace(/ E /, ' e ')}.`;
    const semCpf = (oficio.grupos || []).flatMap((grupo) => grupo.alunos || []).filter((aluno) => vazio(aluno.cpf));
    if (semCpf.length) {
      erros.alunos = `Falta o CPF no cadastro de ${semCpf.slice(0, 3).map((aluno) => aluno.nome).join(', ')}${semCpf.length > 3 ? ` e mais ${semCpf.length - 3}` : ''}.`;
    }
    if (!vazio(oficio.emailContato) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto(oficio.emailContato))) erros.emailContato = 'Use um e-mail válido.';
  }
  Object.entries(escola ? OBRIGATORIOS_ESCOLA : municipal ? OBRIGATORIOS_SOLICITACAO : OBRIGATORIOS).forEach(([campo, mensagem]) => {
    if (vazio(oficio[campo])) erros[campo] = mensagem;
  });
  if (!vazio(oficio.numero) && !/^\d{1,6}\/\d{4}$/.test(texto(oficio.numero))) {
    erros.numero = 'Use o formato 031/2026.';
  }
  if (!vazio(oficio.uf) && !/^[A-Za-z]{2}$/.test(texto(oficio.uf))) erros.uf = 'Use uma UF com duas letras.';
  if (!municipal && (!Number.isInteger(Number(oficio.totalAlunos)) || Number(oficio.totalAlunos) < 1)) {
    erros.totalAlunos = 'Informe uma quantidade válida de alunos.';
  }
  if (municipal) {
    ['cargaTotal', 'cargaMatutina', 'cargaVespertina'].forEach((campo) => {
      const valor = Number(oficio[campo]);
      if (!Number.isFinite(valor) || valor < 0 || (campo === 'cargaTotal' && valor === 0)) {
        erros[campo] = 'Informe uma carga horária válida.';
      }
    });
    if (!Array.isArray(oficio.alunos) || !oficio.alunos.length) erros.alunos = 'O grupo precisa ter pelo menos um aluno.';
    else if (oficio.alunos.some((aluno) => vazio(aluno.id) || vazio(aluno.nome) || vazio(aluno.matricula))) {
      erros.alunos = 'Há aluno sem nome ou R.A. no grupo.';
    }
  }
  if (oficio.inicio && oficio.fim && oficio.inicio > oficio.fim) erros.fim = 'O término deve ser posterior ao início.';
  // Na autorização, o seguro sai por inteiro (seguradora, apólice e vencimento); na solicitação, só a apólice, já exigida acima.
  if (!municipal && oficio.temSeguro) {
    if (vazio(oficio.seguradora)) erros.seguradora = 'Informe a seguradora.';
    if (vazio(oficio.apolice)) erros.apolice = 'Informe o número da apólice.';
    if (vazio(oficio.vencimento)) erros.vencimento = 'Informe o vencimento da apólice.';
  }
  return erros;
}

const CAMPOS_DO_REGISTRO = [
  'modelo', 'numero', 'data', 'cidade', 'uf', 'destinatarioId', 'destinatarioOrgao', 'destinatarioNome',
  'destinatarioCargo', 'saudacao', 'assunto', 'modalidade', 'curso', 'periodo', 'unidade', 'setor',
  'preceptor', 'crm', 'inicio', 'fim', 'totalAlunos', 'turno', 'temSeguro', 'seguradora', 'apolice',
  'vencimento', 'coordenador', 'cargoCoordenador', 'rodizioId', 'grupoId', 'candidatoId', 'preceptorId', 'unidadeId',
  'remetente', 'modulo', 'grupo', 'rqe', 'dias', 'horario', 'cargaTotal', 'cargaMatutina', 'cargaVespertina',
  'coordenadorEstagio', 'cargoCoordenadorEstagio',
  // Solicitação à Escola (sem dados pessoais: o docente e os alunos ficam só no cadastro)
  'tratamento', 'setores', 'diasManha', 'diasTarde', 'horarioManha', 'horarioTarde', 'turnoDoCurso', 'ano',
  'totalGrupos', 'cargaIndividual', 'semanas', 'portaria', 'emailContato',
];

const CAMPOS_NUMERICOS = new Set(['totalAlunos', 'cargaTotal', 'cargaMatutina', 'cargaVespertina', 'totalGrupos', 'semanas']);

function registroDe(oficio) {
  const registro = Object.fromEntries(CAMPOS_DO_REGISTRO.map((campo) => {
    if (CAMPOS_NUMERICOS.has(campo)) return [campo, Number(oficio[campo]) || 0];
    if (campo === 'temSeguro') return [campo, Boolean(oficio[campo])];
    return [campo, texto(oficio[campo])];
  }));
  if (oficio.modelo === MODELO_SOLICITACAO_MUNICIPAL) {
    registro.alunoIds = (oficio.alunos || []).map((aluno) => texto(aluno.id)).filter(Boolean);
  }
  if (oficio.modelo === MODELO_SOLICITACAO_ESCOLA) {
    registro.kit = (oficio.kit || []).map((item) => ({ material: texto(item.material), quantidade: texto(item.quantidade) }));
    registro.grupos = (oficio.grupos || []).map((grupo) => ({
      grupoId: texto(grupo.grupoId), rodizioId: texto(grupo.rodizioId), inicio: texto(grupo.inicio), fim: texto(grupo.fim),
      dias: texto(grupo.dias), horas: Number(grupo.horas) || 0,
      alunoIds: (grupo.alunos || grupo.alunoIds || []).map((aluno) => texto(aluno.id ?? aluno)).filter(Boolean),
    }));
  }
  return registro;
}

// O histórico preserva somente os IDs internos. Os nomes e R.A. são buscados no cadastro apenas ao gerar o arquivo.
export function oficioParaExportacao(dados, oficio) {
  if (oficio.modelo === MODELO_SOLICITACAO_ESCOLA) {
    const aluno = (id) => porId(dados.alunos, id);
    return {
      ...oficio,
      docente: oficio.docente || docenteDe(porId(dados.preceptores, oficio.preceptorId)),
      grupos: (oficio.grupos || []).map((grupo) => (grupo.alunos ? grupo : {
        ...grupo,
        alunos: (grupo.alunoIds || []).map(aluno).filter(Boolean)
          .map(({ id, nome, matricula, cpf }) => ({ id, nome, matricula, cpf })),
      })),
    };
  }
  if (oficio.modelo !== MODELO_SOLICITACAO_MUNICIPAL) return oficio;
  const ids = Array.isArray(oficio.alunoIds)
    ? oficio.alunoIds
    : (oficio.alunos || []).map((aluno) => aluno.id);
  const alunos = ids.map((id) => porId(dados.alunos, id)).filter(Boolean)
    .map((aluno) => ({ id: aluno.id, nome: aluno.nome, matricula: aluno.matricula }));
  return { ...oficio, alunos };
}

// Emite e guarda uma fotografia do ofício. A lista nominal de alunos continua somente no cadastro dos grupos.
export function emitirOficio(dados, oficio, emitidoEm) {
  const erros = validarOficio(oficio);
  if (!erros.numero && oficiosEmitidos(dados).some((emitido) => emitido.numero === texto(oficio.numero))) {
    erros.numero = `O ofício ${texto(oficio.numero)} já foi emitido.`;
  }
  if (Object.keys(erros).length) {
    return { ok: false, dados, erros, motivo: 'Corrija os campos marcados antes de emitir o ofício.' };
  }

  const novosDados = copiar(dados);
  if (!Array.isArray(novosDados.oficios)) novosDados.oficios = [];
  const registro = {
    ...registroDe(oficio),
    id: novoId(novosDados.oficios, 'of'),
    versao: 1,
    emitidoEm: texto(emitidoEm),
  };
  novosDados.oficios.push(registro);

  const numero = Number(registro.numero.split('/')[0]);
  const ano = Number(registro.numero.split('/')[1]);
  const anterior = configuracao(novosDados, ano);
  const escola = registro.modelo === MODELO_SOLICITACAO_ESCOLA;
  novosDados.configuracaoOficios = {
    ...anterior,
    cidade: registro.cidade,
    uf: registro.uf,
    modalidade: registro.modalidade || anterior.modalidade,
    assunto: escola ? anterior.assunto : registro.assunto, // o assunto da Escola tem padrão próprio (abaixo)
    coordenador: registro.coordenador || anterior.coordenador,
    cargoCoordenador: registro.cargoCoordenador || anterior.cargoCoordenador,
    remetente: registro.remetente || anterior.remetente,
    coordenadorEstagio: registro.coordenadorEstagio || anterior.coordenadorEstagio,
    cargoCoordenadorEstagio: registro.cargoCoordenadorEstagio || anterior.cargoCoordenadorEstagio,
    temSeguro: registro.temSeguro,
    seguradora: registro.seguradora,
    apolice: registro.apolice,
    vencimento: registro.vencimento,
    ano,
    proximoNumero: Math.max(anterior.proximoNumero, numero + 1),
    ...(escola ? {
      destinatarioEscola: registro.destinatarioOrgao,
      saudacaoEscola: registro.saudacao,
      assuntoEscola: registro.assunto,
      turnoDoCurso: registro.turnoDoCurso,
      portaria: registro.portaria,
      kit: registro.kit,
      emailContato: registro.emailContato,
    } : {}),
  };
  // A Escola de Saúde Pública não é destinatário de uma unidade: a lista de destinatários não muda.
  if (escola) return { ok: true, dados: novosDados, oficio: registro };

  if (!Array.isArray(novosDados.destinatariosOficios)) novosDados.destinatariosOficios = [];
  const destinoId = registro.destinatarioId || novoId(novosDados.destinatariosOficios, 'dest');
  const posicao = novosDados.destinatariosOficios.findIndex((item) => item.id === destinoId);
  const destinoAnterior = posicao >= 0 ? novosDados.destinatariosOficios[posicao] : { id: destinoId, unidadeIds: [] };
  const destino = {
    ...destinoAnterior,
    orgao: registro.destinatarioOrgao,
    responsavel: registro.destinatarioNome || destinoAnterior.responsavel || '',
    cargo: registro.destinatarioCargo || destinoAnterior.cargo || '',
    unidadeIds: [...new Set([...(destinoAnterior.unidadeIds || []), registro.unidadeId].filter(Boolean))],
  };
  if (registro.modelo === MODELO_SOLICITACAO_MUNICIPAL) destino.saudacaoSolicitacao = registro.saudacao;
  else destino.saudacao = registro.saudacao;
  if (posicao >= 0) novosDados.destinatariosOficios[posicao] = destino;
  else novosDados.destinatariosOficios.push(destino);
  return { ok: true, dados: novosDados, oficio: registro };
}
