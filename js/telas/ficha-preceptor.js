// Ficha do preceptor: gaveta com o formulário de cadastro, para um preceptor novo ou já existente.
// Enquanto a ficha está aberta, o que a pessoa digita fica em ui.rascunho. Só vai para os dados ao salvar.
import { estado, aplicar, dadosNaTela } from '../estado.js';
import {
  DIAS, TURNOS, SLOTS, porId, rotuloSlot, salvarPreceptor, camposExigidos, camposParaOsOficios, locaisQueValem, TRATAMENTOS,
} from '../dominio/index.js';
import { gaveta, caixaDeAviso, opcoesDeModulo } from '../componentes.js';
import { escapar, plural, primeiraMaiuscula } from '../util.js';

// Abre a ficha do preceptor. Sem id, abre uma ficha em branco.
export function abrirFicha(preceptorId) {
  const { dados, ui } = estado;
  ui.rascunho = preceptorId ? structuredClone(porId(dados.preceptores, preceptorId)) : fichaEmBranco();
  ui.erros = {};
  ui.aviso = null;
}

// Preceptor novo começa no módulo do filtro da lista ou, sem filtro, no primeiro módulo do período escolhido.
function fichaEmBranco() {
  const { ui } = estado;
  const doPeriodo = dadosNaTela().modulos;
  const moduloId = doPeriodo.some((m) => m.id === ui.filtroModulo) ? ui.filtroModulo : doPeriodo[0].id;
  return {
    tratamento: '', nome: '', cpf: '', email: '', celular: '', fixo: '',
    graduacao: 'Medicina', crm: '', especialidade: '', matricula: '',
    endereco: '', bairro: '', cep: '', cidade: 'São Luís', uf: 'MA',
    moduloId,
    unidadeId: '',
    setor: '',
    horario: [],
    ses: { trabalha: false, unidade: '', dias: '', horario: '' },
  };
}

export function gavetaDaFicha() {
  const { dados, ui } = estado;
  const ficha = ui.rascunho;
  const erros = ui.erros;
  const existente = ficha.id && porId(dados.preceptores, ficha.id);
  const turnosComGrupo = existente ? dados.alocacoes.filter((a) => a.preceptorId === ficha.id).length : 0;
  const temErros = Object.keys(erros).length > 0;

  return gaveta({
    larga: true,
    sobretitulo: 'Ficha do preceptor',
    titulo: existente ? escapar(existente.nome) : 'Novo preceptor',
    subtitulo: existente ? `${plural(turnosComGrupo, 'turno com grupo', 'turnos com grupo')} no semestre` : '',
    conteudo: `
      ${temErros ? caixaDeAviso({ nivel: 'erro', texto: 'Corrija os campos marcados.' }, 'alert') : ''}
      <form id="form-ficha" data-form="salvar-preceptor" novalidate>
        <p class="dica">Os campos marcados “(para os ofícios)” não são obrigatórios para salvar, mas o ofício à Escola de Saúde Pública precisa deles.</p>
        ${secaoDadosPessoais(ficha, erros)}
        ${secaoFormacao(ficha, erros)}
        ${secaoEndereco(ficha, erros)}
        ${secaoCampoDeEstagio(dados, ficha, erros)}
        ${secaoVinculoComSes(ficha, erros)}
        <div class="acoes-form">
          <button type="submit" class="btn">Salvar ficha</button>
          <button type="button" class="btn sec" data-acao="fechar">Cancelar</button>
        </div>
      </form>`,
  });
}

// Partes do formulário

