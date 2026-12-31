/** O que o Pégaso sabe fazer no sistema. Nada muda aqui: cada função deixa a ação pronta, e as regras de sempre valem quando ela roda. */
import { ETAPAS_NEGOCIO, type EtapaNegocio, RESULTADOS, etapaNegocio, nomeCanal } from '../shared/comercial.ts'
import { MOTIVOS_VOLTA, motivoVolta } from '../shared/clientes.ts'
import { agora, diaFalado, hoje, quando, somar } from '../shared/datas.ts'
import { ARRANJOS, DESENHOS, MODELOS, RITMOS, TEMAS } from '../shared/formulario.ts'
import { lerFone, lerReais, plural, reais, semAcento } from '../shared/numeros.ts'
import { numero, todos } from './bd.ts'
import { consultas as clientes } from './clientes.ts'
import { formularios, mudaFormulario, recebendo } from './formulario.ts'
import { consultas as leads, visiveis } from './leads.ts'
import { type Lead, type Sala, propor, qual, revelar } from './peg-base.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'
import { consultas as vendas } from './vendas.ts'

type A = Record<string, unknown>
const dito = (ctx: Ctx, s: Sala, x: unknown, max = 1000) => v.livre(revelar(ctx, String(x ?? ''), s), max)
const ficha = (l: Lead) => `/leads?lead=${l.id}`
const aberto = (l: Lead) => l.negocios.find((n) => n.situacao === 'aberto')
const dinheiro = (x: unknown) => (typeof x === 'number' ? Math.round(x * 100) : lerReais(String(x ?? '')))
/** Acha a empresa e segue, ou devolve a dúvida para ser perguntada. */
const com = (ctx: Ctx, s: Sala, a: A, f: (l: Lead) => unknown) => {
  const q = qual(ctx, s, a.empresa)
  return 'lead' in q ? f(q.lead) : q
}
const comNegocio = (ctx: Ctx, s: Sala, a: A, f: (l: Lead, n: NonNullable<ReturnType<typeof aberto>>) => unknown) => com(ctx, s, a, (l) => { const n = aberto(l); return n ? f(l, n) : { erro: 'essa empresa não tem negócio aberto' } })

// ---------- ir até uma tela ----------
export const TELAS: Record<string, { nome: string; rota: string; palavras: RegExp }> = {
  buscar_empresas: { nome: 'Buscar empresas', rota: '/prospeccao?aba=empresas', palavras: /^(buscar|busca de|procurar) empresas/ },
  dashboard: { nome: 'Dashboard', rota: '/', palavras: /^(dashboard|inicio|painel|home)/ },
  avisos: { nome: 'Avisos', rota: '/avisos', palavras: /^(avisos|lembretes)/ },
  leads: { nome: 'Banco de leads', rota: '/leads', palavras: /^(banco|leads|lista de leads)/ },
  prospeccao: { nome: 'Prospecção', rota: '/prospeccao', palavras: /^(prospeccao|fila)/ },
  vendas: { nome: 'Campo de vendas', rota: '/vendas', palavras: /^(vendas|negocios|funil|campo de vendas|meus negocios)/ },
  reunioes: { nome: 'Reuniões', rota: '/agenda', palavras: /^(reunioes|agenda|minhas reunioes)/ },
  formularios: { nome: 'Formulários', rota: '/formularios', palavras: /^formularios$/ },
  clientes: { nome: 'Clientes', rota: '/clientes', palavras: /^clientes/ },
  equipe: { nome: 'Equipe', rota: '/equipe', palavras: /^(equipe|time|pessoas)/ },
  ranking: { nome: 'Ranking', rota: '/ranking', palavras: /^(ranking|missoes)/ },
  hierarquia: { nome: 'Hierarquia', rota: '/hierarquia', palavras: /^(hierarquia|cargos)/ },
  empresa: { nome: 'Conta e empresa', rota: '/empresa', palavras: /^(conta|empresa$|plano|marca|configurac)/ },
}
export function abrirTela(_: Ctx, s: Sala, a: A) {
  const t = Object.hasOwn(TELAS, String(a.tela)) ? TELAS[String(a.tela)] : null
  if (!t) return { erro: 'essa tela não existe' }
  s.ir = { rota: t.rota, nome: t.nome }
  return { aberta: t.nome }
}
export const abrirEmpresa = (ctx: Ctx, s: Sala, a: A) => com(ctx, s, a, (l) => {
  s.ir = { rota: ficha(l), nome: l.empresa }
  return { aberta: true }
})

