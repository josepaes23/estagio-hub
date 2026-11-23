// Aba "Documentos da escala": as escalas dos grupos no formato da coordenação, prontas para baixar (PDF ou Word)
// ou imprimir. A pessoa escolhe o que exportar: um grupo, um módulo inteiro (capa + uma página por grupo) ou o
// período inteiro (os módulos do período, cada um com a sua capa). As páginas aparecem na tela como saem no arquivo.
// O conteúdo (e os textos no padrão) vem da regra legada oficio(), em js/dominio/oficios.js; aqui ele só é desenhado.
// Os arquivos para baixar são montados em js/exportar/oficio.js, a partir do mesmo conteúdo.
import { estado, dadosNaTela } from '../estado.js';
import { DIAS, TURNOS, porId, oficio as documentosDaEscala, turmaNoModulo, gruposDaTurma } from '../dominio/index.js';
import { oficioEmPdf as documentoEmPdf, oficioEmDocx as documentoEmDocx } from '../exportar/oficio.js';
import {
  seletor, seletorDeRodizio, focarBotaoMarcado, linhasDaInstituicao, nomesDaInstituicao, baixarArquivo, botaoDoTamanhoDaFolha,
} from '../componentes.js';
import { escapar } from '../util.js';

const ALCANCES = [
  { id: 'grupo', texto: 'Um grupo' },
  { id: 'modulo', texto: 'Um módulo' },
  { id: 'periodo', texto: 'O período inteiro' },
];

// O que está escolhido, acertado para o período e o rodízio da tela: um módulo e um grupo que existam.
// Só calcula: não muda o estado.
function escolha(dados, ui) {
  const alcance = ALCANCES.some((a) => a.id === ui.documentoDaEscala.alcance) ? ui.documentoDaEscala.alcance : 'modulo';
  const modulo = porId(dados.modulos, ui.documentoDaEscala.moduloId) || dados.modulos[0];
  const turmaId = turmaNoModulo(dados, ui.rodizioId, modulo.id);
  const grupos = turmaId ? gruposDaTurma(dados, turmaId) : [];
  const grupo = grupos.find((g) => g.id === ui.documentoDaEscala.grupoId) || grupos[0] || null;
  return { alcance, modulo, grupos, grupo };
}

// O pedido para oficio(): o rodízio, os módulos e, para um grupo só, o grupo.
function pedido(dados, ui) {
  const { alcance, modulo, grupo } = escolha(dados, ui);
  return {
    rodizioId: ui.rodizioId,
    moduloIds: alcance === 'periodo' ? dados.modulos.map((m) => m.id) : [modulo.id],
    grupoId: alcance === 'grupo' && grupo ? grupo.id : null,
  };
}

