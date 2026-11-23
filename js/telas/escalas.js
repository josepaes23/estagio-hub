// Aba "Escalas": a grade de um módulo no rodízio.
// Cada linha é o horário fixo de um preceptor; cada coluna, um turno da semana.
// Clicar num turno abre a gaveta do turno (telas/turno.js). As folhas com a escala pronta ficam na aba
// Documentos da escala (telas/oficios.js); daqui há atalhos para elas.
import { estado, dadosNaTela, aplicar } from '../estado.js';
import {
  DIAS, SLOTS, porId, rotuloSlot, descreverDias, areasDoModulo, areaDoGrupo, definirAreaDoGrupo,
  turmaNoModulo, gruposDaTurma, alunosDoGrupo, preceptoresDoModulo,
  alocacaoEm, alocacoesDoGrupo, numeroEscala, cargaGrupo, choques, foraDoHorario, metaPratica,
  localDoTurno, locaisQueValem, atividadesDe, horarioDoSlot, diaDaSemana,
} from '../dominio/index.js';
import { seletor, seletorDeRodizio, focarBotaoMarcado } from '../componentes.js';
import { escapar, somar, hoje } from '../util.js';

export function telaEscalas() {
  const { ui } = estado;
  const dados = dadosNaTela(); // só o período escolhido (para ler; as ações usam estado.dados)
  const rodizio = porId(dados.rodizios, ui.rodizioId);
  const modulo = porId(dados.modulos, ui.moduloId) || dados.modulos[0];
  const turma = porId(dados.turmas, turmaNoModulo(dados, rodizio.id, modulo.id));
  const grupos = turma ? gruposDaTurma(dados, turma.id) : [];
  const totalAlunos = somar(grupos, (grupo) => alunosDoGrupo(dados, grupo.id).length);
  const seletorDeModulo = seletor({
    acao: 'escolher-modulo',
    rotulo: 'Módulo',
    marcado: modulo.id,
    opcoes: dados.modulos.map((m) => ({ id: m.id, texto: escapar(m.nome) })),
  });
  const sobreATurma = turma
    ? `${escapar(turma.nome)} · ${grupos.length} grupos · ${totalAlunos} alunos`
    : 'Nenhuma turma neste rodízio';

  return `
    <section class="secao">
      <div class="cab-secao">
        ${seletorDeRodizio(dados, rodizio.id)}
        ${seletorDeModulo}
      </div>
      <div>
        <h2>Escala ${numeroEscala(dados, rodizio.id, modulo.id)} · ${escapar(modulo.nome)}</h2>
        <p class="mudo">
          ${sobreATurma} ·
          turnos de ${modulo.horasTurno} h (manhã ${escapar(modulo.horarios.m)}, tarde ${escapar(modulo.horarios.t)}) ·
          meta de ${escapar(metaPratica(modulo))} h práticas no rodízio${modulo.horasTeoricas
            ? ` (${escapar(modulo.metaHoras)} h no total, com ${escapar(modulo.horasTeoricas)} h de teoria)` : ''}${dados.cargaPeloCalendario
            ? ' · carga contada pelo calendário, sem os feriados' : ''}
        </p>
      </div>
      ${turma ? `<div class="ferramentas">
        <button type="button" class="btn sec" data-acao="abrir-documento-da-escala" data-alcance="modulo" data-modulo="${escapar(modulo.id)}">Documentos deste módulo</button>
      </div>` : ''}
      <p class="dica">
        Cada linha é o horário fixo de um preceptor. Clique num turno para colocar, trocar ou retirar o grupo,
        ou para passar o grupo a outro preceptor livre.
      </p>
      ${seletorDoDia(diaMostrado(ui))}
      ${gradeDaEscala(dados, ui, rodizio, modulo)}
      ${LEGENDA}
    </section>
    ${secaoGruposDaTurma(dados, rodizio, modulo, turma, grupos)}`;
}

const LEGENDA = `
  <p class="legenda">
    <span class="amostra cel-a">A1</span> turno com grupo
    <span class="amostra livre-a">livre</span> turno sem grupo
    <span class="amostra nao-a"></span> não atende
    <span class="amostra conflito-a">A2</span> conflito
    <span class="amostra fora-a">B5</span> fora do horário
    <span class="amostra atividade-a">Todos</span> atividade fixa
  </p>`;

// No celular, a grade mostra um dia por vez: o escolhido no seletor ou, sem escolha, o de hoje (no fim de semana,
// a segunda). No computador e no celular deitado, a grade mostra todos os dias e o seletor não aparece (css/escalas.css).
const diaMostrado = (ui) => ui.diaDaEscala || diaDaSemana(hoje()) || DIAS[0].id;

function seletorDoDia(dia) {
  return `<div class="dias-da-escala">${seletor({
    acao: 'escolher-dia-da-escala',
    rotulo: 'Dia da semana mostrado na grade',
    marcado: dia,
    opcoes: DIAS.map((d) => ({ id: d.id, texto: d.abreviado })),
  })}</div>`;
}