// ---------- leads e negócios ----------
export function lembrete(ctx: Ctx, s: Sala, a: A) {
  const em = v.momento(a.quando)
  if (em <= agora()) return { erro: 'esse horário já passou' }
  const titulo = v.texto(dito(ctx, s, a.titulo, 100), 'o título', 100)
  return propor(s, { nome: 'aviso.agendar', leve: true, abre: '/avisos', dados: { titulo, texto: '', publico: 'eu', repete: 'nunca', primeira_em: em }, resumo: `Lembrete para você, ${quando(em)}: ${titulo}` })
}
export function avisoGeral(ctx: Ctx, s: Sala, a: A) {
  if (!ctx.eu.publica_avisos) return { erro: 'o cargo desta pessoa só agenda avisos para ela mesma' }
  const em = a.quando ? v.momento(a.quando) : agora()
  if (a.quando && em <= agora()) return { erro: 'esse horário já passou' }
  const titulo = v.texto(dito(ctx, s, a.titulo, 100), 'o título', 100)
  return propor(s, { nome: 'aviso.agendar', leve: false, abre: '/avisos', dados: { titulo, texto: dito(ctx, s, a.texto), publico: 'todos', repete: 'nunca', primeira_em: em }, resumo: `Aviso para todos, ${a.quando ? quando(em) : 'agora'}: ${titulo}` })
}
export const anotar = (ctx: Ctx, s: Sala, a: A) => com(ctx, s, a, (l) => {
  const texto = v.texto(dito(ctx, s, a.texto), 'a anotação', 1000)
  const resumo = `Anotar em ${l.empresa}: ${texto}`
  const negocio = aberto(l)
  if (negocio) return propor(s, { nome: 'negocio.registrar', leve: true, abre: ficha(l), dados: { id: negocio.id, tipo: 'nota', texto }, resumo })
  const nota = [l.nota, texto].filter(Boolean).join('\n')
  if (nota.length > 2000) return { erro: 'a anotação dessa empresa já está cheia' }
  return propor(s, { nome: 'lead.editar', leve: true, abre: ficha(l), dados: { id: l.id, lead: { nota } }, resumo })
})
export const reuniao = (ctx: Ctx, s: Sala, a: A) => com(ctx, s, a, (l) => {
  const em = v.momento(a.quando)
  if (em <= agora()) return { erro: 'esse horário já passou' }
  const pauta = dito(ctx, s, a.assunto, 500)
  return propor(s, { nome: 'reuniao.marcar', leve: true, abre: '/agenda', dados: { lead: l.id, em, duracao: 30, pauta }, resumo: `Reunião com ${l.empresa}, ${quando(em)}${pauta ? `: ${pauta}` : ''}` })
})
const DADOS = { contato: 'Contato', telefone: 'Telefone', email: 'E-mail', cidade: 'Cidade', uf: 'Estado', segmento: 'Ramo', site: 'Site' } as const
const dadosDoLead = (ctx: Ctx, s: Sala, a: A) => {
  const x = Object.fromEntries((Object.keys(DADOS) as (keyof typeof DADOS)[]).map((k) => [k, dito(ctx, s, a[k], 120)]).filter(([, t]) => t)) as Partial<Record<keyof typeof DADOS, string>>
  if (x.telefone && ![10, 11].includes(lerFone(x.telefone).length)) throw new Falha('Confira o telefone, com o DDD')
  if (x.email) v.email(x.email)
  return x
}
const lista = (x: Partial<Record<keyof typeof DADOS, string>>) => Object.values(x).join(', ')
export function criarLead(ctx: Ctx, s: Sala, a: A) {
  const empresa = v.texto(dito(ctx, s, a.empresa, 120), 'o nome da empresa', 120)
  const x = dadosDoLead(ctx, s, a)
  return propor(s, { nome: 'lead.criar', leve: true, abre: '/leads?lead=', dados: { lead: { empresa, ...x } }, resumo: `Cadastrar ${[empresa, lista(x)].filter(Boolean).join(', ')}` })
}
export const editarLead = (ctx: Ctx, s: Sala, a: A) => com(ctx, s, a, (l) => {
  const x = dadosDoLead(ctx, s, a)
  if (!Object.keys(x).length) return { erro: 'diga o que mudar' }
  return propor(s, { nome: 'lead.editar', leve: true, abre: ficha(l), dados: { id: l.id, lead: x }, resumo: `Mudar em ${l.empresa}: ${Object.entries(x).map(([k, t]) => `${DADOS[k as keyof typeof DADOS]} ${t}`).join(', ')}` })
})
export const contato = (ctx: Ctx, s: Sala, a: A) => com(ctx, s, a, (l) => {
  const canal = v.opcao(a.canal ?? 'ligacao', ['ligacao', 'whatsapp', 'email'], 'o canal') as 'ligacao'
  const resultado = v.opcao(a.resultado, RESULTADOS.map((r) => r.id), 'o que aconteceu')
  const texto = dito(ctx, s, a.texto)
  const volta = a.voltar_em ? v.dia(a.voltar_em) : undefined
  const n = aberto(l)
  const nome = RESULTADOS.find((r) => r.id === resultado)!.nome
  const resumo = `${nomeCanal[canal]} com ${l.empresa}: ${nome}${texto ? `. ${texto}` : ''}${volta ? `. Voltar ${diaFalado(volta)}` : ''}`
  if (n) {
    if (['sem_interesse', 'errado'].includes(resultado)) return { erro: 'essa empresa tem negócio aberto; para encerrar, marque como perdido' }
    return propor(s, { nome: 'negocio.registrar', leve: true, abre: `/vendas?negocio=${n.id}`, dados: { id: n.id, tipo: canal, resultado, texto, voltar_em: volta }, resumo })
  }
  return propor(s, { nome: 'lead.contato', leve: !['sem_interesse', 'errado'].includes(resultado), abre: ficha(l), dados: { id: l.id, canal, resultado, texto, voltar_em: volta }, resumo })
})
export const criarNegocio = (ctx: Ctx, s: Sala, a: A) => com(ctx, s, a, (l) => {
  if (aberto(l)) return { erro: 'essa empresa já tem um negócio aberto' }
  const valor = dinheiro(a.valor)
  if (!valor) return { erro: 'pergunte de quanto é o negócio' }
  const previsao = a.previsao ? v.dia(a.previsao) : somar(hoje(), 30)
  if (previsao < hoje()) return { erro: 'a previsão já passou' }
  return propor(s, { nome: 'negocio.criar', leve: true, abre: '/vendas?negocio=', dados: { lead: l.id, valor, previsao }, resumo: `Abrir negócio com ${l.empresa}, ${reais(valor)}, para fechar ${diaFalado(previsao)}` })
})
export const editarNegocio = (ctx: Ctx, s: Sala, a: A) => comNegocio(ctx, s, a, (l, n) => {
  const m: A = {}
  const diz: string[] = []
  if (a.valor !== undefined && a.valor !== '') { const x = dinheiro(a.valor); if (!x) return { erro: 'confira o valor' }; m.valor = x; diz.push(`valor ${reais(x)}`) }
  if (a.previsao) { const d = v.dia(a.previsao); m.previsao = d; diz.push(`previsão ${diaFalado(d)}`) }
  if (a.proximo) { m.proximo = dito(ctx, s, a.proximo, 200); diz.push(`próximo passo: ${m.proximo}`) }
  if (!diz.length) return { erro: 'diga o que mudar' }
  return propor(s, { nome: 'negocio.editar', leve: true, abre: `/vendas?negocio=${n.id}`, dados: { id: n.id, ...m }, resumo: `Negócio de ${l.empresa}: ${diz.join(', ')}` })
})
export const mover = (ctx: Ctx, s: Sala, a: A) => comNegocio(ctx, s, a, (l, n) => {
  const etapa = v.opcao(a.etapa, ETAPAS_NEGOCIO.map((e) => e.id), 'a etapa') as EtapaNegocio
  if (n.etapa === etapa) return { erro: 'o negócio já está nessa etapa' }
  return propor(s, { nome: 'negocio.mover', leve: true, abre: `/vendas?negocio=${n.id}`, dados: { id: n.id, etapa }, resumo: `Passar ${l.empresa} de ${etapaNegocio(n.etapa as EtapaNegocio).nome} para ${etapaNegocio(etapa).nome}` })
})
export const ganhar = (ctx: Ctx, s: Sala, a: A) => comNegocio(ctx, s, a, (l, n) => {
  const valor = a.valor ? dinheiro(a.valor) : n.valor
  if (!valor) return { erro: 'pergunte por quanto fechou' }
  return propor(s, { nome: 'negocio.ganhar', leve: false, abre: `/vendas?negocio=${n.id}`, dados: { id: n.id, valor }, resumo: `Fechar a venda de ${l.empresa} por ${reais(valor)}` })
})
export const perder = (ctx: Ctx, s: Sala, a: A) => comNegocio(ctx, s, a, (l, n) => {
  const motivo = dito(ctx, s, a.motivo, 120)
  if (!motivo) return { erro: 'pergunte por que perdeu' }
  return propor(s, { nome: 'negocio.perder', leve: false, abre: `/vendas?negocio=${n.id}`, dados: { id: n.id, motivo }, resumo: `Marcar ${l.empresa} como perdido. Motivo: ${motivo}` })
})
export function distribuir(ctx: Ctx, s: Sala) {
  if (!ctx.eu.distribui_leads) return { erro: 'o cargo desta pessoa não distribui leads' }
  const n = numero('select count(*) from leads where dono_id is null')
  if (!n) return { erro: 'não há lead sem dono' }
  return propor(s, { nome: 'leads.distribuir', leve: false, abre: '/leads', dados: { semDono: true, para: 'roda' }, resumo: `Distribuir ${plural(n, 'lead sem dono', 'leads sem dono')} entre a equipe` })
}
export const voltarNoCliente = (ctx: Ctx, s: Sala, a: A) => com(ctx, s, a, (l) => {
  const motivo = v.opcao(a.motivo, MOTIVOS_VOLTA.map((m) => m.id), 'o motivo') as (typeof MOTIVOS_VOLTA)[number]['id']
  const em = v.dia(a.quando)
  return propor(s, { nome: 'cliente.lembrar', leve: true, abre: '/clientes', dados: { lead: l.id, motivo, em, nota: dito(ctx, s, a.nota, 300) }, resumo: `Procurar ${l.empresa} ${diaFalado(em)}: ${motivoVolta(motivo).nome}` })
})

