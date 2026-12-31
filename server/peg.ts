/**
 * Pégaso, o assistente. Consulta e abre telas sozinho; para mudar algo, só prepara, e quem confirma é a pessoa.
 * Usa as mesmas consultas e ações das telas, então vale a permissão do cargo de quem pergunta.
 *
 * Com DEEPSEEK_API_KEY (no arquivo .env), quem responde é o DeepSeek. Sem a chave, ele entende pedidos diretos (peg-comandos.ts).
 * Para o DeepSeek, empresa, contato, colega e anotação viram códigos ([empresa 12]) e o texto de verdade volta só aqui.
 * Telefone e e-mail nunca vão. O que a pessoa digita vai como foi escrito.
 */
import { ETAPAS_NEGOCIO, type EtapaNegocio, RESULTADOS, etapaNegocio, nomeCanal } from '../shared/comercial.ts'
import { ARRANJOS, DESENHOS, MODELOS, RITMOS, TEMAS } from '../shared/formulario.ts'
import { SEMANA, agora, diaDaSemana, hoje } from '../shared/datas.ts'
import { plural, reais } from '../shared/numeros.ts'
import { achar } from './validar.ts'
import { banco, inserir, rodar, todos, transacao, um } from './bd.ts'
import { consultas as equipe } from './equipe.ts'
import { consultas as leads } from './leads.ts'
import { consultas as painel } from './painel.ts'
import { emCreditos } from '../shared/planos.ts'
import { consultas as clientes } from './clientes.ts'
import { MOTIVOS_VOLTA, motivoVolta } from '../shared/clientes.ts'
import { creditos } from './planos.ts'
import * as fazer from './peg-acoes.ts'
import { type Proposta, type Sala, codigo, novaSala, qual, revelar } from './peg-base.ts'
import { comando } from './peg-comandos.ts'
import { consultas as reunioes } from './reunioes.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'
import { consultas as vendas } from './vendas.ts'

const URL_IA = 'https://api.deepseek.com/chat/completions'
type Fala = { de: 'eu' | 'peg'; texto: string; cru: string }
// ---------- o que o Pégaso consegue ver ----------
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
  return { de_quem: ctx.gere ? 'a equipe inteira que você vê, somada; não é de uma pessoa' : 'só seus', periodo: d.periodo.id, vendido: reais(d.vendido), meta: reais(d.meta), projecao_neste_ritmo: reais(d.ritmo.projecao), vendas: d.numeros.vendas[0], vendas_no_periodo_anterior: d.numeros.vendas[1], conversas: d.numeros.conversas[0], conversas_no_periodo_anterior: d.numeros.conversas[1], dias_uteis_que_faltam: d.faltam }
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
  return d.pessoas.slice(0, 20).map((p, i) => ({ posicao: i + 1, pessoa: codigo(s, 'pessoa', p.id, p.nome), pontos: p.pontos, nivel: p.nivel, posicao_no_periodo_anterior: p.antes, ...(p.conta && { contatos: p.conta.atividades, conversas: p.conta.conversas, reunioes: p.conta.reunioes, propostas: p.conta.propostas, vendas: p.conta.vendas }) }))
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

// ---------- sem chave: respostas prontas ----------
function pronta(ctx: Ctx, pergunta: string, s: Sala): string {
  const feito = comando(ctx, s, pergunta)
  if (feito) return feito
  const p = pergunta.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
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
  return 'Não entendi. Você pode pedir assim:\n• Abrir a prospecção\n• Me lembre amanhã às 9h de ligar para o contador\n• Criar lead Padaria Sol, 11 98888-7777, contato Rita\n• Abrir negócio com Padaria Sol de R$ 2.000\n• Passar Padaria Sol para proposta\n• Mudar a cor do formulário para verde\n• Me dê ideias'
}

