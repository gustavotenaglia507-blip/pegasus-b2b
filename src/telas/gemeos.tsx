/** Clientes gêmeos: mostra quem mais compra e procura empresas iguais. */
import { type CSSProperties, useState } from 'react'
import type { Molde, Porte } from '../../shared/filtros.ts'
import { inteiro, plural, porcento, reaisCurto } from '../../shared/numeros.ts'
import { type Resposta, buscarFora, useVer } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { Bloco, Pronto } from '../kit/pecas.tsx'
import { Icone, iconeDoRamo } from '../marca/icone.tsx'

const SAO: Record<Porte, string> = { mei: 'MEI', micro: 'microempresa', pequena: 'de pequeno porte', grande: 'de médio ou grande porte' }
type D = Resposta<'gemeos'>
type P = D['padroes'][number]
export function Gemeos({ procurar }: { procurar: (m: Molde) => void }) {
  const [t, setT] = useState('')
  const [indo, setIndo] = useState<number | null>(null)
  const q = useVer('gemeos', { busca: t })
  const partir = async (id: number) => {
    setIndo(id)
    try {
      procurar(await buscarFora('gemeos.molde', { id }))
    } catch (e) {
      dizer((e as Error).message, { mal: true })
      setIndo(null)
    }
  }
  return (
    <Pronto q={q} altura={420}>
      {(d) => (
        <div className="pilha">
          {d.padroes.length > 0 ? (
            <>
              <p className="frase">Comparei {plural(d.ganhas, 'venda ganha', 'vendas ganhas')} com as perdidas. Estes ramos rendem mais por negócio levado até o fim.</p>
              <ol className="gemeos">{d.padroes.map((p, i) => <Par key={p.ramo} p={p} i={i} procurar={procurar} />)}</ol>
            </>
          ) : (
            <div className="bloco gemeos-falta">
              <Icone nome="gemeos" t={120} cheio={d.ganhas / d.minimo} />
              <div>
                <h2>{d.ganhas < d.minimo ? `Faltam ${plural(d.minimo - d.ganhas, 'venda', 'vendas')} para achar o padrão` : 'Suas vendas estão espalhadas demais'}</h2>
                <p>{d.ganhas < d.minimo ? `Com ${d.minimo} vendas ganhas, o sistema descobre sozinho qual tipo de empresa mais compra de você.` : 'Nenhum ramo juntou três vendas ainda.'}{d.clientes.length > 0 && ' Por enquanto, escolha um cliente bom aqui embaixo.'}</p>
              </div>
            </div>
          )}
          {(d.clientes.length > 0 || t) && (
            <Bloco titulo="Partir de um cliente" lado={<input className="entrada gemeos-busca" type="search" placeholder="Buscar cliente" aria-label="Buscar cliente" value={t} onChange={(e) => setT(e.target.value)} />}>
              <ul className="moldes">
                {d.clientes.map((c) => (
                  <li key={c.id}>
                    <button type="button" disabled={indo !== null} aria-busy={indo === c.id} onClick={() => partir(c.id)}>
                      <Icone nome={iconeDoRamo(c.segmento)} t={38} />
                      <span><strong>{c.empresa}</strong><small>{indo === c.id ? 'Lendo os dados da empresa' : [c.segmento, c.cidade].filter(Boolean).join(', ')}</small></span>
                      <b>{reaisCurto(c.total)}</b>
                    </button>
                  </li>
                ))}
              </ul>
              {!d.clientes.length && <p className="apoio">Nenhum cliente com esse nome.</p>}
            </Bloco>
          )}
        </div>
      )}
    </Pronto>
  )
}
function Par({ p, i, procurar }: { p: P; i: number; procurar: (m: Molde) => void }) {
  const de = Math.round(p.taxa * 10)
  const icone = iconeDoRamo(p.ramo)
  const ir = (uf: string, cidades: string[]) => procurar({ nome: p.ramo, ramo: p.ramo, cnaes: p.cnaes, uf, cidades, bairro: null, porte: p.porte, aberta_em: null, capital: null, filial: null })
  const ufs = [...new Set(p.lugares.map((l) => l.uf))]
  return (
    <li style={{ '--i': i } as CSSProperties}>
      <span className="gemeos-par" aria-hidden="true"><Icone nome={icone} t={92} /><Icone nome={icone} t={92} /></span>
      <h2>{p.ramo}</h2>
      <p><strong className="cartaz">{de ? `${de} de 10` : porcento(p.taxa)}</strong>negócios viram venda</p>
      <p className="gemeos-conta">{reaisCurto(p.media)} em média, {inteiro(p.ganhos)} de {inteiro(p.fechados)} fechados{p.porte && `. A maioria é ${SAO[p.porte]}`}</p>
      <div className="gemeos-onde">
        <small>Procurar iguais em</small>
        {p.lugares.map((l) => <button key={l.cidade + l.uf} type="button" onClick={() => ir(l.uf, [l.cidade])}>{l.cidade}, {l.uf}<b>{plural(l.n, 'cliente', 'clientes')}</b></button>)}
        {ufs.slice(0, 2).map((u) => <button key={u} type="button" onClick={() => ir(u, [])}>{u} inteiro</button>)}
      </div>
    </li>
  )
}
