/** Reuniões com empresas. Quem participa é o dono atual do cadastro: se a empresa muda de mãos, a reunião vai junto. */
import { type EtapaNegocio, RESULTADOS, etapaNegocio, nomeTipo, type Tipo } from '../shared/comercial.ts'
import { type Momento, agora, comAno, curta, diferenca, hoje, hora, lerMomento, paraMomento, proximoUtil, quando, somar, somarUteis } from '../shared/datas.ts'
import { reais } from '../shared/numeros.ts'
import { type Valor, atualizar, inserir, rodar, todos, um } from './bd.ts'
import { type Festa, registrar } from './jogo.ts'
import { abrir as abrirLead, visiveis } from './leads.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha, achar } from './validar.ts'

export type Reuniao = { id: number; lead_id: number; negocio_id: number | null; em: Momento; duracao: number; local: string; pauta: string; situacao: 'marcada' | 'feita' | 'faltou' | 'cancelada'; empresa: string; contato: string; telefone: string; email: string; dono_id: number | null; dono: string | null }
const SQL = 'select r.id, r.lead_id, r.negocio_id, r.em, r.duracao, r.local, r.pauta, r.situacao, l.empresa, l.contato, l.telefone, l.email, l.dono_id, p.nome as dono from reunioes r join leads l on l.id = r.lead_id left join pessoas p on p.id = l.dono_id'
export const ANTES = 30
const mais = (m: Momento, min: number) => paraMomento(new Date(lerMomento(m).getTime() + min * 60_000))
const abrir = (ctx: Ctx, id: unknown) => {
  const r = achar(um<Reuniao>(`${SQL} where r.id = ?`, v.id(id)), 'Reunião')
  ctx.exigirVer(r.dono_id)
  return r
}
const marcada = (ctx: Ctx, id: unknown) => {
  const r = abrir(ctx, id)
  if (r.situacao !== 'marcada') throw new Falha('Essa reunião já foi encerrada', 409)
  return r
}
export const proximaReuniao = (lead: number) => um<{ id: number; em: Momento }>("select id, em from reunioes where lead_id = ? and situacao = 'marcada' order by em limit 1", lead) ?? null
export const reunioesDeHoje = (ctx: Ctx, pessoa: unknown) => todos<Reuniao>(`${SQL} where r.situacao = 'marcada' and r.em >= ? and r.em < ? and ${visiveis(ctx, pessoa)} order by r.em`, hoje(), somar(hoje(), 1))
export const semDesfecho = (ctx: Ctx, pessoa: unknown) => todos<Reuniao>(`${SQL} where r.situacao = 'marcada' and r.em < ? and ${visiveis(ctx, pessoa)} order by r.em`, agora()).filter((r) => mais(r.em, r.duracao) <= agora())

