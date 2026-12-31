/**
 * Empresas novas pelos dados abertos do CNPJ, na Minha Receita (serviço público, sem chave).
 * Só sai daqui ramo, estado e cidade, ou um CNPJ. Nome de quem usa e de cliente nunca vai.
 */
import { nomeRamo } from '../shared/comercial.ts'
import { ehCelular, foneBonito, lerCnpj, lerFone, nomeProprio } from '../shared/numeros.ts'
import { banco } from './bd.ts'
import { UFS } from '../shared/comercial.ts'
import { diferenca, hoje } from '../shared/datas.ts'
import { campos, conhecidas, guardar } from './leads.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'

const FONTE = process.env.PEGASUS_EMPRESAS ?? 'https://minhareceita.org'
export type Bruta = Record<string, any>
export type Achada = { cnpj: string; empresa: string; razao: string; segmento: string; porte: string; mei: boolean; aberta_em: string | null; cidade: string; uf: string; bairro: string; endereco: string; cnae: number; simples: boolean | null; filial: boolean; capital: number | null; telefone: string; telefone2: string; celular: boolean; email: string; contato: string }

const PORTES: Record<string, string> = { 'MICRO EMPRESA': 'Microempresa', 'EMPRESA DE PEQUENO PORTE': 'Pequeno porte', DEMAIS: 'Médio ou grande' }
/** Razão de MEI costuma trazer o CPF do dono junto. Ele não entra no sistema. */
const semCpf = (t: string) => t.replace(/\b[\d.*-]{9,}\b/g, '').replace(/\*+\d*\**/g, '').trim()
const telefones = (b: Bruta): unknown[] => b.fones ?? [b.ddd_telefone_1, b.ddd_telefone_2]
export function arrumar(b: Bruta): Achada {
  const fones = telefones(b).map((f) => lerFone(String(f ?? ''))).filter(Boolean)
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
    bairro: nomeProprio(String(b.bairro ?? '')),
    cnae: Number(b.cnae_fiscal) || 0,
    // quem é MEI também é do Simples
    simples: b.opcao_pelo_mei === true ? true : (b.opcao_pelo_simples ?? null),
    filial: Number(b.identificador_matriz_filial) === 2,
    capital: b.capital_social === null || b.capital_social === undefined ? null : Number(b.capital_social),
    endereco: [rua ? nomeProprio([rua, b.numero].filter(Boolean).join(', ')) : '', nomeProprio(String(b.bairro ?? ''))].filter(Boolean).join(', '),
    telefone: unicos[0] ? foneBonito(unicos[0]) : '',
    telefone2: unicos[1] ? foneBonito(unicos[1]) : '',
    celular: !!unicos[0] && ehCelular(unicos[0]),
    email: String(b.email ?? '').toLowerCase(),
    contato: nomeProprio(semCpf(String(socio?.nome_socio ?? ''))),
  }
}

