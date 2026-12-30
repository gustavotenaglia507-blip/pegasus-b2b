import { type Publico, PUBLICOS, REPETICOES, type Repeticao, dizerRepeticao, proximaSaida, saidasEntre } from '../shared/avisos.ts'
import { type Momento, agora, hoje, quando, somar } from '../shared/datas.ts'
import { abaixoDe } from '../shared/hierarquia.ts'
import { plural, primeiroNome } from '../shared/numeros.ts'
import { inserir, atualizar, lista, numero, rodar, todos, transacao, um } from './bd.ts'
import { type Ctx, montar } from './sessao.ts'
import { lembrarReunioes } from './reunioes.ts'
import * as v from './validar.ts'
import { Falha, achar } from './validar.ts'
import { type Recado, contar } from './vivo.ts'

type Aviso = { id: number; titulo: string; texto: string; autor_id: number; autor: string; publico: Publico; alvo: string; repete: Repeticao; primeira_em: Momento; proxima_em: Momento | null; confirma: number; situacao: 'agendado' | 'pausado' | 'encerrado'; criado_em: string }
const SQL = 'select a.*, p.nome as autor from avisos a join pessoas p on p.id = a.autor_id'

/** Quem recebe, calculado na hora de sair: quem entrou na equipe depois também recebe. */
function destinatarios(ctx: Ctx, publico: Publico, alvo: number[]): number[] {
  const ativos = new Set(ctx.gente.map((p) => p.id))
  const meus = ctx.vejo.filter((i) => ativos.has(i))
  const l =
    publico === 'eu' ? [ctx.eu.id]
    : publico === 'todos' ? meus
    : publico === 'equipe' ? alvo.flatMap((g) => abaixoDe(ctx.gente, g)).filter((i) => meus.includes(i))
    : publico === 'cargo' ? todos<{ id: number }>(`select id from pessoas where ativo = 1 and cargo_id in (${lista(alvo)})`).map((p) => p.id).filter((i) => meus.includes(i))
    : alvo.filter((i) => meus.includes(i))
  const unicos = [...new Set(l)]
  return publico === 'eu' ? unicos : unicos.filter((i) => i !== ctx.eu.id)
}
const dizerPublico = (a: Aviso): string => {
  const alvo: number[] = JSON.parse(a.alvo)
  if (a.publico === 'eu') return 'Só você'
  if (a.publico === 'todos') return 'Todos'
  if (a.publico === 'cargo') return todos<{ nome: string }>(`select nome from cargos where id in (${lista(alvo)}) order by nivel`).map((c) => c.nome).join(', ')
  const nomes = todos<{ nome: string }>(`select nome from pessoas where id in (${lista(alvo)}) order by nome`).map((p) => primeiroNome(p.nome))
  if (a.publico === 'equipe') return nomes.map((n) => `Equipe de ${n}`).join(', ')
  return nomes.length > 3 ? `${nomes.slice(0, 2).join(', ')} e mais ${nomes.length - 2}` : nomes.join(', ')
}

/** Solta o que venceu. Se o servidor ficou desligado, sai uma vez só, não uma por dia perdido. */
export function soltarAvisos(ref = agora()): number {
  transacao(() => lembrarReunioes(ref))
  const vencidos = todos<Aviso>(`${SQL} where a.situacao = 'agendado' and a.proxima_em <= ?`, ref)
  for (const a of vencidos) {
    const ctx = montar(a.autor_id)
    const proxima = proximaSaida(a.primeira_em, a.repete, ref)
    const novas = transacao(() => {
      atualizar('avisos', a.id, { proxima_em: ctx ? proxima : null, situacao: ctx && proxima ? 'agendado' : 'encerrado' })
      if (!ctx) return []
      return destinatarios(ctx, a.publico, JSON.parse(a.alvo)).map((pessoa) => ({ pessoa, entrega: inserir('entregas', { aviso_id: a.id, pessoa_id: pessoa, titulo: a.titulo, texto: a.texto, em: ref }) }))
    })
    for (const n of novas) contar({ tipo: 'aviso', entrega: n.entrega, titulo: a.titulo, texto: a.texto, autor: a.publico === 'eu' ? '' : a.autor, confirma: !!a.confirma }, [n.pessoa])
  }
  if (vencidos.length) contar({ tipo: 'mudou' })
  return vencidos.length
}
/** O que chegou para a pessoa enquanto a tela dela estava desligada. */
export const chegaram = (pessoa: number, desde: number): Recado[] =>
  todos<{ entrega: number; titulo: string; texto: string; autor: string; confirma: number; publico: Publico }>('select e.id as entrega, e.titulo, e.texto, p.nome as autor, a.confirma, a.publico from entregas e join avisos a on a.id = e.aviso_id join pessoas p on p.id = a.autor_id where e.pessoa_id = ? and e.id > ? and e.lido_em is null order by e.id desc limit 3', pessoa, desde)
    .reverse()
    .map((x) => ({ tipo: 'aviso', entrega: x.entrega, titulo: x.titulo, texto: x.texto, autor: x.publico === 'eu' ? '' : x.autor, confirma: !!x.confirma }))
