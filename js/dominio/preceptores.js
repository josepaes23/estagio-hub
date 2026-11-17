// Cadastro de preceptores: campos obrigatórios, validação da ficha e gravação.
import { porId, porNome, copiar, novoId, digitos, vazio } from './comum.js';
import { cpfValido, formatarCpf, donoDoCpf, CPF_INVALIDO } from './cpf.js';

export const preceptoresDoModulo = (dados, moduloId) =>
  dados.preceptores.filter((p) => p.moduloId === moduloId).sort(porNome);

// Campos que o painel cobra quando estão vazios.
const CAMPOS_OBRIGATORIOS = [
  { campo: 'nome', rotulo: 'nome' },
  { campo: 'cpf', rotulo: 'CPF' },
  { campo: 'crm', rotulo: 'CRM' },
  { campo: 'email', rotulo: 'e-mail' },
  { campo: 'celular', rotulo: 'celular' },
  { campo: 'unidadeId', rotulo: 'unidade' },
  { campo: 'setor', rotulo: 'setor' },
];

export const camposFaltando = (preceptor) =>
  CAMPOS_OBRIGATORIOS.filter(({ campo }) => vazio(preceptor[campo])).map(({ rotulo }) => rotulo);

// Campos que a ficha exige para salvar (a tela marca "(obrigatório)" neles). São os mesmos que
// validarPreceptor cobra quando estão vazios. A unidade da SES só é exigida de quem trabalha na SES.
export function camposExigidos(ficha) {
  const campos = ['nome', 'cpf', 'email', 'celular', 'crm', 'moduloId', 'unidadeId', 'setor', 'horario'];
  return ficha && ficha.ses && ficha.ses.trabalha ? [...campos, 'sesUnidade'] : campos;
}

// Local por turno: o preceptor tem uma unidade e um setor principais (unidadeId, setor) e, nos turnos em que
// atende em outro lugar, um local próprio em preceptor.locais: { 'seg-m': { unidadeId, setor }, ... }.
// Dados salvos sem "locais": todos os turnos ficam na unidade principal, como antes.

// Onde o preceptor atende neste turno: { unidade, setor }.
export function localDoTurno(dados, preceptor, slot) {
  const proprio = preceptor.locais && preceptor.locais[slot];
  return {
    unidade: porId(dados.unidades, proprio ? proprio.unidadeId : preceptor.unidadeId),
    setor: proprio ? proprio.setor : preceptor.setor,
  };
}

// Só os locais que valem: de turnos que estão no horário e diferentes do principal. Sem nenhum, undefined.
export function locaisQueValem(preceptor) {
  const horario = preceptor.horario || [];
  const diferentes = Object.entries(preceptor.locais || {}).filter(([slot, local]) =>
    horario.includes(slot) && (local.unidadeId !== preceptor.unidadeId || local.setor !== preceptor.setor));
  return diferentes.length ? Object.fromEntries(diferentes) : undefined;
}

// Tratamento antes do nome, como nos documentos da coordenação ("DR. NOME", "DRA. NOME"). É opcional:
// vazio (ou ausente, em dados salvos antes) quer dizer nenhum.
export const TRATAMENTOS = ['Dr.', 'Dra.'];

