// Aba "Ofícios": os ofícios administrativos, com prévia, PDF/Word e histórico de emissões. Três modelos:
//   autorização de estágio (arquivo 2, A4 em pé) e solicitação à Secretaria Municipal (arquivo 4, A4 deitado,
//   com a tabela dos alunos do grupo): cada opção é um grupo com um preceptor e um local;
//   solicitação à Escola de Saúde Pública (arquivo 3, várias folhas): cada opção é um preceptor, com todos os grupos
//   dele no semestre. Na prévia, o CPF aparece mascarado; só o arquivo baixado leva o CPF completo.
import { estado, aplicar, dadosNaTela } from '../estado.js';
import {
  candidatosDeOficio, emitirOficio, moduloDaTurma, oficiosEmitidos, porId, rascunhoDeOficio, validarOficio,
  oficioParaExportacao, MODELO_AUTORIZACAO, MODELO_SOLICITACAO_MUNICIPAL, MODELO_SOLICITACAO_ESCOLA,
  preceptoresDaSolicitacao, rascunhoDaSolicitacaoAEscola, mascararCpf,
} from '../dominio/index.js';
import {
  nomeDoOficioAdministrativo, oficioAdministrativoEmDocx, oficioAdministrativoEmPdf, trechosDoCorpoDoOficio,
  trechosDaSolicitacao, tabelaDaSolicitacao, linhasDoCabecalhoDaSolicitacao, numeroDaSolicitacao,
  localEDataDaSolicitacao, assinaturasDaSolicitacao, blocosDaSolicitacaoAEscola,
} from '../exportar/oficio-administrativo.js';
import { baixarArquivo, seletorDeRodizio, seletor, focarBotaoMarcado, rolarAte, botaoDoTamanhoDaFolha } from '../componentes.js';
import { escapar, hoje, agora } from '../util.js';