function secaoDadosPessoais(ficha, erros) {
  return `
    <fieldset>
      <legend>Dados pessoais</legend>
      <div class="campos">
        ${campoDeTratamento(ficha, erros)}
        ${campoDeTexto('nome', 'Nome completo', ficha.nome, erros, 'autocomplete="off" class="largo"')}
        ${campoDeTexto('cpf', 'CPF', ficha.cpf, erros, 'inputmode="numeric" placeholder="000.000.000-00"')}
        ${campoDeTexto('email', 'E-mail para contato', ficha.email, erros, 'type="email"')}
        ${campoDeTexto('celular', 'Telefone celular', ficha.celular, erros, 'inputmode="tel"')}
        ${campoDeTexto('fixo', 'Telefone fixo', ficha.fixo, erros, 'inputmode="tel"')}
      </div>
    </fieldset>`;
}

function secaoFormacao(ficha, erros) {
  return `
    <fieldset>
      <legend>Formação</legend>
      <div class="campos">
        ${campoDeTexto('graduacao', 'Graduação', ficha.graduacao, erros)}
        ${campoDeTexto('crm', 'Registro profissional (CRM-MA)', ficha.crm, erros, 'inputmode="numeric"')}
        ${campoDeTexto('especialidade', 'Especialidade lato sensu', ficha.especialidade, erros)}
        ${campoDeTexto('matricula', 'Matrícula Uniceuma', ficha.matricula, erros)}
      </div>
    </fieldset>`;
}

function secaoEndereco(ficha, erros) {
  return `
    <fieldset>
      <legend>Endereço</legend>
      <div class="campos">
        ${campoDeTexto('endereco', 'Endereço', ficha.endereco, erros, 'class="largo"')}
        ${campoDeTexto('bairro', 'Bairro', ficha.bairro, erros)}
        ${campoDeTexto('cep', 'CEP', ficha.cep, erros, 'inputmode="numeric"')}
        ${campoDeTexto('cidade', 'Cidade', ficha.cidade, erros)}
        ${campoDeTexto('uf', 'UF', ficha.uf, erros, 'maxlength="2"')}
      </div>
    </fieldset>`;
}

// Módulo, unidade, setor e horário de preceptoria.
// Mudar o módulo ou a unidade redesenha a ficha (a lista de setores depende da unidade).
function secaoCampoDeEstagio(dados, ficha, erros) {
  const modulo = porId(dados.modulos, ficha.moduloId) || dados.modulos[0];
  const unidade = porId(dados.unidades, ficha.unidadeId);

  const opcoesDeUnidade = dados.unidades
    .map((u) => opcao(u.id, `${escapar(u.nome)} · ${escapar(u.municipio)}`, ficha.unidadeId === u.id))
    .join('');
  const opcoesDeSetor = unidade
    ? unidade.setores.map((setor) => opcao(setor, escapar(setor), ficha.setor === setor)).join('')
    : '';

  return `
    <fieldset>
      <legend>Campo de estágio</legend>
      <div class="campos">
        ${campo('moduloId', 'Módulo', erros, `
          <select id="f-moduloId" name="moduloId" data-mudar="atualizar-ficha" ${exigido('moduloId')} ${marcarErro('moduloId', erros)}>
            ${opcoesDeModulo(dados, ficha.moduloId)}
          </select>`)}
        ${campo('unidadeId', 'Unidade concedente', erros, `
          <select id="f-unidadeId" name="unidadeId" data-mudar="atualizar-ficha" ${exigido('unidadeId')} ${marcarErro('unidadeId', erros)}>
            <option value="">Escolha</option>
            ${opcoesDeUnidade}
          </select>`)}
        ${campo('setor', 'Setor', erros, `
          <select id="f-setor" name="setor" ${unidade ? '' : 'disabled'} ${exigido('setor')} ${marcarErro('setor', erros)}>
            <option value="">${unidade ? 'Escolha' : 'Escolha a unidade antes'}</option>
            ${opcoesDeSetor}
          </select>`)}
      </div>
      ${gradeDeHorario(modulo, ficha, erros)}
      ${secaoLocaisPorTurno(dados, ficha, erros)}
    </fieldset>`;
}

