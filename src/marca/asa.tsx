import { ASA, ASA_MINI } from './geometria.ts'
import { ENTERPRISES, PEGASUS } from './nome.ts'

export type Setor = 'vendas' | 'rh'
/** Pena 1 é RH e pena 4 é Vendas, como no manual. A quinta nunca acende. */
const PENA: Record<Setor, { i: number; cor: string }> = { rh: { i: 0, cor: 'var(--cobre)' }, vendas: { i: 3, cor: 'var(--aco)' } }

/** A asa da marca. Sem setor, sai inteira em prata. */
export function Asa({ altura = 24, acesa, titulo }: { altura?: number; acesa?: Setor; titulo?: string }) {
  const a = altura <= 18 ? ASA_MINI : ASA
  return (
    <svg width={(altura * a.largura) / a.altura} height={altura} viewBox={`0 0 ${a.largura} ${a.altura}`} role={titulo ? 'img' : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      {a.penas.map((d, i) => (
        <path key={d} d={d} fill={!acesa ? 'var(--texto)' : PENA[acesa].i === i ? PENA[acesa].cor : 'var(--apagada)'} />
      ))}
    </svg>
  )
}
export function Assinatura({ altura = 24 }: { altura?: number }) {
  return (
    <svg className="assinatura" width={(altura * 293.04) / 24} height={altura} viewBox="0 0 293.04 24" role="img" aria-label="Pegasus enterprises">
      {ASA.penas.map((d) => (
        <path key={d} d={d} fill="var(--texto)" />
      ))}
      <path fill="var(--texto)" transform="translate(33.98 19.67)" d={PEGASUS} />
      <path fill="var(--texto2)" transform="translate(145.55 19.67)" d={ENTERPRISES} />
    </svg>
  )
}
