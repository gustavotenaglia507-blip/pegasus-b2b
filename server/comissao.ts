/** Comissão sobre o que foi vendido. A porcentagem fica gravada em cada venda: mudar depois não mexe no que já foi ganho. */
import type { Data } from '../shared/datas.ts'
import { ajustar, ajuste } from './ajustes.ts'
import { lista, rodar, todos } from './bd.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'

/** Em centésimos de por cento: 500 é 5%. */
export const pctDe = (pessoa: number, c = ajuste('comissao')) => c.pessoas[pessoa] ?? c.geral
export function gravarComissao(negocio: number, pessoa: number) {
  const pct = pctDe(pessoa)
  if (pct) rodar('insert or replace into comissoes (negocio_id, pct) values (?, ?)', negocio, pct)
}
export const desfazerComissao = (negocio: number) => void rodar('delete from comissoes where negocio_id = ?', negocio)
/** Quanto as vendas entre `de` e `ate` (sem incluir) renderam. Venda de antes da comissão existir usa a porcentagem de hoje. */
export function comissaoDe(ids: readonly number[], de: Data, ate = '9999'): number {
  const c = ajuste('comissao')
  return todos<{ dono_id: number; valor: number; pct: number | null }>(`select n.dono_id, n.valor, c.pct from negocios n left join comissoes c on c.negocio_id = n.id where n.situacao = 'ganho' and n.dono_id in (${lista(ids)}) and n.fechado_em >= ? and n.fechado_em < ?`, de, ate).reduce((s, n) => s + Math.round((n.valor * (n.pct ?? pctDe(n.dono_id, c))) / 10_000), 0)
}
export const temComissao = () => {
  const c = ajuste('comissao')
  return c.geral > 0 || Object.values(c.pessoas).some((p) => p > 0)
}

export const acoes = {
  /** Sem pessoa, muda a de todos. Com pessoa e sem porcentagem, ela volta para a de todos. */
  'comissao.mudar': (ctx: Ctx, a: { pessoa?: number | null; pct: number | null }) => {
    if (ctx.eu.nivel !== 1) throw new Falha('Só a direção muda a comissão', 403)
    const c = ajuste('comissao')
    const p = v.idOuNada(a.pessoa)
    if (p === null) c.geral = v.inteiro(a.pct, 'a comissão', 0, 10_000)
    else {
      ctx.exigirVer(p)
      if (a.pct === null) delete c.pessoas[p]
      else c.pessoas[p] = v.inteiro(a.pct, 'a comissão', 0, 10_000)
    }
    ajustar('comissao', c)
    ctx.registrar('Mudou a comissão')
    return { aviso: 'Comissão salva. Vale para as próximas vendas' }
  },
}
