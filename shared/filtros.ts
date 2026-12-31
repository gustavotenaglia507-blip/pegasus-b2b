/** Os filtros da busca de empresas e a conta de semelhança dos clientes gêmeos. A tela e o servidor usam a mesma regra. */
import { type Data, diferenca } from './datas.ts'
import { ehCelular, lerFone, semAcento } from './numeros.ts'

export const PORTES_BUSCA = [
  { id: 'mei', nome: 'MEI' },
  { id: 'micro', nome: 'Microempresa' },
  { id: 'pequena', nome: 'Pequeno porte' },
  { id: 'grande', nome: 'Médio ou grande' },
] as const
/** Anos de vida, de quando até quando. O fim fica de fora. */
export const IDADES = [
  { id: 'novas', nome: 'Até 90 dias', de: 0, ate: 90 / 365.25 },
  { id: 'ate2', nome: 'Até 2 anos', de: 0, ate: 2 },
  { id: 'ate5', nome: '2 a 5 anos', de: 2, ate: 5 },
  { id: 'ate10', nome: '5 a 10 anos', de: 5, ate: 10 },
  { id: 'antigas', nome: 'Mais de 10 anos', de: 10, ate: Infinity },
] as const
/** Capital em reais. O fim fica de fora. */
export const CAPITAIS = [
  { id: 'c10', nome: 'Até R$ 10 mil', de: 0, ate: 10_000 },
  { id: 'c100', nome: 'R$ 10 mil a 100 mil', de: 10_000, ate: 100_000 },
  { id: 'c1000', nome: 'R$ 100 mil a 1 milhão', de: 100_000, ate: 1_000_000 },
  { id: 'mais', nome: 'Mais de R$ 1 milhão', de: 1_000_000, ate: Infinity },
] as const
export type Porte = (typeof PORTES_BUSCA)[number]['id']
export type Filtros = {
  nome: string
  bairro: string
  ddd: string
  portes: Porte[]
  idade: '' | (typeof IDADES)[number]['id']
  capital: '' | (typeof CAPITAIS)[number]['id']
  unidade: '' | 'matriz' | 'filial'
  imposto: '' | 'simples' | 'fora'
  fone: '' | 'celular' | 'fixo'
  comEmail: boolean
  semContador: boolean
  comSocio: boolean
  /** Conta também quem tem o ramo como atividade secundária. */
  secundaria: boolean
}
export const SEM_FILTRO: Filtros = { nome: '', bairro: '', ddd: '', portes: [], idade: '', capital: '', unidade: '', imposto: '', fone: '', comEmail: false, semContador: false, comSocio: false, secundaria: false }
/** Na busca paga, o padrão já pede contato que serve para prospectar. */
export const COM_CONTATO: Filtros = { ...SEM_FILTRO, fone: 'celular', comEmail: true, semContador: true }
export const quantosFiltros = (f: Filtros) => Object.values(f).filter((x) => (Array.isArray(x) ? x.length : x)).length

export type Comparavel = { empresa: string; razao: string; bairro: string; telefone: string; telefone2: string; email: string; contato: string; porte: string; mei: boolean; simples: boolean | null; filial: boolean; capital: number | null; aberta_em: string | null; cidade: string; uf: string }
export const porteDe = (e: { porte: string; mei?: boolean }): Porte | null => (e.mei ? 'mei' : (PORTES_BUSCA.find((p) => p.nome === e.porte)?.id ?? null))
const anos = (d: string, base: Data) => Math.max(0, diferenca(d, base) / 365.25)
const faixa = <T extends { de: number; ate: number }>(l: readonly T[], n: number) => l.find((f) => n >= f.de && n < f.ate) ?? null
const DE_CONTADOR = /contab|contador|contadora|assessoria/
export const ehDeContador = (email: string) => DE_CONTADOR.test(semAcento(email))

/** Quem não informou o dado não passa em um filtro sobre ele. */
export function passa(e: Comparavel, f: Filtros, base: Data): boolean {
  const tem = (texto: string, parte: string) => semAcento(texto).includes(semAcento(parte.trim()))
  if (f.nome.trim() && !tem(`${e.empresa} ${e.razao}`, f.nome)) return false
  if (f.bairro.trim() && !tem(e.bairro, f.bairro)) return false
  const fones = [lerFone(e.telefone), lerFone(e.telefone2)].filter((x): x is string => !!x)
  if (f.ddd && !fones.some((t) => t.startsWith(f.ddd))) return false
  if (f.fone && !fones.some((t) => ehCelular(t) === (f.fone === 'celular'))) return false
  const p = porteDe(e)
  if (f.portes.length && (!p || !f.portes.includes(p))) return false
  const i = IDADES.find((x) => x.id === f.idade)
  if (i && (!e.aberta_em || !(anos(e.aberta_em, base) >= i.de && anos(e.aberta_em, base) < i.ate))) return false
  const c = CAPITAIS.find((x) => x.id === f.capital)
  if (c && (e.capital === null || e.capital < c.de || e.capital >= c.ate)) return false
  if (f.unidade && e.filial !== (f.unidade === 'filial')) return false
  if (f.imposto && e.simples !== (f.imposto === 'simples')) return false
  if (f.comEmail && !e.email) return false
  if (f.semContador && e.email && ehDeContador(e.email)) return false
  if (f.comSocio && !e.contato) return false
  return true
}