// Turnos em que o preceptor atende fora da unidade principal. Com "Não", nada aparece (é o caso comum).
// Com "Sim", cada turno marcado no horário ganha unidade e setor; "Unidade principal" quer dizer sem exceção.
// ficha.locais existe (mesmo vazio) quando a resposta é "Sim".
function secaoLocaisPorTurno(dados, ficha, erros) {
  const variosLocais = ficha.locais !== undefined;
  const turnos = SLOTS.filter((slot) => ficha.horario.includes(slot));
  const linhas = turnos.map((slot) => {
    const nome = `local-${slot}`;
    const local = (ficha.locais || {})[slot] || {};
    const unidade = porId(dados.unidades, local.unidadeId);
    const turno = rotuloSlot(slot);
    const opcoesDeUnidade = dados.unidades.map((u) => opcao(u.id, escapar(u.nome), local.unidadeId === u.id)).join('');
    const opcoesDeSetor = unidade ? unidade.setores.map((s) => opcao(s, escapar(s), local.setor === s)).join('') : '';
    return `
      <div class="local-turno ${erros[nome] ? 'com-erro' : ''}">
        <span class="turno-nome" aria-hidden="true">${turno}</span>
        <label class="sr" for="f-${nome}-unidade">Unidade em ${turno}</label>
        <select id="f-${nome}-unidade" name="${nome}-unidade" data-mudar="atualizar-ficha" ${marcarErro(nome, erros)}>
          <option value="">Unidade principal</option>
          ${opcoesDeUnidade}
        </select>
        <label class="sr" for="f-${nome}-setor">Setor em ${turno}</label>
        <select id="f-${nome}-setor" name="${nome}-setor" ${unidade ? '' : 'disabled'} ${marcarErro(nome, erros)}>
          <option value="">${unidade ? 'Escolha o setor' : '—'}</option>
          ${opcoesDeSetor}
        </select>
        ${mensagemDeErro(nome, erros)}
      </div>`;
  }).join('');

  let lista = '';
  if (variosLocais) {
    lista = turnos.length
      ? `<p class="mudo">Escolha outra unidade só nos turnos em que ele não atende na unidade principal.</p>
        <div class="lista-locais">${linhas}</div>`
      : '<p class="mudo">Marque os turnos do horário primeiro.</p>';
  }
  return `
    <div class="radios" role="radiogroup" aria-labelledby="pergunta-varios-locais">
      <span id="pergunta-varios-locais">Atende em outro local em algum turno?</span>
      <label><input type="radio" id="f-varios-locais-nao" name="variosLocais" value="nao" ${variosLocais ? '' : 'checked'}
        data-mudar="atualizar-ficha"> Não</label>
      <label><input type="radio" id="f-varios-locais-sim" name="variosLocais" value="sim" ${variosLocais ? 'checked' : ''}
        data-mudar="atualizar-ficha"> Sim</label>
    </div>
    ${lista}`;
}

// Tabela de caixinhas: uma linha por turno (manhã, tarde), uma coluna por dia.
function gradeDeHorario(modulo, ficha, erros) {
  const linhas = TURNOS.map((turno) => {
    const caixas = DIAS.map((dia) => {
      const slot = `${dia.id}-${turno.id}`;
      return `
        <td>
          <label class="marca">
            <input type="checkbox" id="f-h-${slot}" name="horario" value="${slot}" ${ficha.horario.includes(slot) ? 'checked' : ''}
              data-mudar="atualizar-ficha">
            <span class="sr">${dia.nome} ${turno.apelido}</span>
          </label>
        </td>`;
    }).join('');
    return `
      <tr>
        <th scope="row">${primeiraMaiuscula(turno.apelido)}<span class="sub">${escapar(modulo.horarios[turno.id])}</span></th>
        ${caixas}
      </tr>`;
  }).join('');

  return `
    <div class="campo ${erros.horario ? 'com-erro' : ''}">
      <span class="rotulo" id="rotulo-horario">Horário de preceptoria${marcaDeObrigatorio('horario', { paraLeitor: true })}</span>
      <table class="grade-horario" aria-labelledby="rotulo-horario">
        <thead><tr><th></th>${DIAS.map((dia) => `<th scope="col">${dia.abreviado}</th>`).join('')}</tr></thead>
        <tbody>${linhas}</tbody>
      </table>
      ${mensagemDeErro('horario', erros)}
    </div>`;
}

