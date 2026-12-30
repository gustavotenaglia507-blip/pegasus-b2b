/** Pontos, níveis, sequência, missões e conquistas. Tudo sai do trabalho registrado. */
import { type Data, diaUtil, somar } from './datas.ts'
import type { Tipo } from './comercial.ts'

export const PONTOS: Record<Tipo, number> = { ligacao: 6, whatsapp: 4, email: 4, reuniao: 40, proposta: 30, nota: 0, etapa: 0, qualificado: 20, ganho: 100, perdido: 0, missao: 0, reconhecimento: 0 }
/** Conversa de verdade vale mais que tentativa. */
export const PONTOS_CONVERSA = 6
export const PONTOS_RECONHECIMENTO = 20
/** A venda soma 1 ponto a cada R$ 500, até 200, para o valor contar sem engolir o resto. */
export const pontosDaVenda = (centavos: number) => PONTOS.ganho + Math.min(200, Math.floor(centavos / 50_000))

export const FAIXAS = [
  { de: 1, nome: 'Pista' },
  { de: 4, nome: 'Decolagem' },
  { de: 8, nome: 'Subida' },
  { de: 13, nome: 'Cruzeiro' },
  { de: 19, nome: 'Altitude' },
  { de: 26, nome: 'Longo alcance' },
] as const
/** Pontos somados para chegar ao nível n. Cada nível pede 90 a mais que o anterior. */
export const pontosDoNivel = (n: number) => 45 * n * (n - 1)
export function nivelDe(pontos: number) {
  let n = 1
  while (pontosDoNivel(n + 1) <= pontos) n++
  const piso = pontosDoNivel(n)
  const teto = pontosDoNivel(n + 1)
  const faixa = [...FAIXAS].reverse().find((f) => f.de <= n)!
  const proxima = FAIXAS.find((f) => f.de > n) ?? null
  return { nivel: n, faixa: faixa.nome, proxima: proxima && { nome: proxima.nome, nivel: proxima.de }, piso, teto, falta: teto - pontos, parte: (pontos - piso) / (teto - piso) }
}

/** Dias úteis seguidos batendo a meta do dia. Hoje só soma, nunca quebra: o dia ainda não acabou. */
export function sequencia(porDia: ReadonlyMap<Data, number>, meta: number, base: Data): { atual: number; maior: number } {
  const bateu = (d: Data) => (porDia.get(d) ?? 0) >= meta
  let atual = bateu(base) ? 1 : 0
  const dias = [...porDia.keys()].sort()
  const inicio = dias[0] ?? base
  for (let d = somar(base, -1); d >= inicio; d = somar(d, -1)) {
    if (bateu(d)) atual++
    else if (diaUtil(d)) break
  }
  let maior = atual
  let corrida = 0
  for (let d = inicio; d <= base; d = somar(d, 1)) {
    if (bateu(d)) maior = Math.max(maior, ++corrida)
    else if (diaUtil(d) && d !== base) corrida = 0
  }
  return { atual, maior }
}

export const METRICAS = [
  { id: 'atividades', nome: 'Contatos feitos', um: 'contato', varios: 'contatos' },
  { id: 'ligacoes', nome: 'Ligações', um: 'ligação', varios: 'ligações' },
  { id: 'conversas', nome: 'Conversas', um: 'conversa', varios: 'conversas' },
  { id: 'qualificados', nome: 'Leads qualificados', um: 'lead qualificado', varios: 'leads qualificados' },
  { id: 'reunioes', nome: 'Reuniões', um: 'reunião', varios: 'reuniões' },
  { id: 'propostas', nome: 'Propostas', um: 'proposta', varios: 'propostas' },
  { id: 'vendas', nome: 'Vendas', um: 'venda', varios: 'vendas' },
] as const
export type Metrica = (typeof METRICAS)[number]['id']
export type Contagem = Record<Metrica, number>

export type Conquista = { chave: string; nome: string; numero: string; unidade: string; texto: string; medida: Metrica | 'sequencia' | 'maior_venda' | 'metas' | 'vendido'; alvo: number }
export const CONQUISTAS: Conquista[] = [
  { chave: 'lig100', nome: 'Telefone quente', numero: '100', unidade: 'ligações', texto: 'Fez 100 ligações.', medida: 'ligacoes', alvo: 100 },
  { chave: 'lig1000', nome: 'Mil toques', numero: '1.000', unidade: 'ligações', texto: 'Fez mil ligações.', medida: 'ligacoes', alvo: 1000 },
  { chave: 'conv100', nome: 'Boa conversa', numero: '100', unidade: 'conversas', texto: 'Teve 100 conversas com resposta.', medida: 'conversas', alvo: 100 },
  { chave: 'conv500', nome: 'Todo mundo atende', numero: '500', unidade: 'conversas', texto: 'Teve 500 conversas com resposta.', medida: 'conversas', alvo: 500 },
  { chave: 'qual25', nome: 'Bom faro', numero: '25', unidade: 'qualificados', texto: 'Qualificou 25 leads.', medida: 'qualificados', alvo: 25 },
  { chave: 'reu50', nome: 'Agenda cheia', numero: '50', unidade: 'reuniões', texto: 'Fez 50 reuniões.', medida: 'reunioes', alvo: 50 },
  { chave: 'ven1', nome: 'Primeira venda', numero: '1', unidade: 'venda', texto: 'Fechou a primeira venda.', medida: 'vendas', alvo: 1 },
  { chave: 'ven10', nome: 'Dez na conta', numero: '10', unidade: 'vendas', texto: 'Fechou 10 vendas.', medida: 'vendas', alvo: 10 },
  { chave: 'seq5', nome: 'Semana cheia', numero: '5', unidade: 'dias seguidos', texto: 'Bateu a meta do dia por 5 dias úteis seguidos.', medida: 'sequencia', alvo: 5 },
  { chave: 'seq15', nome: 'Três semanas cheias', numero: '15', unidade: 'dias seguidos', texto: 'Bateu a meta do dia por 15 dias úteis seguidos.', medida: 'sequencia', alvo: 15 },
  { chave: 'maior50', nome: 'Venda grande', numero: '50', unidade: 'mil reais', texto: 'Fechou um negócio de R$ 50 mil ou mais.', medida: 'maior_venda', alvo: 5_000_000 },
  { chave: 'meta3', nome: 'Três metas', numero: '3', unidade: 'meses na meta', texto: 'Bateu a meta de vendas em 3 meses.', medida: 'metas', alvo: 3 },
]
export type Medidas = Record<Conquista['medida'], number>
export const conquistasDe = (m: Medidas) => CONQUISTAS.map((c) => ({ ...c, valor: Math.min(m[c.medida], c.alvo), parte: Math.min(1, m[c.medida] / c.alvo), ganhou: m[c.medida] >= c.alvo }))

/** Onde a meta deveria estar hoje, contando só dias úteis, e onde o mês fecha neste ritmo. */
export function ritmo(feito: number, meta: number, uteisPassados: number, uteisTotal: number) {
  const esperado = uteisTotal ? (meta * uteisPassados) / uteisTotal : 0
  const projecao = uteisPassados ? (feito / uteisPassados) * uteisTotal : 0
  return { esperado, projecao, parte: meta ? feito / meta : 0, atras: Math.max(0, esperado - feito) }
}
