import type { Canal, Resultado, Tipo } from '../shared/comercial.ts'
import { type Data, agora, fimDoMes, hoje, inicioDoMes, somar, somarMeses } from '../shared/datas.ts'
import { abaixoDe } from '../shared/hierarquia.ts'
import { CONQUISTAS, type Contagem, type Medidas, type Metrica, PONTOS, PONTOS_CONVERSA, conquistasDe, nivelDe, sequencia } from '../shared/jogo.ts'
import { inserir, lista, numero, rodar, todos, um } from './bd.ts'
import { type Ctx, montar } from './sessao.ts'

export type Conta = Contagem & { pontos: number; vendido: number }
const ZERO: Conta = { atividades: 0, ligacoes: 0, conversas: 0, qualificados: 0, reunioes: 0, propostas: 0, vendas: 0, pontos: 0, vendido: 0 }
const CANAL = "tipo in ('ligacao','whatsapp','email')"
const SOMAS = `coalesce(sum(${CANAL}),0) as atividades, coalesce(sum(tipo = 'ligacao'),0) as ligacoes, coalesce(sum(${CANAL} and resultado in ('conversou','interessado')),0) as conversas, coalesce(sum(tipo = 'qualificado'),0) as qualificados, coalesce(sum(tipo = 'reuniao'),0) as reunioes, coalesce(sum(tipo = 'proposta'),0) as propostas, coalesce(sum(tipo = 'ganho'),0) as vendas, coalesce(sum(pontos),0) as pontos`

/** O que cada pessoa fez entre dois dias, os dois incluídos. */
export function contas(ids: readonly number[], de: Data, ate: Data): Map<number, Conta> {
  const fim = somar(ate, 1)
  const m = new Map<number, Conta>(ids.map((i) => [i, { ...ZERO }]))
  for (const { pessoa_id, ...c } of todos<Omit<Conta, 'vendido'> & { pessoa_id: number }>(`select pessoa_id, ${SOMAS} from atividades where pessoa_id in (${lista(ids)}) and em >= ? and em < ? group by pessoa_id`, de, fim)) Object.assign(m.get(pessoa_id)!, c)
  for (const v of todos<{ dono_id: number; total: number }>(`select dono_id, sum(valor) as total from negocios where situacao = 'ganho' and dono_id in (${lista(ids)}) and fechado_em >= ? and fechado_em < ? group by dono_id`, de, fim)) m.get(v.dono_id)!.vendido = v.total
  return m
}
export function somarContas(l: Iterable<Conta>): Conta {
  const t = { ...ZERO }
  for (const c of l) for (const k of Object.keys(t) as (keyof Conta)[]) t[k] += c[k]
  return t
}

export const pontosDe = (id: number) => numero('select coalesce(sum(pontos),0) from atividades where pessoa_id = ?', id)
export function porDia(id: number, de = '0000'): Map<Data, number> {
  return new Map(todos<{ dia: Data; n: number }>(`select substr(em,1,10) as dia, count(*) as n from atividades where pessoa_id = ? and em >= ? and ${CANAL} group by 1`, id, de).map((x) => [x.dia, x.n]))
}

export function medidas(id: number, meta: number, metaDia: number): Medidas {
  const c = um<Contagem>(`select ${SOMAS} from atividades where pessoa_id = ?`, id)!
  const meses = todos<{ mes: string; total: number }>("select substr(fechado_em,1,7) as mes, sum(valor) as total from negocios where situacao = 'ganho' and dono_id = ? group by 1", id)
  return {
    ...c,
    sequencia: sequencia(porDia(id), metaDia, hoje()).maior,
    maior_venda: numero("select coalesce(max(valor),0) from negocios where situacao = 'ganho' and dono_id = ?", id),
    metas: meta ? meses.filter((m) => m.total >= meta).length : 0,
    vendido: meses.reduce((s, m) => s + m.total, 0),
  }
}
export function conquistas(id: number, meta: number, metaDia: number) {
  const quando = new Map(todos<{ chave: string; em: string }>('select chave, em from conquistas where pessoa_id = ?', id).map((c) => [c.chave, c.em]))
  // o que já foi ganho não se perde, mesmo se a meta mudar depois
  return conquistasDe(medidas(id, meta, metaDia)).map((c) => ({ ...c, ganhou: c.ganhou || quando.has(c.chave), parte: quando.has(c.chave) ? 1 : c.parte, em: quando.get(c.chave) ?? null }))
}

