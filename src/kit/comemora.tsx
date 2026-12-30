import { type CSSProperties, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { reais } from '../../shared/numeros.ts'
import { ASA } from '../marca/geometria.ts'
import { Numero } from './pecas.tsx'

type Venda = { id: number; empresa: string; valor: number }
let venda: Venda | null = null
let n = 0
const ouvintes = new Set<() => void>()
const mudar = (v: Venda | null) => {
  venda = v
  for (const f of ouvintes) f()
}
/** Toma a tela por uns segundos quando alguém fecha uma venda. */
export const comemorar = (v: Omit<Venda, 'id'>) => mudar({ ...v, id: ++n })

const DURA = 5600
const CORES = ['var(--latao)', 'var(--cobre)', 'var(--aco)', 'var(--prata)', 'var(--verdete)']
/** Duas explosões de penas: cada uma sai do centro, abre em leque e depois cai. */
const penas = () =>
  Array.from({ length: 96 }, (_, i) => {
    const a = Math.random() * Math.PI * 2
    const r = 18 + Math.random() * 46
    return { background: CORES[i % 5], '--x': `${Math.cos(a) * r}vw`, '--y': `${Math.sin(a) * r * 0.8 - 12}vh`, '--g': `${Math.random() * 1400 - 700}deg`, '--t': `${12 + Math.random() * 34}px`, animationDelay: `${(i % 2 ? 1500 : 620) + Math.random() * 160}ms`, animationDuration: `${2300 + Math.random() * 1300}ms` } as CSSProperties
  })

export function Comemoracao() {
  const v = useSyncExternalStore((f) => (ouvintes.add(f), () => ouvintes.delete(f)), () => venda)
  return v && <Festa key={v.id} v={v} />
}
function Festa({ v }: { v: Venda }) {
  const caixa = useRef<HTMLDivElement>(null)
  const [l] = useState(penas)
  const [saindo, setSaindo] = useState(false)
  useEffect(() => {
    // na camada de cima, para cobrir também uma gaveta aberta
    caixa.current?.showPopover?.()
    const sair = () => setSaindo(true)
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && sair()
    const t = setTimeout(sair, DURA)
    addEventListener('keydown', tecla)
    return () => (clearTimeout(t), removeEventListener('keydown', tecla))
  }, [])
  useEffect(() => {
    if (!saindo) return
    const t = setTimeout(() => mudar(null), 420)
    return () => clearTimeout(t)
  }, [saindo])
  return (
    <div ref={caixa} popover="manual" className="vendeu" data-saindo={saindo || undefined} role="status" aria-label={`Vendeu! ${reais(v.valor)} para ${v.empresa}`} onClick={() => setSaindo(true)}>
      <div className="vendeu-faixas" aria-hidden="true">{CORES.map((c, i) => <i key={c} style={{ background: c, '--i': i } as CSSProperties} />)}</div>
      <div className="vendeu-raios" aria-hidden="true" />
      <div className="vendeu-penas" aria-hidden="true">{l.map((s, i) => <i key={i} style={s} />)}</div>
      <div className="vendeu-meio" aria-hidden="true">
        <div className="vendeu-voo"><svg viewBox={`0 0 ${ASA.largura} ${ASA.altura}`} fill="currentColor">{ASA.penas.map((d, i) => <path key={d} d={d} style={{ '--i': i } as CSSProperties} />)}</svg></div>
        <strong className="cartaz vendeu-titulo">{[...'Vendeu!'].map((c, i) => <span key={i} style={{ '--i': i } as CSSProperties}>{c}</span>)}</strong>
        <p className="vendeu-valor"><b><Numero v={v.valor} como={reais} /></b><span>{v.empresa}</span></p>
      </div>
    </div>
  )
}
