import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'

export function useLargura<T extends HTMLElement>(inicial = 600) {
  const ref = useRef<T>(null)
  const [l, setL] = useState(inicial)
  useEffect(() => {
    if (!ref.current) return
    const o = new ResizeObserver(([e]) => setL(Math.max(200, e.contentRect.width)))
    o.observe(ref.current)
    return () => o.disconnect()
  }, [])
  return [ref, l] as const
}
/** Barras verticais simples, uma cor, com leitura por barra. */
export function Barras({ dados, altura = 150, formatar, meta, rotulo }: { dados: { nome: string; valor: number; apagada?: boolean; dica: ReactNode }[]; altura?: number; formatar?: (v: number) => string; meta?: { valor: number; nome: string }; rotulo: string }) {
  const [ref, w] = useLargura<HTMLDivElement>(400)
  const [i, setI] = useState<number | null>(null)
  const max = Math.max(1, meta?.valor ?? 0, ...dados.map((d) => d.valor))
  const [t, b] = [formatar ? 22 : 8, 24]
  const passo = w / Math.max(1, dados.length)
  const larg = passo - Math.min(6, passo * 0.16)
  const h = (v: number) => ((altura - t - b) * v) / max
  const cada = Math.ceil(40 / passo)
  return (
    <div ref={ref} className="grafico" role="img" aria-label={rotulo} onPointerLeave={() => setI(null)}>
      <svg width={w} height={altura} aria-hidden="true">
        <line x1="0" x2={w} y1={altura - b} y2={altura - b} stroke="var(--linha)" />
        {dados.map((d, k) => {
          const x = passo * k + (passo - larg) / 2
          const a = Math.max(d.valor > 0 ? 3 : 0, h(d.valor))
          const r = Math.min(a, larg * 0.42)
          const y = altura - b - a
          return (
            <g key={k} onPointerEnter={() => setI(k)} onPointerDown={() => setI(k)}>
              <rect x={passo * k} y="0" width={passo} height={altura} fill="transparent" />
              <path className="barra" style={{ '--i': k } as CSSProperties} d={`M${x} ${y + a}V${y}H${x + larg - r}A${r} ${r} 0 0 1 ${x + larg} ${y + r}V${y + a}Z`} fill={d.apagada ? 'color-mix(in oklab, var(--pigmento) 40%, var(--n1))' : 'var(--pigmento)'} opacity={i === null || i === k ? 1 : 0.55} />
              {k % cada === 0 && (
                <text x={passo * k + passo / 2} y={altura - 6} textAnchor="middle">
                  {d.nome}
                </text>
              )}
            </g>
          )
        })}
        {meta && meta.valor > 0 && <line x1="0" x2={w} y1={altura - b - h(meta.valor)} y2={altura - b - h(meta.valor)} stroke="var(--texto)" strokeWidth="3" />}
        {formatar && larg > 26 && dados.map((d, k) => (
          <text key={k} className="forte" pointerEvents="none" x={passo * k + passo / 2} y={altura - b - Math.max(d.valor > 0 ? 3 : 0, h(d.valor)) - 7} textAnchor="middle">
            {formatar(d.valor)}
          </text>
        ))}
      </svg>
      {i !== null && (
        <div className="dica" style={i > dados.length / 2 ? { right: w - passo * i + 6, top: 0 } : { left: passo * (i + 1) + 6, top: 0 }}>
          {dados[i].dica}
        </div>
      )}
    </div>
  )
}
/** Tracinhos do ritmo recente, um por dia útil. O último é hoje. */
export function Tracos({ dias, meta, largura = 96, altura = 24 }: { dias: number[]; meta: number; largura?: number; altura?: number }) {
  const max = Math.max(meta * 1.3, ...dias)
  const p = largura / dias.length
  return (
    <svg width={largura} height={altura} role="img" aria-label={`Contatos nos últimos ${dias.length} dias úteis: ${dias.join(', ')}`}>
      {dias.map((v, i) => {
        const h = Math.max(2, (altura * v) / max)
        return <rect key={i} className="barra" style={{ '--i': i } as CSSProperties} x={i * p} y={altura - h} width={p - 2} height={h} fill={v >= meta ? 'var(--pigmento)' : 'color-mix(in oklab, var(--pigmento) 38%, var(--n1))'} />
      })}
    </svg>
  )
}