// ---------- com chave: DeepSeek ----------
const T = { type: 'string' }
const PERIODO = { type: 'string', enum: ['semana', 'mes', 'trimestre'] }
const EMPRESA = { type: 'string', description: 'O código, como [empresa 12], ou o nome que a pessoa disse' }
const MOMENTO = { type: 'string', description: 'AAAA-MM-DDTHH:MM' }
const DIA = { type: 'string', description: 'AAAA-MM-DD' }
const REAIS = { type: 'number', description: 'Em reais, como 2500 ou 99.9' }
const COR = { type: 'string', description: '#rrggbb' }
const CADASTRO = { contato: T, telefone: T, email: T, cidade: T, uf: T, segmento: T, site: T }
/** `livres` são os campos que o Pégaso pode deixar de fora. */
const FERRAMENTAS: Record<string, { sobre: string; campos?: Record<string, unknown>; livres?: Record<string, unknown>; rodar: (ctx: Ctx, s: Sala, a: Record<string, unknown>) => unknown }> = {
  fila_de_hoje: { sobre: 'Quem contatar hoje, na ordem, e quantos contatos há nos próximos dias.', rodar: fila },
  buscar_leads: { sobre: 'Procura no banco de leads por nome, ramo ou cidade.', campos: { termo: T }, rodar: (c, s, a) => buscar(c, s, String(a.termo ?? '')) },
  historico_da_empresa: { sobre: 'Tudo o que já aconteceu com uma empresa: contatos, respostas, anotações e negócios.', campos: { empresa: EMPRESA }, rodar: (c, s, a) => historico(c, s, a.empresa) },
  resultado: { sobre: 'Vendas, meta, ritmo e comparação com o período anterior.', campos: { periodo: PERIODO }, rodar: (c, _, a) => resultado(c, String(a.periodo)) },
  negocios_abertos: { sobre: 'Negócios em andamento, com valor, etapa, previsão e quais estão parados.', rodar: negocios },
  negocios_fechados: { sobre: 'O que foi vendido no mês e por que se perdeu negócio.', rodar: fechados },
  ranking: { sobre: 'A classificação da equipe por pontos, com contatos, conversas, reuniões, propostas e vendas de cada pessoa. Use para comparar pessoas.', campos: { periodo: PERIODO }, rodar: (c, s, a) => ranking(c, s, String(a.periodo)) },
  agenda: { sobre: 'Reuniões marcadas nas próximas duas semanas e as que já passaram sem resultado.', rodar: agenda },
  clientes_para_procurar: { sobre: 'Quem já comprou e está na hora de procurar: ver se deu certo, pedir indicação, vender de novo ou renovar.', rodar: voltar },
  quando_ligar: { sobre: 'Em que horas e canais as pessoas mais respondem.', rodar: (c) => quandoLigar(c) },
  ideias: { sobre: 'Ideias do que fazer para vender mais, tiradas dos números da empresa, cada uma com o motivo. Use quando pedirem ideia ou sugestão, e some as suas.', rodar: (c) => fazer.ideias(c) },
  formularios: { sobre: 'Os formulários públicos de contato, com perguntas e quantas respostas tiveram.', rodar: (c) => fazer.verFormularios(c) },
  abrir_tela: { sobre: 'Leva a pessoa até uma tela, na hora.', campos: { tela: { type: 'string', enum: Object.keys(fazer.TELAS) } }, rodar: fazer.abrirTela },
  abrir_empresa: { sobre: 'Abre a ficha de uma empresa na tela, na hora.', campos: { empresa: EMPRESA }, rodar: fazer.abrirEmpresa },
  preparar_lembrete: { sobre: 'Deixa um lembrete pronto, só para a própria pessoa.', campos: { titulo: T, quando: MOMENTO }, rodar: fazer.lembrete },
  preparar_reuniao: { sobre: 'Deixa pronta uma reunião com uma empresa, na agenda do responsável por ela.', campos: { empresa: EMPRESA, quando: MOMENTO, assunto: T }, rodar: fazer.reuniao },
  preparar_anotacao: { sobre: 'Deixa uma anotação pronta para guardar em uma empresa.', campos: { empresa: EMPRESA, texto: T }, rodar: fazer.anotar },
  preparar_mudanca_de_etapa: { sobre: 'Deixa pronta a mudança de etapa de um negócio aberto. Não serve para vender nem perder.', campos: { empresa: EMPRESA, etapa: { type: 'string', enum: ETAPAS_NEGOCIO.map((e) => e.id) } }, rodar: fazer.mover },
  preparar_lead: { sobre: 'Deixa pronto o cadastro de uma empresa nova.', campos: { empresa: T }, livres: CADASTRO, rodar: fazer.criarLead },
  preparar_mudanca_no_lead: { sobre: 'Muda o cadastro de uma empresa: contato, telefone, e-mail, cidade, ramo ou site.', campos: { empresa: EMPRESA }, livres: CADASTRO, rodar: fazer.editarLead },
  preparar_contato: { sobre: 'Registra uma ligação, WhatsApp ou e-mail que já aconteceu e o resultado.', campos: { empresa: EMPRESA, canal: { type: 'string', enum: ['ligacao', 'whatsapp', 'email'] }, resultado: { type: 'string', enum: RESULTADOS.map((r) => r.id) } }, livres: { texto: T, voltar_em: DIA }, rodar: fazer.contato },
  preparar_negocio: { sobre: 'Abre um negócio com uma empresa. Pergunte o valor se a pessoa não disse.', campos: { empresa: EMPRESA, valor: REAIS }, livres: { previsao: DIA }, rodar: fazer.criarNegocio },
  preparar_mudanca_no_negocio: { sobre: 'Muda valor, previsão ou próximo passo de um negócio aberto.', campos: { empresa: EMPRESA }, livres: { valor: REAIS, previsao: DIA, proximo: T }, rodar: fazer.editarNegocio },
  preparar_venda: { sobre: 'Marca o negócio aberto como vendido. Só quando a pessoa disser que fechou.', campos: { empresa: EMPRESA }, livres: { valor: REAIS }, rodar: fazer.ganhar },
  preparar_perda: { sobre: 'Marca o negócio aberto como perdido, com o motivo.', campos: { empresa: EMPRESA, motivo: T }, rodar: fazer.perder },
  preparar_volta_no_cliente: { sobre: 'Marca o dia de procurar de novo quem já comprou.', campos: { empresa: EMPRESA, motivo: { type: 'string', enum: MOTIVOS_VOLTA.map((m) => m.id) }, quando: DIA }, livres: { nota: T }, rodar: fazer.voltarNoCliente },
  preparar_aviso_para_todos: { sobre: 'Um aviso que chega para a empresa inteira. Sem horário, sai na hora.', campos: { titulo: T }, livres: { texto: T, quando: MOMENTO }, rodar: fazer.avisoGeral },
  preparar_distribuicao: { sobre: 'Reparte os leads sem dono entre a equipe.', rodar: fazer.distribuir },
  preparar_formulario: { sobre: 'Cria um formulário público de contato a partir de um modelo. Nasce fechado.', campos: { modelo: { type: 'string', enum: MODELOS.map((m) => m.id) } }, livres: { titulo: T }, rodar: fazer.criarFormulario },
  preparar_mudanca_no_formulario: { sobre: 'Muda um formulário: textos, cores, tema, desenho, ritmo, uma pergunta nova, ou abre e fecha para o público.', campos: { formulario: { type: 'string', description: 'O nome dele' } }, livres: { titulo: T, texto: T, botao: T, cor: COR, fundo: COR, tema: { type: 'string', enum: TEMAS.map((t) => t.nome) }, desenho: { type: 'string', enum: DESENHOS.map((t) => t.id) }, ritmo: { type: 'string', enum: RITMOS.map((t) => t.id) }, arranjo: { type: 'string', enum: ARRANJOS.map((t) => t.id) }, nova_pergunta: T, aberto: { type: 'boolean' } }, rodar: fazer.mudarFormulario },
}
const LISTA = Object.entries(FERRAMENTAS).map(([name, f]) => ({ type: 'function', function: { name, description: f.sobre, parameters: { type: 'object', properties: { ...f.campos, ...f.livres }, required: Object.keys(f.campos ?? {}) } } }))
const instrucoes = (ctx: Ctx) => `Você é o Pégaso, assistente do Pegasus B2B, um sistema comercial. Fale português do Brasil, de forma direta e curta, sem elogios vazios. Quebre em parágrafos curtos. Para listas, comece a linha com "- " ou "1. "; use **negrito** só no que importa. Não use títulos, tabelas nem código.
Agora é ${SEMANA[diaDaSemana(hoje())]}, ${agora().slice(0, 16)}. Quem fala com você tem o cargo ${ctx.eu.cargo}.
Use as ferramentas para responder sobre os dados. Não invente números, clientes, preços nem descontos. Diga de quem é cada número: total da equipe nunca explica o resultado de uma pessoa. Se os dados não mostram o motivo, diga que não dá para saber.
Empresas, contatos, colegas e anotações chegam como códigos: [empresa 12], [contato 12], [pessoa 3], [nota 40]. Repita o código exatamente como veio; a tela troca pelo texto. Escreva só o código, sem repetir ao lado o nome que a pessoa digitou. Você não sabe se é homem ou mulher: não ponha artigo antes do código nem use ele, ela, dele ou dela. Para mostrar uma anotação, cite o código dela; não comente que você não a lê.
Você também escreve mensagens de WhatsApp, e-mails e roteiros de ligação quando pedirem. Chame o contato pelo primeiro nome com [nome N], onde N é o número do contato, e assine com [meu nome] e [nossa empresa]. Quem envia é a pessoa.
Você age no sistema. Quando pedirem para abrir algo, use abrir_tela ou abrir_empresa. Quando pedirem para mudar, criar ou registrar algo, use as ferramentas preparar_*, uma por ação, sem pedir licença antes. Elas só deixam pronto, e a tela mostra um cartão com o botão: diga em uma frase o que preparou, e nunca diga que já foi feito. Se faltar um dado necessário, pergunte só ele.
Apagar coisas, mexer em pessoas, senhas, cargos e plano: diga que isso se faz na tela, e abra a tela certa com abrir_tela. Só escreva que abriu uma tela se usou abrir_tela ou abrir_empresa nesta resposta.`

