/** Pedidos diretos, entendidos sem IA: "me lembre amanhã às 9h de…", "abrir negócio com…", "mudar a cor do formulário para verde". */
import { type Data, SEMANA, agora, diaDaSemana, hoje, listaDias, paraMomento, somar, MESES_LONGOS } from '../shared/datas.ts'
import { MODELOS } from '../shared/formulario.ts'
import { semAcento } from '../shared/numeros.ts'
import * as fazer from './peg-acoes.ts'
import { type Sala, revelar } from './peg-base.ts'
import type { Ctx } from './sessao.ts'

/** O texto como foi escrito e a versão sem acento, sempre do mesmo tamanho: acha em um, recorta no outro. */
type Texto = { t: string; n: string }
const texto = (t: string): Texto => { const c = t.normalize('NFC'); const n = semAcento(c); return { t: n.length === c.length ? c : n, n } }
const semParte = (x: Texto, i: number, tam: number): Texto => ({ t: x.t.slice(0, i) + x.t.slice(i + tam), n: x.n.slice(0, i) + x.n.slice(i + tam) })
const DIA = /(?:^|\s)(depois de amanha|amanha|hoje|(?:n[ao] |nest[ae] |(?:na |no )?proxim[ao] )?(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-feira| feira)?|(?:no )?dia \d{1,2}(?: de [a-z]+|\/\d{1,2})?|(?:em )?\d{1,2}\/\d{1,2})(?=[\s,.:]|$)/
const HORA = /(?:^|\s)(?:(?:as |pelas |a )?(\d{1,2})(?::(\d{2})|\s?h(?:oras?)?(\d{2})?)|as (\d{1,2})|(?:ao |a )?(meio[- ]dia))(?=[\s,.]|$)/
/** Tira do texto o dia e a hora. Sem hora vale 9h; sem dia, a próxima vez que essa hora chegar. */
export function lerQuando(x: Texto): { em: string | null; dia: Data | null; resto: Texto } {
  let resto = x
  let dia: Data | null = null
  const d = DIA.exec(x.n)
  if (d) {
    resto = semParte(resto, d.index, d[0].length)
    const p = d[1]
    const semana = SEMANA.findIndex((s) => p.includes(semAcento(s)))
    const n = /(\d{1,2})(?: de ([a-z]+)|\/(\d{1,2}))?/.exec(p)
    if (p === 'hoje') dia = hoje()
    else if (p === 'amanha') dia = somar(hoje(), 1)
    else if (p === 'depois de amanha') dia = somar(hoje(), 2)
    else if (semana >= 0) dia = listaDias(somar(hoje(), 1), somar(hoje(), 7)).find((y) => diaDaSemana(y) === semana)!
    else if (n) {
      const mes = n[3] ? Number(n[3]) : n[2] ? MESES_LONGOS.findIndex((m) => semAcento(m) === n[2]) + 1 : null
      dia = listaDias(hoje(), somar(hoje(), 366)).find((y) => Number(y.slice(8)) === Number(n[1]) && (!mes || Number(y.slice(5, 7)) === mes)) ?? null
    }
  }
  const h = HORA.exec(resto.n)
  let hora: string | null = null
  if (h) {
    const [hh, mm] = h[5] ? [12, 0] : [Number(h[1] ?? h[4]), Number(h[2] ?? h[3] ?? 0)]
    if (hh < 24 && mm < 60) hora = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, (resto = semParte(resto, h.index, h[0].length))
  }
  if (!dia && !hora) return { em: null, dia: null, resto: x }
  if (!dia) dia = `${hoje()}T${hora}:00` > agora() ? hoje() : somar(hoje(), 1)
  if (!hora) hora = `${dia}T09:00:00` > agora() ? '09:00' : paraMomento(new Date(Date.now() + 3_600_000)).slice(11, 16)
  return { em: `${dia}T${hora}`, dia, resto }
}
const limpar = (t: string | undefined) => (t ?? '').replace(/\s+/g, ' ').replace(/^[\s,:;-]+|[\s,:;-]+$/g, '')
const semLigacao = (t: string) => limpar(limpar(t).replace(/^(?:de|que|para|pra|sobre)\s+/i, ''))
const nomeEmpresa = (t: string | undefined) => limpar(limpar(t).replace(/^(?:(?:com|para|pra|em|na|no|da|do|a|o|as|os|empresa|lead|cliente|negócio|negocio)\s+)+/i, ''))
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const VALOR = '(?:r\\$ ?)?[\\d.,]+(?: ?mil| ?reais)?'

