import { type CSSProperties, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Icone } from '../marca/icone.tsx'
import { Numero } from './pecas.tsx'

type Festa = { pontos: number; subiu: { nivel: number; faixa: string } | null; missoes: { titulo: string; premio: number }[]; conquistas: { nome: string; texto: string }[] }
export type Dito = { id: number; texto?: string; mal?: boolean; pontos?: number; festa?: Festa }
let ditos: Dito[] = []
let n = 0
const ouvintes = new Set<() => void>()
const mudar = (l: Dito[]) => {
  ditos = l
  for (const f of ouvintes) f()
}
const por = (d: Omit<Dito, 'id'>, ms: number) => {
  const id = ++n
  mudar([...ditos.slice(-2), { ...d, id }])
  setTimeout(() => mudar(ditos.filter((x) => x.id !== id)), ms)
}
export const dizer = (texto: string, o: { mal?: boolean; pontos?: number } = {}) => por({ texto, ...o }, o.mal ? 6500 : 4200)
export const festejar = (festa: Festa) => por({ festa }, 8000)

/** Penas caindo: subiu de nível, cumpriu missão ou fechou venda. */
const CORES = ['var(--cobre)', 'var(--aco)', 'var(--prata)', 'oklch(0.79 0.07 170)', 'oklch(0.83 0.075 100)']
function Chuva() {
  const [l] = useState(() => Array.from({ length: 44 }, (_, i) => ({ left: `${Math.random() * 100}%`, background: CORES[i % 5], '--g': `${Math.random() * 900 - 450}deg`, '--x': `${Math.random() * 30 - 15}vw`, '--t': `${18 + Math.random() * 40}px`, animationDelay: `${Math.random() * 700}ms`, animationDuration: `${1700 + Math.random() * 1300}ms` }) as CSSProperties))
  return <div className="chuva" aria-hidden="true">{l.map((s, i) => <i key={i} style={s} />)}</div>
}
export function Ditos() {
  const l = useSyncExternalStore((f) => (ouvintes.add(f), () => ouvintes.delete(f)), () => ditos)
  const caixa = useRef<HTMLDivElement>(null)
  // na camada de cima, para aparecer também com uma gaveta aberta
  useEffect(() => {
    const c = caixa.current
    if (!c?.showPopover) return
    if (c.matches(':popover-open')) c.hidePopover()
    if (l.length) c.showPopover()
  }, [l])
  return (
    <div ref={caixa} popover="manual" className="ditos" role="status">
      {l.filter((d) => d.festa || (d.pontos ?? 0) >= 100).slice(-1).map((d) => <Chuva key={d.id} />)}
      {l.map((d) =>
        d.festa ? (
          <div key={d.id} className="dito festa">
            <Icone nome={d.festa.conquistas.length ? 'ganho' : d.festa.subiu ? 'sobe' : 'missao'} t={104} monta />
            {d.festa.subiu && (
              <>
                <small>Subiu de nível</small>
                <strong>
                  Nível {d.festa.subiu.nivel}, {d.festa.subiu.faixa}
                </strong>
              </>
            )}
            {d.festa.missoes.map((m) => (
              <p key={m.titulo}>
                <small>Missão cumprida</small>
                <strong>{m.titulo}</strong>
                <b>+{m.premio}</b>
              </p>
            ))}
            {d.festa.conquistas.map((c) => (
              <p key={c.nome}>
                <small>Conquista</small>
                <strong>{c.nome}</strong>
                {c.texto}
              </p>
            ))}
          </div>
        ) : (
          <p key={d.id} className={`dito ${d.mal ? 'mal' : ''}`}>
            <Icone nome={d.mal ? 'perdido' : d.pontos ? 'novo' : 'confere'} t={22} />
            {d.texto}
            {!!d.pontos && d.pontos > 0 && <b>+<Numero v={d.pontos} /></b>}
          </p>
        ),
      )}
    </div>
  )
}
