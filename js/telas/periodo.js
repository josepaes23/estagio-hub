// Cadastros > Período e rodízios: datas dos rodízios, feriados, atividades fixas, rotação das turmas e módulos.
// Rodízios, feriados e atividades fixas valem para todos os períodos (9º ao 12º); a rotação e os módulos
// são os do período escolhido.
import { estado, aplicar, aplicarComDesfazer, dadosNaTela, periodoEscolhido } from '../estado.js';
import {
  DIAS, TURNOS, porId, moduloDaTurma, validarRotacao, metaPratica, diaDaSemana, feriadosDe, adicionarFeriado, removerFeriado,
  rotuloSlot, atividadesDe, adicionarAtividade, removerAtividade, periodosDe, temVariosPeriodos, definirCargaPeloCalendario,
  areasDoModulo, adicionarArea, removerArea,
} from '../dominio/index.js';
import { descricaoDoCurso } from '../componentes.js';
import { escapar, formatarData, primeiraMaiuscula } from '../util.js';

export function telaPeriodo() {
  const { dados, ui } = estado; // todos os períodos
  const doPeriodo = dadosNaTela(); // só o período escolhido
  // Com vários períodos, os títulos da rotação e dos módulos dizem de qual período são.
  const doQualPeriodo = temVariosPeriodos(dados) ? ` · ${escapar(periodoEscolhido().nome)}` : '';
  return `
    <section class="secao">
      <h2>${escapar(descricaoDoCurso(dados))}</h2>
    </section>
    ${secaoRodizios(dados)}
    ${secaoFeriados(dados, ui)}
    ${secaoAtividades(dados, ui)}
    ${secaoRotacao(doPeriodo, doQualPeriodo)}
    ${secaoModulos(doPeriodo, doQualPeriodo)}
    ${secaoAreas(doPeriodo, ui, doQualPeriodo)}`;
}

// Áreas dos módulos do período (no Eletivo, cada grupo fica numa área, escolhida na aba Escalas).
// A lista e o formulário para acrescentar; depois de um erro, o formulário volta com o que foi digitado (ui.novaArea).
function secaoAreas(dados, ui, doQualPeriodo) {
  const comAreas = dados.modulos.filter((modulo) => areasDoModulo(modulo).length);
  const linhas = comAreas.map((modulo) => `
    <tr>
      <td>${escapar(modulo.nome)}</td>
      <td><ul class="lista-areas">${areasDoModulo(modulo).map((area) => `
        <li>${escapar(area)}
          <button type="button" class="link perigo" data-acao="remover-area" data-modulo="${escapar(modulo.id)}" data-area="${escapar(area)}"
            aria-label="Remover a área ${escapar(area)} do módulo ${escapar(modulo.nome)}">Remover</button></li>`).join('')}
      </ul></td>
    </tr>`).join('');
  const digitado = ui.novaArea || { moduloId: (comAreas[0] || dados.modulos[0]).id, nome: '' };
  const opcoes = dados.modulos.map((modulo) =>
    `<option value="${escapar(modulo.id)}" ${modulo.id === digitado.moduloId ? 'selected' : ''}>${escapar(modulo.nome)}</option>`).join('');

  return `
    <section class="secao">
      <h3>Áreas dos módulos${doQualPeriodo}</h3>
      <p class="mudo">No Eletivo, cada grupo fica numa área, escolhida na aba Escalas (tabela dos grupos). A área vai no título do documento da escala.</p>
      <div class="tabela"><table class="tabela-areas">
        <thead><tr><th>Módulo</th><th>Áreas</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="2" class="mudo">Nenhum módulo deste período tem áreas.</td></tr>'}</tbody>
      </table></div>
      <form class="form-area" data-form="adicionar-area">
        <div class="campo"><label for="area-nome">Nome da área</label>
          <input id="area-nome" name="nome" autocomplete="off" placeholder="Atenção Básica" value="${escapar(digitado.nome || '')}"></div>
        <div class="campo"><label for="area-modulo">Módulo</label>
          <select id="area-modulo" name="moduloId">${opcoes}</select></div>
        <button type="submit" class="btn" id="adicionar-area">Adicionar área</button>
      </form>
    </section>`;
}