// As opções Não/Sim têm id, para o foco voltar à opção marcada depois do redesenho (como em "Atende em outro
// local"), e a pergunta dá nome ao grupo de opções: o leitor de tela lê a pergunta junto com a opção.
function secaoVinculoComSes(ficha, erros) {
  const trabalha = ficha.ses.trabalha;
  const camposDaSes = `
    <div class="campos">
      ${campoDeTexto('sesUnidade', 'Unidade', ficha.ses.unidade, erros)}
      ${campoDeTexto('sesDias', 'Dias da semana', ficha.ses.dias, erros)}
      ${campoDeTexto('sesHorario', 'Horário de trabalho', ficha.ses.horario, erros)}
    </div>`;

  return `
    <fieldset>
      <legend>Vínculo com a SES</legend>
      <div class="radios" role="radiogroup" aria-labelledby="pergunta-ses">
        <span id="pergunta-ses">Trabalha em unidade de saúde da SES?</span>
        <label><input type="radio" id="f-ses-nao" name="ses" value="nao" ${trabalha ? '' : 'checked'} data-mudar="atualizar-ficha"> Não</label>
        <label><input type="radio" id="f-ses-sim" name="ses" value="sim" ${trabalha ? 'checked' : ''} data-mudar="atualizar-ficha"> Sim</label>
      </div>
      ${trabalha ? camposDaSes : ''}
    </fieldset>`;
}

// Peças de formulário

// Campos que a ficha exige para salvar (a mesma lista que a validação usa). A unidade da SES só aparece
// para quem trabalha na SES, e aí é exigida; por isso a lista inclui ela.
const EXIGIDOS = new Set(camposExigidos({ ses: { trabalha: true } }));
const exigido = (nome) => (EXIGIDOS.has(nome) ? 'aria-required="true"' : '');

// "(obrigatório)" ao lado do rótulo. Num campo, o leitor de tela já ouve "obrigatório" pelo aria-required,
// então o texto fica escondido dele para não repetir. Na grade de horário (que não é um campo só), ele lê o texto.
function marcaDeObrigatorio(nome, { paraLeitor = false } = {}) {
  if (!EXIGIDOS.has(nome)) return '';
  return ` <span class="pequeno"${paraLeitor ? '' : ' aria-hidden="true"'}>(obrigatório)</span>`;
}

// "(para os ofícios)" ao lado do rótulo: campos que não impedem salvar, mas que o ofício à Escola de Saúde Pública pede.
// O leitor de tela lê o texto (não há outro jeito de ele saber).
const PARA_OS_OFICIOS = new Set(camposParaOsOficios());
const marcaParaOsOficios = (nome) => (PARA_OS_OFICIOS.has(nome) ? ' <span class="pequeno">(para os ofícios)</span>' : '');

// Um campo com rótulo em cima e, se houver, a mensagem de erro embaixo.
function campo(nome, rotulo, erros, controle) {
  return `
    <div class="campo ${erros[nome] ? 'com-erro' : ''}">
      <label for="f-${nome}">${rotulo}${marcaDeObrigatorio(nome)}${marcaParaOsOficios(nome)}</label>
      ${controle}
      ${mensagemDeErro(nome, erros)}
    </div>`;
}

