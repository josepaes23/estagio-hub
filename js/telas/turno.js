// Gaveta que abre ao clicar num turno da escala.
// Nela se escolhe o grupo do turno, deixa o turno livre ou passa o grupo para outro preceptor livre.
import { estado, aplicar } from '../estado.js';
import {
  porId, rotuloSlot, horarioDoSlot, alunosDoGrupo, numeroEscala,
  alocacaoEm, avaliarGrupo, gruposParaSlot, preceptoresLivres, definirGrupo, trocarPreceptor, localDoTurno,
} from '../dominio/index.js';
import { gaveta, caixaDeAviso, nomeDoPreceptor, grupoOuLivre } from '../componentes.js';
import { escapar, agora } from '../util.js';

export function gavetaDoTurno() {
  const { dados, ui } = estado;
  const { preceptorId, slot } = ui.turnoAberto;
  const rodizio = porId(dados.rodizios, ui.rodizioId);
  const preceptor = porId(dados.preceptores, preceptorId);
  const modulo = porId(dados.modulos, preceptor.moduloId);
  const local = localDoTurno(dados, preceptor, slot); // onde ele atende neste turno (pode não ser a unidade principal)
  const alocacao = alocacaoEm(dados, rodizio.id, preceptor.id, slot);
  const turno = { dados, rodizio, modulo, preceptor, slot, alocacao };
  const grupos = separarGrupos(turno);

  // Primeiro o que está no turno (e o atalho para deixá-lo livre), depois os grupos que podem entrar, a troca de
  // preceptor e, por último, os grupos ocupados neste horário, só para consulta.
  return gaveta({
    sobretitulo: `Escala ${numeroEscala(dados, rodizio.id, modulo.id)} · ${escapar(modulo.nome)} · Rodízio ${rodizio.ordem}`,
    titulo: escapar(preceptor.nome),
    subtitulo: `${rotuloSlot(slot)}, ${escapar(horarioDoSlot(modulo, slot))} · ${escapar(local.unidade.nome)} · ${escapar(local.setor)}`,
    conteudo: `
      ${ui.aviso && ui.aviso.naGaveta ? caixaDeAviso(ui.aviso, 'alert') : ''}
      ${problemasDoGrupoAtual(turno)}
      ${secaoGrupoDoTurno(turno, grupos)}
      ${secaoOutrosGrupos(turno, grupos)}
      ${alocacao ? secaoPassarGrupo(turno) : ''}
      ${secaoOcupados(grupos)}`,
  });
}

// Os grupos da turma para este turno: o que já está nele, os que podem entrar e os ocupados neste horário
// (com outro preceptor ou numa atividade). gruposParaSlot já traz os que podem entrar antes dos ocupados.
function separarGrupos({ dados, rodizio, preceptor, slot, alocacao }) {
  const opcoes = gruposParaSlot(dados, rodizio.id, preceptor.id, slot);
  const doTurno = alocacao ? opcoes.find((opcao) => opcao.grupo.id === alocacao.grupoId) || null : null;
  const outras = opcoes.filter((opcao) => opcao !== doTurno);
  return { doTurno, livres: outras.filter((opcao) => !opcao.bloqueado), ocupados: outras.filter((opcao) => opcao.bloqueado) };
}

// Nome do grupo, quantos alunos e a carga no rodízio; embaixo, um aviso, se houver.
function infoDoGrupo(dados, { grupo, carga }, aviso = '') {
  return `
    <div class="opcao-info">
      <b>Grupo ${escapar(grupo.id)}</b>
      <span class="mudo">${alunosDoGrupo(dados, grupo.id).length} alunos · ${carga.total} h no rodízio (meta: ${carga.meta} h práticas)</span>
      ${aviso}
    </div>`;
}

// Se o grupo que já está no turno tem problema (conflito, fora do horário), mostra no topo.
function problemasDoGrupoAtual({ dados, rodizio, preceptor, slot, alocacao }) {
  if (!alocacao) return '';
  const problemas = avaliarGrupo(dados, rodizio.id, preceptor.id, slot, alocacao.grupoId, alocacao.id);
  if (!problemas.length) return '';
  const nivel = problemas.some((p) => p.nivel === 'bloqueia') ? 'erro' : 'aviso';
  return caixaDeAviso({ nivel, texto: problemas.map((p) => p.texto).join(' ') });
}

// O grupo que está no turno, com o botão para deixar o turno livre ao lado. Sem grupo, "Turno livre".
function secaoGrupoDoTurno({ dados, alocacao }, { doTurno }) {
  let conteudo = '<p class="mudo">Turno livre.</p>';
  if (alocacao) {
    const info = doTurno ? infoDoGrupo(dados, doTurno) : `<div class="opcao-info"><b>Grupo ${escapar(alocacao.grupoId)}</b></div>`;
    conteudo = `
      <ul class="opcoes"><li class="do-turno">
        ${info}
        <button type="button" class="link perigo" data-acao="colocar-grupo" data-grupo="">Deixar o turno livre</button>
      </li></ul>`;
  }
  return `
    <section class="gaveta-secao">
      <h3>Grupo neste turno</h3>
      ${conteudo}
    </section>`;
}