type Regra = [RegExp, (g: Record<string, string>, c: { ctx: Ctx; s: Sala; em: string | null; dia: Data | null }) => unknown]
const FALTA = (oque: string) => ({ erro: oque })
const REGRAS: Regra[] = [
  [/^(?:me )?(?:lembr\w*|cri\w* (?:um )?lembrete)(?:[- ]me)?\b(?<x>.*)$/, (g, { ctx, s, em }) => (!em ? FALTA('Quando? Diga o dia e a hora, como "amanhã às 9h"') : !semLigacao(g.x) ? FALTA('Lembrar de quê?') : fazer.lembrete(ctx, s, { titulo: maiuscula(semLigacao(g.x)), quando: em }))],
  [/^(?:marc\w*|agend\w*)(?: uma?)? (?:reuniao|conversa|visita|call) (?<e>.+?)(?: sobre (?<x>.+))?$/, (g, { ctx, s, em }) => (em ? fazer.reuniao(ctx, s, { empresa: nomeEmpresa(g.e), quando: em, assunto: limpar(g.x) }) : FALTA('Quando? Diga o dia e a hora, como "quinta às 14h"'))],
  [/^avis\w*(?: para)?(?: a| o)? (?:equipe|todos|todo mundo|time)(?: que)?[:,]? (?<x>.+)$/, (g, { ctx, s, em }) => fazer.avisoGeral(ctx, s, { titulo: maiuscula(limpar(g.x)), quando: em })],
  [/^(?:cri\w*|cadastr\w*|adicion\w*|guard\w*|nov[oa])(?: um| uma| o| a)?(?: nov[oa])? (?:lead|empresa|cliente)[: ]+(?<x>.+)$/, (g, { ctx, s }) => {
    let x = g.x
    const tira = (r: RegExp) => { const m = r.exec(x); if (m) x = x.replace(m[0], ','); return limpar(m?.[1] ?? m?.[0]) }
    const email = tira(/[^\s,]+@[^\s,]+\.[^\s,]+/)
    const telefone = tira(/(?:,? ?(?:telefone|fone|whatsapp|zap)[: ]*)?(\(?\d{2}\)?[ -]?\d{4,5}[- ]?\d{4})/i)
    const contato = tira(/,? ?(?:contato|falar com|respons[áa]vel)[: ]+([^,]+)/i)
    const cidade = tira(/,? em ([^,]+)/i)
    return fazer.criarLead(ctx, s, { empresa: limpar(x.split(',').map(limpar).find(Boolean)), email, telefone, contato, cidade })
  }],
  [/^anot\w*(?: uma)?(?: nota| observacao)? (?:em|na|no|para|sobre) (?<e>[^:,]+?)(?:[:,] ?| que )(?<x>.+)$/, (g, { ctx, s }) => fazer.anotar(ctx, s, { empresa: nomeEmpresa(g.e), texto: maiuscula(limpar(g.x)) })],
  // formulários vêm antes dos negócios: "abrir" e "mudar" servem para os dois
  [/^(?<k>public\w*|ativ\w*|fech\w*|desativ\w*) (?:o )?formulario(?: de| do| da)?(?<f>.*)$/, (g, { ctx, s }) => fazer.mudarFormulario(ctx, s, { formulario: limpar(g.f), aberto: /^(public|ativ)/i.test(g.k) })],
  [/^(?:mud\w*|troc\w*|deix\w*|coloc\w*|pint\w*)(?: a| o)? (?<k>cor|fundo|tema|titulo|texto|botao)(?: de fundo)? do formulario(?: de| do| da)?(?<f>.*?) (?:para|pra|em):? (?<x>.+)$/, (g, { ctx, s }) => fazer.mudarFormulario(ctx, s, { formulario: limpar(g.f), [semAcento(g.k)]: limpar(g.x) })],
  [/^(?:coloc\w*|adicion\w*|pergunt\w*|cri\w*)(?: a| uma)?(?: pergunta)? (?:no|em) formulario(?: de| do| da)?(?<f>[^:]*): (?<x>.+)$/, (g, { ctx, s }) => fazer.mudarFormulario(ctx, s, { formulario: limpar(g.f), nova_pergunta: limpar(g.x) })],
  [/^(?:cri\w*|faz\w*|faca|mont\w*|nov[oa])(?: um)?(?: novo)? formulario(?: de| do| da| para| pra)?(?<x>.*)$/, (g, { ctx, s }) => {
    const x = semAcento(limpar(g.x))
    const m = MODELOS.find((y) => x && (semAcento(y.nome).includes(x) || x.includes(semAcento(y.nome).split(' ')[0]))) 
    return fazer.criarFormulario(ctx, s, { modelo: m?.id, titulo: m ? '' : maiuscula(limpar(g.x)) })
  }],
  [new RegExp(`^(?:abr\\w*|cri\\w*|nov\\w*)(?: um)?(?: novo)? negocio (?<e>.+?)(?: (?:de|por|no valor de) (?<v>${VALOR}))?$`), (g, { ctx, s, dia }) => (g.v ? fazer.criarNegocio(ctx, s, { empresa: nomeEmpresa(g.e), valor: g.v.replace(/ ?reais/i, ''), previsao: dia }) : FALTA('De quanto? Diga assim: "abrir negócio com a Padaria Sol de R$ 2.000"'))],
  [/^(?:mov\w*|pass\w*|mud\w*|coloc\w*|lev\w*) (?<e>.+?) (?:para|pra|em|no|na)(?: a| o)?(?: etapa(?: de)?)? (?<k>diagnostico|proposta|negociacao|fechamento)$/, (g, { ctx, s }) => fazer.mover(ctx, s, { empresa: nomeEmpresa(g.e), etapa: semAcento(g.k) })],
  [new RegExp(`^(?:vendi|fechei|ganhei|vendemos|fechamos|ganhamos) (?<e>.+?)(?: (?:por|de) (?<v>${VALOR}))?$`), (g, { ctx, s }) => fazer.ganhar(ctx, s, { empresa: nomeEmpresa(g.e), valor: g.v?.replace(/ ?reais/i, '') })],
  [/^(?:perdi|perdemos) (?<e>.+?)(?:(?::| por causa d[eoa]| por| pelo| pela) ?(?<x>.+))?$/, (g, { ctx, s }) => (g.x ? fazer.perder(ctx, s, { empresa: nomeEmpresa(g.e), motivo: maiuscula(limpar(g.x)) }) : FALTA('Por quê? Diga assim: "perdi a Padaria Sol por preço"'))],
  [/^(?:liguei (?:para|pra)? ?)?(?<e>.+?),?(?: e| mas)?(?: ninguem| ele| ela)? (?:nao (?:atendeu|respondeu|atenderam|responderam)|atendeu ninguem)$/, (g, { ctx, s }) => fazer.contato(ctx, s, { empresa: nomeEmpresa(g.e), resultado: 'sem_resposta' })],
  [/^(?:falei|conversei|liguei)(?<z> no whatsapp| pelo whatsapp)? (?<e>(?:com|para|pra) [^:,]+)(?:[:,] ?(?<x>.+))?$/, (g, { ctx, s, dia }) => fazer.contato(ctx, s, { empresa: nomeEmpresa(g.e), canal: g.z ? 'whatsapp' : 'ligacao', resultado: 'conversou', texto: maiuscula(limpar(g.x)), voltar_em: dia })],
  [/^distribu\w*/, (_, { ctx, s }) => fazer.distribuir(ctx, s)],
  [/^(?:abr\w*|ir|va|vai|vamos|mostr\w*|ver|entr\w*|me lev\w*)(?: para| pra| ate| em| no| na)?(?: [oa]s?)? (?<x>.+)$/, (g, { ctx, s }) => {
    const x = semAcento(limpar(g.x)).replace(/^(?:tela|aba|pagina) (?:de |do |da |dos |das )?/, '')
    const tela = Object.entries(fazer.TELAS).find(([, t]) => t.palavras.test(x))?.[0]
    return tela ? fazer.abrirTela(ctx, s, { tela }) : fazer.abrirEmpresa(ctx, s, { empresa: nomeEmpresa(g.x) })
  }],
]
// nestes, o dia e a hora fazem parte do texto e não do pedido
const GUARDA_DATA = /^(?:anot|mud|troc|coloc|perd|cri\w* (?:um )?(?:novo )?formul)/