// "Dr." ou "Dra." antes do nome, como nos ofícios ("DRA. NOME"). Opcional: "Nenhum" deixa só o nome.
function campoDeTratamento(ficha, erros) {
  const escolhido = ficha.tratamento || '';
  const opcoes = [['', 'Nenhum'], ...TRATAMENTOS.map((t) => [t, t])]
    .map(([valor, texto]) => opcao(valor, texto, escolhido === valor)).join('');
  return campo('tratamento', 'Tratamento', erros,
    `<select id="f-tratamento" name="tratamento" ${marcarErro('tratamento', erros)}>${opcoes}</select>`);
}

function campoDeTexto(nome, rotulo, valor, erros, atributos = '') {
  const entrada = `<input id="f-${nome}" name="${nome}" value="${escapar(valor)}" ${exigido(nome)} ${marcarErro(nome, erros)} ${atributos}>`;
  return campo(nome, rotulo, erros, entrada);
}

// Uma opção de lista. O valor vem dos dados e é protegido aqui; o texto já deve vir escapado.
const opcao = (valor, texto, escolhida) => `<option value="${escapar(valor)}" ${escolhida ? 'selected' : ''}>${texto}</option>`;

const mensagemDeErro = (nome, erros) =>
  (erros[nome] ? `<span class="erro-campo" id="erro-${nome}">${escapar(erros[nome])}</span>` : '');

// Liga o campo à mensagem de erro, para o leitor de tela anunciar o problema.
const marcarErro = (nome, erros) => (erros[nome] ? `aria-invalid="true" aria-describedby="erro-${nome}"` : '');

// Lê o formulário e devolve a ficha preenchida.
function lerFormulario(form) {
  const rascunho = estado.ui.rascunho;
  const valores = new FormData(form);
  const valor = (nome) => String(valores.get(nome) || '').trim();
  // Os campos da SES só aparecem depois de marcar "Sim". Enquanto o campo não está na tela, vale o rascunho;
  // quando está, vale o que está escrito nele, mesmo vazio (assim, apagar um campo apaga de verdade).
  const daSes = (nome, doRascunho) => (valores.has(nome) ? valor(nome) : doRascunho);

  const ficha = {
    ...rascunho,
    tratamento: valor('tratamento'),
    nome: valor('nome'),
    cpf: valor('cpf'),
    email: valor('email'),
    celular: valor('celular'),
    fixo: valor('fixo'),
    graduacao: valor('graduacao'),
    crm: valor('crm'),
    especialidade: valor('especialidade'),
    matricula: valor('matricula'),
    endereco: valor('endereco'),
    bairro: valor('bairro'),
    cep: valor('cep'),
    cidade: valor('cidade'),
    uf: valor('uf').toUpperCase(),
    moduloId: valor('moduloId'),
    unidadeId: valor('unidadeId'),
    setor: valor('setor'),
    horario: valores.getAll('horario'),
    ses: valores.get('ses') === 'sim'
      ? {
        trabalha: true,
        unidade: daSes('sesUnidade', rascunho.ses.unidade),
        dias: daSes('sesDias', rascunho.ses.dias),
        horario: daSes('sesHorario', rascunho.ses.horario),
      }
      : { trabalha: false, unidade: '', dias: '', horario: '' },
    locais: valores.get('variosLocais') === 'sim' ? lerLocais(valores, rascunho.locais) : undefined,
  };

  // Se trocou de unidade, o setor escolhido antes pode não existir na nova.
  const unidade = porId(estado.dados.unidades, ficha.unidadeId);
  if (!unidade || !unidade.setores.includes(ficha.setor)) ficha.setor = '';
  return ficha;
}

// Local próprio de cada turno, como está na tela. O turno que não estava na tela (acabou de ser marcado)
// mantém o que havia no rascunho. "Unidade principal" (valor vazio) quer dizer sem exceção.
function lerLocais(valores, doRascunho = {}) {
  const locais = {};
  SLOTS.forEach((slot) => {
    const campoDaUnidade = `local-${slot}-unidade`;
    if (!valores.has(campoDaUnidade)) {
      if (doRascunho[slot]) locais[slot] = doRascunho[slot];
      return;
    }
    const unidadeId = String(valores.get(campoDaUnidade) || '');
    if (!unidadeId) return;
    const unidade = porId(estado.dados.unidades, unidadeId);
    const setor = String(valores.get(`local-${slot}-setor`) || '');
    // Se trocou a unidade do turno, o setor escolhido antes pode não existir na nova.
    locais[slot] = { unidadeId, setor: unidade && unidade.setores.includes(setor) ? setor : '' };
  });
  return locais;
}