// Feriados do semestre: a lista e o formulário para acrescentar. Depois de um erro, o formulário volta
// com o que foi digitado (ui.novoFeriado), como no cadastro de aluno.
function secaoFeriados(dados, ui) {
  const rodizioDaData = (data) => dados.rodizios.find((rodizio) => rodizio.inicio <= data && data <= rodizio.fim);
  const linhas = feriadosDe(dados).map((feriado) => {
    const dia = DIAS.find((d) => d.id === diaDaSemana(feriado.data));
    const rodizio = rodizioDaData(feriado.data);
    const data = escapar(formatarData(feriado.data));
    return `
      <tr>
        <td>${data}</td>
        <td>${dia ? dia.abreviado : '<span class="mudo">Fim de semana</span>'}</td>
        <td>${escapar(feriado.nome)}</td>
        <td>${rodizio ? `Rodízio ${escapar(rodizio.ordem)}` : '<span class="mudo">Fora dos rodízios</span>'}</td>
        <td><button type="button" class="link perigo" data-acao="remover-feriado" data-data="${escapar(feriado.data)}"
          aria-label="Remover o feriado ${escapar(feriado.nome)} (${data})">Remover</button></td>
      </tr>`;
  }).join('');
  const digitado = ui.novoFeriado || {};
  // Opção da carga horária: por semanas (de início) ou pelo calendário, sem os feriados.
  const peloCalendario = Boolean(dados.cargaPeloCalendario);
  const comoConta = peloCalendario
    ? 'Cada turno conta os dias de verdade daquele dia da semana no rodízio, sem os feriados.'
    : 'Desligada, a carga é turnos por semana × horas do turno × semanas do rodízio, sem descontar os feriados.';

  return `
    <section class="secao">
      <h3>Feriados</h3>
      <p class="mudo">Turnos com grupo em dia de feriado aparecem como aviso no painel.</p>
      <div class="radios">
        <label><input type="checkbox" id="carga-pelo-calendario" data-mudar="trocar-carga-pelo-calendario" ${peloCalendario ? 'checked' : ''}>
          Contar a carga horária pelo calendário, descontando os feriados</label>
      </div>
      <p class="dica">${comoConta}</p>
      <div class="tabela"><table class="tabela-feriados">
        <thead><tr><th>Data</th><th>Dia</th><th>Feriado</th><th>Rodízio</th><th><span class="sr">Ações</span></th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="5" class="mudo">Nenhum feriado cadastrado.</td></tr>'}</tbody>
      </table></div>
      <form class="form-feriado" data-form="adicionar-feriado">
        <div class="campo"><label for="feriado-nome">Nome do feriado</label>
          <input id="feriado-nome" name="nome" autocomplete="off" value="${escapar(digitado.nome || '')}"></div>
        <div class="campo"><label for="feriado-data">Data</label>
          <input id="feriado-data" name="data" type="date" value="${escapar(digitado.data || '')}"></div>
        <button type="submit" class="btn" id="adicionar-feriado">Adicionar feriado</button>
      </form>
    </section>`;
}

function secaoRodizios(dados) {
  const linhas = dados.rodizios.map((rodizio) => `
    <tr>
      <td>Rodízio ${rodizio.ordem}</td>
      <td>${escapar(formatarData(rodizio.inicio))}</td>
      <td>${escapar(formatarData(rodizio.fim))}</td>
      <td class="num">${rodizio.semanas}</td>
    </tr>`).join('');

  return `
    <section class="secao">
      <h3>Rodízios</h3>
      <div class="tabela"><table>
        <thead><tr><th>Rodízio</th><th>Início</th><th>Fim</th><th class="num">Semanas</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table></div>
    </section>`;
}

