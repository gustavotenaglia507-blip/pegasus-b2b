import { Link } from 'react-router'
import { plural, porcento, reaisCurto } from '../../shared/numeros.ts'
import { useVer } from '../kit/api.ts'
import { Bloco, Medida, Numero, Pronto, Rosto, Vazio } from '../kit/pecas.tsx'
import { Icone } from '../marca/icone.tsx'
import { DESENHO_ETAPA } from './painel.tsx'

/** Para quem tem equipe: por que se perde, em que etapa e quem precisa de ajuda. */
export function Perdas({ pessoa }: { pessoa: number | null }) {
  const q = useVer('perdas', { pessoa })
  return (
    <Pronto q={q}>
      {(d) => {
        if (!d.pessoas.length) return <div className="bloco"><Vazio icone="perdido" titulo="Nenhum negócio fechado em 90 dias">Quando houver vendas e perdas, a comparação aparece aqui.</Vazio></div>
        const ajuda = d.pessoas.filter((p) => p.ajuda)
        const maxM = Math.max(1, ...d.motivos.map((m) => m.n))
        const maxE = Math.max(1, ...d.etapas.map((e) => e.n))
        return (
          <div className="pilha">
            <div className="colunas tres">
              <section className="bloco" data-cheio="vendas"><Icone nome="perdido" t={96} monta /><p className="numerao cartaz"><Numero v={d.total} como={reaisCurto} /></p><header><h2>{plural(d.n, 'negócio perdido', 'negócios perdidos')} em 90 dias</h2></header><p>De cada 10 fechados, {Math.round(d.taxa * 10)} viram venda.</p></section>
              <Bloco titulo="Por que se perde" setor="vendas"><ul className="canais">{d.motivos.map((m) => <li key={m.nome}><div><strong>{m.nome}</strong><span>{m.n}, {reaisCurto(m.total)}</span></div><Medida parte={m.n / maxM} rotulo={m.nome} /></li>)}</ul></Bloco>
              <Bloco titulo="Em que etapa" setor="vendas"><ul className="canais">{d.etapas.map((e) => <li key={e.id}><div><strong><Icone nome={DESENHO_ETAPA[e.id]} t={16} /> {e.nome}</strong><span>{e.n}</span></div><Medida parte={e.n / maxE} rotulo={e.nome} /></li>)}</ul></Bloco>
            </div>
            <Bloco titulo={ajuda.length ? `${plural(ajuda.length, 'pessoa precisa', 'pessoas precisam')} de ajuda` : 'Pessoa por pessoa'} setor="rh">
              <div className="rola">
                <table className="tabela tabela-perdas">
                  <thead><tr><th>Pessoa</th><th>Vende</th><th className="num">Perdidos</th><th className="so-largo">Perde mais por</th><th className="so-largo">Perde mais em</th><th className="num">Valor perdido</th></tr></thead>
                  <tbody>
                    {d.pessoas.map((p) => (
                      <tr key={p.id}>
                        <td><Link className="pessoa" to={`/equipe/${p.id}`}><Rosto nome={p.nome} tamanho={36} /><span>{p.nome}{p.ajuda && <small className="ruim">Vende menos que a equipe</small>}</span></Link></td>
                        <td style={{ minWidth: 130 }}><strong>{porcento(p.taxa)}</strong><Medida fina parte={p.taxa} marca={d.taxa} rotulo={`Vendas de ${p.nome}`} /></td>
                        <td className="num">{p.perdidos} de {p.ganhos + p.perdidos}</td>
                        <td className="so-largo">{p.motivo || 'Nenhuma perda'}{p.motivoN > 1 && <small>{p.motivoN} vezes</small>}</td>
                        <td className="so-largo">{p.etapa}</td>
                        <td className="num">{reaisCurto(p.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="q" style={{ marginTop: 16 }}>O traço marca a média da equipe, {porcento(d.taxa)}. O aviso aparece com pelo menos cinco negócios fechados.</p>
            </Bloco>
          </div>
        )
      }}
    </Pronto>
  )
}
