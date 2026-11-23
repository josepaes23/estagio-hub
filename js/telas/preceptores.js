// Cadastros > Preceptores: a lista do período escolhido, com filtro por módulo e busca por nome ou CRM.
// A ficha de cada preceptor abre numa gaveta (telas/ficha-preceptor.js).
import { estado, dadosNaTela } from '../estado.js';
import { porId, porNome, camposFaltando, faltaParaOsOficios, descreverDias, locaisQueValem } from '../dominio/index.js';
import { opcoesDeModulo } from '../componentes.js';
import { escapar, plural, semAcento } from '../util.js';

export function telaPreceptores() {
  const { ui } = estado;
  const dados = dadosNaTela();
  const lista = preceptoresFiltrados(dados, ui);
  const linhas = lista.map((preceptor) => linhaDoPreceptor(dados, preceptor)).join('');

  return `
    <section class="secao">
      <h2>Preceptores</h2>
      <div class="ferramentas">
        <div class="campo-inline">
          <label for="filtro-modulo">Módulo</label>
          <select id="filtro-modulo" data-mudar="filtrar-preceptores">
            <option value="">Todos</option>
            ${opcoesDeModulo(dados, ui.filtroModulo)}
          </select>
        </div>
        <div class="campo-inline cresce">
          <label for="busca">Buscar</label>
          <input id="busca" type="search" autocomplete="off" placeholder="Nome ou CRM" value="${escapar(ui.busca)}"
            data-digitar="buscar-preceptor">
        </div>
        <button type="button" class="btn" data-acao="novo-preceptor">Novo preceptor</button>
      </div>
      <p class="mudo">${plural(lista.length, 'preceptor', 'preceptores')}</p>
      <div class="tabela"><table>
        <thead>
          <tr>
            <th>Preceptor</th><th>Módulo</th><th>Unidade e setor</th><th>Horário de preceptoria</th><th>Cadastro</th>
            <th><span class="sr">Ações</span></th>
          </tr>
        </thead>
        <tbody>${linhas || '<tr><td colspan="6" class="mudo">Nenhum preceptor encontrado.</td></tr>'}</tbody>
      </table></div>
    </section>`;
}

// Um filtro de módulo de outro período (que não está na lista) vale como "Todos".
function preceptoresFiltrados(dados, ui) {
  const termo = semAcento(ui.busca);
  const filtro = porId(dados.modulos, ui.filtroModulo) ? ui.filtroModulo : '';
  return dados.preceptores
    .filter((p) => !filtro || p.moduloId === filtro)
    .filter((p) => !termo || semAcento(p.nome).includes(termo) || String(p.crm).includes(termo))
    .sort(porNome);
}

function linhaDoPreceptor(dados, preceptor) {
  const modulo = porId(dados.modulos, preceptor.moduloId);
  const unidade = porId(dados.unidades, preceptor.unidadeId);
  const faltam = camposFaltando(preceptor);
  const crm = preceptor.crm ? `CRM-MA ${escapar(preceptor.crm)}` : 'Sem CRM';
  // O que a ficha exige para salvar vem primeiro; o que só os ofícios pedem (matrícula, endereço...) vem depois.
  const paraOsOficios = faltaParaOsOficios(preceptor);
  let situacao = '<span class="mudo">Completo</span>';
  if (faltam.length) {
    situacao = `<span class="txt-aviso">Falta ${escapar(faltam.join(', '))}</span>${paraOsOficios.length
      ? `<span class="sub">Para os ofícios: ${escapar(paraOsOficios.join(', '))}</span>` : ''}`;
  } else if (paraOsOficios.length) {
    situacao = `<span class="txt-aviso">Falta para os ofícios: ${escapar(paraOsOficios.join(', '))}</span>`;
  }

  return `
    <tr>
      <td><b>${escapar(preceptor.nome)}</b><span class="sub">${crm}</span></td>
      <td>${escapar(modulo.nome)}</td>
      <td>${unidade ? escapar(unidade.nome) : '—'}<span class="sub">${escapar(preceptor.setor || '')}${locaisQueValem(preceptor) ? ' · e outros locais' : ''}</span></td>
      <td class="horario-txt">${escapar(descreverDias(preceptor.horario))}</td>
      <td>${situacao}</td>
      <td><button type="button" class="link" data-acao="abrir-ficha" data-id="${escapar(preceptor.id)}"
        aria-label="Abrir ficha de ${escapar(preceptor.nome)}">Abrir ficha</button></td>
    </tr>`;
}

export const acoes = {
  'filtrar-preceptores'(campo) {
    estado.ui.filtroModulo = campo.value;
  },
  'buscar-preceptor'(campo) {
    estado.ui.busca = campo.value;
  },
};
