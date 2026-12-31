/** Plano da empresa e o que já foi gasto no mês. Ainda não há cobrança: a direção troca de plano à mão. */
import { PLANOS, type Gasto, type Plano } from '../shared/planos.ts'
import { hoje } from '../shared/datas.ts'
import { WEB, numero, rodar, todos, um } from './bd.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'

const mes = () => hoje().slice(0, 7)
const atual = () => PLANOS.find((p) => p.id === um<{ plano: Plano }>('select plano from assinatura where id = 1')?.plano) ?? PLANOS[0]
const gasto = (g: Gasto, m = mes()) => numero('select coalesce(sum(n), 0) from uso where mes = ? and tipo = ?', m, g)

/** Logo e cor da empresa nas propostas são dos planos pagos. */
export const temMarca = () => atual().id !== 'gratis'

/** Separa antes de gastar, para dois pedidos juntos não passarem do limite. Pode liberar menos do que foi pedido. */
export function reservar(g: Gasto, pedido: number) {
  const m = mes()
  const n = Math.min(pedido, atual()[g] - gasto(g, m))
  if (n <= 0) throw new Falha(g === 'empresas' ? 'As empresas do plano acabaram neste mês. A busca gratuita continua funcionando' : 'Os créditos do Pégaso acabaram neste mês. Eles voltam no dia 1º', 403)
  const somar = (x: number) => rodar('insert into uso (mes, tipo, n) values (?, ?, ?) on conflict (mes, tipo) do update set n = max(0, n + excluded.n)', m, g, x)
  somar(n)
  /** Acerta a conta com o que foi gasto de verdade. */
  return { n, acertar: (usado: number) => void (usado !== n && somar(usado - n)) }
}

/** Créditos do Pégaso. Quem tem saldo termina a tarefa: se ela custar mais do que resta, gasta só o que resta. */
export function creditos() {
  const m = mes()
  const resta = () => Math.max(0, atual().creditos - gasto('creditos', m))
  if (!resta()) reservar('creditos', 1)
  return {
    /** Tira do saldo e devolve quanto saiu e quanto ficou. */
    gastar: (pedido: number) => {
      const n = Math.min(pedido, resta())
      if (n) reservar('creditos', n)
      return { n, resta: resta() }
    },
  }
}

export const consultas = {
  plano: (ctx: Ctx) => {
    const p = atual()
    return { ...p, gasto: { empresas: gasto('empresas'), creditos: gasto('creditos') }, muda: !WEB && ctx.eu.nivel === 1, casa: !!process.env.CASADOSDADOS_API_KEY, ia: !!process.env.DEEPSEEK_API_KEY,
      // a direção vê quanto cada um gastou, nunca o que conversou
      pessoas: ctx.eu.nivel === 1 ? todos<{ id: number; nome: string; n: number }>('select p.id, p.nome, sum(g.n) as n from peg_gastos g join pessoas p on p.id = g.pessoa_id where substr(g.em, 1, 7) = ? group by p.id order by n desc, p.nome', mes()) : [] }
  },
}
export const acoes = {
  'plano.trocar': (ctx: Ctx, a: { plano: string }) => {
    // sem pagamento ligado, trocar aqui gastaria o saldo de quem hospeda
    if (WEB) throw new Falha('Os planos pagos ainda não estão à venda', 403)
    if (ctx.eu.nivel !== 1) throw new Falha('Só a direção troca o plano', 403)
    const id = v.opcao(a.plano, PLANOS.map((p) => p.id), 'o plano')
    const nome = PLANOS.find((p) => p.id === id)!.nome
    rodar('insert into assinatura (id, plano) values (1, ?) on conflict (id) do update set plano = excluded.plano', id)
    ctx.registrar(`Trocou o plano para ${nome}`)
    return { aviso: `Plano ${nome} ativo` }
  },
}