export function telaDocumentosDaEscala() {
  const { ui } = estado;
  const dados = dadosNaTela(); // só o período escolhido
  const { alcance, modulo, grupos, grupo } = escolha(dados, ui);
  const resultado = documentosDaEscala(dados, pedido(dados, ui));
  const problemas = resultado.modulos.flatMap((documento) => documento.problemas);
  const folhas = resultado.modulos.map((documento) => [
    documento.capa ? capa(dados, documento.capa) : '',
    ...documento.escalas.map(paginaDoGrupo),
  ].join('')).join('');

  const seletores = [
    campo('Exportar', seletor({ acao: 'escolher-alcance-do-documento', rotulo: 'Exportar', marcado: alcance, opcoes: ALCANCES })),
    alcance === 'periodo' ? '' : campo('Módulo', seletor({
      acao: 'escolher-modulo-do-documento', rotulo: 'Módulo', marcado: modulo.id,
      opcoes: dados.modulos.map((m) => ({ id: m.id, texto: escapar(m.nome) })),
    })),
    alcance === 'grupo' && grupos.length ? campo('Grupo', seletor({
      acao: 'escolher-grupo-do-documento', rotulo: 'Grupo', marcado: grupo.id,
      opcoes: grupos.map((g) => ({ id: g.id, texto: escapar(g.id) })),
    })) : '',
  ].join('');
  const avisoDeProblemas = problemas.length ? `
    <div class="aviso erro" role="status">
      Antes de mandar, resolva na aba Escalas: ${problemas.map(escapar).join(' ')}
    </div>` : '';

  return `
    <section class="secao oficio-controles">
      <div class="cab-secao">
        <div>
          <h2>Documentos da escala</h2>
          <p class="mudo">As folhas entregues aos grupos, sempre com os dados atuais da escala.</p>
        </div>
        ${seletorDeRodizio(dados, ui.rodizioId)}
      </div>
      <div class="ferramentas">
        ${seletores}
        <div class="oficio-botoes">
          <button type="button" class="btn" id="baixar-pdf" data-acao="baixar-documento-da-escala" data-formato="pdf" ${folhas ? '' : 'disabled'}>Baixar PDF</button>
          <button type="button" class="btn sec" id="baixar-docx" data-acao="baixar-documento-da-escala" data-formato="docx" ${folhas ? '' : 'disabled'}>Baixar Word</button>
          <button type="button" class="btn sec" id="imprimir-documento" data-acao="imprimir-documento-da-escala" ${folhas ? '' : 'disabled'}>Imprimir</button>
          ${folhas ? botaoDoTamanhoDaFolha(ui.folhasEmTamanhoReal) : ''}
        </div>
      </div>
      <p class="dica">
        O arquivo vai direto para a pasta de downloads, com o nome <b>${escapar(resultado.arquivo)}</b>.
        O PDF é para mandar; o Word (.docx), para quando for preciso ajustar algo à mão.
      </p>
      ${avisoDeProblemas}
    </section>
    <div class="folhas${ui.folhasEmTamanhoReal ? ' tamanho-real' : ''}">${folhas || '<p class="mudo">Nenhuma turma neste módulo neste rodízio.</p>'}</div>`;
}

const campo = (rotulo, conteudo) => `<div class="campo-inline"><span class="mudo" aria-hidden="true">${rotulo}</span>${conteudo}</div>`;

// Capa: logo, faixa azul com as linhas da instituição, as linhas do ofício e a barra azul.
function capa(dados, { linhas }) {
  return `
    <article class="folha folha-capa" aria-label="Capa dos documentos da escala">
      <img src="img/logo-ceuma.png" alt="Logo do CEUMA" class="oficio-logo">
      <div class="oficio-faixa">${linhasDaInstituicao(dados.curso)}</div>
      <div class="oficio-linhas">${linhas.map((linha) => `<p>${escapar(linha)}</p>`).join('')}</div>
      <div class="oficio-barra" aria-hidden="true"></div>
    </article>`;
}

// Página de um grupo: a semana (com "ESCALA 01" e o título), a faixa do calendário e os alunos.
function paginaDoGrupo(escala) {
  const dias = DIAS.map((dia) => `<th scope="col">${escapar(dia.nome.toLocaleUpperCase('pt-BR'))}</th>`).join('');
  const linhas = TURNOS.map((turno) => `
    <tr>
      <th scope="row">${turno.id === 'm' ? 'MANHÃ' : 'TARDE'}</th>
      ${DIAS.map((dia) => celula(escala.semana[`${dia.id}-${turno.id}`])).join('')}
    </tr>`).join('');
  return `
    <article class="folha folha-escala" aria-label="Escala ${escapar(escala.numero)}, ${escapar(escala.grupo)}">
      <table class="oficio-semana">
        <thead>
          <tr><th rowspan="2" scope="col" class="oficio-numero">ESCALA ${escapar(escala.numero)}</th><th colspan="5" scope="colgroup" class="oficio-titulo">${escapar(escala.titulo)}</th></tr>
          <tr>${dias}</tr>
        </thead>
        <tbody>${linhas}</tbody>
      </table>
      ${calendario(escala.meses)}
      ${alunos(escala)}
    </article>`;
}

// O horário entre parênteses nunca quebra no meio: "ENFERMARIA (07-11H)" e não "(07-" numa linha e "11H)" na outra.
const semQuebrarOHorario = (linha) => escapar(linha).replace(/\(([^)]*)\)$/, '<span class="sem-quebra">($1)</span>');

