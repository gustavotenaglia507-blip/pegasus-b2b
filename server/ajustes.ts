/** Escolhas da empresa que não cabem no cadastro: comissão e marca das propostas. */
import { rodar, um } from './bd.ts'

export type Marca = { logo: string; cor: string; dados: string }
type Tudo = { marca: Marca; comissao: { geral: number; pessoas: Record<string, number> } }
const PADRAO: Tudo = { marca: { logo: '', cor: '#1f4f7a', dados: '' }, comissao: { geral: 0, pessoas: {} } }
export function ajuste<K extends keyof Tudo>(k: K): Tudo[K] {
  const x = um<{ valor: string }>('select valor from ajustes where chave = ?', k)
  return { ...PADRAO[k], ...(x && JSON.parse(x.valor)) }
}
export const ajustar = <K extends keyof Tudo>(k: K, valor: Tudo[K]) => void rodar('insert into ajustes (chave, valor) values (?, ?) on conflict (chave) do update set valor = excluded.valor', k, JSON.stringify(valor))