// Antes de fechar a ficha: se o que está no formulário é diferente do que estava salvo, pergunta se pode descartar.
// O que foi digitado fica guardado no rascunho, então, se a pessoa desistir de fechar, tudo continua na tela.
export function podeFecharFicha() {
  const { ui } = estado;
  const form = document.getElementById('form-ficha');
  if (!ui.rascunho || !form) return true;
  ui.rascunho = lerFormulario(form);
  if (mesmaFicha(ui.rascunho, fichaOriginal(ui.rascunho))) return true;
  return window.confirm('Fechar a ficha sem salvar? O que você digitou será perdido.');
}

// O que estava salvo antes de abrir a ficha (ou a ficha em branco, para um preceptor novo).
const fichaOriginal = (ficha) => (ficha.id ? porId(estado.dados.preceptores, ficha.id) : fichaEmBranco());

const CAMPOS_DA_FICHA = [
  'tratamento', 'nome', 'cpf', 'email', 'celular', 'fixo', 'graduacao', 'crm', 'especialidade', 'matricula',
  'endereco', 'bairro', 'cep', 'cidade', 'uf', 'moduloId', 'unidadeId', 'setor',
];

// Compara duas fichas como a pessoa vê: sem os espaços nas pontas e sem ligar para a ordem dos turnos marcados.
function mesmaFicha(a, b) {
  const texto = (valor) => String(valor ?? '').trim();
  const turnos = (ficha) => [...(ficha.horario || [])].sort().join(',');
  const ses = (ficha) => [ficha.ses?.trabalha ? 'sim' : 'não', ficha.ses?.unidade, ficha.ses?.dias, ficha.ses?.horario].map(texto).join('|');
  // Locais por turno: só os que valem (turno no horário e diferente do principal), na ordem dos turnos.
  const locais = (ficha) => {
    const valem = locaisQueValem(ficha) || {};
    return SLOTS.filter((slot) => valem[slot]).map((slot) => `${slot}:${valem[slot].unidadeId}:${valem[slot].setor}`).join('|');
  };
  return CAMPOS_DA_FICHA.every((campo) => texto(a[campo]) === texto(b[campo]))
    && turnos(a) === turnos(b)
    && ses(a) === ses(b)
    && locais(a) === locais(b);
}

// Depois de redesenhar, leva o cursor para o primeiro campo com erro.
function focarPrimeiroErro() {
  const campoComErro = document.querySelector('.gaveta [aria-invalid="true"]');
  if (campoComErro) campoComErro.focus();
}

export const acoes = {
  'novo-preceptor'() {
    abrirFicha(null);
  },
  'abrir-ficha'(botao) {
    abrirFicha(botao.dataset.id);
  },
  // Módulo, unidade ou SES mudou: guarda o que já foi digitado e redesenha a ficha.
  'atualizar-ficha'(campoAlterado) {
    estado.ui.rascunho = lerFormulario(campoAlterado.form);
  },
  'salvar-preceptor'(form) {
    const ficha = lerFormulario(form);
    const resultado = salvarPreceptor(estado.dados, ficha);
    if (!resultado.ok) {
      estado.ui.rascunho = ficha;
      estado.ui.erros = resultado.erros;
      return focarPrimeiroErro;
    }
    estado.ui.rascunho = null;
    estado.ui.erros = {};
    aplicar(resultado, `Ficha de ${ficha.nome} salva.`);
    return undefined;
  },
};