// Cada coluna leva o dia (data-dia), e a tabela leva o dia mostrado no celular: o CSS esconde as colunas dos outros dias.
const doDia = (slot) => `data-dia="${slot.split('-')[0]}"`;

function gradeDaEscala(dados, ui, rodizio, modulo) {
  // Turnos com problema, para pintar a célula de vermelho (choque) ou âmbar (fora do horário).
  const problemas = {
    choque: new Set(choques(dados, rodizio.id).flatMap((c) => c.alocacoes.map((a) => a.id))),
    fora: new Set(foraDoHorario(dados, rodizio.id).map((a) => a.id)),
  };
  const linhas = preceptoresDoModulo(dados, modulo.id)
    .map((preceptor) => linhaDoPreceptor(dados, ui, rodizio, preceptor, problemas))
    .join('');
  const linhasDeAtividade = atividadesDe(dados)
    .filter((atividade) => atividade.modulos.includes(modulo.id))
    .map((atividade) => linhaDaAtividade(modulo, atividade))
    .join('');
  const nomesDosDias = DIAS.map((dia) => `<th colspan="2" scope="colgroup" class="dia" data-dia="${dia.id}">${dia.nome}</th>`).join('');
  const turnosDosDias = DIAS.map((dia) => `<th scope="col" class="turno" data-dia="${dia.id}">Manhã</th><th scope="col" class="turno" data-dia="${dia.id}">Tarde</th>`).join('');

  return `
    <div class="tabela rola">
      <table class="grade" data-dia="${diaMostrado(ui)}">
        <thead>
          <tr><th rowspan="2" scope="col" class="col-preceptor">Preceptor</th>${nomesDosDias}</tr>
          <tr>${turnosDosDias}</tr>
        </thead>
        <tbody>${linhasDeAtividade}${linhas}</tbody>
      </table>
    </div>`;
}

// Atividade fixa do módulo (como a prática simulada): uma linha no topo da grade, marcando o turno dela.
// Nesse turno, todos os grupos da turma estão na atividade, sem preceptor. A célula não é clicável.
function linhaDaAtividade(modulo, atividade) {
  const celulas = SLOTS.map((slot) => {
    const fimDoDia = slot.endsWith('-t') ? 'fim-dia' : '';
    if (slot !== atividade.slot) return `<td class="${fimDoDia}" ${doDia(slot)}></td>`;
    const horario = atividade.horario || horarioDoSlot(modulo, slot);
    return `<td class="${fimDoDia}" ${doDia(slot)}><span class="cel atividade">Todos<span class="sr">: todos os grupos, ${escapar(horario)}</span></span></td>`;
  }).join('');
  return `
    <tr class="linha-atividade">
      <th scope="row" class="preceptor">
        <b>${escapar(atividade.nome)}</b><span class="sub">${escapar(atividade.local || 'Atividade fixa')} · todos os grupos</span>
      </th>
      ${celulas}
    </tr>`;
}

function linhaDoPreceptor(dados, ui, rodizio, preceptor, problemas) {
  const unidade = porId(dados.unidades, preceptor.unidadeId);
  const celulas = SLOTS.map((slot) => celulaDoTurno(dados, ui, rodizio, preceptor, slot, problemas)).join('');
  const outrosLocais = locaisQueValem(preceptor) ? ' · e outros locais' : '';
  return `
    <tr>
      <th scope="row" class="preceptor">
        <b>${escapar(preceptor.nome)}</b><span class="sub">${escapar(unidade.nome)} · ${escapar(preceptor.setor)}${outrosLocais}</span>
      </th>
      ${celulas}
    </tr>`;
}

function celulaDoTurno(dados, ui, rodizio, preceptor, slot, problemas) {
  const alocacao = alocacaoEm(dados, rodizio.id, preceptor.id, slot);
  const atende = preceptor.horario.includes(slot);
  const fimDoDia = slot.endsWith('-t') ? 'fim-dia' : ''; // linha separando um dia do outro

  if (!atende && !alocacao) {
    return `<td class="nao-atende ${fimDoDia}" ${doDia(slot)}><span class="sr">Não atende</span></td>`;
  }

  // A cor da célula mostra a situação; o texto lido pelo leitor de tela diz a mesma coisa.
  const classes = ['cel'];
  let situacao = '';
  if (!alocacao) {
    classes.push('livre');
  } else if (problemas.choque.has(alocacao.id)) {
    classes.push('conflito');
    situacao = ', em conflito: o grupo está com outro preceptor no mesmo horário';
  } else if (problemas.fora.has(alocacao.id)) {
    classes.push('fora');
    situacao = ', fora do horário de preceptoria';
  }
  const aberto = ui.turnoAberto && ui.turnoAberto.preceptorId === preceptor.id && ui.turnoAberto.slot === slot;
  if (aberto) classes.push('sel');

  const conteudo = alocacao ? alocacao.grupoId : 'livre';
  // Se neste turno ele atende fora da unidade principal, o nome lido da célula diz onde.
  const localProprio = locaisQueValem(preceptor)?.[slot];
  const onde = localProprio ? `, em ${localDoTurno(dados, preceptor, slot).unidade?.nome || 'outro local'}` : '';
  const rotulo = `${preceptor.nome}, ${rotuloSlot(slot)}${onde}: ${alocacao ? `grupo ${alocacao.grupoId}` : 'livre'}${situacao}`;
  return `
    <td class="${fimDoDia}" ${doDia(slot)}>
      <button type="button" class="${classes.join(' ')}" data-acao="abrir-turno" data-preceptor="${escapar(preceptor.id)}"
        data-slot="${slot}" aria-label="${escapar(rotulo)}">${escapar(conteudo)}</button>
    </td>`;
}