// Atividades fixas (como a prática simulada): a lista e o formulário para acrescentar. Depois de um erro,
// o formulário volta com o que foi digitado (ui.novaAtividade).
function secaoAtividades(dados, ui) {
  const linhas = atividadesDe(dados).map((atividade) => {
    const todos = dados.modulos.every((modulo) => atividade.modulos.includes(modulo.id));
    const modulos = todos ? 'Todos os módulos'
      : atividade.modulos.map((id) => porId(dados.modulos, id)?.nome).filter(Boolean).join(', ');
    const turno = rotuloSlot(atividade.slot);
    return `
      <tr>
        <td>${escapar(atividade.nome)}</td>
        <td>${escapar(turno)}</td>
        <td>${escapar(atividade.horario || '—')}</td>
        <td>${escapar(atividade.local || '—')}</td>
        <td>${escapar(modulos)}</td>
        <td>${atividade.contaNaCarga ? 'Sim' : 'Não'}</td>
        <td><button type="button" class="link perigo" data-acao="remover-atividade" data-id="${escapar(atividade.id)}"
          aria-label="Remover a atividade ${escapar(atividade.nome)} (${escapar(turno)})">Remover</button></td>
      </tr>`;
  }).join('');

  // Começa com os módulos do período escolhido marcados e "conta na carga" ligado; depois de um erro, volta como estava.
  const doPeriodo = dadosNaTela().modulos.map((m) => m.id);
  const digitado = ui.novaAtividade || { modulos: doPeriodo, contaNaCarga: true, dia: 'sex', turno: 't' };
  const opcao = (valor, texto, escolhida) => `<option value="${escapar(valor)}" ${escolhida ? 'selected' : ''}>${escapar(texto)}</option>`;
  const marca = (modulo) => `
    <label><input type="checkbox" name="modulos" value="${escapar(modulo.id)}" ${digitado.modulos.includes(modulo.id) ? 'checked' : ''}>
      ${escapar(modulo.nome)}</label>`;
  // Com vários períodos, os módulos vêm agrupados por período, cada grupo com o nome dele.
  const grupos = temVariosPeriodos(dados)
    ? periodosDe(dados).map((periodo) => ({ id: periodo.id, nome: periodo.nome, modulos: dados.modulos.filter((m) => m.periodoId === periodo.id) }))
    : [{ id: 'todos', nome: 'Módulos', modulos: dados.modulos }];
  const marcasDeModulo = grupos.map((grupo) => `
    <div class="radios" role="group" aria-labelledby="rotulo-atividade-${escapar(grupo.id)}">
      <span id="rotulo-atividade-${escapar(grupo.id)}">${escapar(grupo.nome)}</span>${grupo.modulos.map(marca).join('')}
    </div>`).join('');

  return `
    <section class="secao">
      <h3>Atividades fixas</h3>
      <p class="mudo">Turnos reservados para todos os grupos de um módulo, sem preceptor (como a prática simulada).
        Nesse turno, nenhum grupo do módulo pode ficar com preceptor.</p>
      <div class="tabela"><table class="tabela-atividades">
        <thead><tr><th>Atividade</th><th>Turno</th><th>Horário</th><th>Local</th><th>Módulos</th><th>Conta na carga</th>
          <th><span class="sr">Ações</span></th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="7" class="mudo">Nenhuma atividade fixa cadastrada.</td></tr>'}</tbody>
      </table></div>
      <form class="form-atividade" data-form="adicionar-atividade">
        <div class="campo"><label for="atividade-nome">Nome da atividade</label>
          <input id="atividade-nome" name="nome" autocomplete="off" placeholder="Prática simulada" value="${escapar(digitado.nome || '')}"></div>
        <div class="campo"><label for="atividade-local">Local</label>
          <input id="atividade-local" name="local" autocomplete="off" placeholder="UNICEUMA" value="${escapar(digitado.local || '')}"></div>
        <div class="campo"><label for="atividade-dia">Dia</label>
          <select id="atividade-dia" name="dia">${DIAS.map((dia) => opcao(dia.id, dia.nome, digitado.dia === dia.id)).join('')}</select></div>
        <div class="campo"><label for="atividade-turno">Turno</label>
          <select id="atividade-turno" name="turno">${TURNOS.map((t) => opcao(t.id, primeiraMaiuscula(t.apelido), digitado.turno === t.id)).join('')}</select></div>
        <div class="campo"><label for="atividade-horario">Horário</label>
          <input id="atividade-horario" name="horario" autocomplete="off" placeholder="13:00–17:00" value="${escapar(digitado.horario || '')}"></div>
        ${marcasDeModulo}
        <div class="radios">
          <label><input type="checkbox" name="contaNaCarga" value="sim" ${digitado.contaNaCarga ? 'checked' : ''}> Conta na carga horária</label>
        </div>
        <button type="submit" class="btn" id="adicionar-atividade">Adicionar atividade</button>
      </form>
    </section>`;
}

// Tabela turma × rodízio, com o módulo que cada turma faz em cada rodízio (do período escolhido).
function secaoRotacao(dados, doQualPeriodo) {
  const erros = validarRotacao(dados);
  const cabecalho = dados.rodizios.map((rodizio) => `<th>Rodízio ${rodizio.ordem}</th>`).join('');
  const linhas = dados.turmas.map((turma) => {
    const celulas = dados.rodizios.map((rodizio) => {
      const modulo = porId(dados.modulos, moduloDaTurma(dados, rodizio.id, turma.id));
      return `<td>${modulo ? escapar(modulo.nome) : '—'}</td>`;
    }).join('');
    return `<tr><th scope="row">${escapar(turma.nome)}</th>${celulas}</tr>`;
  }).join('');
  const situacao = erros.length
    ? `<div class="aviso erro">${erros.map(escapar).join('<br>')}</div>`
    : '<p class="mudo">Cada turma passa uma vez por cada módulo no semestre.</p>';

  return `
    <section class="secao">
      <h3>Rotação das turmas${doQualPeriodo}</h3>
      <div class="tabela"><table>
        <thead><tr><th>Turma</th>${cabecalho}</tr></thead>
        <tbody>${linhas}</tbody>
      </table></div>
      ${situacao}
    </section>`;
}