/** A ficha completa, para ler antes de ligar. O pedaço de CPF dos sócios que a Receita publica fica de fora. */
export function detalhar(b: Bruta) {
  const e = arrumar(b)
  const abriu = e.aberta_em ? diferenca(e.aberta_em, hoje()) : null
  const cep = String(b.cep ?? '').padStart(8, '0')
  const regime = [...(b.regime_tributario ?? [])].sort((x: Bruta, y: Bruta) => Number(y.ano) - Number(x.ano))[0]
  const fones = telefones(b).map((f) => lerFone(String(f ?? ''))).filter(Boolean)
  return {
    ...e,
    fonte: String(b.fonte ?? 'Minha Receita'),
    unidade: Number(b.identificador_matriz_filial) === 2 ? 'Filial' : 'Matriz',
    situacao: nomeProprio(String(b.descricao_situacao_cadastral ?? '')) || 'Não informada',
    situacao_em: (b.data_situacao_cadastral ?? null) as string | null,
    anos: abriu === null ? null : Math.max(0, Math.floor(abriu / 365.25)),
    capital: Math.round(Number(b.capital_social ?? 0) * 100),
    natureza: String(b.natureza_juridica ?? ''),
    imposto: e.mei ? 'MEI' : b.opcao_pelo_simples === true ? 'Simples Nacional' : regime ? `${nomeProprio(String(regime.forma_de_tributacao ?? ''))} (${regime.ano})` : b.opcao_pelo_simples === false ? 'Fora do Simples' : 'Não informado',
    cep: b.cep ? `${cep.slice(0, 5)}-${cep.slice(5)}` : '',
    endereco: [e.endereco, nomeProprio(String(b.complemento ?? ''))].filter(Boolean).join(', '),
    telefones: [...new Set(fones)].map((f) => ({ numero: foneBonito(f), celular: ehCelular(f) })),
    atividade: String(b.cnae_fiscal_descricao ?? e.segmento),
    outras: ((b.cnaes_secundarios ?? []) as Bruta[]).filter((c) => Number(c.codigo) > 0).map((c) => String(c.descricao)).slice(0, 40),
    socios: ((b.qsa ?? []) as Bruta[]).slice(0, 40).map((s) => ({ nome: nomeProprio(semCpf(String(s.nome_socio ?? ''))), papel: String(s.qualificacao_socio ?? ''), idade: /^Entre|^Maior/.test(s.faixa_etaria ?? '') ? String(s.faixa_etaria).replace(/^Entre (\d+) a (\d+) anos$/, '$1 a $2 anos') : '', desde: (s.data_entrada_sociedade ?? null) as string | null })),
  }
}
const fichas = new Map<string, ReturnType<typeof detalhar>>()
/** Os dados de uma empresa sem arrumar para a tela. Serve de modelo para os clientes gêmeos. */
export async function fichaCrua(ctx: Ctx, cnpj: string): Promise<Achada> {
  const ja = vistas.get(cnpj)
  if (ja) return ja
  exigirVez(`${ctx.eu.id}:ficha`, 40)
  const r = await pegar(cnpj)
  if (!r.ok) throw new Falha('A lista pública de empresas está ocupada. Tente de novo em instantes', 502)
  const b = (await r.json()) as Bruta
  lembrarFicha(b)
  const e = arrumar(b)
  lembrar(e)
  return e
}
export function lembrarFicha(b: Bruta) {
  const f = detalhar(b)
  if (fichas.size > 5000) fichas.clear()
  fichas.set(f.cnpj, f)
  return f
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
export const lembrar = (e: Achada) => {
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
export const exigirVez = (quem: string, max: number) => {
  const chave = `${banco().nome}:${quem}`
  const t = Date.now()
  const l = (vezes.get(chave) ?? []).filter((x) => x > t - 60_000)
  if (l.length >= max) throw new Falha('Muitas buscas seguidas. Espere um minuto', 409)
  vezes.set(chave, [...l, t])
}
const vezes = new Map<string, number[]>()

export const fora = {
  'empresas.buscar': async (ctx: Ctx, a: { ramos?: number[]; uf?: string; cidades?: number[]; secundaria?: boolean; cursor?: string | null; pedido?: string }) => {
    exigirVez(`${ctx.eu.id}:${a.pedido ? 'ver' : 'buscar'}`, a.pedido ? 40 : 12)
    let caminho: string
    if (a.pedido) {
      const p = pedidos.get(String(a.pedido))
      if (!p || p.pessoa !== ctx.eu.id) throw new Falha('Essa busca expirou. Busque de novo', 409)
      caminho = `?job=${encodeURIComponent(a.pedido)}`
    } else {
      const ramos = v.ids(a.ramos, 'pelo menos um ramo', 20)
      const q = new URLSearchParams({ [a.secundaria ? 'cnae' : 'cnae_fiscal']: ramos.join(','), limit: '400' })
      q.set('uf', v.opcao(a.uf, UFS, 'o estado'))
      if (a.cidades?.length) q.set('municipio', v.ids(a.cidades, 'a cidade', 10).join(','))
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
  'empresas.ficha': async (ctx: Ctx, a: { cnpj: string }) => {
    const c = lerCnpj(String(a.cnpj ?? ''))
    if (!c) throw new Falha('Esse CNPJ não confere')
    const ja = fichas.get(c)
    if (ja) return ja
    exigirVez(`${ctx.eu.id}:ficha`, 40)
    const r = await pegar(c)
    if (r.status === 404) throw new Falha('A Receita não tem esse CNPJ', 404)
    if (!r.ok) throw new Falha('A lista pública de empresas está ocupada. Tente de novo em instantes', 502)
    return lembrarFicha((await r.json()) as Bruta)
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