const FORMATOS = {
  pdf: { extensao: 'pdf', tipo: 'application/pdf', montar: oficioAdministrativoEmPdf },
  docx: { extensao: 'docx', tipo: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', montar: oficioAdministrativoEmDocx },
};

const MODELOS = [
  { id: MODELO_AUTORIZACAO, texto: 'Autorização de estágio' },
  { id: MODELO_SOLICITACAO_MUNICIPAL, texto: 'Solicitação à Secretaria Municipal' },
  { id: MODELO_SOLICITACAO_ESCOLA, texto: 'Solicitação à Escola de Saúde Pública' },
];
const modeloEscolhido = (ui) => (MODELOS.some((m) => m.id === ui.oficio.modelo) ? ui.oficio.modelo : MODELO_AUTORIZACAO);

// Os campos do formulário de cada modelo, em grupos: [legenda, [[campo, rótulo, atributos], ...]].
const NUMERO = 'type="number" min="0" step="1"';
const FORMULARIOS = {
  [MODELO_AUTORIZACAO]: [
    ['Identificação e destinatário', [
      ['numero', 'Número', 'placeholder="031/2026"'], ['data', 'Data do ofício', 'type="date"'], ['cidade', 'Cidade de emissão'],
      ['uf', 'UF', 'maxlength="2"'], ['destinatarioOrgao', 'Órgão destinatário', 'class="largo"'], ['destinatarioNome', 'Responsável'],
      ['destinatarioCargo', 'Cargo do responsável'], ['saudacao', 'Saudação'], ['assunto', 'Assunto', 'class="largo"'],
    ]],
    ['Dados do estágio', [
      ['modalidade', 'Modalidade'], ['curso', 'Curso'], ['periodo', 'Período'], ['unidade', 'Unidade de saúde', 'class="largo"'],
      ['setor', 'Setor'], ['preceptor', 'Preceptor'], ['crm', 'Registro profissional'], ['inicio', 'Início', 'type="date"'],
      ['fim', 'Término', 'type="date"'], ['totalAlunos', 'Quantidade de alunos', 'type="number" min="1" step="1"'], ['turno', 'Turno'],
    ]],
    ['Seguro e assinaturas', [
      ['seguradora', 'Seguradora', 'class="largo"'], ['apolice', 'Número da apólice'], ['vencimento', 'Vencimento da apólice', 'type="date"'],
      ['coordenador', 'Coordenador do curso'], ['cargoCoordenador', 'Cargo do coordenador', 'class="largo"'],
    ]],
  ],
  [MODELO_SOLICITACAO_MUNICIPAL]: [
    ['Identificação e destinatário', [
      ['numero', 'Número', 'placeholder="031/2026"'], ['data', 'Data do ofício', 'type="date"'], ['cidade', 'Cidade de emissão'],
      ['remetente', 'Remetente (Da:)'], ['destinatarioOrgao', 'Destinatário (Para:)', 'class="largo"'], ['saudacao', 'Saudação', 'class="largo"'],
    ]],
    ['Dados do estágio', [
      ['curso', 'Curso'], ['periodo', 'Período'], ['modulo', 'Módulo'], ['grupo', 'Grupo'], ['unidade', 'Unidade de saúde', 'class="largo"'],
      ['preceptor', 'Preceptor (com Dr. ou Dra.)'], ['crm', 'CRM'], ['rqe', 'RQE (se tiver)'], ['inicio', 'Início', 'type="date"'],
      ['fim', 'Término', 'type="date"'], ['dias', 'Dias das atividades'], ['turno', 'Turno'], ['horario', 'Horário'],
    ]],
    ['Carga horária, seguro e assinaturas', [
      ['cargaTotal', 'Carga horária total do módulo (h)', NUMERO], ['cargaMatutina', 'Carga com o preceptor, manhã (h)', NUMERO],
      ['cargaVespertina', 'Carga com o preceptor, tarde (h)', NUMERO], ['seguradora', 'Seguradora'], ['apolice', 'Número da apólice'],
      ['cargoCoordenador', 'Cargo na 1ª assinatura'], ['cargoCoordenadorEstagio', 'Cargo na 2ª assinatura'],
    ]],
  ],
  [MODELO_SOLICITACAO_ESCOLA]: [
    ['Carta', [
      ['numero', 'Número', 'placeholder="031/2026"'], ['data', 'Data do ofício', 'type="date"'], ['cidade', 'Cidade de emissão'],
      ['uf', 'UF', 'maxlength="2"'], ['destinatarioOrgao', 'Destinatário', 'class="largo"'], ['assunto', 'Assunto', 'class="largo"'],
      ['saudacao', 'Saudação'],
    ]],
    ['Dados do estágio', [
      ['curso', 'Curso'], ['periodo', 'Período'], ['turnoDoCurso', 'Turno do curso'], ['modulo', 'Módulo (disciplina)'], ['ano', 'Ano'],
      ['unidade', 'Unidade concedente', 'class="largo"'], ['setores', 'Setores', 'class="largo"'], ['preceptor', 'Preceptor'], ['crm', 'CRM'],
      ['rqe', 'RQE (se tiver)'], ['inicio', 'Início', 'type="date"'], ['fim', 'Término', 'type="date"'], ['diasManha', 'Dias de manhã'],
      ['horarioManha', 'Horário da manhã'], ['diasTarde', 'Dias de tarde'], ['horarioTarde', 'Horário da tarde'],
    ]],
    ['Kit, seguro e assinaturas', [
      ['portaria', 'Portaria da SES/MA (número, data e artigo)', 'class="largo"'], ['kitTexto', 'Kit estágio'],
      ['apolice', 'Número da apólice'], ['seguradora', 'Seguradora'], ['vencimento', 'Vencimento da apólice', 'type="date"'],
      ['emailContato', 'E-mail de contato', 'type="email"'], ['cargoCoordenadorEstagio', 'Cargo na 1ª assinatura'],
      ['cargoCoordenador', 'Cargo na 2ª assinatura'],
    ]],
  ],
};
const camposDoFormulario = (modelo) => FORMULARIOS[modelo].flatMap(([, campos]) => campos.map(([nome]) => nome));
// O kit no formulário: um item por linha, "material | quantidade e local de entrega".
const kitEmTexto = (kit) => (kit || []).map((item) => `${item.material} | ${item.quantidade}`).join('\n');
const kitDoTexto = (texto) => String(texto || '').split('\n').map((linha) => linha.split('|'))
  .map(([material, ...resto]) => ({ material: (material || '').trim(), quantidade: resto.join('|').trim() }))
  .filter((item) => item.material);
const CAMPOS_NUMERICOS = new Set(['totalAlunos', 'cargaTotal', 'cargaMatutina', 'cargaVespertina']);

const dataLonga = (data) => {
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const [ano, mes, dia] = String(data || '').split('-').map(Number);
  return ano && mes && dia ? `${dia} de ${meses[mes - 1]} de ${ano}` : String(data || '');
};
const dataCurta = (data) => String(data || '').split('-').reverse().join('/');

function gruposComOficio(dados, rodizioId) {
  return dados.grupos
    .filter((grupo) => candidatosDeOficio(dados, rodizioId, grupo.id).length)
    .sort((a, b) => a.turmaId.localeCompare(b.turmaId, 'pt-BR') || a.numero - b.numero);
}

function selecaoDaEscola(dados, ui) {
  const preceptores = preceptoresDaSolicitacao(dados);
  const preceptor = preceptores.find((p) => p.id === ui.oficio.preceptorId) || preceptores[0] || null;
  if (!preceptor) return { modelo: MODELO_SOLICITACAO_ESCOLA, preceptores, preceptor, rascunho: null };
  const fresco = rascunhoDaSolicitacaoAEscola(dados, { preceptorId: preceptor.id, data: hoje() });
  const salvo = ui.oficio.rascunho;
  const editado = salvo && salvo.modelo === MODELO_SOLICITACAO_ESCOLA && salvo.preceptorId === preceptor.id
    ? Object.fromEntries([...camposDoFormulario(MODELO_SOLICITACAO_ESCOLA).filter((nome) => nome !== 'kitTexto'), 'kit']
      .map((nome) => [nome, salvo[nome]]))
    : {};
  return { modelo: MODELO_SOLICITACAO_ESCOLA, preceptores, preceptor, rascunho: { ...fresco, ...editado } };
}

function selecao(dados, ui) {
  if (modeloEscolhido(ui) === MODELO_SOLICITACAO_ESCOLA) return selecaoDaEscola(dados, ui);
  const grupos = gruposComOficio(dados, ui.rodizioId);
  const grupo = grupos.find((item) => item.id === ui.oficio.grupoId) || grupos[0] || null;
  const candidatos = grupo ? candidatosDeOficio(dados, ui.rodizioId, grupo.id) : [];
  const candidato = candidatos.find((item) => item.id === ui.oficio.candidatoId) || candidatos[0] || null;
  const modelo = modeloEscolhido(ui);
  const salvo = ui.oficio.rascunho;
  const pertenceASelecao = salvo && salvo.rodizioId === ui.rodizioId && salvo.grupoId === grupo?.id
    && salvo.candidatoId === candidato?.id && salvo.modelo === modelo;
  const rascunho = pertenceASelecao
    ? salvo
    : rascunhoDeOficio(dados, {
      rodizioId: ui.rodizioId, grupoId: grupo?.id || '', candidatoId: candidato?.id || null, data: hoje(), modelo,
    });
  return { grupos, grupo, candidatos, candidato, rascunho, modelo };
}

function rotuloDoGrupo(dados, grupo, rodizioId) {
  const turma = porId(dados.turmas, grupo.turmaId);
  const modulo = porId(dados.modulos, moduloDaTurma(dados, rodizioId, grupo.turmaId));
  return `${grupo.id} · ${turma?.nome || grupo.turmaId}${modulo ? ` · ${modulo.nome}` : ''}`;
}

const opcoes = (lista, valor, rotulo) => lista.map((item) =>
  `<option value="${escapar(item.id)}" ${item.id === valor ? 'selected' : ''}>${escapar(rotulo(item))}</option>`).join('');

const seletorDoModelo = (modelo) => `
        <div class="campo-inline modelo-do-oficio"><span class="mudo" aria-hidden="true">Modelo</span>${seletor({
  acao: 'escolher-modelo-do-oficio', rotulo: 'Modelo do ofício', marcado: modelo, opcoes: MODELOS,
})}</div>`;

// O cabeçalho da aba, igual nos três modelos: o título, o que a aba faz e o atalho para o histórico de emissões,
// que fica no fim da página. Ao lado, o seletor de rodízio (a solicitação à Escola não tem: ela vale para o semestre).
function cabecalhoDosOficios(dados, aoLado = '') {
  const total = emitidosDoPeriodo(dados).length;
  return `
      <div class="cab-secao">
        <div>
          <h2>Ofícios</h2>
          <p class="mudo">Autorizações e solicitações de estágio, preenchidas a partir dos grupos, preceptores e locais da escala.</p>
          <p class="oficio-atalho"><button type="button" class="link" data-acao="ir-ao-historico">Histórico de emissões (${total})</button></p>
        </div>
        ${aoLado}
      </div>`;
}

// A solicitação à Escola: escolhe-se o preceptor; o ofício junta todos os grupos dele no semestre.
function telaDaEscola(dados, ui) {
  const { preceptores, preceptor, rascunho, modelo } = selecaoDaEscola(dados, ui);
  const cabecalho = cabecalhoDosOficios(dados);
  if (!preceptor) {
    return `
    <section class="secao oficio-controles">${cabecalho}
      <div class="ferramentas">${seletorDoModelo(modelo)}</div>
      <div class="aviso" role="status">Nenhum preceptor deste período tem grupos no semestre. Monte a escala antes de preparar este ofício.</div>
    </section>
    ${historico(dados)}`;
  }
  return `
    <section class="secao oficio-controles">${cabecalho}
      <div class="ferramentas">
        ${seletorDoModelo(modelo)}
        <div class="campo-inline cresce lista-larga"><label for="oficio-preceptor">Preceptor</label>
          <select id="oficio-preceptor" data-mudar="escolher-preceptor-do-oficio">
            ${opcoes(preceptores, preceptor.id, (item) => `${item.nome} · ${item.unidade} · ${item.totalGrupos} ${item.totalGrupos === 1 ? 'grupo' : 'grupos'}`)}
          </select>
        </div>
      </div>
      ${faltasDoCadastro(rascunho)}
      <p class="dica">Um ofício por preceptor, com todos os grupos dele no semestre: a carta, o kit estágio, a ficha do docente com os dados do estágio e a relação de alunos por grupo.</p>
    </section>
    ${formulario(rascunho, ui.oficio.erros || {})}
    <section class="secao oficio-admin-previa">
      <div class="cab-secao"><div><h3 id="previa-do-oficio" tabindex="-1">Prévia</h3><p class="mudo">Solicitação à Escola de Saúde Pública, em várias folhas. Aqui o CPF aparece mascarado; no PDF e no Word ele sai completo, como a Escola pede.</p></div>${botaoDoTamanhoDaFolha(ui.folhasEmTamanhoReal)}</div>
      <div class="folhas${ui.folhasEmTamanhoReal ? ' tamanho-real' : ''}">${previaDaEscola(rascunho)}</div>
    </section>
    ${historico(dados)}`;
}

export function telaOficiosAdministrativos() {
  const dados = dadosNaTela();
  const { ui } = estado;
  if (modeloEscolhido(ui) === MODELO_SOLICITACAO_ESCOLA) return telaDaEscola(dados, ui);
  const { grupos, grupo, candidatos, candidato, rascunho, modelo } = selecao(dados, ui);
  if (!grupo || !candidato) return semCandidatos(dados, ui);
  const solicitacao = modelo === MODELO_SOLICITACAO_MUNICIPAL;

  const seletorDoGrupo = `
    <div class="campo-inline cresce"><label for="oficio-grupo">Grupo</label>
      <select id="oficio-grupo" data-mudar="escolher-grupo-do-oficio-administrativo">
        ${opcoes(grupos, grupo.id, (item) => rotuloDoGrupo(dados, item, ui.rodizioId))}
      </select>
    </div>`;
  const seletorDoDestino = `
    <div class="campo-inline cresce lista-larga"><label for="oficio-candidato">Preceptor e local</label>
      <select id="oficio-candidato" data-mudar="escolher-candidato-do-oficio">
        ${opcoes(candidatos, candidato.id, (item) => `${item.preceptor} · ${item.unidade} · ${item.setor} · ${item.turno}`)}
      </select>
    </div>`;

  return `
    <section class="secao oficio-controles">${cabecalhoDosOficios(dados, seletorDeRodizio(dados, ui.rodizioId))}
      <div class="ferramentas">
        ${seletorDoModelo(modelo)}
        ${seletorDoGrupo}${seletorDoDestino}
      </div>
      <p class="dica">Cada opção corresponde a uma preceptoria em um local. Se o grupo atuar com mais de um preceptor ou unidade, emita um ofício para cada opção.</p>
    </section>
    ${formulario(rascunho, ui.oficio.erros || {})}
    <section class="secao oficio-admin-previa">
      <div class="cab-secao"><div><h3 id="previa-do-oficio" tabindex="-1">Prévia</h3><p class="mudo">${solicitacao
    ? 'Solicitação à Secretaria Municipal, em folha deitada. Os alunos vêm do grupo, no cadastro.'
    : 'Modelo de autorização para estágio.'}</p></div>${botaoDoTamanhoDaFolha(ui.folhasEmTamanhoReal)}</div>
      <div class="folhas${ui.folhasEmTamanhoReal ? ' tamanho-real' : ''}">${solicitacao ? previaDaSolicitacao(rascunho) : previa(rascunho)}</div>
    </section>
    ${historico(dados)}`;
}

function semCandidatos(dados, ui) {
  return `
    <section class="secao oficio-controles">${cabecalhoDosOficios(dados, seletorDeRodizio(dados, ui.rodizioId))}
      <div class="ferramentas">${seletorDoModelo(modeloEscolhido(ui))}</div>
      <div class="aviso" role="status">Ainda não há grupo com preceptor alocado neste rodízio. Monte a escala antes de preparar os ofícios.</div>
    </section>
    ${historico(dados)}`;
}

function marcarErro(nome, erros) {
  return erros[nome] ? `aria-invalid="true" aria-describedby="erro-of-${nome}"` : '';
}

function campo(nome, rotulo, valor, erros, atributos = '') {
  return `
    <div class="campo ${erros[nome] ? 'com-erro' : ''}">
      <label for="of-${nome}">${rotulo}</label>
      <input id="of-${nome}" name="${nome}" value="${escapar(valor)}" ${marcarErro(nome, erros)} ${atributos}>
      ${erros[nome] ? `<span class="erro-campo" id="erro-of-${nome}">${escapar(erros[nome])}</span>` : ''}
    </div>`;
}

function avisoDaEscola(rascunho) {
  return `<p class="dica">Os dados do preceptor (CPF, endereço, telefones, e-mail e o vínculo com a SES) vêm da ficha dele, e a relação traz os
      ${Number(rascunho.totalAlunos) || 0} alunos dos ${Number(rascunho.totalGrupos) || 0} grupos do semestre, com nome, matrícula e CPF, tirados do cadastro.</p>`;
}

// O que falta no cadastro para o ofício da Escola sair (a ficha do preceptor, o CPF dos alunos). Aparece no alto, logo
// ao escolher o preceptor, com o atalho para a ficha. Os campos do formulário são conferidos ao baixar ou emitir.
const FALTAS_DO_CADASTRO = ['docente', 'grupos', 'alunos'];
function faltasDoCadastro(rascunho) {
  const erros = validarOficio(rascunho);
  const textos = FALTAS_DO_CADASTRO.map((chave) => erros[chave]).filter(Boolean);
  if (!textos.length) return '';
  const botao = erros.docente
    ? `<button type="button" class="link" data-acao="abrir-ficha" data-id="${escapar(rascunho.preceptorId)}">Abrir a ficha do preceptor</button>`
    : '';
  return `<div class="aviso aviso oficio-problemas" id="problemas-do-oficio" tabindex="-1">${textos.map((texto) => `<span>${escapar(texto)}</span>`).join('')}${botao}</div>`;
}

// A mensagem do topo quando o ofício não pode sair. Campo errado fica marcado no formulário; o resto (o que falta na
// ficha do preceptor ou no cadastro dos alunos) não é campo, então vai escrito, para a pessoa saber o que corrigir.
function mensagemDosErros(erros, modelo, inicio) {
  const doFormulario = new Set(camposDoFormulario(FORMULARIOS[modelo] ? modelo : MODELO_AUTORIZACAO));
  const marcados = Object.keys(erros).filter((chave) => doFormulario.has(chave));
  const escritos = Object.keys(erros).filter((chave) => !doFormulario.has(chave)).map((chave) => erros[chave]);
  const campos = marcados.length ? [escritos.length ? 'Corrija também os campos marcados.' : 'Corrija os campos marcados.'] : [];
  return [inicio, ...escritos, ...campos].join(' ');
}

function campoDoKit(rascunho) {
  return `
    <div class="campo">
      <label for="of-kitTexto">Kit estágio: um item por linha, "material | quantidade e local de entrega"</label>
      <textarea id="of-kitTexto" name="kitTexto" class="largo" rows="8">${escapar(kitEmTexto(rascunho.kit))}</textarea>
    </div>`;
}

function formulario(rascunho, erros) {
  const solicitacao = rascunho.modelo === MODELO_SOLICITACAO_MUNICIPAL;
  const escola = rascunho.modelo === MODELO_SOLICITACAO_ESCOLA;
  const grupos = FORMULARIOS[escola ? MODELO_SOLICITACAO_ESCOLA : solicitacao ? MODELO_SOLICITACAO_MUNICIPAL : MODELO_AUTORIZACAO];
  const fieldsets = grupos.map(([legenda, campos], i) => `
        <fieldset><legend>${legenda}</legend>
          ${!solicitacao && !escola && i === grupos.length - 1 ? `<label class="oficio-seguro"><input type="checkbox" name="temSeguro" ${rascunho.temSeguro ? 'checked' : ''}> Há apólice de seguro</label>` : ''}
          <div class="campos">
            ${campos.map(([nome, rotulo, atributos = '']) => (nome === 'kitTexto' ? campoDoKit(rascunho) : campo(nome, rotulo, rascunho[nome], erros, atributos))).join('')}
          </div>
          ${solicitacao && i === 1 ? `<p class="dica">A tabela do ofício traz os ${(rascunho.alunos || []).length} alunos do grupo ${escapar(rascunho.grupo)}, com nome e R.A., tirados do cadastro.${erros.alunos ? ` <span class="erro-campo">${escapar(erros.alunos)}</span>` : ''}</p>` : ''}
          ${escola && i === 1 ? avisoDaEscola(rascunho) : ''}
        </fieldset>`).join('');
  return `
    <section class="secao oficio-controles oficio-admin-form">
      <div><h3>Dados do ofício</h3><p class="mudo">Revise os campos antes de baixar ou registrar a emissão.</p></div>
      <form id="form-oficio-administrativo" data-form="atualizar-previa-do-oficio" novalidate>
        ${fieldsets}
        <div class="oficio-botoes">
          <button type="submit" class="btn sec">Atualizar prévia</button>
          <button type="button" class="btn" data-acao="emitir-oficio-administrativo">Emitir e registrar</button>
          <button type="button" class="btn sec" data-acao="baixar-oficio-administrativo" data-formato="pdf">Baixar PDF</button>
          <button type="button" class="btn sec" data-acao="baixar-oficio-administrativo" data-formato="docx">Baixar Word</button>
          ${escola ? '' : '<button type="button" class="btn sec" data-acao="imprimir-oficio-administrativo">Imprimir</button>'}
        </div>
        ${escola ? '<p class="dica">Para imprimir, baixe o PDF e imprima por ele: a prévia mostra o CPF mascarado.</p>' : ''}
      </form>
    </section>`;
}

function previa(oficio) {
  const corpo = trechosDoCorpoDoOficio(oficio).map((trecho) =>
    trecho.negrito ? `<strong>${escapar(trecho.texto)}</strong>` : escapar(trecho.texto)).join('');
  return `
    <article class="folha folha-oficio-admin" aria-label="Prévia do ofício ${escapar(oficio.numero)}">
      <img src="img/logo-ceuma.png" alt="Logo do CEUMA" class="oficio-admin-logo">
      <p>Ofício Nº ${escapar(oficio.numero)}</p>
      <p class="oficio-admin-data">${escapar(oficio.cidade)} (${escapar(oficio.uf)}), ${escapar(dataLonga(oficio.data))}</p>
      <div class="oficio-admin-destinatario">
        <p>${escapar(oficio.destinatarioOrgao)}</p>
        <p>${escapar(oficio.destinatarioNome)} — ${escapar(oficio.destinatarioCargo)}</p>
      </div>
      <p class="oficio-admin-assunto">Assunto: ${escapar(oficio.assunto)}</p>
      <p>${escapar(oficio.saudacao)}</p>
      <p class="oficio-admin-corpo">${corpo}</p>
      <div class="oficio-admin-seguro">
        <p>SEGURADORA:</p>
        <p>${oficio.temSeguro ? '☒' : '☐'} SIM</p>
        ${oficio.temSeguro ? `<p>Seguradora ${escapar(oficio.seguradora)}, ${escapar(oficio.apolice)}, vencimento em ${escapar(dataCurta(oficio.vencimento))}.</p>` : ''}
        <p>${oficio.temSeguro ? '☐' : '☒'} NÃO</p>
        <p>Informamos que os profissionais residentes são assegurados pelo INSS, portanto não terão apólice de seguro.</p>
      </div>
      ${assinatura(oficio.coordenador, oficio.cargoCoordenador)}
      ${assinatura(oficio.destinatarioNome, oficio.destinatarioCargo)}
    </article>`;
}

// A prévia da solicitação: as mesmas partes do PDF e do Word (js/exportar/oficio-administrativo.js), em folha deitada.
function previaDaSolicitacao(oficio) {
  const corpo = trechosDaSolicitacao(oficio).map((trecho) =>
    (trecho.negrito ? `<strong>${escapar(trecho.texto)}</strong>` : escapar(trecho.texto))).join('');
  const tabela = tabelaDaSolicitacao(oficio);
  const celulasDoCabecalho = tabela.cabecalho.map((linhas, c) => `<th scope="col">${linhas.map((linha, i) =>
    `<p>${c > 0 && i === 0 ? `<strong>${escapar(linha)}</strong>` : escapar(linha)}</p>`).join('')}</th>`).join('');
  const turno = (linhas) => `<td rowspan="${Math.max(1, tabela.alunos.length)}" class="solicitacao-turno">${linhas.map((linha) => `<p>${escapar(linha)}</p>`).join('')}</td>`;
  const linhas = (tabela.alunos.length ? tabela.alunos : [['', 'NENHUM ALUNO NESTE GRUPO', '', '', '']]).map((aluno, i) => `
        <tr>
          <td class="solicitacao-n">${escapar(aluno[0])}</td><td class="solicitacao-nome">${escapar(aluno[1])}</td>
          <td class="solicitacao-ra">${escapar(aluno[2])}</td><td>${escapar(aluno[3])}</td><td>${escapar(aluno[4])}</td>
          ${i === 0 ? turno(tabela.matutino) + turno(tabela.vespertino) : ''}
        </tr>`).join('');
  const assinaturas = assinaturasDaSolicitacao(oficio).map((bloco) => `
      <div class="solicitacao-assinatura" style="left: calc(25mm + ${(bloco.x * 25.4 / 72).toFixed(1)}mm); width: ${(bloco.largura * 25.4 / 72).toFixed(1)}mm">
        ${bloco.linhas.map((linha) => `<p>${escapar(linha) || '&nbsp;'}</p>`).join('')}
      </div>`).join('');
  return `
    <article class="folha folha-deitada folha-solicitacao" aria-label="Prévia do ofício ${escapar(oficio.numero)}">
      <header class="solicitacao-cabecalho">
        <img src="img/logo-ceuma.png" alt="Logo do CEUMA" class="oficio-admin-logo solicitacao-logo">
        ${linhasDoCabecalhoDaSolicitacao(oficio).map((linha) => `<p><strong>${escapar(linha)}</strong></p>`).join('')}
      </header>
      <p class="solicitacao-numero"><strong>${escapar(numeroDaSolicitacao(oficio))}</strong><span>${escapar(localEDataDaSolicitacao(oficio))}</span></p>
      <p><strong>Da: ${escapar(String(oficio.remetente || '').toLocaleUpperCase('pt-BR'))}</strong></p>
      <p>Para: <strong>${escapar(String(oficio.destinatarioOrgao || '').toLocaleUpperCase('pt-BR'))}</strong></p>
      <p class="solicitacao-justificado">${escapar(oficio.saudacao)}</p>
      <p class="solicitacao-justificado">${corpo}</p>
      <table class="solicitacao-tabela">
        <colgroup><col style="width: 17mm"><col style="width: 77.1mm"><col style="width: 22.6mm"><col style="width: 32.9mm"><col style="width: 32.9mm"><col style="width: 29.9mm"><col style="width: 39.9mm"></colgroup>
        <thead><tr>${celulasDoCabecalho}</tr></thead>
        <tbody>${linhas}</tbody>
      </table>
      <div class="solicitacao-assinaturas">${assinaturas}</div>
      <p class="solicitacao-pagina" aria-hidden="true">1</p>
    </article>`;
}

const ALINHAMENTOS = { meio: 'center', direita: 'right', justificado: 'justify', esquerda: 'left' };
const emMm = (pontos) => (pontos * 25.4 / 72).toFixed(2);
const trechosEmHtml = (trechos) => trechos.map((t) => (t.negrito ? `<strong>${escapar(t.texto)}</strong>` : escapar(t.texto))).join('');
const LARGURA_UTIL_DA_ESCOLA = 210 - 22.5 - 19.9; // mm
const ALTURA_UTIL_DA_ESCOLA = 297 - 31.1 - 17.5; // mm

// Um bloco (js/exportar/oficio-administrativo.js) em HTML. Os estilos são só medidas calculadas aqui.
function blocoEmHtml(bloco) {
  if (bloco.tipo === 'espaco') return `<div class="escola-espaco" style="height: ${(bloco.linhas * 12 * 1.2 * 25.4 / 72).toFixed(1)}mm"></div>`;
  if (bloco.tipo === 'paragrafo') {
    const estilo = [`font-size: ${bloco.tamanho}pt`, `text-align: ${ALINHAMENTOS[bloco.alinhar || 'esquerda']}`,
      `line-height: ${(1.2 * (bloco.entrelinha || 1)).toFixed(2)}`, bloco.recuo ? `text-indent: ${emMm(bloco.recuo)}mm` : '',
      bloco.recuoEsquerdo ? `margin-left: ${emMm(bloco.recuoEsquerdo)}mm` : ''].filter(Boolean).join('; ');
    return `<p style="${estilo}">${trechosEmHtml(bloco.trechos)}</p>`;
  }
  const total = bloco.colunas.reduce((soma, coluna) => soma + coluna, 0);
  const fator = total > LARGURA_UTIL_DA_ESCOLA ? LARGURA_UTIL_DA_ESCOLA / total : 1;
  const linhas = bloco.linhas.map((linha) => `<tr${linha.alturaMinima ? ` style="height: ${emMm(linha.alturaMinima)}mm"` : ''}>${linha.celulas.map((celula) => {
    const estilo = [`text-align: ${ALINHAMENTOS[celula.alinhar || 'esquerda']}`, `padding-left: ${(1.9 + Number(emMm(celula.recuoEsquerdo || 0))).toFixed(2)}mm`,
      celula.tamanho ? `font-size: ${celula.tamanho}pt` : ''].filter(Boolean).join('; ');
    return `<td${celula.colunas > 1 ? ` colspan="${celula.colunas}"` : ''}${celula.fundo ? ' class="escola-fundo"' : ''} style="${estilo}">${celula.paragrafos
      .map((p) => `<p${p.alinhar ? ` style="text-align: ${ALINHAMENTOS[p.alinhar]}"` : ''}>${trechosEmHtml(p.trechos)}</p>`).join('')}</td>`;
  }).join('')}</tr>`).join('');
  return `<table class="escola-tabela${bloco.semBordas ? ' escola-sem-bordas' : ''}" style="width: ${(total * fator).toFixed(1)}mm; font-size: ${bloco.tamanho || 11}pt">
      <colgroup>${bloco.colunas.map((coluna) => `<col style="width: ${(coluna * fator).toFixed(2)}mm">`).join('')}</colgroup><tbody>${linhas}</tbody></table>`;
}

// A altura estimada de um bloco, em mm, para repartir a relação de alunos entre as folhas como o PDF faz.
function alturaEstimada(bloco) {
  if (bloco.tipo === 'espaco') return bloco.linhas * 5.1;
  if (bloco.tipo === 'paragrafo') {
    const letras = bloco.trechos.reduce((soma, t) => soma + String(t.texto).length, 0);
    return Math.max(1, Math.ceil(letras * 1.95 / (LARGURA_UTIL_DA_ESCOLA - emMm(bloco.recuoEsquerdo || 0)))) * bloco.tamanho * 1.2 * (bloco.entrelinha || 1) * 25.4 / 72;
  }
  return bloco.linhas.reduce((soma, linha) => soma + Math.max(linha.alturaMinima ? Number(emMm(linha.alturaMinima)) : 0, 5.6), 0) + 3;
}
function repartir(blocos) {
  const folhas = [[]];
  let usada = 0;
  blocos.forEach((bloco) => {
    const altura = alturaEstimada(bloco);
    if (usada + altura > ALTURA_UTIL_DA_ESCOLA && folhas.at(-1).length) {
      folhas.push([]);
      usada = 0;
      if (bloco.tipo === 'espaco') return;
    }
    folhas.at(-1).push(bloco);
    usada += altura;
  });
  return folhas;
}

function previaDaEscola(oficio) {
  const mascarado = (cpf) => mascararCpf(cpf) || (String(cpf || '').trim() ? '***' : '');
  const paraTela = {
    ...oficio,
    docente: oficio.docente ? { ...oficio.docente, cpf: mascarado(oficio.docente.cpf) } : oficio.docente,
    grupos: (oficio.grupos || []).map((grupo) => ({ ...grupo, alunos: (grupo.alunos || []).map((aluno) => ({ ...aluno, cpf: mascarado(aluno.cpf) })) })),
  };
  const partes = [[]];
  blocosDaSolicitacaoAEscola(paraTela).forEach((bloco) => (bloco.tipo === 'pagina' ? partes.push([]) : partes.at(-1).push(bloco)));
  const folhas = partes.flatMap(repartir);
  const cabecalho = linhasDoCabecalhoDaSolicitacao(oficio).map((linha) => `<p><strong>${escapar(linha)}</strong></p>`).join('');
  return folhas.map((blocos, i) => `
    <article class="folha folha-escola" aria-label="Prévia do ofício ${escapar(oficio.numero)}, folha ${i + 1} de ${folhas.length}">
      <header class="escola-cabecalho"><img src="img/logo-ceuma.png" alt="Logo do CEUMA" class="oficio-admin-logo escola-logo">${cabecalho}</header>
      ${blocos.map(blocoEmHtml).join('')}
      <p class="escola-pagina" aria-hidden="true">${i + 1}</p>
    </article>`).join('');
}

const assinatura = (nome, cargo) => `
  <div class="oficio-admin-assinatura"><span aria-hidden="true"></span><p><strong>${escapar(nome)}</strong></p><p>${escapar(cargo)}</p></div>`;

// Os ofícios emitidos neste período: pelos grupos ou, na solicitação à Escola, pelo preceptor. A tabela do
// histórico e o número do atalho no alto da aba usam esta mesma conta.
function emitidosDoPeriodo(dados) {
  const gruposDoPeriodo = new Set(dados.grupos.map((grupo) => grupo.id));
  const preceptoresDoPeriodo = new Set(dados.preceptores.map((preceptor) => preceptor.id));
  return oficiosEmitidos(estado.dados).filter((oficio) => gruposDoPeriodo.has(oficio.grupoId)
    || (oficio.modelo === MODELO_SOLICITACAO_ESCOLA && preceptoresDoPeriodo.has(oficio.preceptorId)));
}

function historico(dados) {
  const lista = [...emitidosDoPeriodo(dados)].reverse();
  const nomeDoModelo = (oficio) => ({ [MODELO_SOLICITACAO_MUNICIPAL]: 'Solicitação municipal', [MODELO_SOLICITACAO_ESCOLA]: 'Escola de Saúde Pública' }[oficio.modelo] || 'Autorização');
  const doGrupo = (oficio) => (oficio.modelo === MODELO_SOLICITACAO_ESCOLA ? `${Number(oficio.totalGrupos) || 0} grupos` : oficio.grupoId);
  const linhas = lista.map((oficio) => `
    <tr>
      <td><strong>${escapar(oficio.numero)}</strong><span class="sub">${escapar(dataCurta(oficio.data))}</span></td>
      <td>${nomeDoModelo(oficio)}</td>
      <td>${escapar(doGrupo(oficio))}</td><td>${escapar(oficio.destinatarioOrgao)}</td><td>${escapar(oficio.preceptor)}</td>
      <td><div class="oficio-acoes-historico">
        <button type="button" class="link" data-acao="baixar-oficio-emitido" data-id="${escapar(oficio.id)}" data-formato="pdf">PDF</button>
        <button type="button" class="link" data-acao="baixar-oficio-emitido" data-id="${escapar(oficio.id)}" data-formato="docx">Word</button>
      </div></td>
    </tr>`).join('');
  return `
    <section class="secao oficio-controles oficio-historico">
      <div><h3 id="historico-de-oficios" tabindex="-1">Histórico de emissões</h3><p class="mudo">Cada registro preserva os dados usados no documento, sem duplicar nomes ou R.A. dos alunos: na solicitação, a lista sai do cadastro na hora de baixar.</p></div>
      ${linhas ? `<div class="tabela"><table><thead><tr><th>Ofício</th><th>Modelo</th><th>Grupo</th><th>Destinatário</th><th>Preceptor</th><th>Arquivos</th></tr></thead><tbody>${linhas}</tbody></table></div>` : '<p class="mudo">Nenhum ofício emitido neste período.</p>'}
    </section>`;
}

function lerFormulario(form) {
  const dados = dadosNaTela();
  const { rascunho } = selecao(dados, estado.ui);
  const valores = new FormData(form);
  const lido = { ...rascunho };
  const modelo = FORMULARIOS[rascunho.modelo] ? rascunho.modelo : MODELO_AUTORIZACAO;
  camposDoFormulario(modelo).forEach((nome) => {
    const valor = String(valores.get(nome) ?? '').trim();
    if (nome === 'kitTexto') lido.kit = kitDoTexto(valores.get(nome));
    else lido[nome] = CAMPOS_NUMERICOS.has(nome) ? Number(valor) : valor;
  });
  if (modelo === MODELO_AUTORIZACAO) lido.temSeguro = valores.has('temSeguro');
  return lido;
}

function guardarRascunho(rascunho) {
  const erros = validarOficio(rascunho);
  estado.ui.oficio.rascunho = rascunho;
  estado.ui.oficio.erros = erros;
  return erros;
}

// Leva até o problema: o primeiro campo marcado ou, sem campo marcado, a caixa do que falta no cadastro (Escola).
// A caixa fica no alto da página; rolarAte a deixa à vista abaixo do topo, quando ele está fixo.
function focarPrimeiroErro() {
  const campo = document.querySelector('#form-oficio-administrativo [aria-invalid="true"]');
  if (campo) {
    campo.focus();
    return;
  }
  const caixa = document.getElementById('problemas-do-oficio');
  if (!caixa) return;
  caixa.focus({ preventScroll: true });
  rolarAte(caixa);
}

// Leva até uma seção da aba (a prévia ou o histórico): rola até o começo dela e põe o foco no título, que o leitor
// de tela anuncia. O título tem tabindex="-1": recebe o foco por aqui, mas o Tab não para nele.
function irAoTitulo(id) {
  const titulo = document.getElementById(id);
  if (!titulo) return;
  titulo.focus({ preventScroll: true });
  rolarAte(titulo.closest('.secao') || titulo);
}

let logoLida = null;
function logoDoOficio() {
  const imagem = document.querySelector('.oficio-admin-previa .oficio-admin-logo');
  if (!imagem || !imagem.complete || !imagem.naturalWidth) return logoLida;
  try {
    const quadro = document.createElement('canvas');
    quadro.width = imagem.naturalWidth;
    quadro.height = imagem.naturalHeight;
    const pincel = quadro.getContext('2d');
    pincel.fillStyle = '#ffffff';
    pincel.fillRect(0, 0, quadro.width, quadro.height);
    pincel.drawImage(imagem, 0, 0);
    const bytes = (tipo, qualidade) => Uint8Array.from(atob(quadro.toDataURL(tipo, qualidade).split(',')[1]), (letra) => letra.charCodeAt(0));
    logoLida = { largura: quadro.width, altura: quadro.height, jpeg: bytes('image/jpeg', 0.95), png: bytes('image/png') };
  } catch (erro) {
    // Se o navegador impedir a leitura, a última logo válida continua disponível.
  }
  return logoLida;
}

function baixar(oficio, formatoId) {
  const formato = FORMATOS[formatoId] || FORMATOS.pdf;
  const logo = logoDoOficio();
  const bytes = formato.montar(oficio, { logo });
  const nome = `${nomeDoOficioAdministrativo(oficio)}.${formato.extensao}`;
  estado.ui.aviso = logo
    ? { nivel: 'ok', texto: `Baixando ${nome}.` }
    : { nivel: 'aviso', texto: `Baixando ${nome}, sem a logo: espere a prévia carregar e tente novamente.` };
  return () => baixarArquivo(nome, bytes, formato.tipo);
}

export const acoes = {
  'escolher-modelo-do-oficio'(botao) {
    estado.ui.oficio = { ...estado.ui.oficio, modelo: botao.dataset.id, rascunho: null, erros: {} };
    estado.ui.aviso = null;
    return () => focarBotaoMarcado('escolher-modelo-do-oficio');
  },
  'escolher-grupo-do-oficio-administrativo'(lista) {
    estado.ui.oficio = { ...estado.ui.oficio, grupoId: lista.value, candidatoId: null, rascunho: null, erros: {} };
    estado.ui.aviso = null;
  },
  'escolher-preceptor-do-oficio'(lista) {
    estado.ui.oficio = { ...estado.ui.oficio, preceptorId: lista.value, rascunho: null, erros: {} };
    estado.ui.aviso = null;
  },
  'escolher-candidato-do-oficio'(lista) {
    estado.ui.oficio.candidatoId = lista.value;
    estado.ui.oficio.rascunho = null;
    estado.ui.oficio.erros = {};
    estado.ui.aviso = null;
  },
  'atualizar-previa-do-oficio'(form) {
    const rascunho = lerFormulario(form);
    const erros = guardarRascunho(rascunho);
    estado.ui.aviso = Object.keys(erros).length
      ? { nivel: 'erro', texto: mensagemDosErros(erros, rascunho.modelo, 'Prévia atualizada, mas o ofício ainda não pode sair.') }
      : { nivel: 'ok', texto: 'Prévia atualizada. Confira o documento antes de emitir.' };
    return Object.keys(erros).length ? focarPrimeiroErro : () => irAoTitulo('previa-do-oficio');
  },
  // Atalho do alto da aba: leva até o histórico de emissões, no fim da página.
  'ir-ao-historico'() {
    return () => irAoTitulo('historico-de-oficios');
  },
  'emitir-oficio-administrativo'(botao) {
    const rascunho = lerFormulario(botao.form);
    const erros = guardarRascunho(rascunho);
    if (Object.keys(erros).length) {
      estado.ui.aviso = { nivel: 'erro', texto: mensagemDosErros(erros, rascunho.modelo, 'Não dá para emitir o ofício.') };
      return focarPrimeiroErro;
    }
    const resultado = emitirOficio(estado.dados, rascunho, agora()); // hora local, como o resto do sistema
    if (!resultado.ok) {
      estado.ui.oficio.erros = resultado.erros || {};
      aplicar(resultado);
      return focarPrimeiroErro;
    }
    estado.ui.oficio.rascunho = null;
    estado.ui.oficio.erros = {};
    aplicar(resultado, `Ofício ${resultado.oficio.numero} emitido e registrado no histórico.`);
    return null;
  },
  'baixar-oficio-administrativo'(botao) {
    const rascunho = lerFormulario(botao.form);
    const erros = guardarRascunho(rascunho);
    if (Object.keys(erros).length) {
      estado.ui.aviso = { nivel: 'erro', texto: mensagemDosErros(erros, rascunho.modelo, 'Não dá para baixar o ofício.') };
      return focarPrimeiroErro;
    }
    try {
      return baixar(rascunho, botao.dataset.formato);
    } catch (erro) {
      console.error(erro);
      estado.ui.aviso = { nivel: 'erro', texto: 'Não foi possível montar o arquivo. Nada foi baixado.' };
      return null;
    }
  },
  'baixar-oficio-emitido'(botao) {
    const oficio = oficiosEmitidos(estado.dados).find((item) => item.id === botao.dataset.id);
    if (!oficio) {
      estado.ui.aviso = { nivel: 'erro', texto: 'Esse registro não foi encontrado no histórico.' };
      return null;
    }
    try {
      return baixar(oficioParaExportacao(estado.dados, oficio), botao.dataset.formato);
    } catch (erro) {
      console.error(erro);
      estado.ui.aviso = { nivel: 'erro', texto: 'Não foi possível montar o arquivo do histórico.' };
      return null;
    }
  },
  'imprimir-oficio-administrativo'(botao) {
    const rascunho = lerFormulario(botao.form);
    const erros = guardarRascunho(rascunho);
    if (Object.keys(erros).length) {
      estado.ui.aviso = { nivel: 'erro', texto: mensagemDosErros(erros, rascunho.modelo, 'Não dá para imprimir o ofício.') };
      return focarPrimeiroErro;
    }
    return () => {
      const titulo = document.title;
      window.addEventListener('afterprint', () => { document.title = titulo; }, { once: true });
      document.title = nomeDoOficioAdministrativo(rascunho);
      window.print();
    };
  },
};