// Carga horária de cada módulo do período: total da matriz, parte teórica e parte prática (a que a escala precisa cobrir).
function secaoModulos(dados, doQualPeriodo) {
  const linhas = dados.modulos.map((modulo) => `
    <tr>
      <td>${escapar(modulo.nome)}</td>
      <td class="num">${escapar(modulo.horasTurno)} h</td>
      <td>${escapar(modulo.horarios.m)}</td>
      <td>${escapar(modulo.horarios.t)}</td>
      <td class="num">${escapar(modulo.metaHoras)} h</td>
      <td class="num">${escapar(modulo.horasTeoricas || 0)} h</td>
      <td class="num"><b>${escapar(metaPratica(modulo))} h</b></td>
    </tr>`).join('');

  return `
    <section class="secao">
      <h3>Módulos${doQualPeriodo}</h3>
      <div class="tabela"><table>
        <thead>
          <tr>
            <th>Módulo</th><th class="num">Horas por turno</th><th>Manhã</th><th>Tarde</th>
            <th class="num">Carga total</th><th class="num">Teoria</th><th class="num">Prática (meta da escala)</th>
          </tr>
        </thead>
        <tbody>${linhas}</tbody>
      </table></div>
      <p class="mudo">A parte teórica não acontece nos turnos da escala: cada grupo precisa fechar a parte prática no rodízio.</p>
    </section>`;
}

export const acoes = {
  'adicionar-area'(form) {
    const valores = new FormData(form);
    const moduloId = String(valores.get('moduloId') || '');
    const nome = String(valores.get('nome') || '');
    const resultado = adicionarArea(estado.dados, moduloId, nome);
    // Com erro, guarda o que foi digitado para o formulário voltar preenchido; com acerto, ele volta vazio.
    estado.ui.novaArea = resultado.ok ? null : { moduloId, nome };
    aplicar(resultado, `Área adicionada: ${nome.trim()}.`);
  },
  'remover-area'(botao) {
    const { modulo, area } = botao.dataset;
    aplicarComDesfazer(removerArea(estado.dados, modulo, area), `Área removida: ${area}.`, `Área ${area} voltou à lista.`);
  },
  'trocar-carga-pelo-calendario'(campo) {
    const mensagem = campo.checked
      ? 'A carga horária agora é contada pelo calendário, descontando os feriados.'
      : 'A carga horária voltou a ser contada por semanas, sem descontar os feriados.';
    aplicar(definirCargaPeloCalendario(estado.dados, campo.checked), mensagem);
  },
  'adicionar-feriado'(form) {
    const valores = new FormData(form);
    const feriado = { data: String(valores.get('data') || ''), nome: String(valores.get('nome') || '') };
    const resultado = adicionarFeriado(estado.dados, feriado);
    // Com erro, guarda o que foi digitado para o formulário voltar preenchido; com acerto, ele volta vazio.
    estado.ui.novoFeriado = resultado.ok ? null : feriado;
    aplicar(resultado, `Feriado adicionado: ${feriado.nome.trim()} (${formatarData(feriado.data)}).`);
  },
  'adicionar-atividade'(form) {
    const valores = new FormData(form);
    const dia = String(valores.get('dia') || '');
    const turno = String(valores.get('turno') || '');
    const atividade = {
      nome: String(valores.get('nome') || ''),
      local: String(valores.get('local') || ''),
      slot: `${dia}-${turno}`,
      horario: String(valores.get('horario') || ''),
      modulos: valores.getAll('modulos').map(String),
      contaNaCarga: valores.get('contaNaCarga') === 'sim',
    };
    const resultado = adicionarAtividade(estado.dados, atividade);
    // Com erro, guarda o que foi digitado para o formulário voltar preenchido; com acerto, ele volta ao começo.
    estado.ui.novaAtividade = resultado.ok ? null : { ...atividade, dia, turno };
    aplicar(resultado, resultado.ok ? `Atividade fixa adicionada: ${atividade.nome.trim()} (${rotuloSlot(atividade.slot)}).` : '');
  },
  'remover-atividade'(botao) {
    const atividade = atividadesDe(estado.dados).find((a) => a.id === botao.dataset.id);
    const descricao = atividade ? `${atividade.nome} (${rotuloSlot(atividade.slot)})` : '';
    aplicarComDesfazer(removerAtividade(estado.dados, botao.dataset.id), `Atividade fixa removida: ${descricao}.`,
      `Atividade fixa ${descricao} voltou à lista.`);
  },
  'remover-feriado'(botao) {
    const data = botao.dataset.data;
    const feriado = feriadosDe(estado.dados).find((f) => f.data === data);
    const nome = `${feriado ? feriado.nome : ''} (${formatarData(data)})`;
    aplicarComDesfazer(removerFeriado(estado.dados, data), `Feriado removido: ${nome}.`, `Feriado ${nome} voltou à lista.`);
  },
};
