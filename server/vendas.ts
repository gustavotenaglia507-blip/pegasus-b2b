import { DIAS_PARADO, ETAPAS_NEGOCIO, type EtapaNegocio, etapaNegocio } from '../shared/comercial.ts'
import { type Data, agora, diferenca, hoje, inicioDoMes, somar } from '../shared/datas.ts'
import { pontosDaVenda } from '../shared/jogo.ts'
import { reaisCurto } from '../shared/numeros.ts'
import { atualizar, inserir, lista, numero, rodar, todos, um } from './bd.ts'
import { registrar } from './jogo.ts'
import { abrir as abrirLead } from './leads.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha, achar } from './validar.ts'
import { depois } from './vivo.ts'

export type Negocio = { id: number; lead_id: number; empresa: string; contato: string; telefone: string; email: string; cidade: string; titulo: string; valor: number; etapa: EtapaNegocio; situacao: 'aberto' | 'ganho' | 'perdido'; dono_id: number; dono: string; previsao: Data; proximo: string; motivo: string; criado_em: string; mexido_em: string; fechado_em: string | null }
const SQL = 'select n.*, l.empresa, l.contato, l.telefone, l.email, l.cidade, l.segmento, p.nome as dono from negocios n join leads l on l.id = n.lead_id join pessoas p on p.id = n.dono_id'
const ETAPAS = ETAPAS_NEGOCIO.map((e) => e.id) as unknown as readonly EtapaNegocio[]
const abrir = (ctx: Ctx, id: unknown) => {
  const n = achar(um<Negocio>(`${SQL} where n.id = ?`, v.id(id)), 'Negócio')
  ctx.exigirVer(n.dono_id)
  return n
}
const aberto = (ctx: Ctx, id: unknown) => {
  const n = abrir(ctx, id)
  if (n.situacao !== 'aberto') throw new Falha('Esse negócio já foi fechado', 409)
  return n
}
const mexer = (id: number, m: Parameters<typeof atualizar>[2]) => atualizar('negocios', id, { ...m, mexido_em: agora() })
const valor = (x: unknown) => v.inteiro(x, 'o valor', 0, 100_000_000_000)

export const consultas = {
  vendas: (ctx: Ctx, a: { pessoa?: number | null }) => {
    const ids = lista(ctx.foco(a.pessoa))
    const base = hoje()
    const negocios = todos<Negocio>(`${SQL} where n.situacao = 'aberto' and n.dono_id in (${ids}) order by n.mexido_em`).map((n) => {
      const parado = diferenca(n.mexido_em.slice(0, 10), base)
      return { ...n, parado, frio: parado > DIAS_PARADO, venceu: n.previsao < base }
    })
    const mes = inicioDoMes(base)
    return {
      hoje: base,
      negocios,
      total: negocios.reduce((s, n) => s + n.valor, 0),
      provavel: Math.round(negocios.reduce((s, n) => s + n.valor * etapaNegocio(n.etapa).chance, 0)),
      parados: negocios.filter((n) => n.frio).length,
      ganhos: todos<Negocio>(`${SQL} where n.situacao = 'ganho' and n.dono_id in (${ids}) and n.fechado_em >= ? order by n.fechado_em desc`, mes),
      perdidos: todos<Negocio>(`${SQL} where n.situacao = 'perdido' and n.dono_id in (${ids}) and n.fechado_em >= ? order by n.fechado_em desc`, mes),
      motivos: todos<{ motivo: string; n: number; total: number }>(`select motivo, count(*) as n, sum(valor) as total from negocios where situacao = 'perdido' and dono_id in (${ids}) and fechado_em >= ? group by 1 order by 2 desc limit 5`, somar(base, -90)),
      pessoas: todos<{ id: number; nome: string }>(`select id, nome from pessoas where id in (${ids}) and ativo = 1 order by nome`),
    }
  },
  negocio: (ctx: Ctx, a: { id: number }) => {
    const n = abrir(ctx, a.id)
    return { ...n, parado: diferenca(n.mexido_em.slice(0, 10), hoje()), historia: todos<{ id: number; tipo: string; resultado: string; texto: string; em: string; quem: string; pontos: number }>('select a.id, a.tipo, a.resultado, a.texto, a.em, a.pontos, p.nome as quem from atividades a join pessoas p on p.id = a.pessoa_id where a.negocio_id = ? or (a.lead_id = ? and a.negocio_id is null) order by a.em desc, a.id desc limit 60', n.id, n.lead_id) }
  },
}