/** Devolve a resposta, ou nada quando não é um pedido. */
export function comando(ctx: Ctx, s: Sala, pedido: string): string | null {
  const x = texto(pedido.trim().replace(/\s+/g, ' ').replace(/^(?:oi,? )?p[eé]g(?:aso)?[,:]? /i, '').replace(/^(?:por favor,? |pode |poderia |consegue |quero que (?:você |vc )?|eu quero |quero )+/i, '').replace(/[.!?]+$/, ''))
  if (/\bideias?\b|sugest|o que (?:eu )?(?:posso|devo) (?:fazer|melhorar)/.test(x.n)) return `Pelos seus números:\n${fazer.ideias(ctx).map((i) => `• ${i.ideia}: ${i.motivo}.`).join('\n')}`
  const q = GUARDA_DATA.test(x.n) ? { em: null, dia: null, resto: x } : lerQuando(x)
  const r = { t: q.resto.t.trim(), n: '' }
  r.n = semAcento(r.t)
  for (const [padrao, f] of REGRAS) {
    const m = new RegExp(padrao.source, 'd').exec(r.n)
    if (!m) continue
    const g = Object.fromEntries(Object.entries(m.indices?.groups ?? {}).map(([k, i]) => [k, i ? r.t.slice(i[0], i[1]) : ''])) as Record<string, string>
    const z = f(g, { ctx, s, em: q.em, dia: q.dia }) as { erro?: string; parecidas?: { empresa: string; cidade: string }[]; aberta?: unknown }
    if (z.parecidas) return revelar(ctx, `Achei mais de uma. Qual delas?\n${z.parecidas.map((p) => `• ${p.empresa}${p.cidade ? `, ${p.cidade}` : ''}`).join('\n')}`, s)
    if (z.erro) return `${maiuscula(z.erro)}${/[.?!"]$/.test(z.erro) ? '' : '.'}`
    if (z.aberta) return `Abri ${s.ir!.nome} para você.`
    return 'Deixei pronto:'
  }
  return null
}
