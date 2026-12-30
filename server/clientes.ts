/** Quem já comprou: quando voltar a falar e por quê. O responsável é sempre o dono atual do cadastro. */
import { ANTES_DE_VENCER, MOTIVOS_VOLTA, type MotivoVolta, motivoVolta } from '../shared/clientes.ts'
import { preencher } from '../shared/comercial.ts'
import { type Data, agora, hoje, proximoUtil, quando, somar, somarMeses, somarUteis } from '../shared/datas.ts'
import { primeiroNome } from '../shared/numeros.ts'
import { type Valor, atualizar, inserir, numero, rodar, todos, um } from './bd.ts'
import { registrar } from './jogo.ts'
import { visiveis } from './leads.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha, achar } from './validar.ts'

export type Volta = { id: number; negocio_id: number; lead_id: number; motivo: MotivoVolta; em: Data; nota: string; empresa: string; contato: string; telefone: string; email: string; dono_id: number | null; dono: string | null; valor: number; fechado_em: string }
const SQL = 'select v.id, v.negocio_id, v.lead_id, v.motivo, v.em, v.nota, l.empresa, l.contato, l.telefone, l.email, l.dono_id, p.nome as dono, n.valor, n.fechado_em from voltas v join leads l on l.id = v.lead_id join negocios n on n.id = v.negocio_id left join pessoas p on p.id = l.dono_id where v.feito_em is null'
const abrir = (ctx: Ctx, id: unknown) => {
  const x = achar(um<Volta>(`${SQL} and v.id = ?`, v.id(id)), 'Lembrete do cliente')
  ctx.exigirVer(x.dono_id)
  return x
}
/** Um lembrete por motivo para cada cliente: o novo toma o lugar do antigo. */
function marcar(lead: number, negocio: number, motivo: MotivoVolta, em: Data, nota = '') {
  rodar('delete from voltas where lead_id = ? and motivo = ? and feito_em is null', lead, motivo)
  return inserir('voltas', { lead_id: lead, negocio_id: negocio, motivo, em, nota, criada_em: agora() })
}
export function aoVender(lead: number, negocio: number, meses: number) {
  const base = hoje()
  for (const m of MOTIVOS_VOLTA) if (m.dias) marcar(lead, negocio, m.id, proximoUtil(somar(base, m.dias)))
  if (meses) {
    const vence = somarMeses(base, meses)
    const em = proximoUtil(somar(vence, -ANTES_DE_VENCER))
    marcar(lead, negocio, 'renovar', em > base ? em : proximoUtil(somar(base, 1)), `Vence em ${vence.split('-').reverse().join('/')}`)
  }
}
export const aoReabrir = (negocio: number) => void rodar('delete from voltas where negocio_id = ? and feito_em is null', negocio)
export const paraVoltar = (ctx: Ctx, pessoa: unknown) => numero(`select count(*) from voltas v join leads l on l.id = v.lead_id where v.feito_em is null and v.em <= ? and ${visiveis(ctx, pessoa)}`, hoje())

