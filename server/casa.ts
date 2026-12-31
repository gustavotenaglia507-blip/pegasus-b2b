/**
 * Empresas com telefone e e-mail, pela Casa dos Dados. Cada empresa devolvida gasta 1 do saldo da conta e 1 do plano.
 * Saem daqui os filtros e os CNPJs que já estão no banco, para não pagar de novo por eles.
 */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { UFS } from '../shared/comercial.ts'
import { hoje, somar } from '../shared/datas.ts'
import { CAPITAIS, type Filtros, IDADES, PORTES_BUSCA, SEM_FILTRO } from '../shared/filtros.ts'
import { semAcento } from '../shared/numeros.ts'
import { RAIZ, WEB, todos } from './bd.ts'
import { type Bruta, arrumar, exigirVez, lembrar, lembrarFicha } from './fora.ts'
import { conhecidas } from './leads.ts'
import { reservar } from './planos.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'

const API = 'https://api.casadosdados.com.br'
let cidades: Map<number, [string, string]> | null = null
const cidade = (id: number) => (cidades ??= new Map((JSON.parse(readFileSync(join(RAIZ, 'shared', 'cidades.json'), 'utf8')) as [number, string, string][]).map(([i, n, uf]) => [i, [n, uf]]))).get(id)

/** Põe a resposta deles no mesmo formato da Receita, para o resto do sistema não saber a diferença. */
export function traduzir(c: Bruta): Bruta {
  const e = c.endereco ?? {}
  const emails = (c.contato_email ?? []) as Bruta[]
  return {
    fonte: 'Casa dos Dados',
    cnpj: c.cnpj, razao_social: c.razao_social, nome_fantasia: c.nome_fantasia,
    fones: ((c.contato_telefonico ?? []) as Bruta[]).map((t) => String(t.completo ?? '')),
    email: (emails.find((m) => m.valido) ?? emails[0])?.email ?? '',
    cnae_fiscal: Number(c.atividade_principal?.codigo ?? 0), cnae_fiscal_descricao: c.atividade_principal?.descricao ?? '', cnaes_secundarios: c.atividade_secundaria ?? [],
    porte: String(c.porte_empresa?.descricao ?? '').toUpperCase(), opcao_pelo_mei: c.mei?.optante ?? null, opcao_pelo_simples: c.simples?.optante ?? null,
    data_inicio_atividade: c.data_abertura ? String(c.data_abertura).slice(0, 10) : null,
    municipio: e.municipio, uf: e.uf, descricao_tipo_de_logradouro: e.tipo_logradouro, logradouro: e.logradouro, numero: e.numero, complemento: e.complemento, bairro: e.bairro, cep: e.cep,
    descricao_situacao_cadastral: c.situacao_cadastral?.situacao_atual ?? c.situacao_cadastral?.situacao_cadastral ?? '', data_situacao_cadastral: c.situacao_cadastral?.data ? String(c.situacao_cadastral.data).slice(0, 10) : null,
    identificador_matriz_filial: c.matriz_filial === 'FILIAL' ? 2 : 1, natureza_juridica: c.descricao_natureza_juridica, capital_social: c.capital_social,
    qsa: ((c.quadro_societario ?? []) as Bruta[]).map((s) => ({ nome_socio: s.nome, qualificacao_socio: s.qualificacao_socio, faixa_etaria: s.faixa_etaria_descricao, data_entrada_sociedade: s.data_entrada_sociedade ? String(s.data_entrada_sociedade).slice(0, 10) : null })),
  }
}

type Filtro = { ramos?: number[]; uf?: string; cidades?: number[]; filtros?: Partial<Filtros> }
const CODIGO = { micro: '01', pequena: '03', grande: '05' } as const
function filtros(a: Filtro) {
  const uf = v.opcao(a.uf, UFS, 'o estado')
  const cs = a.cidades?.length ? v.ids(a.cidades, 'a cidade', 10).map(cidade) : []
  if (cs.some((c) => c?.[1] !== uf)) throw new Falha('Essa cidade não é desse estado')
  const f = { ...SEM_FILTRO, ...a.filtros }
  const portes = Array.isArray(f.portes) ? PORTES_BUSCA.filter((p) => f.portes.includes(p.id)).map((p) => p.id) : []
  const codigos = portes.filter((p) => p !== 'mei').map((p) => CODIGO[p as 'micro'])
  const idade = IDADES.find((i) => i.id === f.idade)
  const capital = CAPITAIS.find((c) => c.id === f.capital)
  const ha = (anos: number) => somar(hoje(), -Math.round(anos * 365.25))
  const nome = v.livre(f.nome, 80)
  const bairro = v.livre(f.bairro, 80)
  const ddd = /^[1-9]\d$/.test(String(f.ddd)) ? String(f.ddd) : ''
  return {
    codigo_atividade_principal: v.ids(a.ramos, 'pelo menos um ramo', 20).map((r) => String(r).padStart(7, '0')),
    situacao_cadastral: ['ATIVA'],
    uf: [uf.toLowerCase()],
    ...(cs.length && { municipio: cs.map((c) => semAcento(c![0])) }),
    ...(f.secundaria && { incluir_atividade_secundaria: true }),
    ...(nome && { busca_textual: [{ texto: [semAcento(nome)], tipo_busca: 'radical', razao_social: true, nome_fantasia: true }] }),
    ...(bairro && { bairro: [semAcento(bairro)] }),
    ...(ddd && { ddd: [ddd] }),
    // na Receita, MEI é microempresa: só ele, só os outros ou os dois juntos
    ...(portes.length && (portes.length === 1 && portes[0] === 'mei' ? { mei: { optante: true } } : { porte_empresa: { codigos: [...new Set(portes.includes('mei') ? ['01', ...codigos] : codigos)] }, ...(!portes.includes('mei') && { mei: { excluir_optante: true } }) })),
    ...(idade && { data_abertura: { ...(idade.de && { fim: ha(idade.de) }), ...(idade.ate !== Infinity && { inicio: ha(idade.ate) }) } }),
    ...(capital && { capital_social: { ...(capital.de && { minimo: capital.de }), ...(capital.ate !== Infinity && { maximo: capital.ate - 1 }) } }),
    ...(f.unidade && { matriz_filial: f.unidade === 'filial' ? 'FILIAL' : 'MATRIZ' }),
    ...(f.imposto && { simples: f.imposto === 'simples' ? { optante: true } : { excluir_optante: true } }),
    mais_filtros: { com_telefone: true, com_email: !!f.comEmail, somente_celular: f.fone === 'celular', somente_fixo: f.fone === 'fixo', excluir_email_contab: !!f.semContador },
  }
}
/** Uma busca em andamento: "buscar mais" repete o filtro e pula quem já apareceu. */
const buscas = new Map<string, { pessoa: number; ate: number; corpo: ReturnType<typeof filtros>; vistos: string[] }>()

