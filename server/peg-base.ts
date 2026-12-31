/** O que o Pégaso usa em toda parte: os códigos no lugar dos nomes, achar uma empresa e deixar uma ação pronta. */
import { primeiroNome, semAcento } from '../shared/numeros.ts'
import { todos, um } from './bd.ts'
import { consultas as leads, visiveis } from './leads.ts'
import type { Ctx } from './sessao.ts'

/** O que o Pégaso deixa pronto. `leve` é o que dá para desfazer sem ninguém de fora notar: só isso roda sozinho no modo direto. */
export type Proposta = {
  nome: 'aviso.agendar' | 'lead.criar' | 'lead.editar' | 'lead.contato' | 'leads.distribuir' | 'negocio.criar' | 'negocio.editar' | 'negocio.registrar' | 'negocio.mover' | 'negocio.ganhar' | 'negocio.perder' | 'reuniao.marcar' | 'cliente.lembrar' | 'formulario.salvar' | 'formulario.ajustar'
  dados: Record<string, unknown>
  resumo: string
  leve: boolean
  /** para onde ir ver o resultado; termina em = quando falta o número do que foi criado */
  abre?: string
}
export type Tipo = 'empresa' | 'contato' | 'nome' | 'pessoa' | 'nota'
export type Sala = { nomes: Map<string, string>; propostas: Proposta[]; ir: { rota: string; nome: string } | null }
export const novaSala = (): Sala => ({ nomes: new Map(), propostas: [], ir: null })

export const codigo = (s: Sala, tipo: Tipo, id: number, nome: string) => {
  if (!nome) return ''
  const c = `[${tipo} ${id}]`
  s.nomes.set(c, nome)
  return c
}
/** Troca os códigos pelo texto. Código de conversa antiga é buscado de novo, com a permissão de quem pergunta. */
export function revelar(ctx: Ctx, texto: string, s: Sala) {
  const proprio = texto.replace(/\[meu nome\]/g, () => primeiroNome(ctx.eu.nome)).replace(/\[nossa empresa\]/g, () => um<{ nome: string }>('select nome from empresa')?.nome ?? '')
  return proprio.replace(/\[(empresa|contato|nome|pessoa|nota) (\d+)\]/g, (c, tipo: Tipo, n: string) => {
    const ja = s.nomes.get(c)
    if (ja) return ja
    const id = Number(n)
    try {
      if (tipo === 'pessoa') return um<{ nome: string }>('select nome from pessoas where id = ?', id)?.nome ?? 'alguém'
      if (tipo === 'nota') {
        const a = um<{ texto: string; lead_id: number | null }>('select texto, lead_id from atividades where id = ?', id)
        if (!a?.lead_id) return '(anotação)'
        leads.lead(ctx, { id: a.lead_id })
        return a.texto
      }
      if (tipo === 'nome') return primeiroNome(leads.lead(ctx, { id }).contato) || '(sem nome)'
      return leads.lead(ctx, { id })[tipo] || '(sem nome)'
    } catch {
      return tipo === 'nota' ? '(anotação)' : '(sem acesso)'
    }
  })
}
export type Lead = ReturnType<typeof leads.lead>
/** Aceita o código ou o nome, com ou sem acento. Com mais de uma parecida, devolve a lista para perguntar qual. */
export function qual(ctx: Ctx, s: Sala, x: unknown): { lead: Lead } | { erro: string; parecidas?: unknown } {
  const t = String(x ?? '').trim()
  const id = /^\[?(?:(?:empresa|contato) )?(\d+)\]?$/.exec(t)?.[1]
  if (id) return { lead: leads.lead(ctx, { id: Number(id) }) }
  if (t.length < 2) return { erro: 'diga qual empresa' }
  const busca = semAcento(t)
  const l = todos<{ id: number; empresa: string; contato: string; cidade: string }>(`select l.id, l.empresa, l.contato, l.cidade from leads l where ${visiveis(ctx)} order by l.mexido_em desc`)
  const ache = (f: (e: string) => boolean, k: 'empresa' | 'contato' = 'empresa') => l.filter((e) => f(semAcento(e[k])))
  const achados = [() => ache((e) => e === busca), () => ache((e) => e.startsWith(busca)), () => ache((e) => e.includes(busca)), () => ache((e) => e.includes(busca), 'contato')].reduce((r, f) => (r.length ? r : f()), [] as typeof l)
  if (!achados.length) return { erro: 'nenhuma empresa com esse nome' }
  if (achados.length > 1) return { erro: 'há mais de uma; pergunte qual', parecidas: achados.slice(0, 6).map((e) => ({ empresa: codigo(s, 'empresa', e.id, e.empresa), cidade: e.cidade })) }
  return { lead: leads.lead(ctx, { id: achados[0].id }) }
}
export const propor = (s: Sala, p: Proposta) => {
  if (s.propostas.length >= 10) return { erro: 'no máximo 10 por vez' }
  s.propostas.push(p)
  return { pronto: true, aviso: 'Ainda NÃO foi feito por você. A tela mostra o cartão com o botão Confirmar.' }
}