// O que o grupo faz no turno, uma linha por informação. Conflito (duas coisas no mesmo turno) aparece marcado.
function celula({ itens, conflito }) {
  if (!itens.length) return '<td></td>';
  const blocos = itens.map((linhas) => `<p>${linhas.map(semQuebrarOHorario).join('<br>')}</p>`).join('');
  return conflito ? `<td class="oficio-conflito"><p class="oficio-aviso">CONFLITO</p>${blocos}</td>` : `<td>${blocos}</td>`;
}

// A faixa do calendário: "ESCALA", os meses, as iniciais dos dias e os números; folgas em vermelho.
function calendario(meses) {
  const nomes = meses.map((mes) => `<th scope="colgroup" colspan="${mes.dias.length}">${
    mes.dias.length < 5 ? `<abbr title="${escapar(mes.nome)}">${escapar(mes.nome.slice(0, 3))}</abbr>` : escapar(mes.nome)}</th>`).join('');
  const dias = meses.flatMap((mes) => mes.dias);
  const classe = (dia) => (dia.folga ? ' class="folga"' : '');
  const iniciais = dias.map((dia) => `<td${classe(dia)}>${dia.inicial}</td>`).join('');
  const numeros = dias.map((dia) => `<td${classe(dia)}>${dia.dia}${dia.feriado ? `<span class="sr"> (feriado: ${escapar(dia.feriado)})</span>` : ''}</td>`).join('');
  return `
    <table class="oficio-calendario">
      <tbody>
        <tr><th rowspan="3" scope="row" class="oficio-numero">ESCALA</th>${nomes}</tr>
        <tr>${iniciais}</tr>
        <tr>${numeros}</tr>
      </tbody>
    </table>`;
}

function alunos(escala) {
  const linhas = escala.alunos.map((aluno, i) => `
    <tr><td class="oficio-n">${i + 1}</td><td>${escapar(aluno.nome)}</td><td>${escapar(aluno.matricula)}</td></tr>`).join('');
  return `
    <table class="oficio-alunos">
      <colgroup><col class="col-n"><col><col class="col-ra"></colgroup>
      <thead>
        <tr><th colspan="3" scope="colgroup" class="oficio-grupo">${escapar(escala.grupo)}</th></tr>
        <tr><th scope="col" class="oficio-n">N°</th><th scope="col">Nome Completo</th><th scope="col">R.A.</th></tr>
      </thead>
      <tbody>${linhas || '<tr><td colspan="3">NENHUM ALUNO NESTE GRUPO</td></tr>'}</tbody>
    </table>`;
}

