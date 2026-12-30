/**
 * Peg, a assistente. Consulta sozinha; para mudar algo, só prepara, e quem confirma é a pessoa.
 * Usa as mesmas consultas e ações das telas, então vale a permissão do cargo de quem pergunta.
 *
 * Com DEEPSEEK_API_KEY (no arquivo .env), quem responde é o DeepSeek. Sem a chave, respostas prontas para testar.
 * Para o DeepSeek, empresa, contato, colega e anotação viram códigos ([empresa 12]) e o texto de verdade volta só aqui.
 * Telefone e e-mail nunca vão. O que a pessoa digita vai como foi escrito.
 */
import { ETAPAS_NEGOCIO, type EtapaNegocio, etapaNegocio, nomeCanal } from '../shared/comercial.ts'
import { SEMANA, agora, diaDaSemana, hoje, quando } from '../shared/datas.ts'
import { plural, primeiroNome, reais } from '../shared/numeros.ts'
import { achar } from './validar.ts'
import { banco, inserir, rodar, todos, transacao, um } from './bd.ts'
import { consultas as equipe } from './equipe.ts'
import { consultas as leads } from './leads.ts'
import { consultas as painel } from './painel.ts'
import { emCreditos } from '../shared/planos.ts'
import { consultas as clientes } from './clientes.ts'
import { motivoVolta } from '../shared/clientes.ts'
import { creditos } from './planos.ts'
import { consultas as reunioes } from './reunioes.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'
import { consultas as vendas } from './vendas.ts'

const URL_IA = 'https://api.deepseek.com/chat/completions'
type Fala = { de: 'eu' | 'peg'; texto: string; cru: string }
/** O que a Peg deixa pronto. A tela mostra o resumo e só chama a ação depois do "Confirmar". */
export type Proposta = { nome: 'aviso.agendar' | 'lead.editar' | 'negocio.registrar' | 'negocio.mover' | 'reuniao.marcar'; dados: Record<string, unknown>; resumo: string }
type Tipo = 'empresa' | 'contato' | 'nome' | 'pessoa' | 'nota'
type Sala = { nomes: Map<string, string>; propostas: Proposta[] }

