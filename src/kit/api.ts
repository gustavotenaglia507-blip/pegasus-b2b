import { QueryClient, keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import type { Acoes, Consultas, Fora } from '../../server/registro.ts'
import { type Dito, dizer, festejar } from './ditos.tsx'

export const aba = Math.random().toString(36).slice(2)
export class Erro extends Error {
  status: number
  constructor(m: string, status: number) {
    super(m)
    this.status = status
  }
}
export async function pedir<T>(caminho: string, corpo?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/${caminho}`, corpo === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-aba': aba }, body: JSON.stringify(corpo) })
  } catch {
    throw new Erro('O servidor do Pegasus não respondeu. Veja se a janela dele está aberta', 0)
  }
  const x = await r.json().catch(() => ({}))
  if (!r.ok) {
    if (r.status === 401 && caminho !== 'entrar') cliente.setQueryData(['eu', {}], null)
    throw new Erro((x as { erro?: string }).erro ?? 'Algo deu errado', r.status)
  }
  return x as T
}
export const cliente = new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: (n, e) => n < 2 && (e as Erro).status === 0, refetchOnWindowFocus: true } } })

type Entrada<F> = F extends (c: never, a: infer A) => unknown ? A : Record<string, never>
export type Resposta<K extends keyof Consultas> = ReturnType<Consultas[K]>
export function useVer<K extends keyof Consultas>(nome: K, a?: Entrada<Consultas[K]>, liga = true) {
  return useQuery({ queryKey: [nome, a ?? {}], queryFn: () => pedir<Resposta<K>>(`ver/${nome}`, a ?? {}), placeholderData: keepPreviousData, enabled: liga })
}
type Feito = { aviso?: string; festa?: Dito['festa'] }
/** Roda uma ação, mostra o resultado e atualiza o que está na tela. */
export function useFazer<K extends keyof Acoes>(nome: K, aoFim?: (r: ReturnType<Acoes[K]>) => void) {
  const m = useMutation({
    mutationFn: (a: Entrada<Acoes[K]>) => pedir<ReturnType<Acoes[K]>>(`fazer/${nome}`, a),
    onSuccess: (r) => {
      const f = r as Feito
      if (f.festa && (f.festa.missoes.length || f.festa.conquistas.length || f.festa.subiu)) festejar(f.festa)
      if (f.aviso) dizer(f.aviso, { pontos: f.festa?.pontos })
      void cliente.invalidateQueries()
      aoFim?.(r)
    },
    onError: (e) => dizer(e.message, { mal: true }),
  })
  return { rodar: m.mutate, rodarJa: m.mutateAsync, indo: m.isPending }
}
export const buscarFora = <K extends keyof Fora>(nome: K, a: Entrada<Fora[K]>) => pedir<Awaited<ReturnType<Fora[K]>>>(`fora/${nome}`, a)