// Os grupos que podem entrar no turno (no lugar do atual, se houver), com o aviso âmbar quando algum tiver.
function secaoOutrosGrupos({ dados, alocacao }, { livres }) {
  const verbo = alocacao ? 'Trocar' : 'Colocar';
  const itens = livres.map((opcao) => {
    const aviso = opcao.avisos.length ? `<span class="txt-aviso">${escapar(opcao.avisos.map((a) => a.texto).join(' '))}</span>` : '';
    return `
      <li>
        ${infoDoGrupo(dados, opcao, aviso)}
        <button type="button" class="btn sec pequeno" data-acao="colocar-grupo" data-grupo="${escapar(opcao.grupo.id)}"
          aria-label="${verbo === 'Trocar' ? 'Trocar pelo' : 'Colocar o'} grupo ${escapar(opcao.grupo.id)}">${verbo}</button>
      </li>`;
  }).join('');
  return `
    <section class="gaveta-secao">
      <h3>${alocacao ? 'Trocar por outro grupo' : 'Colocar um grupo'}</h3>
      ${itens ? `<ul class="opcoes">${itens}</ul>` : '<p class="mudo">Nenhum outro grupo da turma está livre neste horário.</p>'}
    </section>`;
}

// Os grupos que não podem entrar neste horário, com o motivo. Só para consulta: sem botão.
function secaoOcupados({ ocupados }) {
  if (!ocupados.length) return '';
  const itens = ocupados.map(({ grupo, avisos }) => `
    <li class="bloqueado">
      <div class="opcao-info">
        <b>Grupo ${escapar(grupo.id)}</b>
        <span class="mudo">${escapar(avisos.filter((a) => a.nivel === 'bloqueia').map((a) => a.texto).join(' '))}</span>
      </div>
    </li>`).join('');
  return `
    <section class="gaveta-secao">
      <h3>Ocupados neste horário (${ocupados.length})</h3>
      <ul class="opcoes">${itens}</ul>
    </section>`;
}

// Preceptores do módulo livres no mesmo horário, para quem dá para passar o grupo.
function secaoPassarGrupo({ dados, rodizio, modulo, preceptor, slot, alocacao }) {
  const livres = preceptoresLivres(dados, rodizio.id, modulo.id, slot).filter((p) => p.id !== preceptor.id);
  const itens = livres.map((outro) => {
    const local = localDoTurno(dados, outro, slot); // onde o outro preceptor atende neste mesmo turno
    return `
      <li>
        <div class="opcao-info"><b>${escapar(outro.nome)}</b><span class="mudo">${escapar(local.unidade.nome)} · ${escapar(local.setor)}</span></div>
        <button type="button" class="btn sec pequeno" data-acao="passar-grupo" data-preceptor="${escapar(outro.id)}"
          aria-label="Passar o grupo ${escapar(alocacao.grupoId)} para ${escapar(outro.nome)}">Passar</button>
      </li>`;
  }).join('');

  return `
    <section class="gaveta-secao">
      <h3>Passar o grupo ${escapar(alocacao.grupoId)} para outro preceptor</h3>
      ${itens ? `<ul class="opcoes">${itens}</ul>` : '<p class="mudo">Nenhum preceptor deste módulo está livre neste horário.</p>'}
    </section>`;
}

export const acoes = {
  // Coloca o grupo no turno aberto. Com data-grupo vazio, deixa o turno livre.
  'colocar-grupo'(botao) {
    const { ui } = estado;
    const turno = { rodizioId: ui.rodizioId, ...ui.turnoAberto };
    const grupoId = botao.dataset.grupo;
    const resultado = definirGrupo(estado.dados, turno, grupoId, agora());
    if (!resultado.ok) {
      ui.aviso = { nivel: 'erro', naGaveta: true, texto: resultado.motivo };
      return;
    }
    const preceptor = nomeDoPreceptor(estado.dados, turno.preceptorId);
    ui.turnoAberto = null;
    aplicar(resultado, `${preceptor}, ${rotuloSlot(turno.slot)}: ${grupoOuLivre(grupoId)}.`);
  },

  // Passa o grupo do turno aberto para outro preceptor.
  'passar-grupo'(botao) {
    const { ui } = estado;
    const turno = { rodizioId: ui.rodizioId, ...ui.turnoAberto };
    const novoPreceptorId = botao.dataset.preceptor;
    const grupoId = alocacaoEm(estado.dados, turno.rodizioId, turno.preceptorId, turno.slot).grupoId;
    const resultado = trocarPreceptor(estado.dados, turno, novoPreceptorId, agora());
    if (!resultado.ok) {
      ui.aviso = { nivel: 'erro', naGaveta: true, texto: resultado.motivo };
      return;
    }
    const novoPreceptor = nomeDoPreceptor(estado.dados, novoPreceptorId);
    ui.turnoAberto = null;
    aplicar(resultado, `O grupo ${grupoId} passou para ${novoPreceptor} (${rotuloSlot(turno.slot)}).`);
  },
};