/** O cliente, ou o tipo de cliente, que serve de modelo. O que não se sabe fica nulo e não entra na conta. */
export type Molde = {
  nome: string
  ramo: string
  cnaes: number[]
  uf: string
  cidades: string[]
  bairro: string | null
  porte: Porte | null
  aberta_em: string | null
  capital: number | null
  filial: boolean | null
}
export const TRACOS = { porte: 'porte', idade: 'tempo de empresa', capital: 'capital', filial: 'matriz ou filial', cidade: 'cidade', bairro: 'bairro' } as const
export type Traco = keyof typeof TRACOS
/** Em que a empresa é igual ao modelo, além do ramo. Só compara o que os dois informam. */
export function parecenca(m: Molde, e: Comparavel, base: Data): { iguais: Traco[]; de: number } {
  const iguais: Traco[] = []
  let de = 0
  const ver = (t: Traco, sabe: boolean, igual: () => boolean) => {
    if (!sabe) return
    de++
    if (igual()) iguais.push(t)
  }
  ver('porte', m.porte !== null, () => porteDe(e) === m.porte)
  // "até 90 dias" cabe em "até 2 anos": para comparar, vale a faixa larga
  const larga = IDADES.slice(1)
  ver('idade', !!m.aberta_em, () => !!e.aberta_em && faixa(larga, anos(m.aberta_em!, base)) === faixa(larga, anos(e.aberta_em, base)))
  ver('capital', !!m.capital, () => e.capital !== null && faixa(CAPITAIS, m.capital!) === faixa(CAPITAIS, e.capital))
  ver('filial', m.filial !== null, () => e.filial === m.filial)
  ver('cidade', m.cidades.length > 0, () => m.cidades.some((c) => semAcento(c) === semAcento(e.cidade)))
  ver('bairro', !!m.bairro, () => semAcento(m.bairro!) === semAcento(e.bairro))
  return { iguais, de }
}

export type Venda = { ramo: string; porte: string; cidade: string; uf: string; valor: number; ganhou: boolean }
export const MINIMO_VENDAS = 10
export type Padrao = { ramo: string; ganhos: number; fechados: number; taxa: number; media: number; porte: Porte | null; lugares: { cidade: string; uf: string; n: number }[] }
/**
 * Os ramos que mais valem a pena: quanto rende, em média, cada negócio levado até o fim.
 * Poucas vendas puxam para a média geral, para uma venda de sorte não virar padrão.
 */
export function padroes(l: Venda[], quantos = 4): Padrao[] {
  const ganhas = l.filter((x) => x.ganhou)
  if (ganhas.length < MINIMO_VENDAS) return []
  const PESO = 5
  const geral = ganhas.length / l.length
  const ticket = ganhas.reduce((s, x) => s + x.valor, 0) / ganhas.length
  const por = new Map<string, Venda[]>()
  for (const x of l) if (x.ramo) por.set(x.ramo, [...(por.get(x.ramo) ?? []), x])
  const contar = <T,>(xs: T[], chave: (x: T) => string) => {
    const m = new Map<string, { x: T; n: number }>()
    for (const x of xs) { const k = chave(x); if (k) m.set(k, { x, n: (m.get(k)?.n ?? 0) + 1 }) }
    return [...m.values()].sort((a, b) => b.n - a.n)
  }
  return [...por]
    .map(([ramo, xs]) => {
      const g = xs.filter((x) => x.ganhou)
      const soma = g.reduce((s, x) => s + x.valor, 0)
      const portes = contar(g, (x) => x.porte)
      return {
        nota: ((g.length + geral * PESO) / (xs.length + PESO)) * ((soma + ticket * PESO) / (g.length + PESO)),
        ramo, ganhos: g.length, fechados: xs.length, taxa: g.length / xs.length, media: g.length ? soma / g.length : 0,
        // só vira traço se for mesmo a maioria
        porte: portes[0] && portes[0].n > g.length / 2 ? porteDe({ porte: portes[0].x.porte, mei: portes[0].x.porte === 'MEI' }) : null,
        lugares: contar(g, (x) => (x.cidade && x.uf ? `${semAcento(x.cidade)}|${x.uf}` : '')).slice(0, 3).map(({ x, n }) => ({ cidade: x.cidade, uf: x.uf, n })),
      }
    })
    .filter((p) => p.ganhos >= 3)
    .sort((a, b) => b.nota - a.nota)
    .slice(0, quantos)
    .map(({ nota: _, ...p }) => p)
}