// Os formatos de arquivo para baixar: a extensão, o tipo que o navegador precisa saber e quem monta os bytes.
const FORMATOS = {
  pdf: { extensao: 'pdf', tipo: 'application/pdf', montar: documentoEmPdf },
  docx: { extensao: 'docx', tipo: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', montar: documentoEmDocx },
};

// A logo da capa, tirada da imagem que já está na tela, em JPEG (para o PDF) e em PNG (para o Word), com fundo
// branco no lugar do transparente. Se a imagem da tela ainda está carregando (ela é desenhada de novo a cada
// clique), vale a última que foi lida. Devolve null se nenhuma foi lida ainda: o arquivo sai sem a logo, e a tela avisa.
let logoLida = null;
function logoDaCapa() {
  const imagem = document.querySelector('.folha-capa .oficio-logo');
  if (!imagem || !imagem.complete || !imagem.naturalWidth) return logoLida;
  try {
    const quadro = document.createElement('canvas');
    quadro.width = imagem.naturalWidth;
    quadro.height = imagem.naturalHeight;
    const pincel = quadro.getContext('2d');
    pincel.fillStyle = '#ffffff';
    pincel.fillRect(0, 0, quadro.width, quadro.height);
    pincel.drawImage(imagem, 0, 0);
    // "data:image/jpeg;base64,AAAA..." → os bytes do arquivo
    const bytes = (tipo, qualidade) => Uint8Array.from(atob(quadro.toDataURL(tipo, qualidade).split(',')[1]), (letra) => letra.charCodeAt(0));
    logoLida = { largura: quadro.width, altura: quadro.height, jpeg: bytes('image/jpeg', 0.95), png: bytes('image/png') };
  } catch (erro) {
    // O navegador não deixou ler a imagem: fica a última lida (ou nenhuma).
  }
  return logoLida;
}

// As cores do documento, lidas das variáveis --doc-... do css/base.css, para o arquivo sair com as mesmas da tela.
// Uma cor que não esteja escrita como #rrggbb fica de fora, e o arquivo usa a cor padrão no lugar.
function coresDoDocumento() {
  const VARIAVEIS = { tinta: '--doc-tinta', linha: '--doc-linha', azulClaro: '--doc-azul-claro', azul: '--doc-azul', folga: '--doc-folga' };
  const estilo = getComputedStyle(document.documentElement);
  return Object.fromEntries(Object.entries(VARIAVEIS)
    .map(([nome, variavel]) => [nome, estilo.getPropertyValue(variavel).trim().toLowerCase()])
    .filter(([, cor]) => /^#[0-9a-f]{6}$/.test(cor)));
}

export const acoes = {
  'escolher-alcance-do-documento'(botao) {
    estado.ui.documentoDaEscala.alcance = botao.dataset.id;
    estado.ui.aviso = null;
    return () => focarBotaoMarcado('escolher-alcance-do-documento');
  },
  'escolher-modulo-do-documento'(botao) {
    estado.ui.documentoDaEscala.moduloId = botao.dataset.id;
    estado.ui.documentoDaEscala.grupoId = null;
    estado.ui.aviso = null;
    return () => focarBotaoMarcado('escolher-modulo-do-documento');
  },
  'escolher-grupo-do-documento'(botao) {
    estado.ui.documentoDaEscala.grupoId = botao.dataset.id;
    estado.ui.aviso = null;
    return () => focarBotaoMarcado('escolher-grupo-do-documento');
  },
  // Monta o arquivo do ofício que está na tela e manda o navegador baixar, sem passar pela janela de impressão.
  // O botão diz o formato em data-formato.
  'baixar-documento-da-escala'(botao) {
    const dados = dadosNaTela();
    const resultado = documentosDaEscala(dados, pedido(dados, estado.ui));
    const temCapa = resultado.modulos.some((documento) => documento.capa);
    const logo = temCapa ? logoDaCapa() : null;
    const formato = FORMATOS[botao.dataset.formato] || FORMATOS.pdf;
    let bytes;
    try {
      bytes = formato.montar(resultado, { instituicao: nomesDaInstituicao(dados.curso), logo, cores: coresDoDocumento() });
    } catch (erro) {
      console.error(erro);
      estado.ui.aviso = { nivel: 'erro', texto: 'Não foi possível montar o arquivo. Nada foi baixado.' };
      return null;
    }
    const nome = `${resultado.arquivo}.${formato.extensao}`;
    estado.ui.aviso = temCapa && !logo
      ? { nivel: 'aviso', texto: `Baixando ${nome}, sem a logo na capa: ela ainda não tinha carregado. Espere um instante e baixe de novo.` }
      : { nivel: 'ok', texto: `Baixando ${nome}. O arquivo fica na pasta de downloads do navegador.` };
    return () => baixarArquivo(nome, bytes, formato.tipo);
  },
  // Abre a janela de impressão, para mandar as folhas para a impressora. Enquanto a janela está aberta, o título
  // da página é o nome do ofício ("12º PERÍODO - URGÊNCIA E EMERGÊNCIA - RODÍZIO III").
  'imprimir-documento-da-escala'() {
    const nome = documentosDaEscala(dadosNaTela(), pedido(dadosNaTela(), estado.ui)).arquivo;
    return () => {
      const titulo = document.title;
      window.addEventListener('afterprint', () => { document.title = titulo; }, { once: true });
      document.title = nome;
      window.print();
    };
  },
  // Atalhos da aba Escalas: abrem as folhas do módulo ou de um grupo.
  'abrir-documento-da-escala'(botao) {
    estado.ui.aba = 'documentos';
    estado.ui.documentoDaEscala = { alcance: botao.dataset.alcance, moduloId: botao.dataset.modulo, grupoId: botao.dataset.grupo || null };
    estado.ui.turnoAberto = null;
    estado.ui.aviso = null;
    try {
      history.replaceState(null, '', '#documentos');
    } catch (erro) {
      // Sem histórico: segue sem mudar o endereço.
    }
    return () => {
      window.scrollTo(0, 0);
      focarBotaoMarcado('escolher-alcance-do-documento');
    };
  },
};