// ---------- formulários ----------
const doPessoal = (ctx: Ctx) => { if (!mudaFormulario(ctx)) throw new Falha('Seu cargo não muda os formulários', 403) }
export const verFormularios = (ctx: Ctx) => { doPessoal(ctx); return formularios().map((f) => ({ nome: f.nome, titulo: f.titulo, aberto: recebendo(f), perguntas: f.campos.map((c) => c.nome), respostas: numero('select count(*) from chegadas where formulario_id = ?', f.id) })) }
function qualFormulario(nome: unknown) {
  const l = formularios()
  if (!l.length) return { erro: 'ainda não há formulário' }
  const t = semAcento(String(nome ?? '').trim())
  const achados = l.length === 1 && !t ? l : l.filter((f) => t && (semAcento(f.nome).includes(t) || semAcento(f.titulo).includes(t)))
  return achados.length === 1 ? { f: achados[0] } : { erro: `diga qual formulário: ${l.map((f) => f.nome).join(', ')}` }
}
export function criarFormulario(ctx: Ctx, s: Sala, a: A) {
  doPessoal(ctx)
  const m = MODELOS.find((x) => x.id === a.modelo) ?? MODELOS[0]
  const titulo = dito(ctx, s, a.titulo, 80)
  return propor(s, { nome: 'formulario.salvar', leve: true, abre: '/formularios/', dados: { form: { ...m.form, ...(titulo && { titulo, nome: titulo.slice(0, 60) }) } }, resumo: `Criar o formulário ${titulo || m.nome}. Ele nasce fechado, para você conferir antes` })
}
const CORES: Record<string, string> = { azul: '#2f6fd0', verde: '#1f7a4d', vermelho: '#c92a2a', roxo: '#6b3fd4', rosa: '#e0559a', laranja: '#ff6a2b', amarelo: '#f2c230', preto: '#131519', branco: '#ffffff', dourado: '#d9c07a', cinza: '#8a9099', vinho: '#6d1230', marrom: '#6b4226', ciano: '#19b5c9' }
const lerCor = (x: unknown) => {
  const t = semAcento(String(x ?? '').trim())
  const c = /^#[0-9a-f]{6}$/.test(t) ? t : CORES[t.replace(/a$/, 'o')] ?? CORES[t]
  if (!c) throw new Falha('Diga uma cor, como azul, verde ou #ff6a2b')
  return c
}
export function mudarFormulario(ctx: Ctx, s: Sala, a: A) {
  doPessoal(ctx)
  const q = qualFormulario(a.formulario)
  if (!q.f) return q
  const muda: A = {}
  const estilo: A = {}
  const diz: string[] = []
  for (const [k, nome, max] of [['titulo', 'título', 80], ['texto', 'texto', 400], ['botao', 'botão', 40]] as const) { const t = dito(ctx, s, a[k], max); if (t) muda[k] = t, diz.push(`${nome} "${t}"`) }
  if (a.tema) { const t = TEMAS.find((x) => semAcento(x.nome) === semAcento(String(a.tema))); if (!t) return { erro: `os temas são ${TEMAS.map((x) => x.nome).join(', ')}` }; Object.assign(estilo, t.estilo); diz.push(`tema ${t.nome}`) }
  if (a.cor) { const c = lerCor(a.cor); Object.assign(estilo, { capa: c, botao: c }); diz.push(`cor ${a.cor}`) }
  if (a.fundo) { estilo.fundo = lerCor(a.fundo); diz.push(`fundo ${a.fundo}`) }
  for (const [k, l] of [['desenho', DESENHOS], ['ritmo', RITMOS], ['arranjo', ARRANJOS]] as const) if (a[k]) { estilo[k] = v.opcao(a[k], l.map((o) => o.id), k); diz.push(l.find((o) => o.id === a[k])!.nome.toLowerCase()) }
  const pergunta = dito(ctx, s, a.nova_pergunta, 120)
  if (pergunta) diz.push(`pergunta nova "${pergunta}"`)
  if (typeof a.aberto === 'boolean') muda.ativo = a.aberto, diz.unshift(a.aberto ? 'abrir para o público' : 'fechar')
  if (!diz.length) return { erro: 'diga o que mudar no formulário' }
  // abrir ao público ou mexer no que já está no ar aparece para quem é de fora: sempre pede confirmação
  return propor(s, { nome: 'formulario.ajustar', leve: !q.f.ativo && !muda.ativo, abre: `/formularios/${q.f.id}`, dados: { id: q.f.id, muda, estilo, pergunta }, resumo: `Formulário ${q.f.nome}: ${diz.join(', ')}` })
}

