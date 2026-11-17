// Cadastros > Unidades: as unidades concedentes, com seus setores e quantos preceptores cada uma tem.
import { estado } from '../estado.js';
import { locaisQueValem } from '../dominio/index.js';
import { escapar } from '../util.js';

// O preceptor atende nesta unidade como principal ou em algum turno?
const atendeNaUnidade = (preceptor, unidadeId) => preceptor.unidadeId === unidadeId
  || Object.values(locaisQueValem(preceptor) || {}).some((local) => local.unidadeId === unidadeId);

export function telaUnidades() {
  const { dados } = estado;
  const linhas = dados.unidades.map((unidade) => {
    const preceptores = dados.preceptores.filter((p) => atendeNaUnidade(p, unidade.id)).length;
    return `
      <tr>
        <td><b>${escapar(unidade.nome)}</b></td>
        <td>${escapar(unidade.municipio)}</td>
        <td>${escapar(unidade.esfera)}</td>
        <td>${escapar(unidade.setores.join(', '))}</td>
        <td class="num">${preceptores}</td>
      </tr>`;
  }).join('');

  return `
    <section class="secao">
      <h2>Unidades concedentes</h2>
      <div class="tabela"><table>
        <thead>
          <tr><th>Unidade concedente</th><th>Município</th><th>Esfera</th><th>Setores</th><th class="num">Preceptores</th></tr>
        </thead>
        <tbody>${linhas}</tbody>
      </table></div>
    </section>`;
}
