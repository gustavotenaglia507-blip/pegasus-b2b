/** Quem responde a quem, e quem enxerga quem. Só regra, sem banco. */
export type No = { id: number; gestor_id: number | null }
export const ALCANCES = ['proprio', 'equipe', 'empresa'] as const
export type Alcance = (typeof ALCANCES)[number]
export const NOME_ALCANCE: Record<Alcance, string> = { proprio: 'Só os próprios dados', equipe: 'A própria equipe', empresa: 'Todos os funcionários' }

/** A pessoa e todo mundo abaixo dela, em qualquer profundidade. */
export function abaixoDe(gente: readonly No[], raiz: number): number[] {
  const filhos = new Map<number, number[]>()
  for (const p of gente) if (p.gestor_id !== null) filhos.set(p.gestor_id, [...(filhos.get(p.gestor_id) ?? []), p.id])
  const visto = new Set<number>([raiz])
  const fila = [raiz]
  while (fila.length) for (const f of filhos.get(fila.shift()!) ?? []) if (!visto.has(f)) visto.add(f), fila.push(f)
  return [...visto]
}

/** Trocar o gestor não pode criar um círculo: ninguém responde a quem está abaixo dele. */
export function podeResponderA(gente: readonly No[], pessoa: number, gestor: number | null): boolean {
  return gestor === null || !abaixoDe(gente, pessoa).includes(gestor)
}

export function alcancadas(gente: readonly No[], eu: number, alcance: Alcance): number[] {
  if (alcance === 'empresa') return gente.map((p) => p.id)
  return alcance === 'equipe' ? abaixoDe(gente, eu) : [eu]
}

/** A linha de comando, da pessoa até o topo. */
export function acimaDe(gente: readonly No[], pessoa: number): number[] {
  const mapa = new Map(gente.map((p) => [p.id, p.gestor_id]))
  const l: number[] = []
  let x = mapa.get(pessoa) ?? null
  while (x !== null && !l.includes(x)) {
    l.push(x)
    x = mapa.get(x) ?? null
  }
  return l
}

/** Ordem de árvore, com a profundidade, para listas e seletores. */
export function emArvore<T extends No>(gente: readonly T[]): (T & { nivel: number })[] {
  const ids = new Set(gente.map((p) => p.id))
  const saida: (T & { nivel: number })[] = []
  const visto = new Set<number>()
  const descer = (pai: number | null, nivel: number) => {
    for (const p of gente) {
      const doPai = pai === null ? p.gestor_id === null || !ids.has(p.gestor_id) : p.gestor_id === pai
      if (!doPai || visto.has(p.id)) continue
      visto.add(p.id)
      saida.push({ ...p, nivel })
      descer(p.id, nivel + 1)
    }
  }
  descer(null, 0)
  return saida
}