export const consultas = {
  clientes: (ctx: Ctx, a: { pessoa?: number | null; busca?: string }) => {
    const meus = visiveis(ctx, a.pessoa)
    const base = hoje()
    const termo = v.livre(a.busca, 80)
    const p: Valor[] = termo ? [`%${termo}%`, `%${termo}%`] : []
    const empresa = um<{ nome: string }>('select nome from empresa')?.nome ?? ''
    const eu = primeiroNome(ctx.eu.nome)
    const deles = `from negocios n join leads l on l.id = n.lead_id left join pessoas p on p.id = l.dono_id where n.situacao = 'ganho' and ${meus}${termo ? ' and (l.empresa like ? or l.contato like ?)' : ''}`
    return {
      hoje: base,
      fazer: todos<Volta>(`${SQL} and v.em <= ? and ${meus} order by v.em, n.valor desc limit 60`, base).map((x) => ({ ...x, fala: preencher(motivoVolta(x.motivo).fala, { contato: primeiroNome(x.contato), eu, empresa, cliente: x.empresa }) })),
      paraFazer: paraVoltar(ctx, a.pessoa),
      proximas: todos<{ mes: string; motivo: MotivoVolta; n: number }>(`select substr(v.em, 1, 7) as mes, v.motivo, count(*) as n from voltas v join leads l on l.id = v.lead_id where v.feito_em is null and v.em > ? and ${meus} group by 1, 2 order by 1, 3 desc limit 12`, base),
      total: um<{ n: number; vendido: number }>(`select count(distinct l.id) as n, coalesce(sum(n.valor), 0) as vendido ${deles}`, ...p)!,
      clientes: todos<{ id: number; empresa: string; segmento: string; cidade: string; contato: string; dono: string | null; compras: number; total: number; ultima: string; negocio: number; volta: Data | null }>(`select l.id, l.empresa, l.segmento, l.cidade, l.contato, p.nome as dono, count(*) as compras, sum(n.valor) as total, max(n.fechado_em) as ultima, max(n.id) as negocio, (select min(em) from voltas v where v.lead_id = l.id and v.feito_em is null) as volta ${deles} group by l.id order by ultima desc limit 200`, ...p),
    }
  },
}
export const acoes = {
  'cliente.lembrar': (ctx: Ctx, a: { lead: number; motivo: string; em: string; nota?: string }) => {
    const n = achar(um<{ id: number; lead_id: number; dono_id: number | null }>("select n.id, n.lead_id, l.dono_id from negocios n join leads l on l.id = n.lead_id where n.lead_id = ? and n.situacao = 'ganho' order by n.fechado_em desc limit 1", v.id(a.lead)), 'Venda para esse cliente')
    ctx.exigirVer(n.dono_id)
    const em = v.dia(a.em)
    if (em < hoje()) throw new Falha('Essa data já passou')
    marcar(n.lead_id, n.id, v.opcao(a.motivo, MOTIVOS_VOLTA.map((m) => m.id), 'o motivo') as MotivoVolta, em, v.livre(a.nota, 300))
    return { aviso: 'Lembrete marcado' }
  },
  /** Falou com o cliente. Sem resposta, volta em dois dias úteis. */
  'cliente.feito': (ctx: Ctx, a: { id: number; canal?: string; resultado: string; texto?: string }) => {
    const x = abrir(ctx, a.id)
    const resultado = v.opcao(a.resultado, ['sem_resposta', 'conversou'], 'o que aconteceu') as 'sem_resposta' | 'conversou'
    const canal = a.canal ? (v.opcao(a.canal, ['ligacao', 'whatsapp', 'email'], 'o canal') as 'ligacao') : 'ligacao'
    const falou = resultado === 'conversou'
    const em = somarUteis(hoje(), 2)
    if (falou) rodar('update voltas set feito_em = ? where id = ?', agora(), x.id)
    else rodar('update voltas set em = ? where id = ?', em, x.id)
    const texto = [motivoVolta(x.motivo).nome, v.livre(a.texto, 900)].filter(Boolean).join('. ')
    const festa = registrar({ pessoa: ctx.eu.id, tipo: canal, lead: x.lead_id, negocio: x.negocio_id, resultado, texto })
    return { aviso: falou ? `Conversa com ${x.empresa} registrada` : `${x.empresa} volta ${quando(`${em}T09:00:00`).split(',')[0]}`, festa }
  },
  'cliente.adiar': (ctx: Ctx, a: { id: number; em: string }) => {
    const x = abrir(ctx, a.id)
    const em = v.dia(a.em)
    if (em <= hoje()) throw new Falha('Escolha um dia depois de hoje')
    atualizar('voltas', x.id, { em })
    return { aviso: `${x.empresa} volta em ${em.split('-').reverse().slice(0, 2).join('/')}` }
  },
  'cliente.tirar': (ctx: Ctx, a: { id: number }) => {
    rodar('delete from voltas where id = ?', abrir(ctx, a.id).id)
    return { aviso: 'Lembrete tirado' }
  },
}
