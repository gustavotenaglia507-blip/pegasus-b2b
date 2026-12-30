/**
 * Empresas novas pelos dados abertos do CNPJ, na Minha Receita (serviço público, sem chave).
 * Só sai daqui ramo, estado e cidade, ou um CNPJ. Nome de quem usa e de cliente nunca vai.
 */
import { nomeRamo } from '../shared/comercial.ts'
import { ehCelular, foneBonito, lerCnpj, lerFone, nomeProprio } from '../shared/numeros.ts'
import { UFS } from '../shared/comercial.ts'
import { campos, conhecidas, guardar } from './leads.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'

const FONTE = process.env.PEGASUS_EMPRESAS ?? 'https://minhareceita.org'
type Bruta = Record<string, any>
export type Achada = { cnpj: string; empresa: string; razao: string; segmento: string; porte: string; mei: boolean; aberta_em: string | null; cidade: string; uf: string; endereco: string; telefone: string; telefone2: string; celular: boolean; email: string; contato: string }

const PORTES: Record<string, string> = { 'MICRO EMPRESA': 'Microempresa', 'EMPRESA DE PEQUENO PORTE': 'Pequeno porte', DEMAIS: 'Médio ou grande' }
/** Razão de MEI costuma trazer o CPF do dono junto. Ele não entra no sistema. */
const semCpf = (t: string) => t.replace(/\b[\d.*-]{9,}\b/g, '').replace(/\*+\d*\**/g, '').trim()
export function arrumar(b: Bruta): Achada {
  const fones = [b.ddd_telefone_1, b.ddd_telefone_2].map((f) => lerFone(String(f ?? ''))).filter(Boolean)
  const unicos = [...new Set(fones)].sort((x, y) => Number(ehCelular(y)) - Number(ehCelular(x)))
  const socio = (b.qsa ?? []).find((s: Bruta) => /administrador|titular|presidente|diretor/i.test(s.qualificacao_socio ?? '')) ?? b.qsa?.[0]
  const razao = nomeProprio(semCpf(String(b.razao_social ?? '')))
  const rua = [b.descricao_tipo_de_logradouro, b.logradouro].filter(Boolean).join(' ')
  return {
    cnpj: String(b.cnpj).padStart(14, '0'),
    empresa: nomeProprio(String(b.nome_fantasia ?? '')) || razao,
    razao,
    segmento: nomeRamo(Number(b.cnae_fiscal), String(b.cnae_fiscal_descricao ?? '')),
    porte: b.opcao_pelo_mei === true ? 'MEI' : (PORTES[b.porte] ?? ''),
    mei: b.opcao_pelo_mei === true,
    aberta_em: b.data_inicio_atividade ?? null,
    cidade: nomeProprio(String(b.municipio ?? '')),
    uf: b.uf ?? '',
    endereco: [rua ? nomeProprio([rua, b.numero].filter(Boolean).join(', ')) : '', nomeProprio(String(b.bairro ?? ''))].filter(Boolean).join(', '),
    telefone: unicos[0] ? foneBonito(unicos[0]) : '',
    telefone2: unicos[1] ? foneBonito(unicos[1]) : '',
    celular: !!unicos[0] && ehCelular(unicos[0]),
    email: String(b.email ?? '').toLowerCase(),
    contato: nomeProprio(semCpf(String(socio?.nome_socio ?? ''))),
  }
}

async function pegar(caminho: string): Promise<Response> {
  try {
    return await fetch(`${FONTE}/${caminho}`, { signal: AbortSignal.timeout(30_000), headers: { accept: 'application/json' } })
  } catch {
    throw new Falha('A lista pública de empresas não respondeu. Confira a internet e tente de novo', 502)
  }
}
/** As empresas que já vieram ficam na memória, para guardar sem perguntar de novo nem confiar na tela. */
const vistas = new Map<string, Achada>()
const lembrar = (e: Achada) => {
  if (vistas.size > 20_000) vistas.clear()
  vistas.set(e.cnpj, e)
}
/** O pedido demorado é de quem buscou: outra pessoa não acompanha pelo número. */
const pedidos = new Map<string, { pessoa: number; ate: number }>()
const respostas = new Map<string, { ate: number; dados: { data: Bruta[]; cursor?: string } }>()