export const acoes = {
  'negocio.criar': (ctx: Ctx, a: { lead: number; titulo?: string; valor: number; previsao: string; dono?: number | null }) => {
    const l = abrirLead(ctx, a.lead)
    if (numero("select count(*) from negocios where lead_id = ? and situacao = 'aberto'", l.id)) throw new Falha(`${l.empresa} já tem um negócio aberto`, 409)
    const dono = v.idOuNada(a.dono) ?? l.dono_id ?? ctx.eu.id
    ctx.exigirVer(dono)
    const previsao = v.dia(a.previsao, 'a previsão')
    if (previsao < hoje()) throw new Falha('A previsão já passou')
    const id = inserir('negocios', { lead_id: l.id, titulo: v.livre(a.titulo, 120), valor: valor(a.valor), previsao, dono_id: dono, criado_em: agora(), mexido_em: agora() })
    atualizar('leads', l.id, { etapa: 'negocio', dono_id: dono, proximo_em: null, combinado: 0, motivo: '', mexido_em: agora() })
    const festa = registrar({ pessoa: ctx.eu.id, tipo: 'etapa', lead: l.id, negocio: id, texto: 'Negócio aberto em Diagnóstico' })
    return { aviso: `${l.empresa} virou negócio`, id, festa }
  },
  'negocio.mover': (ctx: Ctx, a: { id: number; etapa: string }) => {
    const n = aberto(ctx, a.id)
    const etapa = v.opcao(a.etapa, ETAPAS, 'a etapa')
    if (etapa === n.etapa) return { aviso: '' }
    mexer(n.id, { etapa })
    const festa = registrar({ pessoa: ctx.eu.id, tipo: 'etapa', lead: n.lead_id, negocio: n.id, texto: `De ${etapaNegocio(n.etapa).nome} para ${etapaNegocio(etapa).nome}` })
    return { aviso: `${n.empresa} em ${etapaNegocio(etapa).nome}`, festa }
  },
  'negocio.editar': (ctx: Ctx, a: { id: number; titulo?: string; valor?: number; previsao?: string; proximo?: string; dono?: number }) => {
    const n = aberto(ctx, a.id)
    const m: Record<string, string | number> = {}
    if (a.titulo !== undefined) m.titulo = v.livre(a.titulo, 120)
    if (a.valor !== undefined) m.valor = valor(a.valor)
    if (a.previsao !== undefined) m.previsao = v.dia(a.previsao, 'a previsão')
    if (a.proximo !== undefined) m.proximo = v.livre(a.proximo, 200)
    if (a.dono !== undefined && a.dono !== n.dono_id) {
      if (!ctx.gere) throw new Falha('Só a gestão passa um negócio para outra pessoa', 403)
      m.dono_id = v.id(a.dono)
      ctx.exigirVer(m.dono_id)
      atualizar('leads', n.lead_id, { dono_id: m.dono_id })
    }
    // arrumar o cadastro não conta como conversa com o cliente
    atualizar('negocios', n.id, m)
    return { aviso: 'Negócio atualizado' }
  },
  'negocio.registrar': (ctx: Ctx, a: { id: number; tipo: string; texto?: string; proximo?: string }) => {
    const n = aberto(ctx, a.id)
    const tipo = v.opcao(a.tipo, ['ligacao', 'whatsapp', 'email', 'reuniao', 'proposta', 'nota'], 'o que foi feito')
    const texto = tipo === 'nota' ? v.texto(a.texto, 'a anotação', 1000) : v.livre(a.texto, 1000)
    const proximo: Record<string, string> = a.proximo === undefined ? {} : { proximo: v.livre(a.proximo, 200) }
    if (tipo === 'nota') atualizar('negocios', n.id, proximo)
    else mexer(n.id, proximo)
    const canal = ['ligacao', 'whatsapp', 'email'].includes(tipo)
    return { aviso: tipo === 'nota' ? 'Anotação salva' : 'Registrado', festa: registrar({ pessoa: ctx.eu.id, tipo, negocio: n.id, lead: n.lead_id, texto, resultado: canal ? 'conversou' : '' }) }
  },
  'negocio.ganhar': (ctx: Ctx, a: { id: number; valor?: number }) => {
    const n = aberto(ctx, a.id)
    const total = a.valor === undefined ? n.valor : valor(a.valor)
    if (!total) throw new Falha('Informe o valor fechado')
    mexer(n.id, { situacao: 'ganho', valor: total, fechado_em: agora(), proximo: '' })
    const festa = registrar({ pessoa: n.dono_id, tipo: 'ganho', lead: n.lead_id, negocio: n.id, pontos: pontosDaVenda(total), texto: reaisCurto(total) })
    ctx.registrar(`Fechou ${n.empresa} por ${reaisCurto(total)}`)
    // todos ficam sabendo de quem vendeu; o cliente só aparece para quem pode ver o negócio
    depois({ tipo: 'venda', quem: n.dono, empresa: null }, ctx.gente.map((p) => p.id).filter((i) => i !== ctx.eu.id))
    return { aviso: `Venda de ${reaisCurto(total)} para ${n.empresa}`, festa: n.dono_id === ctx.eu.id ? festa : undefined }
  },
  'negocio.perder': (ctx: Ctx, a: { id: number; motivo: string }) => {
    const n = aberto(ctx, a.id)
    const motivo = v.texto(a.motivo, 'o motivo', 120)
    mexer(n.id, { situacao: 'perdido', motivo, fechado_em: agora(), proximo: '' })
    const festa = registrar({ pessoa: ctx.eu.id, tipo: 'perdido', lead: n.lead_id, negocio: n.id, texto: motivo })
    return { aviso: `${n.empresa} saiu do quadro`, festa }
  },
  'negocio.reabrir': (ctx: Ctx, a: { id: number }) => {
    const n = abrir(ctx, a.id)
    if (n.situacao === 'aberto') throw new Falha('Esse negócio já está aberto', 409)
    if (numero("select count(*) from negocios where lead_id = ? and situacao = 'aberto'", n.lead_id)) throw new Falha('Essa empresa já tem outro negócio aberto', 409)
    // os pontos da venda voltam atrás junto com ela
    rodar("delete from atividades where negocio_id = ? and tipo in ('ganho','perdido')", n.id)
    mexer(n.id, { situacao: 'aberto', motivo: '', fechado_em: null })
    ctx.registrar(`Reabriu o negócio de ${n.empresa}`)
    return { aviso: `${n.empresa} voltou para o quadro` }
  },
}
