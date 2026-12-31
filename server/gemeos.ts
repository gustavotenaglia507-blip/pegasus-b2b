/** Clientes gêmeos: o que as vendas ganhas têm em comum e o modelo para procurar empresas iguais. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { RAMOS_COMUNS, nomeRamo } from '../shared/comercial.ts'
import { type Molde, MINIMO_VENDAS, type Venda, padroes, porteDe } from '../shared/filtros.ts'
import { lerCnpj, semAcento } from '../shared/numeros.ts'
import { RAIZ, todos, um } from './bd.ts'
import { fichaCrua } from './fora.ts'
import { abrir, visiveis } from './leads.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'

let atividades: [number, string][] | null = null
const raiz = (t: string) => semAcento(t).replace(/(oes|aes|es|s)$/, '')
/** Como as pessoas escrevem o ramo, quando o nome da Receita é outro. */
const DO_DIA_A_DIA: [RegExp, number[]][] = [
  [/^(moda|vestuario|roupa|confecc|boutique)/, [4781400]], [/^(distribuidor|atacad)/, [4639701, 4691500, 4693100, 4635499, 4649408]], [/^(material|materiais|loja) de construc|^construc/, [4744099, 4744005]],
  [/^(supermercado|mercado|mercearia|minimercado)/, [4711302, 4712100]], [/^(farmacia|drogaria)/, [4771701]], [/^(oficina|mecanica|auto center)/, [4520001]], [/^autopeca/, [4530703]],
  [/^(restaurante|churrascaria)/, [5611201]], [/^(lanchonete|cafeteria)/, [5611203]], [/^(padaria|confeitaria)/, [4721102, 1091102]], [/^(clinica|consultorio) (odonto|dent)|^(dentista|odonto)/, [8630504]], [/^(clinica|consultorio)/, [8630503]], [/^veterin/, [7500100]],
  [/^(salao|saloes|barbearia|estetica)/, [9602501, 9602502]], [/^(hotel|hoteis|pousada)/, [5510801]], [/^papelaria/, [4761003]], [/^(otica|optica)/, [4774100]], [/^(contabil|contador|escritorio contabil)/, [6920601]], [/^imobiliari/, [6821801, 6821802]], [/^transport/, [4930202]], [/^(moveis|loja de moveis)/, [4754701]],
]
/** O ramo escrito no cadastro vira os códigos da Receita. "Padaria", "Padarias" e o nome oficial chegam ao mesmo lugar. */
export function cnaesDoRamo(ramo: string): number[] {
  const r = raiz(ramo.trim())
  if (r.length < 3) return []
  const comum = RAMOS_COMUNS.find(([n]) => raiz(n) === r)
  if (comum) return comum[1]
  const falado = DO_DIA_A_DIA.find(([x]) => x.test(semAcento(ramo.trim())))
  if (falado) return falado[1]
  atividades ??= JSON.parse(readFileSync(join(RAIZ, 'shared', 'atividades.json'), 'utf8')) as [number, string][]
  const igual = atividades.filter(([id, n]) => raiz(nomeRamo(id, n)) === r || raiz(n) === r)
  return (igual.length ? igual : atividades.filter(([, n]) => semAcento(n).includes(r))).slice(0, 6).map(([id]) => id)
}

export const consultas = {
  gemeos: (ctx: Ctx, a: { busca?: string }) => {
    const meus = visiveis(ctx)
    const vendas = todos<Omit<Venda, 'ganhou'> & { situacao: string }>(`select l.segmento as ramo, l.porte, l.cidade, l.uf, n.valor, n.situacao from negocios n join leads l on l.id = n.lead_id where n.situacao in ('ganho', 'perdido') and ${meus}`).map(({ situacao, ...x }) => ({ ...x, ganhou: situacao === 'ganho' }))
    const termo = v.livre(a.busca, 80)
    return {
      ganhas: vendas.filter((x) => x.ganhou).length,
      minimo: MINIMO_VENDAS,
      padroes: padroes(vendas).map((p) => ({ ...p, cnaes: cnaesDoRamo(p.ramo) })).filter((p) => p.cnaes.length),
      clientes: todos<{ id: number; empresa: string; segmento: string; cidade: string; uf: string; total: number; compras: number }>(
        `select l.id, l.empresa, l.segmento, l.cidade, l.uf, sum(n.valor) as total, count(*) as compras from negocios n join leads l on l.id = n.lead_id where n.situacao = 'ganho' and ${meus}${termo ? ' and l.empresa like ?' : ''} group by l.id order by total desc, l.id limit 12`,
        ...(termo ? [`%${termo}%`] : []),
      ),
    }
  },
}
export const fora = {
  /** O modelo de um cliente. Com CNPJ, a Receita completa ramo exato, idade e capital; sem ele, vale o cadastro. */
  'gemeos.molde': async (ctx: Ctx, a: { id: number }): Promise<Molde> => {
    const l = abrir(ctx, a.id)
    if (!um("select 1 from negocios where lead_id = ? and situacao = 'ganho'", l.id)) throw new Falha('Essa empresa ainda não comprou')
    const cnpj = lerCnpj(l.cnpj ?? '')
    const r = cnpj ? await fichaCrua(ctx, cnpj).catch(() => null) : null
    const cnaes = r?.cnae ? [r.cnae] : cnaesDoRamo(l.segmento)
    if (!cnaes.length) throw new Falha(`Preencha o ramo de ${l.empresa} no cadastro para achar parecidas`)
    const uf = r?.uf || l.uf
    const cidade = r?.cidade || l.cidade
    return { nome: l.empresa, ramo: r?.segmento || l.segmento, cnaes, uf, cidades: cidade ? [cidade] : [], bairro: r?.bairro || null, porte: r ? porteDe(r) : porteDe({ porte: l.porte, mei: l.porte === 'MEI' }), aberta_em: r?.aberta_em ?? null, capital: r?.capital || null, filial: r ? r.filial : null }
  },
}
