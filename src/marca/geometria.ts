/**
 * Geometria da asa.
 *
 * 5 penas empilhadas. O ombro é um quarto de círculo que corta
 * o começo das primeiras penas; cada ponta termina em um quarto de elipse.
 * O recuo entre as pontas cresce sempre no mesmo passo, o que dá a curva da asa.
 */
export type OpcoesAsa = {
  /** largura da pena mais longa */
  largura?: number
  /** altura de cada pena */
  altura?: number
  /** respiro entre penas */
  respiro?: number
  /** raio do ombro */
  ombro?: number
  /** comprimento da curva na ponta */
  ponta?: number
  /** recuo da segunda pena em relação à primeira */
  recuo?: number
  /** quanto o recuo aumenta a cada pena */
  aumento?: number
}

export type Asa = { largura: number; altura: number; penas: string[]; pontas: number[]; topos: number[] }

const n = (v: number) => String(Math.round(v * 1000) / 1000)

/** A mesma asa com penas de alturas diferentes, usada quando as penas viram faixas de conteúdo. */
export function desenharFaixas({ largura, alturas, respiro, ombro, ponta, recuo, aumento }: Required<Omit<OpcoesAsa, 'altura'>> & { alturas: number[] }): Asa {
  const inicio = (y: number) => (y >= ombro ? 0 : ombro - Math.sqrt(ombro * ombro - (ombro - y) ** 2))
  const penas: string[] = []
  const pontas: number[] = []
  const topos: number[] = []
  let x = largura
  let passo = recuo
  let topo = 0
  for (const altura of alturas) {
    const base = topo + altura
    const fim = `H${n(x)}A${n(ponta)} ${n(altura)} 0 0 1 ${n(x - ponta)} ${n(base)}`
    const arco = `A${n(ombro)} ${n(ombro)} 0 0 1 ${n(inicio(topo))} ${n(topo)}Z`
    if (topo >= ombro) penas.push(`M0 ${n(topo)}${fim}H0Z`)
    else if (base >= ombro) penas.push(`M${n(inicio(topo))} ${n(topo)}${fim}H0V${n(ombro)}${arco}`)
    else penas.push(`M${n(inicio(topo))} ${n(topo)}${fim}H${n(inicio(base))}${arco}`)
    pontas.push(x)
    topos.push(topo)
    x -= passo
    passo += aumento
    topo = base + respiro
  }
  return { largura, altura: topo - respiro, penas, pontas, topos }
}

export function desenharAsa(o: OpcoesAsa = {}): Asa {
  const { largura = 27, altura = 4, respiro = 1, ombro = 15, ponta = 5.5, recuo = 3.2, aumento = 0.9 } = o
  return desenharFaixas({ largura, alturas: Array(5).fill(altura), respiro, ombro, ponta, recuo, aumento })
}

/** Marca oficial, em grade de 24 unidades de altura. */
export const ASA = desenharAsa()

/** Versão ajustada ao pixel para 14 a 18 px: penas de 2 px com respiro de 1 px. */
export const ASA_MINI = desenharAsa({ largura: 16, altura: 2, respiro: 1, ombro: 8, ponta: 2.6, recuo: 1.9, aumento: 0.6 })