export type Missao = { id: number; titulo: string; metrica: Metrica; alvo: number; premio: number; de: Data; ate: Data; equipe_de: number | null; equipe: string | null; autor: string }
const SQL_MISSAO = 'select m.id, m.titulo, m.metrica, m.alvo, m.premio, m.de, m.ate, m.equipe_de, e.nome as equipe, a.nome as autor from missoes m left join pessoas e on e.id = m.equipe_de join pessoas a on a.id = m.autor_id'
const gente = () => todos<{ id: number; gestor_id: number | null }>('select id, gestor_id from pessoas where ativo = 1')
export function missoesDe(id: number, dia = hoje()) {
  const g = gente()
  return todos<Missao>(`${SQL_MISSAO} where m.de <= ? and m.ate >= ? order by m.ate, m.id`, dia, dia)
    .filter((m) => m.equipe_de === null || abaixoDe(g, m.equipe_de).includes(id))
    .map((m) => ({ ...m, feito: contas([id], m.de, m.ate).get(id)![m.metrica] }))
}

export type Festa = { pontos: number; subiu: { nivel: number; faixa: string } | null; missoes: { titulo: string; premio: number }[]; conquistas: { nome: string; texto: string }[] }

/** Grava o que a pessoa fez e confere, na hora, missão, conquista e nível. */
export function registrar(a: { pessoa: number; tipo: Tipo; lead?: number | null; negocio?: number | null; resultado?: Resultado | ''; texto?: string; pontos?: number; em?: string }): Festa {
  const em = a.em ?? agora()
  const antes = pontosDe(a.pessoa)
  let pontos = a.pontos ?? PONTOS[a.tipo]
  if (['ligacao', 'whatsapp', 'email', 'reuniao', 'proposta', 'qualificado'].includes(a.tipo) && (a.lead || a.negocio)) {
    // o mesmo canal com a mesma empresa pontua uma vez por dia
    const ja = a.negocio && !a.lead ? numero('select count(*) from atividades where pessoa_id = ? and negocio_id = ? and tipo = ? and substr(em,1,10) = ? and pontos > 0', a.pessoa, a.negocio, a.tipo, em.slice(0, 10)) : numero('select count(*) from atividades where pessoa_id = ? and lead_id = ? and tipo = ? and substr(em,1,10) = ? and pontos > 0', a.pessoa, a.lead!, a.tipo, em.slice(0, 10))
    if (ja) pontos = 0
    else if (a.resultado === 'conversou' || a.resultado === 'interessado') pontos += PONTOS_CONVERSA
  }
  inserir('atividades', { pessoa_id: a.pessoa, lead_id: a.lead ?? null, negocio_id: a.negocio ?? null, tipo: a.tipo, resultado: a.resultado ?? '', texto: a.texto ?? '', pontos, em })
  return conferir(a.pessoa, antes)
}
export function conferir(pessoa: number, antes = pontosDe(pessoa)): Festa {
  const p = um<{ meta: number; meta_dia: number }>('select meta, meta_dia from pessoas where id = ?', pessoa)!
  const festa: Festa = { pontos: 0, subiu: null, missoes: [], conquistas: [] }
  for (const m of missoesDe(pessoa)) {
    if (m.feito < m.alvo) continue
    const novo = rodar("insert or ignore into atividades (pessoa_id, tipo, texto, pontos, ref, em) values (?, 'missao', ?, ?, ?, ?)", pessoa, m.titulo, m.premio, `missao:${m.id}`, agora()).changes
    if (novo) festa.missoes.push({ titulo: m.titulo, premio: m.premio })
  }
  for (const c of conquistasDe(medidas(pessoa, p.meta, p.meta_dia))) {
    if (c.ganhou && rodar('insert or ignore into conquistas (pessoa_id, chave, em) values (?, ?, ?)', pessoa, c.chave, agora()).changes) festa.conquistas.push({ nome: c.nome, texto: c.texto })
  }
  const total = pontosDe(pessoa)
  festa.pontos = total - antes
  const [a, b] = [nivelDe(antes), nivelDe(total)]
  if (b.nivel > a.nivel) festa.subiu = { nivel: b.nivel, faixa: b.faixa }
  return festa
}
export const juntarFestas = (x: Festa, y: Festa): Festa => ({ pontos: x.pontos + y.pontos, subiu: y.subiu ?? x.subiu, missoes: [...x.missoes, ...y.missoes], conquistas: [...x.conquistas, ...y.conquistas] })

/** Meses fechados com a meta batida, para o gráfico do perfil. */
export function meses(ids: readonly number[], quantos: number) {
  const base = inicioDoMes(hoje())
  return Array.from({ length: quantos }, (_, i) => {
    const de = somarMeses(base, i - quantos + 1)
    return { mes: de, vendido: numero(`select coalesce(sum(valor),0) from negocios where situacao = 'ganho' and dono_id in (${lista(ids)}) and fechado_em >= ? and fechado_em < ?`, de, somar(fimDoMes(de), 1)) }
  })
}
export const metaDe = (ids: readonly number[]) => numero(`select coalesce(sum(meta),0) from pessoas where ativo = 1 and id in (${lista(ids)})`)
export const nomeConquista = (chave: string) => CONQUISTAS.find((c) => c.chave === chave)?.nome ?? chave
export type { Canal, Ctx }
export { montar }