/** O que saber antes de entrar na sala. Sai do histórico, sem IA e sem gastar crédito. */
export function preparo(lead: number): { titulo: string; texto: string }[] {
  const l = um<{ contato: string; contato_cargo: string; segmento: string; cidade: string; porte: string; nota: string; criado_em: string; origem: string }>('select contato, contato_cargo, segmento, cidade, porte, nota, criado_em, origem from leads where id = ?', lead)!
  const negocios = todos<{ titulo: string; valor: number; etapa: EtapaNegocio; situacao: string; motivo: string; proximo: string; fechado_em: string | null; previsao: string }>('select titulo, valor, etapa, situacao, motivo, proximo, fechado_em, previsao from negocios where lead_id = ? order by id desc', lead)
  const conversas = todos<{ tipo: Tipo; resultado: string; texto: string; em: string }>("select tipo, resultado, texto, em from atividades where lead_id = ? and tipo in ('ligacao','whatsapp','email','reuniao','proposta','nota') and (texto <> '' or resultado in ('conversou','interessado')) order by em desc, id desc limit 4", lead)
  const tentativas = todos<{ n: number }>("select count(*) as n from atividades where lead_id = ? and tipo in ('ligacao','whatsapp','email')", lead)[0].n
  const aberto = negocios.find((n) => n.situacao === 'aberto')
  const ganhos = negocios.filter((n) => n.situacao === 'ganho')
  const perdido = negocios.find((n) => n.situacao === 'perdido')
  const falta = [!l.contato && 'o nome do contato', !l.contato_cargo && 'quem decide a compra', !aberto && !ganhos.length && 'o que a empresa quer resolver', aberto && !aberto.valor && 'quanto ela pode gastar', aberto && aberto.previsao < hoje() && 'a nova data para fechar'].filter(Boolean) as string[]
  return [
    { titulo: 'Com quem', texto: [[l.contato, l.contato_cargo.toLowerCase()].filter(Boolean).join(', ') || 'Contato não informado', [l.segmento, l.cidade, l.porte].filter(Boolean).join(', ')].filter(Boolean).join('. ') },
    ...(aberto ? [{ titulo: 'Negócio aberto', texto: `${[aberto.titulo, reais(aberto.valor), `em ${etapaNegocio(aberto.etapa).nome}`].filter(Boolean).join(', ')}.${aberto.proximo ? ` Próximo passo: ${aberto.proximo}.` : ''}` }] : []),
    ...(ganhos.length ? [{ titulo: 'Já é cliente', texto: `Comprou ${ganhos.length === 1 ? 'uma vez' : `${ganhos.length} vezes`}, ${reais(ganhos.reduce((s, n) => s + n.valor, 0))} no total.` }] : []),
    ...(perdido ? [{ titulo: 'Já perdemos antes', texto: `Em ${comAno(perdido.fechado_em!)}, por: ${perdido.motivo}.` }] : []),
    { titulo: 'Últimas conversas', texto: conversas.length ? conversas.map((c) => `${curta(c.em)}, ${[nomeTipo[c.tipo].toLowerCase(), RESULTADOS.find((r) => r.id === c.resultado)?.nome.toLowerCase()].filter(Boolean).join(', ')}${c.texto ? `: ${c.texto}` : ''}`).join('\n') : tentativas ? `${tentativas} tentativas de contato, nenhuma conversa anotada.` : 'Nenhuma conversa registrada.' },
    ...(l.nota ? [{ titulo: 'Anotação', texto: l.nota }] : []),
    ...(falta.length ? [{ titulo: 'Descubra na reunião', texto: falta.join(', ').replace(/^./, (c) => c.toUpperCase()) }] : []),
  ]
}
/** Meia hora antes, vira um lembrete do dono com o resumo do momento. Quem entrega é a rotina dos avisos. */
export function lembrarReunioes(ref = agora()) {
  for (const r of todos<Reuniao>(`${SQL} where r.situacao = 'marcada' and r.lembrada = 0 and r.em <= ?`, mais(ref, ANTES))) {
    rodar('update reunioes set lembrada = 1 where id = ?', r.id)
    // com o servidor desligado na hora, avisar depois só confunde
    if (r.em < ref || r.dono_id === null) continue
    const texto = [r.local, r.pauta && `Pauta: ${r.pauta}`, ...preparo(r.lead_id).map((p) => `${p.titulo}: ${p.texto}`)].filter(Boolean).join('\n').slice(0, 1000)
    inserir('avisos', { titulo: `${hora(r.em)}, reunião com ${r.empresa}`.slice(0, 100), texto, autor_id: r.dono_id, publico: 'eu', alvo: '[]', repete: 'nunca', primeira_em: ref, proxima_em: ref, confirma: 0, situacao: 'agendado', criado_em: ref })
  }
}

type Entrada = { em: string; duracao?: number; local?: string; pauta?: string }
function ler(a: Entrada, dono: number | null, menos = 0) {
  const em = v.momento(a.em)
  if (em <= agora()) throw new Falha('Esse horário já passou')
  const duracao = v.inteiro(a.duracao ?? 30, 'a duração', 5, 600)
  const fim = mais(em, duracao)
  const outra = dono === null ? undefined : todos<{ em: Momento; duracao: number; empresa: string }>("select r.em, r.duracao, l.empresa from reunioes r join leads l on l.id = r.lead_id where l.dono_id = ? and r.situacao = 'marcada' and r.id <> ? and r.em < ? and r.em > ?", dono, menos, fim, mais(em, -600)).find((r) => mais(r.em, r.duracao) > em)
  if (outra) throw new Falha(`Já existe reunião com ${outra.empresa} às ${hora(outra.em)}. Escolha outro horário`, 409)
  return { em, duracao, local: v.livre(a.local, 200), pauta: v.livre(a.pauta, 500), lembrada: Number(mais(em, -ANTES) <= agora()) }
}
/** O cadastro sai da fila até o dia combinado. */
const naFila = (lead: number, m: Record<string, Valor>) => {
  const l = um<{ etapa: string }>('select etapa from leads where id = ?', lead)!
  if (['novo', 'contato', 'qualificado'].includes(l.etapa)) atualizar('leads', lead, { combinado: 1, mexido_em: agora(), ...(l.etapa === 'novo' && { etapa: 'contato' }), ...m })
}