// Confere a ficha. Devolve { nomeDoCampo: 'mensagem de erro' } para cada campo com problema.
export function validarPreceptor(dados, ficha) {
  const erros = {};

  if (ficha.tratamento && !TRATAMENTOS.includes(ficha.tratamento)) erros.tratamento = 'Escolha Dr., Dra. ou nenhum.';
  if (vazio(ficha.nome)) erros.nome = 'Informe o nome completo.';

  const donoDoMesmoCpf = donoDoCpf(dados, ficha.cpf, ficha.id);
  if (vazio(ficha.cpf)) erros.cpf = 'Informe o CPF.';
  else if (!cpfValido(ficha.cpf)) erros.cpf = CPF_INVALIDO;
  else if (donoDoMesmoCpf === 'preceptor') erros.cpf = 'Já existe um preceptor com este CPF.';
  else if (donoDoMesmoCpf === 'aluno') erros.cpf = 'Este CPF já está cadastrado para um aluno.';

  if (vazio(ficha.crm)) erros.crm = 'Informe o número do CRM-MA.';
  else if (!/^\d{3,7}$/.test(String(ficha.crm).trim())) erros.crm = 'Use só números.';
  else if (crmJaUsado(dados, ficha)) erros.crm = 'Já existe um preceptor com este CRM.';

  if (vazio(ficha.email)) erros.email = 'Informe o e-mail.';
  else if (!/^\S+@\S+\.\S+$/.test(ficha.email)) erros.email = 'E-mail inválido.';

  if (vazio(ficha.celular)) erros.celular = 'Informe o celular.';
  if (ficha.cep && digitos(ficha.cep).length !== 8) erros.cep = 'O CEP tem 8 números.';

  if (vazio(ficha.moduloId)) erros.moduloId = 'Escolha o módulo.';
  if (vazio(ficha.unidadeId)) erros.unidadeId = 'Escolha a unidade.';

  const unidade = porId(dados.unidades, ficha.unidadeId);
  if (!ficha.setor) erros.setor = 'Escolha o setor.';
  else if (unidade && !unidade.setores.includes(ficha.setor)) erros.setor = 'Este setor não é da unidade escolhida.';

  if (!ficha.horario || !ficha.horario.length) erros.horario = 'Marque pelo menos um turno.';

  // Local próprio de cada turno: unidade existente e setor dessa unidade. (Turnos fora do horário não contam.)
  Object.entries(locaisQueValem(ficha) || {}).forEach(([slot, local]) => {
    const unidadeDoTurno = porId(dados.unidades, local.unidadeId);
    if (!unidadeDoTurno) erros[`local-${slot}`] = 'Escolha a unidade deste turno.';
    else if (!local.setor) erros[`local-${slot}`] = 'Escolha o setor deste turno.';
    else if (!unidadeDoTurno.setores.includes(local.setor)) erros[`local-${slot}`] = 'Este setor não é da unidade escolhida.';
  });
  if (ficha.ses && ficha.ses.trabalha && vazio(ficha.ses.unidade)) erros.sesUnidade = 'Informe a unidade da SES.';

  if (mudouDeModuloComGrupos(dados, ficha)) {
    erros.moduloId = 'Este preceptor tem grupos nas escalas. Retire os grupos antes de mudar o módulo.';
  }
  return erros;
}

const crmJaUsado = (dados, ficha) =>
  dados.preceptores.some((outro) => outro.id !== ficha.id && String(outro.crm).trim() === String(ficha.crm).trim());

function mudouDeModuloComGrupos(dados, ficha) {
  const anterior = ficha.id && porId(dados.preceptores, ficha.id);
  if (!anterior || anterior.moduloId === ficha.moduloId) return false;
  return dados.alocacoes.some((a) => a.preceptorId === ficha.id);
}

// Grava a ficha (nova ou editada). Se o horário mudou e deixou turnos com grupo de fora, avisa.
export function salvarPreceptor(dados, ficha) {
  const erros = validarPreceptor(dados, ficha);
  if (Object.keys(erros).length) return { ok: false, dados, erros, motivo: 'Corrija os campos marcados.' };

  const novosDados = copiar(dados);
  const registro = { ...copiar(ficha), cpf: formatarCpf(ficha.cpf), crm: String(ficha.crm).trim() };
  // Guarda só os locais que valem (turno no horário e diferente do principal); sem nenhum, nem guarda o campo.
  const locais = locaisQueValem(registro);
  if (locais) registro.locais = locais;
  else delete registro.locais;
  if (registro.id) {
    const posicao = novosDados.preceptores.findIndex((p) => p.id === registro.id);
    novosDados.preceptores[posicao] = registro;
  } else {
    registro.id = novoId(novosDados.preceptores, 'p');
    novosDados.preceptores.push(registro);
  }

  const turnosFora = novosDados.alocacoes
    .filter((a) => a.preceptorId === registro.id && !registro.horario.includes(a.slot))
    .length;
  return {
    ok: true,
    dados: novosDados,
    id: registro.id,
    alerta: turnosFora ? `${turnosFora} turno(s) com grupo ficaram fora do novo horário. Eles aparecem no painel.` : null,
  };
}