export const ultimaEntrega = () => numero('select coalesce(max(id), 0) from entregas')
export const naoLidos = (id: number) => numero('select count(*) from entregas where pessoa_id = ? and lido_em is null', id)

export const consultas = {
  avisos: (ctx: Ctx) => {
    const base = hoje()
    const de = `${base}T00:00:00`
    const ate = `${somar(base, 13)}T23:59:59`
    const meus = todos<Aviso>(`${SQL} where a.autor_id = ?${ctx.gere && ctx.eu.publica_avisos ? ` or (a.publico <> 'eu' and a.autor_id in (${lista(ctx.vejo)}))` : ''} order by a.situacao = 'encerrado', a.proxima_em, a.id desc limit 200`, ctx.eu.id)
    return {
      hoje: base,
      agora: agora(),
      publica: !!ctx.eu.publica_avisos,
      recebidos: todos<{ id: number; aviso_id: number; titulo: string; texto: string; em: string; lido_em: string | null; confirma: number; autor: string; publico: Publico }>('select e.id, e.aviso_id, e.titulo, e.texto, e.em, e.lido_em, a.confirma, a.publico, p.nome as autor from entregas e join avisos a on a.id = e.aviso_id join pessoas p on p.id = a.autor_id where e.pessoa_id = ? order by e.lido_em is not null, e.em desc limit 60', ctx.eu.id),
      agendados: meus.map((a) => {
        const u = um<{ em: string; n: number; lidos: number }>('select em, count(*) as n, sum(lido_em is not null) as lidos from entregas where aviso_id = ? and em = (select max(em) from entregas where aviso_id = ?) group by em', a.id, a.id)
        return {
          id: a.id, titulo: a.titulo, texto: a.texto, autor: a.autor, meu: a.autor_id === ctx.eu.id, publico: a.publico, alvo: JSON.parse(a.alvo) as number[], para: dizerPublico(a), repete: a.repete, ritmo: dizerRepeticao(a.primeira_em, a.repete), primeira_em: a.primeira_em, proxima_em: a.proxima_em, confirma: !!a.confirma, situacao: a.situacao,
          ultima: u ?? null,
          saidas: a.situacao === 'agendado' && a.proxima_em ? saidasEntre(a.primeira_em, a.repete, de, ate).filter((s) => s >= a.proxima_em!) : [],
        }
      }),
      cargos: todos<{ id: number; nome: string }>('select id, nome from cargos order by nivel, nome'),
    }
  },
  leitura: (ctx: Ctx, a: { id: number }) => {
    const x = achar(um<Aviso>(`${SQL} where a.id = ?`, v.id(a.id)), 'Aviso')
    if (x.autor_id !== ctx.eu.id && !(ctx.gere && ctx.ve(x.autor_id) && x.publico !== 'eu')) throw new Falha('Esse aviso é de outra pessoa', 403)
    return todos<{ em: string }>('select distinct em from entregas where aviso_id = ? order by em desc limit 6', x.id).map(({ em }) => ({ em, quem: todos<{ id: number; nome: string; lido_em: string | null }>('select p.id, p.nome, e.lido_em from entregas e join pessoas p on p.id = e.pessoa_id where e.aviso_id = ? and e.em = ? order by e.lido_em is null, e.lido_em, p.nome', x.id, em) }))
  },
}