const codigo = (s: Sala, tipo: Tipo, id: number, nome: string) => {
  if (!nome) return ''
  const c = `[${tipo} ${id}]`
  s.nomes.set(c, nome)
  return c
}
/** Troca os códigos pelo texto. Código de conversa antiga é buscado de novo, com a permissão de quem pergunta. */
function revelar(ctx: Ctx, texto: string, s: Sala) {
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

// ---------- o que a Peg consegue ver ----------
function fila(ctx: Ctx, s: Sala) {
  const d = leads.fila(ctx, {})
  return {
    total_para_falar_hoje: d.total,
    contatos_feitos_hoje: d.feitosHoje,
    meta_de_contatos_por_dia: d.metaDia,
    proximos_dias: d.proximos,
    primeiros: d.fila.slice(0, 10).map((l) => ({ empresa: codigo(s, 'empresa', l.id, l.empresa), contato: codigo(s, 'contato', l.id, l.contato), canal: nomeCanal[l.canal], segmento: l.segmento, cidade: l.cidade, dias_de_atraso: l.atraso, combinou_de_falar_hoje: !!l.combinado })),
  }
}
function buscar(ctx: Ctx, s: Sala, termo: string) {
  const d = leads.leads(ctx, { busca: termo, mostra: 10 })
  return { achados: d.achados, primeiros: d.leads.map((l) => ({ empresa: codigo(s, 'empresa', l.id, l.empresa), segmento: l.segmento, cidade: l.cidade, uf: l.uf, etapa: l.etapa, proximo_contato: l.proximo_em })) }
}
function resultado(ctx: Ctx, periodo: string) {
  const d = painel.painel(ctx, { periodo: ['semana', 'trimestre'].includes(periodo) ? periodo : 'mes' })
  return { periodo: d.periodo.id, vendido: reais(d.vendido), meta: reais(d.meta), projecao_neste_ritmo: reais(d.ritmo.projecao), vendas: d.numeros.vendas[0], vendas_no_periodo_anterior: d.numeros.vendas[1], conversas: d.numeros.conversas[0], conversas_no_periodo_anterior: d.numeros.conversas[1], dias_uteis_que_faltam: d.faltam }
}
function negocios(ctx: Ctx, s: Sala) {
  const d = vendas.vendas(ctx, {})
  return {
    abertos: d.negocios.length,
    valor_total: reais(d.total),
    valor_provavel: reais(d.provavel),
    parados: d.parados,
    maiores: [...d.negocios].sort((a, b) => b.valor - a.valor).slice(0, 10).map((n) => ({ empresa: codigo(s, 'empresa', n.lead_id, n.empresa), dono: codigo(s, 'pessoa', n.dono_id, n.dono), etapa: etapaNegocio(n.etapa).nome, valor: reais(n.valor), previsao: n.previsao, previsao_venceu: n.venceu, dias_sem_mexer: n.parado })),
  }
}
function fechados(ctx: Ctx, s: Sala) {
  const d = vendas.vendas(ctx, {})
  return {
    vendidos_no_mes: d.ganhos.slice(0, 15).map((n) => ({ empresa: codigo(s, 'empresa', n.lead_id, n.empresa), dono: codigo(s, 'pessoa', n.dono_id, n.dono), valor: reais(n.valor), em: n.fechado_em?.slice(0, 10) })),
    perdidos_no_mes: d.perdidos.length,
    motivos_de_perda_em_90_dias: d.motivos.map((m) => ({ motivo: m.motivo.slice(0, 80), quantos: m.n, valor: reais(m.total) })),
  }
}
function ranking(ctx: Ctx, s: Sala, periodo: string) {
  const d = equipe.ranking(ctx, { periodo: ['mes', 'trimestre'].includes(periodo) ? periodo : 'semana' })
  return d.pessoas.slice(0, 20).map((p, i) => ({ posicao: i + 1, pessoa: codigo(s, 'pessoa', p.id, p.nome), pontos: p.pontos, nivel: p.nivel }))
}
function agenda(ctx: Ctx, s: Sala) {
  const d = reunioes.agenda(ctx, {})
  const ver = (r: (typeof d.reunioes)[number]) => ({ empresa: codigo(s, 'empresa', r.lead_id, r.empresa), dono: codigo(s, 'pessoa', r.dono_id ?? 0, r.dono ?? ''), em: r.em.slice(0, 16), minutos: r.duracao, situacao: r.situacao })
  return { proximas_duas_semanas: d.reunioes.slice(0, 25).map(ver), ja_passaram_e_falta_dizer_como_foi: d.semDesfecho.slice(0, 10).map(ver) }
}
function voltar(ctx: Ctx, s: Sala) {
  const d = clientes.clientes(ctx, {})
  return { clientes: d.total.n, para_procurar_hoje: d.paraFazer, primeiros: d.fazer.slice(0, 10).map((c) => ({ empresa: codigo(s, 'empresa', c.lead_id, c.empresa), contato: codigo(s, 'contato', c.lead_id, c.contato), motivo: motivoVolta(c.motivo).nome, comprou: reais(c.valor), em: c.fechado_em.slice(0, 10) })) }
}
function quandoLigar(ctx: Ctx) {
  const d = leads.fila(ctx, {})
  return { ligacoes_por_hora_em_90_dias: d.horas, canais_em_30_dias: d.canais }
}
/** Aceita o código ou o nome. Com mais de uma empresa parecida, devolve a lista para a Peg perguntar qual. */
function qual(ctx: Ctx, s: Sala, x: unknown): { lead: ReturnType<typeof leads.lead> } | { erro: string; parecidas?: unknown } {
  const t = String(x ?? '').trim()
  const id = /^\[?(?:(?:empresa|contato) )?(\d+)\]?$/.exec(t)?.[1]
  if (id) return { lead: leads.lead(ctx, { id: Number(id) }) }
  if (t.length < 2) return { erro: 'diga qual empresa' }
  const d = buscar(ctx, s, t)
  if (!d.achados) return { erro: 'nenhuma empresa com esse nome' }
  if (d.achados > 1) return { erro: 'há mais de uma; pergunte qual', parecidas: d.primeiros }
  return { lead: leads.lead(ctx, { id: Number(/\d+/.exec(d.primeiros[0].empresa)![0]) }) }
}
function historico(ctx: Ctx, s: Sala, empresa: unknown) {
  const q = qual(ctx, s, empresa)
  if (!('lead' in q)) return q
  const l = q.lead
  return {
    empresa: codigo(s, 'empresa', l.id, l.empresa),
    contato: codigo(s, 'contato', l.id, l.contato),
    segmento: l.segmento, cidade: l.cidade, etapa: l.etapa, origem: l.origem, proximo_contato: l.proximo_em, cadastrada_em: l.criado_em.slice(0, 10),
    negocios: l.negocios.map((n) => ({ situacao: n.situacao, etapa: etapaNegocio(n.etapa as EtapaNegocio).nome, valor: reais(n.valor) })),
    acontecimentos: l.historia.slice(0, 25).map((h) => ({ em: h.em.slice(0, 16), tipo: h.tipo, resultado: h.resultado, quem: h.quem === ctx.eu.nome ? 'você' : 'colega', anotacao: codigo(s, 'nota', h.id, h.texto) })),
  }
}

// ---------- o que a Peg deixa pronto ----------
const propor = (s: Sala, p: Proposta) => {
  if (s.propostas.length >= 5) return { erro: 'no máximo 5 por vez' }
  s.propostas.push(p)
  return { pronto: true, aviso: 'Ainda NÃO foi feito. A pessoa precisa apertar Confirmar no cartão que aparece embaixo da sua resposta.' }
}
function lembrete(ctx: Ctx, s: Sala, a: Record<string, unknown>) {
  const em = v.momento(a.quando)
  if (em <= agora()) return { erro: 'esse horário já passou' }
  const titulo = v.texto(revelar(ctx, String(a.titulo ?? ''), s), 'o título', 100)
  return propor(s, { nome: 'aviso.agendar', dados: { titulo, texto: '', publico: 'eu', repete: 'nunca', primeira_em: em }, resumo: `Lembrete para você, ${quando(em)}: ${titulo}` })
}
function anotar(ctx: Ctx, s: Sala, a: Record<string, unknown>) {
  const q = qual(ctx, s, a.empresa)
  if (!('lead' in q)) return q
  const l = q.lead
  const texto = v.texto(revelar(ctx, String(a.texto ?? ''), s), 'a anotação', 1000)
  const negocio = l.negocios.find((n) => n.situacao === 'aberto')
  if (negocio) return propor(s, { nome: 'negocio.registrar', dados: { id: negocio.id, tipo: 'nota', texto }, resumo: `Anotar em ${l.empresa}: ${texto}` })
  const nota = [l.nota, texto].filter(Boolean).join('\n')
  if (nota.length > 2000) return { erro: 'a anotação dessa empresa já está cheia' }
  return propor(s, { nome: 'lead.editar', dados: { id: l.id, lead: { nota } }, resumo: `Anotar em ${l.empresa}: ${texto}` })
}
function mover(ctx: Ctx, s: Sala, a: Record<string, unknown>) {
  const q = qual(ctx, s, a.empresa)
  if (!('lead' in q)) return q
  const etapa = v.opcao(a.etapa, ETAPAS_NEGOCIO.map((e) => e.id), 'a etapa') as EtapaNegocio
  const n = q.lead.negocios.find((x) => x.situacao === 'aberto')
  if (!n) return { erro: 'essa empresa não tem negócio aberto' }
  if (n.etapa === etapa) return { erro: 'o negócio já está nessa etapa' }
  return propor(s, { nome: 'negocio.mover', dados: { id: n.id, etapa }, resumo: `Passar ${q.lead.empresa} de ${etapaNegocio(n.etapa as EtapaNegocio).nome} para ${etapaNegocio(etapa).nome}` })
}

function reuniao(ctx: Ctx, s: Sala, a: Record<string, unknown>) {
  const q = qual(ctx, s, a.empresa)
  if (!('lead' in q)) return q
  const em = v.momento(a.quando)
  if (em <= agora()) return { erro: 'esse horário já passou' }
  const pauta = v.livre(revelar(ctx, String(a.assunto ?? ''), s), 500)
  return propor(s, { nome: 'reuniao.marcar', dados: { lead: q.lead.id, em, duracao: 30, pauta }, resumo: `Reunião com ${q.lead.empresa}, ${quando(em)}${pauta ? `: ${pauta}` : ''}` })
}

// ---------- sem chave: respostas prontas ----------
function pronta(ctx: Ctx, pergunta: string): string {
  const p = pergunta.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const s: Sala = { nomes: new Map(), propostas: [] }
  const termo = /(?:lead|empresa|ache|acha|achar|procure|procura|busque|busca)s?\s+(.{2,})/.exec(p)?.[1]?.replace(/[?!.]+$/, '')
  if (/negocio|funil|proposta/.test(p)) {
    const d = negocios(ctx, s)
    if (!d.abertos) return 'Não há negócio aberto agora.'
    return revelar(ctx, `${plural(d.abertos, 'negócio aberto', 'negócios abertos')}, ${d.valor_total} no total.\n${d.maiores.slice(0, 5).map((n) => `• ${n.empresa}: ${n.valor}`).join('\n')}`, s)
  }
  if (/semana|mes\b|meta|vend|resultado/.test(p)) {
    const d = resultado(ctx, /semana/.test(p) ? 'semana' : 'mes')
    return `${d.periodo === 'semana' ? 'Nesta semana' : 'Neste mês'}: ${d.vendido} vendidos de ${d.meta} de meta, em ${plural(d.vendas, 'venda', 'vendas')}.`
  }
  if (/ligo|ligar|fila|hoje|falar|procurar primeiro/.test(p)) {
    const d = fila(ctx, s)
    if (!d.total_para_falar_hoje) return 'A fila de hoje terminou.'
    return revelar(ctx, `${plural(d.total_para_falar_hoje, 'empresa', 'empresas')} para falar hoje. Comece por:\n${d.primeiros.slice(0, 5).map((l) => `• ${l.empresa}, ${l.canal}`).join('\n')}`, s)
  }
  if (termo) {
    const d = buscar(ctx, s, termo)
    if (!d.achados) return `Não achei nada com "${termo}".`
    return revelar(ctx, `Achei ${plural(d.achados, 'lead', 'leads')}:\n${d.primeiros.slice(0, 5).map((l) => `• ${l.empresa}${l.cidade ? `, ${l.cidade}` : ''}`).join('\n')}`, s)
  }
  return 'Estou no modo de teste. Pergunte "quem eu ligo hoje?", "como foi a semana?", "meus negócios" ou "buscar lead padaria".'
}

// ---------- com chave: DeepSeek ----------
const T = { type: 'string' }
const PERIODO = { type: 'string', enum: ['semana', 'mes', 'trimestre'] }
const EMPRESA = { type: 'string', description: 'O código, como [empresa 12], ou o nome que a pessoa disse' }
const FERRAMENTAS: Record<string, { sobre: string; campos?: Record<string, unknown>; rodar: (ctx: Ctx, s: Sala, a: Record<string, unknown>) => unknown }> = {
  fila_de_hoje: { sobre: 'Quem contatar hoje, na ordem, e quantos contatos há nos próximos dias.', rodar: fila },
  buscar_leads: { sobre: 'Procura no banco de leads por nome, ramo ou cidade.', campos: { termo: T }, rodar: (c, s, a) => buscar(c, s, String(a.termo ?? '')) },
  historico_da_empresa: { sobre: 'Tudo o que já aconteceu com uma empresa: contatos, respostas, anotações e negócios.', campos: { empresa: EMPRESA }, rodar: (c, s, a) => historico(c, s, a.empresa) },
  resultado: { sobre: 'Vendas, meta, ritmo e comparação com o período anterior.', campos: { periodo: PERIODO }, rodar: (c, _, a) => resultado(c, String(a.periodo)) },
  negocios_abertos: { sobre: 'Negócios em andamento, com valor, etapa, previsão e quais estão parados.', rodar: negocios },
  negocios_fechados: { sobre: 'O que foi vendido no mês e por que se perdeu negócio.', rodar: fechados },
  ranking: { sobre: 'A classificação da equipe por pontos.', campos: { periodo: PERIODO }, rodar: (c, s, a) => ranking(c, s, String(a.periodo)) },
  agenda: { sobre: 'Reuniões marcadas nas próximas duas semanas e as que já passaram sem resultado.', rodar: agenda },
  clientes_para_procurar: { sobre: 'Quem já comprou e está na hora de procurar: ver se deu certo, pedir indicação, vender de novo ou renovar.', rodar: voltar },
  quando_ligar: { sobre: 'Em que horas e canais as pessoas mais respondem.', rodar: (c) => quandoLigar(c) },
  preparar_lembrete: { sobre: 'Deixa um lembrete pronto, só para a própria pessoa.', campos: { titulo: T, quando: { type: 'string', description: 'AAAA-MM-DDTHH:MM' } }, rodar: lembrete },
  preparar_reuniao: { sobre: 'Deixa pronta uma reunião com uma empresa, na agenda do responsável por ela.', campos: { empresa: EMPRESA, quando: { type: 'string', description: 'AAAA-MM-DDTHH:MM' }, assunto: T }, rodar: reuniao },
  preparar_anotacao: { sobre: 'Deixa uma anotação pronta para guardar em uma empresa.', campos: { empresa: EMPRESA, texto: T }, rodar: anotar },
  preparar_mudanca_de_etapa: { sobre: 'Deixa pronta a mudança de etapa de um negócio aberto. Não serve para vender nem perder.', campos: { empresa: EMPRESA, etapa: { type: 'string', enum: ETAPAS_NEGOCIO.map((e) => e.id) } }, rodar: mover },
}
const LISTA = Object.entries(FERRAMENTAS).map(([name, f]) => ({ type: 'function', function: { name, description: f.sobre, parameters: { type: 'object', properties: f.campos ?? {}, required: Object.keys(f.campos ?? {}) } } }))
const instrucoes = (ctx: Ctx) => `Você é a Peg, assistente do Pegasus B2B, um sistema comercial. Fale português do Brasil, de forma direta e curta, sem elogios vazios e sem markdown.
Agora é ${SEMANA[diaDaSemana(hoje())]}, ${agora().slice(0, 16)}. Quem fala com você tem o cargo ${ctx.eu.cargo}.
Use as ferramentas para responder sobre os dados. Não invente números, clientes, preços nem descontos.
Empresas, contatos, colegas e anotações chegam como códigos: [empresa 12], [contato 12], [pessoa 3], [nota 40]. Repita o código exatamente como veio; a tela troca pelo texto. Escreva só o código, sem repetir ao lado o nome que a pessoa digitou. Para mostrar uma anotação, cite o código dela; não comente que você não a lê.
Você também escreve mensagens de WhatsApp, e-mails e roteiros de ligação quando pedirem. Chame o contato pelo primeiro nome com [nome N], onde N é o número do contato, e assine com [meu nome] e [nossa empresa]. Quem envia é a pessoa.
Para lembrete, reunião, anotação ou mudança de etapa, use as ferramentas preparar_*. Elas só deixam pronto: diga para conferir e apertar Confirmar, e nunca diga que já foi feito.
Vender, perder, apagar, mexer em pessoas, senhas e cargos: diga que isso se faz na tela.`

async function perguntarIA(ctx: Ctx, chave: string, conversa: Fala[]) {
  const s: Sala = { nomes: new Map(), propostas: [] }
  const msgs: Record<string, unknown>[] = [{ role: 'system', content: instrucoes(ctx) }, ...conversa.map((f) => (f.de === 'eu' ? { role: 'user', content: f.texto } : { role: 'assistant', content: f.cru || '(resposta anterior)' }))]
  let tokens = 0
  for (let volta = 0; volta < 6; volta++) {
    let r: Response
    try {
      r = await fetch(URL_IA, { method: 'POST', signal: AbortSignal.timeout(90_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}` }, body: JSON.stringify({ model: process.env.PEGASUS_IA_MODELO ?? 'deepseek-flash', messages: msgs, tools: LISTA, max_tokens: 4000 }) })
    } catch {
      throw new Falha('A IA não respondeu. Confira a internet e tente de novo', 502)
    }
    if (!r.ok) {
      console.error('Peg:', r.status, await r.text().catch(() => ''))
      throw new Falha(r.status === 401 ? 'A chave da IA não foi aceita' : r.status === 402 ? 'O saldo do DeepSeek acabou' : 'A IA não conseguiu responder agora', 502)
    }
    const d = (await r.json()) as any
    tokens += Number(d.usage?.total_tokens) || 0
    const m = d.choices?.[0]?.message
    if (!m) throw new Falha('A IA não conseguiu responder agora', 502)
    if (!m.tool_calls?.length) {
      const cru = String(m.content ?? '').replace(/\*\*/g, '').trim() || 'Não consegui montar uma resposta.'
      return { texto: revelar(ctx, cru, s), cru, propostas: s.propostas, custo: emCreditos(tokens) }
    }
    msgs.push(m)
    for (const t of m.tool_calls) {
      let saida: unknown
      try {
        const f = Object.hasOwn(FERRAMENTAS, t.function.name) ? FERRAMENTAS[t.function.name] : null
        saida = f ? f.rodar(ctx, s, JSON.parse(t.function.arguments || '{}')) : { erro: 'ferramenta desconhecida' }
      } catch (e) {
        saida = { erro: e instanceof Falha ? e.message : 'não consegui consultar' }
      }
      msgs.push({ role: 'tool', tool_call_id: t.id, content: JSON.stringify(saida) })
    }
  }
  throw new Falha('Esse pedido ficou grande demais. Tente por partes', 502)
}

// ---------- conversas guardadas: cada pessoa só vê as suas ----------
const minha = (ctx: Ctx, id: unknown) => achar(um<{ id: number; titulo: string }>('select id, titulo from peg_conversas where id = ? and pessoa_id = ?', v.id(id), ctx.eu.id), 'Conversa')
const falasDe = (id: number) => todos<Fala & { id: number }>('select id, de, texto, cru from peg_falas where conversa_id = ? order by id', id)
export const consultas = {
  /** O que olhar primeiro hoje. Sai do próprio sistema: não usa IA nem gasta crédito. */
  'peg.resumo': (ctx: Ctx) => {
    const d = painel.painel(ctx, {})
    return {
      hoje: hoje(),
      itens: d.atencao.map((a) => ({ chave: a.chave, titulo: a.titulo, texto: a.texto, rota: a.rota, critico: a.critico })),
      comece: leads.fila(ctx, {}).fila.slice(0, 3).map((l) => ({ id: l.id, empresa: l.empresa, motivo: l.combinado ? 'combinou de falar' : l.atraso > 0 ? plural(l.atraso, 'dia de atraso', 'dias de atraso') : nomeCanal[l.canal] })),
      lembretes: todos<{ id: number; titulo: string; proxima_em: string }>("select id, titulo, proxima_em from avisos where autor_id = ? and publico = 'eu' and situacao = 'agendado' and substr(proxima_em, 1, 10) = ? order by proxima_em limit 5", ctx.eu.id, hoje()),
    }
  },
  'peg.conversas': (ctx: Ctx) => todos<{ id: number; titulo: string; mexida_em: string; creditos: number }>("select c.id, c.titulo, c.mexida_em, (select coalesce(sum(g.n), 0) from peg_gastos g where g.conversa_id = c.id) as creditos from peg_conversas c where c.pessoa_id = ? order by c.mexida_em desc, c.id desc limit 100", ctx.eu.id),
  'peg.conversa': (ctx: Ctx, a: { id: number }) => {
    const c = minha(ctx, a.id)
    return { ...c, falas: falasDe(c.id).map((f) => ({ de: f.de, texto: f.texto })) }
  },
}
export const acoes = {
  'peg.apagar': (ctx: Ctx, a: { id: number }) => {
    const { id } = minha(ctx, a.id)
    // o banco reaproveita números: sem isto, uma conversa nova herdaria o gasto da apagada
    rodar('update peg_gastos set conversa_id = null where conversa_id = ?', id)
    rodar('delete from peg_conversas where id = ?', id)
    return { aviso: 'Conversa apagada' }
  },
}

const vezes = new Map<string, number[]>()
export const fora = {
  'peg.perguntar': async (ctx: Ctx, a: { conversa?: number | null; texto: string }) => {
    const t = Date.now()
    const l = (vezes.get(`${banco().nome}:${ctx.eu.id}`) ?? []).filter((x) => x > t - 60_000)
    if (l.length >= 20) throw new Falha('Muitos pedidos seguidos. Espere um minuto', 409)
    vezes.set(`${banco().nome}:${ctx.eu.id}`, [...l, t])
    const texto = v.texto(a.texto, 'a mensagem', 1000)
    const ja = a.conversa ? minha(ctx, a.conversa).id : null
    const chave = process.env.DEEPSEEK_API_KEY
    // confere o saldo antes, cobra só depois de responder: tarefa que falhou não gasta
    const conta = chave ? creditos() : null
    const r = chave ? await perguntarIA(ctx, chave, [...(ja ? falasDe(ja).slice(-12) : []), { de: 'eu', texto, cru: '' }]) : { texto: pronta(ctx, texto), cru: '', propostas: [] as Proposta[], custo: 0 }
    // só guarda depois que a resposta chegou, para a conversa nunca ficar pela metade
    const { conversa, gasto } = transacao(() => {
      const em = agora()
      if (ja) minha(ctx, ja)
      const id = ja ?? inserir('peg_conversas', { pessoa_id: ctx.eu.id, titulo: texto.replace(/\s+/g, ' ').slice(0, 80), criada_em: em, mexida_em: em })
      rodar('update peg_conversas set mexida_em = ? where id = ?', em, id)
      inserir('peg_falas', { conversa_id: id, de: 'eu', texto, cru: '', em })
      inserir('peg_falas', { conversa_id: id, de: 'peg', texto: r.texto, cru: r.cru, em })
      const gasto = conta?.gastar(r.custo) ?? null
      if (gasto?.n) inserir('peg_gastos', { pessoa_id: ctx.eu.id, conversa_id: id, n: gasto.n, em })
      return { conversa: id, gasto }
    })
    return { conversa, creditos: gasto?.n ?? 0, resta: gasto?.resta ?? null, texto: r.texto, propostas: r.propostas, ia: !!chave }
  },
}