// Tabela com os grupos da turma e a carga horária de cada um no rodízio, com o atalho para seu documento.
// No módulo com áreas (Eletivo), uma coluna a mais: a área de cada grupo, que vai no título do documento.
function secaoGruposDaTurma(dados, rodizio, modulo, turma, grupos) {
  const areas = areasDoModulo(modulo);
  const linhas = grupos.map((grupo) => {
    const carga = cargaGrupo(dados, rodizio.id, grupo.id);
    const turnos = alocacoesDoGrupo(dados, rodizio.id, grupo.id).map((a) => a.slot);
    const dias = turnos.length ? escapar(descreverDias(turnos)) : '<span class="txt-erro">Sem turnos</span>';
    const horas = carga.falta ? `<span class="txt-aviso">${carga.total} h de ${carga.meta} h</span>` : `${carga.total} h`;
    return `
      <tr>
        <td><b>${escapar(grupo.id)}</b></td>
        <td class="num">${alunosDoGrupo(dados, grupo.id).length}</td>
        <td>${dias}</td>
        <td class="num">${horas}</td>
        ${areas.length ? `<td>${escolhaDeArea(dados, modulo, grupo, areas)}</td>` : ''}
        <td><button type="button" class="link" data-acao="abrir-documento-da-escala" data-alcance="grupo" data-modulo="${escapar(modulo.id)}" data-grupo="${escapar(grupo.id)}">Ver documento<span class="sr"> do grupo ${escapar(grupo.id)}</span></button></td>
      </tr>`;
  }).join('');

  return `
    <section class="secao">
      <h3>Grupos da ${turma ? escapar(turma.nome) : 'turma'}</h3>
      <div class="tabela"><table>
        <thead><tr><th>Grupo</th><th class="num">Alunos</th><th>Dias na semana</th><th class="num">Carga no rodízio</th>${areas.length ? '<th>Área</th>' : ''}<th><span class="sr">Documento do grupo</span></th></tr></thead>
        <tbody>${linhas}</tbody>
      </table></div>
    </section>`;
}

// Lista para escolher a área do grupo no módulo. O id faz o foco voltar para ela depois do redesenho.
function escolhaDeArea(dados, modulo, grupo, areas) {
  const atual = areaDoGrupo(dados, modulo.id, grupo.id) || '';
  const opcoes = [['', 'Escolha a área'], ...areas.map((area) => [area, area])]
    .map(([valor, texto]) => `<option value="${escapar(valor)}" ${valor === atual ? 'selected' : ''}>${escapar(texto)}</option>`).join('');
  return `<select id="area-${escapar(grupo.id)}" data-mudar="definir-area" data-modulo="${escapar(modulo.id)}" data-grupo="${escapar(grupo.id)}"
    aria-label="Área do grupo ${escapar(grupo.id)}">${opcoes}</select>`;
}

export const acoes = {
  // No celular: o dia mostrado na grade. O foco volta para o dia marcado depois do redesenho.
  'escolher-dia-da-escala'(botao) {
    estado.ui.diaDaEscala = botao.dataset.id;
    return () => focarBotaoMarcado('escolher-dia-da-escala');
  },
  'definir-area'(lista) {
    const { modulo, grupo } = lista.dataset;
    const area = lista.value;
    aplicar(definirAreaDoGrupo(estado.dados, modulo, grupo, area), area ? `Grupo ${grupo}: área ${area}.` : `O grupo ${grupo} ficou sem área.`);
  },
  'escolher-modulo'(botao) {
    estado.ui.moduloId = botao.dataset.id;
    estado.ui.turnoAberto = null;
    estado.ui.aviso = null;
  },
  'abrir-turno'(botao) {
    estado.ui.turnoAberto = { preceptorId: botao.dataset.preceptor, slot: botao.dataset.slot };
    estado.ui.aviso = null;
  },
};