type Entrada = { titulo: string; texto?: string; publico: string; alvo?: number[]; repete: string; primeira_em: string; confirma?: boolean }
function ler(ctx: Ctx, a: Entrada) {
  const publico = v.opcao(a.publico, PUBLICOS, 'quem recebe')
  if (publico !== 'eu' && !ctx.eu.publica_avisos) throw new Falha('Seu cargo agenda avisos só para você', 403)
  const alvo = ['equipe', 'cargo', 'pessoas'].includes(publico) ? v.ids(a.alvo, 'quem recebe') : []
  if (publico === 'equipe' || publico === 'pessoas') for (const i of alvo) ctx.exigirVer(i)
  const repete = v.opcao(a.repete, REPETICOES.map((r) => r.id), 'a repetição')
  const primeira = v.momento(a.primeira_em)
  // "agora" vale por um minuto, para quem escolhe o horário atual
  const proxima = primeira.slice(0, 16) === agora().slice(0, 16) ? primeira : proximaSaida(primeira, repete, agora())
  if (!proxima) throw new Falha('Esse horário já passou')
  if (!destinatarios(ctx, publico, alvo).length) throw new Falha('Ninguém receberia esse aviso. Escolha outro público')
  return { titulo: v.texto(a.titulo, 'o título', 100), texto: v.livre(a.texto, 1000), publico, alvo: JSON.stringify(alvo), repete, primeira_em: primeira, proxima_em: proxima, confirma: Number(!!a.confirma), situacao: 'agendado' }
}
const meu = (ctx: Ctx, id: unknown) => {
  const a = achar(um<Aviso>(`${SQL} where a.id = ?`, v.id(id)), 'Aviso')
  if (a.autor_id !== ctx.eu.id && !(ctx.eu.publica_avisos && a.publico !== 'eu' && ctx.gere && ctx.ve(a.autor_id))) throw new Falha('Esse aviso é de outra pessoa', 403)
  return a
}
export const acoes = {
  'aviso.agendar': (ctx: Ctx, a: Entrada) => {
    const x = ler(ctx, a)
    const id = inserir('avisos', { ...x, autor_id: ctx.eu.id, criado_em: agora() })
    return { aviso: `Aviso marcado para ${quando(x.proxima_em)}`, id }
  },
  'aviso.editar': (ctx: Ctx, a: Entrada & { id: number }) => {
    const x = meu(ctx, a.id)
    if (x.autor_id !== ctx.eu.id) throw new Falha('Só quem escreveu muda o aviso', 403)
    const novo = ler(ctx, a)
    atualizar('avisos', x.id, novo)
    return { aviso: `Aviso marcado para ${quando(novo.proxima_em)}` }
  },
  'aviso.pausar': (ctx: Ctx, a: { id: number }) => {
    const x = meu(ctx, a.id)
    if (x.situacao === 'encerrado') throw new Falha('Esse aviso já terminou', 409)
    const volta = x.situacao === 'pausado'
    const proxima = volta ? proximaSaida(x.primeira_em, x.repete, agora()) : x.proxima_em
    if (volta && !proxima) throw new Falha('O horário desse aviso já passou. Edite para escolher outro', 409)
    atualizar('avisos', x.id, { situacao: volta ? 'agendado' : 'pausado', proxima_em: proxima })
    return { aviso: volta ? `Volta a sair ${quando(proxima!)}` : 'Aviso pausado' }
  },
  'aviso.apagar': (ctx: Ctx, a: { id: number }) => {
    rodar('delete from avisos where id = ?', meu(ctx, a.id).id)
    return { aviso: 'Aviso apagado' }
  },
  'aviso.ler': (ctx: Ctx, a: { id?: number }) => {
    if (a.id) rodar('update entregas set lido_em = ? where id = ? and pessoa_id = ? and lido_em is null', agora(), v.id(a.id), ctx.eu.id)
    else {
      // os que pedem confirmação continuam esperando um a um
      const n = rodar('update entregas set lido_em = ? where pessoa_id = ? and lido_em is null and aviso_id in (select id from avisos where confirma = 0)', agora(), ctx.eu.id).changes
      return { aviso: `${plural(Number(n), 'aviso lido', 'avisos lidos')}` }
    }
    return { aviso: '' }
  },
}