export const fora = {
  'empresas.completas': async (ctx: Ctx, a: Filtro & { quantas: number; continua?: string }) => {
    const chave = process.env.CASADOSDADOS_API_KEY
    if (!chave) throw new Falha('Falta a chave da Casa dos Dados no servidor')
    const quantas = v.inteiro(a.quantas, 'quantas empresas', 1, 100)
    for (const [k, b] of buscas) if (b.ate < Date.now()) buscas.delete(k)
    let b = a.continua ? buscas.get(String(a.continua)) : undefined
    if (a.continua && b?.pessoa !== ctx.eu.id) throw new Falha('Essa busca expirou. Busque de novo', 409)
    b ??= { pessoa: ctx.eu.id, ate: 0, corpo: filtros(a), vistos: [] }
    exigirVez(`${ctx.eu.id}:casa`, 12)
    const doBanco = todos<{ cnpj: string }>('select cnpj from leads where cnpj is not null order by id desc limit 5000').map((l) => l.cnpj)
    const r = reservar('empresas', quantas)
    let usado = 0
    try {
      let x: Response
      try {
        x = await fetch(`${API}/v5/cnpj/pesquisa?tipo_resultado=completo`, { method: 'POST', signal: AbortSignal.timeout(60_000), headers: { 'api-key': chave, 'content-type': 'application/json' }, body: JSON.stringify({ ...b.corpo, excluir: { cnpj: [...new Set([...b.vistos, ...doBanco])] }, limite: r.n, pagina: 1 }) })
      } catch {
        throw new Falha('A Casa dos Dados não respondeu. Confira a internet e tente de novo', 502)
      }
      if (!x.ok) {
        console.error('Casa dos Dados:', x.status, (await x.text().catch(() => '')).slice(0, 300))
        throw new Falha(x.status === 401 ? 'A chave da Casa dos Dados não foi aceita' : x.status === 403 ? 'O saldo da Casa dos Dados acabou' : 'A Casa dos Dados não conseguiu responder agora', 502)
      }
      const d = (await x.json()) as { total?: number; cnpjs?: Bruta[] }
      const brutas = (d.cnpjs ?? []).map(traduzir)
      usado = brutas.length
      const ja = conhecidas()
      const empresas = brutas.map((c) => {
        const e = arrumar(c)
        lembrar(e)
        lembrarFicha(c)
        return { ...e, ja: ja.tem(e) }
      })
      b.vistos.push(...empresas.map((e) => e.cnpj))
      b.ate = Date.now() + 3_600_000
      const resta = Math.max(0, Number(d.total ?? 0) - usado)
      const continua = resta ? (a.continua ?? randomUUID()) : null
      if (continua) buscas.set(continua, b)
      return { empresas, resta, continua }
    } finally {
      r.acertar(usado)
    }
  },
  'empresas.saldo': async (ctx: Ctx) => {
    if (WEB || ctx.eu.nivel !== 1) throw new Falha('Só a direção vê o saldo', 403)
    const chave = process.env.CASADOSDADOS_API_KEY
    if (!chave) return null
    exigirVez(`${ctx.eu.id}:saldo`, 10)
    const r = await fetch(`${API}/v5/saldo`, { headers: { 'api-key': chave }, signal: AbortSignal.timeout(20_000) }).catch(() => null)
    if (!r?.ok) throw new Falha('A Casa dos Dados não informou o saldo agora', 502)
    const d = (await r.json()) as { saldo_total: number; saldos?: Record<string, { valor: number; expira_em: string }> }
    const vence = Object.values(d.saldos ?? {}).filter((s) => s.valor > 0).map((s) => s.expira_em.slice(0, 10)).sort()[0] ?? null
    return { total: d.saldo_total, vence }
  },
}