// ---------- ideias ----------
/** Saem dos números da própria empresa, então cada uma vem com o motivo. */
export function ideias(ctx: Ctx): { ideia: string; motivo: string }[] {
  const l: { ideia: string; motivo: string }[] = []
  const d = vendas.vendas(ctx, {})
  const m = d.motivos[0]
  const perdas = d.motivos.reduce((t, x) => t + x.n, 0)
  if (m && m.n >= 2) l.push({ ideia: `Prepare uma resposta pronta para "${m.motivo}" e use antes de mandar a proposta`, motivo: `foi o motivo de ${m.n} das ${perdas} perdas mais comuns em 90 dias` })
  const parados = d.negocios.filter((n) => n.frio).sort((a, b) => b.valor - a.valor)
  if (parados.length) l.push({ ideia: `Escolha 3 negócios parados e mande hoje uma pergunta de sim ou não para cada um`, motivo: `${plural(parados.length, 'está parado', 'estão parados')}, somando ${reais(parados.reduce((t, n) => t + n.valor, 0))}` })
  const ramos = todos<{ segmento: string; total: number; ganhos: number }>(`select l.segmento, count(*) as total, sum(n.situacao = 'ganho') as ganhos from negocios n join leads l on l.id = n.lead_id where n.situacao <> 'aberto' and l.segmento <> '' and ${visiveis(ctx)} group by 1 having total >= 3 and ganhos > 0 order by 1.0 * ganhos / total desc, ganhos desc limit 1`)[0]
  if (ramos) l.push({ ideia: `Busque mais empresas de ${ramos.segmento} em Prospecção`, motivo: `você fecha ${ramos.ganhos} de cada ${ramos.total} negócios desse ramo, a sua melhor taxa` })
  const f = leads.fila(ctx, {})
  const h = f.horas.filter((x) => x.n >= 5).sort((a, b) => b.respostas / b.n - a.respostas / a.n)[0]
  if (h?.respostas) l.push({ ideia: `Reserve das ${h.hora}h às ${h.hora + 1}h só para ligações`, motivo: `nesse horário ${Math.round((100 * h.respostas) / h.n)}% atendem, o melhor do seu dia` })
  const c = clientes.clientes(ctx, {})
  if (c.paraFazer) l.push({ ideia: 'Peça uma indicação para quem já comprou', motivo: `${plural(c.paraFazer, 'cliente está', 'clientes estão')} na hora de ser procurado` })
  if (mudaFormulario(ctx)) {
    const forms = formularios()
    if (!forms.some(recebendo)) l.push({ ideia: 'Abra um formulário de orçamento e ponha na bio do Instagram', motivo: 'nenhum formulário está recebendo pedidos agora' })
    else if (!forms.some((x) => x.campos.some((y) => y.tipo === 'nota'))) l.push({ ideia: 'Mande um formulário de opinião depois de cada entrega', motivo: 'elogio de cliente vira prova para o próximo orçamento' })
  }
  if (ctx.eu.distribui_leads) {
    const n = numero('select count(*) from leads where dono_id is null')
    if (n) l.push({ ideia: 'Distribua os leads que estão sem dono', motivo: `${plural(n, 'empresa não é procurada', 'empresas não são procuradas')} por ninguém` })
  }
  if (!l.length) l.push({ ideia: 'Comece com 20 empresas de um ramo só', motivo: 'com um ramo só, a mesma conversa serve para todas, e fica fácil ver o que funciona' })
  return l.slice(0, 6)
}