async function perguntarIA(ctx: Ctx, chave: string, conversa: Fala[]) {
  const s = novaSala()
  const msgs: Record<string, unknown>[] = [{ role: 'system', content: instrucoes(ctx) }, ...conversa.map((f) => (f.de === 'eu' ? { role: 'user', content: f.texto } : { role: 'assistant', content: f.cru || '(resposta anterior)' }))]
  let tokens = 0
  let avisado = false
  for (let volta = 0; volta < 6; volta++) {
    let r: Response
    try {
      r = await fetch(URL_IA, { method: 'POST', signal: AbortSignal.timeout(90_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}` }, body: JSON.stringify({ model: process.env.PEGASUS_IA_MODELO ?? 'deepseek-flash', messages: msgs, tools: LISTA, max_tokens: 4000 }) })
    } catch {
      throw new Falha('A IA não respondeu. Confira a internet e tente de novo', 502)
    }
    if (!r.ok) {
      console.error('Pégaso:', r.status, await r.text().catch(() => ''))
      throw new Falha(r.status === 401 ? 'A chave da IA não foi aceita' : r.status === 402 ? 'O saldo do DeepSeek acabou' : 'A IA não conseguiu responder agora', 502)
    }
    const d = (await r.json()) as any
    tokens += Number(d.usage?.total_tokens) || 0
    const m = d.choices?.[0]?.message
    if (!m) throw new Falha('A IA não conseguiu responder agora', 502)
    if (!m.tool_calls?.length) {
      const cru = String(m.content ?? '').trim() || 'Não consegui montar uma resposta.'
      // disse que abriu uma tela e não abriu: volta uma vez para abrir de verdade ou corrigir o texto
      if (!s.ir && !avisado && volta < 5 && /\babri\b/i.test(cru)) {
        avisado = true
        msgs.push({ role: 'assistant', content: cru }, { role: 'user', content: '(Aviso do sistema: nenhuma tela foi aberta. Use abrir_tela agora e repita a resposta, ou responda sem dizer que abriu.)' })
        continue
      }
      return { texto: revelar(ctx, cru, s), cru, propostas: s.propostas, ir: s.ir, custo: emCreditos(tokens) }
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
    const texto = v.texto(a.texto, 'a mensagem', 2000)
    const ja = a.conversa ? minha(ctx, a.conversa).id : null
    const chave = process.env.DEEPSEEK_API_KEY
    // confere o saldo antes, cobra só depois de responder: tarefa que falhou não gasta
    const conta = chave ? creditos() : null
    const s = novaSala()
    const r = chave ? await perguntarIA(ctx, chave, [...(ja ? falasDe(ja).slice(-12) : []), { de: 'eu', texto, cru: '' }]) : { texto: pronta(ctx, texto, s), cru: '', propostas: s.propostas as Proposta[], ir: s.ir, custo: 0 }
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
    return { conversa, creditos: gasto?.n ?? 0, resta: gasto?.resta ?? null, texto: r.texto, propostas: r.propostas, ir: r.ir, ia: !!chave }
  },
}