function devolver(d: { data: Bruta[]; cursor?: string }) {
  const ja = conhecidas()
  const empresas = (d.data ?? []).filter((b) => b.descricao_situacao_cadastral === 'ATIVA').map(arrumar).filter((e) => e.telefone || e.email)
  empresas.forEach(lembrar)
  return { espera: null, empresas: empresas.map((e) => ({ ...e, ja: ja.tem(e) })), lidas: d.data?.length ?? 0, cursor: d.cursor ?? null }
}
const exigirVez = (chave: string, max: number) => {
  const t = Date.now()
  const l = (vezes.get(chave) ?? []).filter((x) => x > t - 60_000)
  if (l.length >= max) throw new Falha('Muitas buscas seguidas. Espere um minuto', 409)
  vezes.set(chave, [...l, t])
}
const vezes = new Map<string, number[]>()

export const fora = {
  'empresas.buscar': async (ctx: Ctx, a: { ramos?: number[]; uf?: string; cidade?: number | null; cursor?: string | null; pedido?: string }) => {
    exigirVez(`${ctx.eu.id}:${a.pedido ? 'ver' : 'buscar'}`, a.pedido ? 40 : 12)
    let caminho: string
    if (a.pedido) {
      const p = pedidos.get(String(a.pedido))
      if (!p || p.pessoa !== ctx.eu.id) throw new Falha('Essa busca expirou. Busque de novo', 409)
      caminho = `?job=${encodeURIComponent(a.pedido)}`
    } else {
      const ramos = v.ids(a.ramos, 'pelo menos um ramo', 20)
      const q = new URLSearchParams({ cnae_fiscal: ramos.join(','), limit: '200' })
      q.set('uf', v.opcao(a.uf, UFS, 'o estado'))
      if (a.cidade) q.set('municipio', String(v.id(a.cidade)))
      if (a.cursor) q.set('cursor', v.livre(a.cursor, 200))
      caminho = `?${q}`
      const pronta = respostas.get(caminho)
      if (pronta && pronta.ate > Date.now()) return devolver(pronta.dados)
    }
    const r = await pegar(caminho)
    if (r.status === 202) {
      const job = a.pedido ?? String(((await r.json()) as { job: string }).job)
      for (const [k, p] of pedidos) if (p.ate < Date.now()) pedidos.delete(k)
      pedidos.set(job, { pessoa: ctx.eu.id, ate: Date.now() + 600_000 })
      return { espera: { pedido: job, segundos: Math.min(20, Math.max(3, Number(r.headers.get('retry-after')) || 8)) }, empresas: [], lidas: 0, cursor: null }
    }
    if (r.status === 410 || r.status === 409) throw new Falha('Essa busca expirou. Busque de novo', 409)
    if (!r.ok) throw new Falha('A lista pública de empresas está ocupada. Tente de novo em instantes', 502)
    const dados = (await r.json()) as { data: Bruta[]; cursor?: string }
    if (respostas.size > 60) respostas.clear()
    if (!a.pedido) respostas.set(caminho, { ate: Date.now() + 3_600_000, dados })
    return devolver(dados)
  },
  cnpj: async (ctx: Ctx, a: { cnpj: string }) => {
    exigirVez(`${ctx.eu.id}:cnpj`, 30)
    const c = lerCnpj(String(a.cnpj ?? ''))
    if (!c) throw new Falha('Esse CNPJ não confere. Veja se faltou algum número')
    const e = vistas.get(c)
    if (e) return e
    const r = await pegar(c)
    if (r.status === 404) throw new Falha('A Receita não tem esse CNPJ', 404)
    if (!r.ok) throw new Falha('A lista pública de empresas está ocupada. Tente de novo em instantes', 502)
    const nova = arrumar((await r.json()) as Bruta)
    lembrar(nova)
    return nova
  },
}
export const acoes = {
  /** A tela manda só o CNPJ; os dados saem do que a fonte respondeu. */
  'empresas.guardar': (ctx: Ctx, a: { cnpjs: string[]; para?: unknown }) => {
    if (!Array.isArray(a.cnpjs) || !a.cnpjs.length || a.cnpjs.length > 500) throw new Falha('Escolha de 1 a 500 empresas')
    const l = a.cnpjs.map((c) => vistas.get(String(c))).filter((e): e is Achada => !!e)
    if (!l.length) throw new Falha('Essa busca expirou. Busque de novo', 409)
    return guardar(ctx, l.map((e) => campos(e)), a.para, 'Prospecção')
  },
}