export const consultas = {
  agenda: (ctx: Ctx, a: { pessoa?: number | null }) => {
    const meus = visiveis(ctx, a.pessoa)
    const base = hoje()
    return {
      hoje: base,
      agora: agora(),
      reunioes: todos<Reuniao>(`${SQL} where r.situacao <> 'cancelada' and r.em >= ? and r.em < ? and ${meus} order by r.em`, base, somar(base, 14)),
      depois: todos<Reuniao>(`${SQL} where r.situacao = 'marcada' and r.em >= ? and ${meus} order by r.em limit 30`, somar(base, 14)),
      semDesfecho: semDesfecho(ctx, a.pessoa),
      passadas: todos<Reuniao>(`${SQL} where r.situacao in ('feita','faltou') and r.em >= ? and ${meus} order by r.em desc limit 30`, somar(base, -30)),
    }
  },
  reuniao: (ctx: Ctx, a: { id: number }) => {
    const r = abrir(ctx, a.id)
    return { ...r, passou: mais(r.em, r.duracao) <= agora(), preparo: preparo(r.lead_id) }
  },
}
export const acoes = {
  'reuniao.marcar': (ctx: Ctx, a: Entrada & { lead: number }) => {
    const l = abrirLead(ctx, a.lead)
    if (l.etapa === 'descartado') throw new Falha('Essa empresa está descartada. Traga ela de volta antes de marcar', 409)
    const x = ler(a, l.dono_id)
    const negocio = um<{ id: number }>("select id from negocios where lead_id = ? and situacao = 'aberto'", l.id)?.id ?? null
    const id = inserir('reunioes', { ...x, lead_id: l.id, negocio_id: negocio, criada_em: agora() })
    naFila(l.id, { proximo_em: x.em.slice(0, 10) })
    const festa = registrar({ pessoa: ctx.eu.id, tipo: 'nota', lead: l.id, negocio, pontos: 0, texto: `Reunião marcada para ${curta(x.em)}, ${hora(x.em)}` })
    return { aviso: `Reunião marcada, ${quando(x.em)}`, id, festa }
  },
  'reuniao.mudar': (ctx: Ctx, a: Entrada & { id: number }) => {
    const r = marcada(ctx, a.id)
    const x = ler(a, r.dono_id, r.id)
    atualizar('reunioes', r.id, x)
    naFila(r.lead_id, { proximo_em: x.em.slice(0, 10) })
    return { aviso: `Reunião em ${quando(x.em)}` }
  },
  'reuniao.cancelar': (ctx: Ctx, a: { id: number }) => {
    const r = marcada(ctx, a.id)
    atualizar('reunioes', r.id, { situacao: 'cancelada' })
    naFila(r.lead_id, { proximo_em: proximoUtil(somar(hoje(), 1)) })
    return { aviso: 'Reunião cancelada. A empresa volta para a fila' }
  },
  /** Como terminou. Reunião feita conta pontos; quem faltou volta para a fila no próximo dia útil. */
  'reuniao.encerrar': (ctx: Ctx, a: { id: number; situacao: string; texto?: string; voltar_em?: string }) => {
    const r = marcada(ctx, a.id)
    if (r.em > mais(agora(), 15)) throw new Falha(`A reunião é só ${quando(r.em)}`, 409)
    const situacao = v.opcao(a.situacao, ['feita', 'faltou'], 'o que aconteceu')
    const texto = v.livre(a.texto, 1000)
    const volta = a.voltar_em ? v.dia(a.voltar_em) : somarUteis(hoje(), situacao === 'feita' ? 2 : 1)
    if (volta < hoje()) throw new Falha('A data de volta já passou')
    atualizar('reunioes', r.id, { situacao })
    naFila(r.lead_id, { proximo_em: volta })
    const negocio = um<{ id: number }>("select id from negocios where lead_id = ? and situacao = 'aberto'", r.lead_id)?.id ?? r.negocio_id
    let festa: Festa
    if (situacao === 'feita') {
      if (negocio) rodar("update negocios set mexido_em = ? where id = ? and situacao = 'aberto'", agora(), negocio)
      festa = registrar({ pessoa: r.dono_id ?? ctx.eu.id, tipo: 'reuniao', lead: r.lead_id, negocio, texto })
    } else festa = registrar({ pessoa: ctx.eu.id, tipo: 'nota', lead: r.lead_id, negocio, pontos: 0, texto: ['Não apareceu na reunião', texto].filter(Boolean).join('. ') })
    return { aviso: situacao === 'feita' ? 'Reunião registrada' : `Volta para a fila em ${diferenca(hoje(), volta) === 1 ? '1 dia' : `${diferenca(hoje(), volta)} dias`}`, festa: (r.dono_id ?? ctx.eu.id) === ctx.eu.id ? festa : undefined }
  },
}
