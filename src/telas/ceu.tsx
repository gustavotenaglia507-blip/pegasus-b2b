/** O céu da empresa: cada vendedor é um pégaso, na altura dos seus pontos. O tempo mostra o ritmo da meta do mês. */
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { inteiro, plural, primeiroNome } from '../../shared/numeros.ts'
import type { Resposta } from '../kit/api.ts'
import { useEu } from '../kit/eu.tsx'
import { Numero } from '../kit/pecas.tsx'
import { Pegaso } from '../marca/peg.tsx'

const TEMPO = {
  limpo: ['Céu limpo', 'A equipe está no ritmo da meta do mês.'],
  nuvens: ['Nuvens à vista', 'A equipe está um pouco atrás da meta do mês.'],
  chuva: ['Tempo fechado', 'A equipe está longe do ritmo da meta do mês.'],
} as const
/** Onde cada nuvem passa: altura em %, tamanho, segundos para atravessar e onde começa. */
const NUVENS = [[24, 1, 95, 12], [58, 0.7, 70, 64], [38, 1.25, 120, 78], [70, 0.9, 84, 34], [14, 0.8, 76, 48], [48, 1.1, 104, 2]]

export function Ceu({ d }: { d: Resposta<'ranking'> }) {
  const eu = useEu()
  const caixa = useRef<HTMLElement>(null)
  const [cabem, setCabem] = useState(10)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setCabem(Math.max(3, Math.floor(e.contentRect.width / 112))))
    o.observe(caixa.current!)
    return () => o.disconnect()
  }, [])
  const frente = d.pessoas.slice(0, cabem)
  const minha = d.pessoas.find((p) => p.id === eu.id)
  if (minha && !frente.includes(minha)) frente.splice(-1, 1, minha)
  // cada um tem o seu lugar no céu; o que muda é só a altura
  const voo = [...frente].sort((a, b) => a.id - b.id)
  const max = d.pessoas[0]?.pontos ?? 0
  // o chão do céu fica um pouco abaixo do último, para a diferença aparecer; quem não tem pontos fica no zero
  const chao = Math.floor(Math.min(...voo.map((p) => p.pontos)) * 0.8)
  const altura = (pontos: number) => (max > chao ? (pontos - chao) / (max - chao) : 0)
  const tempo = d.clima ?? 'limpo'
  const fora = d.pessoas.length - voo.length
  return (
    <section className="ceu" data-tempo={tempo} ref={caixa} aria-label="Céu da empresa">
      <div className="ceu-fundo" aria-hidden="true">
        {tempo !== 'chuva' && <i className="ceu-sol" />}
        {NUVENS.slice(0, tempo === 'limpo' ? 3 : 6).map(([y, t, s, x], i) => <span key={i} className="nuvem" style={{ '--y': `${y}%`, '--t': t, '--s': `${s}s`, '--x': x } as CSSProperties}><i /><i /><i /></span>)}
        {tempo === 'chuva' && Array.from({ length: 34 }, (_, i) => <i key={i} className="gota" style={{ left: `${(i * 37) % 101}%`, animationDelay: `${-((i * 0.31) % 1.4)}s` }} />)}
      </div>
      <header>
        <h2>{max ? TEMPO[tempo][0] : 'Ninguém decolou ainda'}</h2>
        <p>{d.clima ? TEMPO[d.clima][1] : 'Quem faz mais pontos voa mais alto.'}{fora > 0 && ` Mais ${plural(fora, 'pessoa', 'pessoas')} na lista abaixo.`}</p>
      </header>
      <ol>
        {voo.map((p, i) => {
          const lider = max > 0 && p.id === d.pessoas[0].id
          return (
            <li key={p.id} data-eu={p.id === eu.id || undefined} data-lider={lider || undefined} data-chao={!p.pontos || undefined} style={{ '--alt': altura(p.pontos), '--k': i } as CSSProperties}>
              <Link to={`/equipe/${p.id}`} title={`${p.nome}, nível ${p.nivel}`}>
                <span className="ceu-corpo">
                  {p.vendeuHoje && <span className="rastro" title="Vendeu hoje"><i /><i /><i /></span>}
                  <Pegaso t={lider ? 96 : 68} humor={p.pontos ? 'pensando' : 'parada'} />
                </span>
                <strong>{p.id === eu.id ? 'Você' : primeiroNome(p.nome)}</strong>
                <span className="ceu-pontos"><Numero v={p.pontos} />{p.vendeuHoje && <em>vendeu hoje</em>}</span>
              </Link>
            </li>
          )
        })}
      </ol>
      {max > 0 && <><span className="ceu-marca" style={{ '--alt': 1 } as CSSProperties}>{inteiro(max)}</span><span className="ceu-marca" style={{ '--alt': 0.5 } as CSSProperties}>{inteiro(Math.round((max + chao) / 2))}</span><span className="ceu-marca" style={{ '--alt': 0 } as CSSProperties}>{inteiro(chao)}</span></>}
    </section>
  )
}
