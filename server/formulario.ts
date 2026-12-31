/** Formulários públicos: quem preenche entra no banco de leads e o responsável é avisado na hora. */
import { randomBytes } from 'node:crypto'
import { ARRANJOS, CAMPOS_ESTILO, CANTOS, type CampoForm, DESENHOS, ENTRADAS, type Estilo, type Formulario, type FormularioPublico, LADOS, LETRAS, RESPOSTA, RITMOS, TIPOS_CAMPO, apelido, campo, completar, deAntes, lerCidade, novoId, temOpcoes, tipoCampo } from '../shared/formulario.ts'
import { agora, comAno, hoje, somar } from '../shared/datas.ts'
import { lerFone } from '../shared/numeros.ts'
import { ajuste } from './ajustes.ts'
import { WEB, atualizar, inserir, numero, rodar, todos, um } from './bd.ts'
import { procurar } from './empresas.ts'
import { type Lead, campos } from './leads.ts'
import { temMarca } from './planos.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha, achar } from './validar.ts'

export type Guardado = Formulario & { id: number }
type Linha = { id: number; codigo: string; dados: string }
const abrirLinha = (l: Linha): Guardado => ({ ...completar(JSON.parse(l.dados)), codigo: l.codigo, id: l.id })
/** A primeira versão guardava um formulário só, junto com os ajustes. Ele vira o primeiro da lista. */
function trazerAntigo() {
  const x = um<{ valor: string }>("select valor from ajustes where chave = 'formulario'")
  if (!x) return
  const f = deAntes(JSON.parse(x.valor), temMarca() ? ajuste('marca').cor : undefined)
  if (f.codigo) {
    const id = inserir('formularios', { codigo: f.codigo, dados: JSON.stringify(f), criado_em: agora() })
    rodar('update chegadas set formulario_id = ? where formulario_id is null', id)
  }
  rodar("delete from ajustes where chave = 'formulario'")
}
export const formularios = () => (trazerAntigo(), todos<Linha>('select id, codigo, dados from formularios order by id').map(abrirLinha))
const comCodigo = (codigo: string) => {
  trazerAntigo()
  const l = codigo ? um<Linha>('select id, codigo, dados from formularios where codigo = ?', codigo) : undefined
  return l && abrirLinha(l)
}
export const recebendo = (f: Pick<Formulario, 'ativo' | 'ate'>) => f.ativo && (!f.ate || f.ate >= hoje())
export const abertoCom = (codigo: string) => {
  const f = comCodigo(codigo)
  return !!f && recebendo(f)
}
export const mudaFormulario = (ctx: Ctx) => !!ctx.eu.distribui_leads && ctx.eu.alcance === 'empresa'
const nomeEmpresa = () => um<{ nome: string }>('select nome from empresa')!.nome
export function publico(codigo: string): FormularioPublico {
  const { titulo, texto, botao, rodape, campos, estilo, fim } = achar(comCodigo(codigo), 'Formulário')
  return { titulo, texto, botao, rodape, campos, estilo, fim, ...marca() }
}
const marca = () => ({ empresa: nomeEmpresa(), logo: temMarca() ? ajuste('marca').logo : '' })

const ativa = (id: number) => numero('select count(*) from pessoas where id = ? and ativo = 1', id) > 0
/** Rodízio de verdade: recebe quem está há mais tempo sem receber um pedido. */
const daVez = () => um<{ id: number }>("select p.id from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 1 order by c.alcance = 'proprio' desc, case when c.alcance = 'proprio' then 0 else c.nivel end, coalesce((select max(x.id) from chegadas x where x.dono_id = p.id), 0), p.id limit 1")?.id ?? null
function escolherDono(para: string): number | null {
  if (para === 'sem') return null
  const id = Number(para)
  // a pessoa escolhida pode ter saído da equipe depois
  return id && ativa(id) ? id : daVez()
}

export type Resposta = { p: string; r: string }
/** Lê uma resposta conforme a pergunta. Vazia só passa se a pergunta não for obrigatória. */
function lerResposta(c: CampoForm, bruto: unknown): string {
  const falta = () => { if (c.obrigatorio) throw new Falha(`Falta responder: ${c.nome}`); return '' }
  if (c.tipo === 'varias') {
    const l = (Array.isArray(bruto) ? bruto : bruto === undefined || bruto === '' ? [] : [bruto]).slice(0, 30).map((x) => v.livre(x, 80))
    if (l.some((x) => !c.opcoes.includes(x))) throw new Falha(`Confira: ${c.nome}`)
    return l.length ? [...new Set(l)].join(', ') : falta()
  }
  const t = v.livre(bruto, ['longo', 'mensagem'].includes(c.tipo) ? 1000 : 120)
  if (!t) return falta()
  if (temOpcoes(c.tipo) && !c.opcoes.includes(t)) throw new Falha(`Confira: ${c.nome}`)
  if (c.tipo === 'data') return comAno(v.dia(t))
  if (c.tipo === 'nota') return `${v.inteiro(t, 'a nota', 1, 5)} de 5`
  if (c.tipo === 'numero' && !/^-?[\d.,]{1,20}$/.test(t)) throw new Falha(`Confira: ${c.nome}`)
  if (c.tipo === 'aceite') return 'Sim'
  if (c.tipo === 'email') return v.email(t)
  if (c.tipo === 'telefone') {
    const f = lerFone(t)
    if (f.length !== 10 && f.length !== 11) throw new Falha('Confira o telefone, com o DDD')
    return f
  }
  return t
}

/** Guarda o pedido. Roda dentro de uma transação, sem ninguém logado. */
export function receber(codigo: string, a: Record<string, unknown>) {
  const f = achar(comCodigo(codigo), 'Formulário')
  const dito: Partial<Record<string, string>> = {}
  const respostas: Resposta[] = []
  for (const q of f.campos) {
    if (q.tipo === 'aviso') continue
    const r = lerResposta(q, a[q.id])
    if (tipoCampo(q.tipo).cadastro) dito[q.tipo] = r
    else if (r) respostas.push({ p: q.nome, r })
  }
  const contato = (dito.nome ?? '').slice(0, 80)
  const fone = dito.telefone ?? ''
  const email = dito.email ?? ''
  if (!fone && !email) throw new Falha('Deixe um telefone ou um e-mail para a gente responder')
  const mensagem = dito.mensagem ?? ''
  const c = campos({ empresa: dito.empresa || contato, contato, telefone: fone, email, segmento: dito.segmento ?? '', ...lerCidade(dito.cidade ?? '') })
  const canal = f.canais.find((x) => apelido(x) === a.de) ?? 'Link direto'

  // mesmo telefone ou e-mail é a mesma pessoa. Só pelo nome não dá para saber
  const ja = todos<Lead>("select * from leads where telefone <> '' or telefone2 <> '' or email <> '' order by etapa = 'descartado', id").find((l) => (!!fone && (lerFone(l.telefone) === fone || lerFone(l.telefone2) === fone)) || (!!email && l.email === email))
  const dono = ja?.dono_id && ativa(ja.dono_id) ? ja.dono_id : escolherDono(f.para)
  const em = agora()
  // entra para hoje mesmo no fim de semana: quem pediu contato não espera o próximo dia útil
  const proximo_em = dono === null ? null : hoje()
  let lead: number
  if (ja) {
    lead = ja.id
    // o que o visitante escreve nunca troca o cadastro: aparece ao lado, como pedido
    if (ja.etapa === 'negocio') atualizar('leads', lead, { dono_id: dono, mexido_em: em })
    else atualizar('leads', lead, { dono_id: dono, proximo_em, mexido_em: em, ...(ja.etapa === 'descartado' && { etapa: 'novo', motivo: '', passo: 0, combinado: 0 }) })
  } else lead = inserir('leads', { ...c, origem: `Formulário, ${canal}`, dono_id: dono, proximo_em, criado_em: em, mexido_em: em })
  inserir('chegadas', { formulario_id: f.id, lead_id: lead, dono_id: dono, canal, nome: contato, telefone: c.telefone, email: c.email, mensagem, respostas: JSON.stringify(respostas), novo: Number(!ja), em })

  const avisar = dono !== null ? [dono] : todos<{ id: number }>("select p.id from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 1 and c.distribui_leads = 1 and c.alcance = 'empresa'").map((p) => p.id)
  const empresa = ja?.empresa ?? c.empresa
  const texto = [[contato, c.telefone || c.email].filter(Boolean).join(', '), ...respostas.map((x) => `${x.p} ${x.r}`), mensagem, `Veio por: ${f.nome}, ${canal}.`, ja && 'Já estava no banco de leads.', dono === null && 'Está sem dono: escolha quem vai atender.'].filter(Boolean).join('\n').slice(0, 1000)
  for (const p of avisar) inserir('avisos', { titulo: `${empresa} pediu contato`.slice(0, 100), texto, autor_id: p, publico: 'eu', alvo: '[]', repete: 'nunca', primeira_em: em, proxima_em: em, confirma: 0, situacao: 'agendado', criado_em: em })
  return { lead, dono, novo: !ja }
}

export type Chegada = { id: number; lead_id: number; empresa: string; dono: string | null; canal: string; nome: string; telefone: string; email: string; mensagem: string; respostas: Resposta[]; em: string }
const chegadas = (onde: string, max: number, ...p: number[]) => todos<Omit<Chegada, 'respostas'> & { respostas: string }>(`select c.id, c.lead_id, l.empresa, p.nome as dono, c.canal, c.nome, c.telefone, c.email, c.mensagem, c.respostas, c.em from chegadas c join leads l on l.id = c.lead_id left join pessoas p on p.id = l.dono_id where ${onde} order by c.id desc limit ${max}`, ...p).map((c): Chegada => ({ ...c, respostas: JSON.parse(c.respostas) }))
export const chegadasDe = (lead: number) => chegadas('c.lead_id = ?', 10, lead)
/** O texto da primeira resposta: a pessoa pediu, então nada de abordagem fria. */
export const respostaPara = (lead: number) => {
  const f = um<Linha>('select f.id, f.codigo, f.dados from chegadas c join formularios f on f.id = c.formulario_id where c.lead_id = ? order by c.id desc limit 1', lead)
  return (f && abrirLinha(f).resposta) || RESPOSTA
}
/** Pedidos que ninguém respondeu ainda, na carteira de uma pessoa. */
export const PEDIU = "(select max(c.em) from chegadas c where c.lead_id = l.id and c.em > coalesce((select max(a.em) from atividades a where a.lead_id = l.id and a.tipo in ('ligacao','whatsapp','email')), ''))"
export const semResposta = (dono: number) => numero(`select count(*) from leads l where l.dono_id = ? and l.etapa in ('novo','contato','qualificado') and ${PEDIU} is not null`, dono)

const aberto = (id: unknown) => {
  trazerAntigo()
  return abrirLinha(achar(um<Linha>('select id, codigo, dados from formularios where id = ?', v.id(id)), 'Formulário'))
}
export const consultas = {
  formularios: (ctx: Ctx) => {
    const de = somar(hoje(), -90)
    const muda = mudaFormulario(ctx)
    return {
      muda,
      formularios: formularios().filter((f) => muda || recebendo(f)).map((f) => ({
        id: f.id, codigo: f.codigo, nome: f.nome, titulo: f.titulo, aberto: recebendo(f), venceu: f.ativo && !recebendo(f), ate: f.ate, canais: f.canais, perguntas: f.campos.filter((c) => c.tipo !== 'aviso').length,
        cores: [f.estilo.capa, f.estilo.fundo, f.estilo.botao], icone: f.estilo.icone,
        chegaram: muda ? numero('select count(*) from chegadas where formulario_id = ? and em >= ?', f.id, de) : null,
      })),
    }
  },
  formulario: (ctx: Ctx, a: { id: number }) => {
    if (!mudaFormulario(ctx)) throw new Falha('Seu cargo não muda os formulários', 403)
    const { id, ...form } = aberto(a.id)
    return {
      id, form, marca: marca(),
      // só conta o negócio aberto depois do pedido
      canais: todos<{ canal: string; n: number; negocios: number; ganhos: number }>(`select canal, count(*) as n, sum(exists (select 1 from negocios n where n.lead_id = c.lead_id and n.criado_em >= c.em)) as negocios, sum(exists (select 1 from negocios n where n.lead_id = c.lead_id and n.criado_em >= c.em and n.situacao = 'ganho')) as ganhos from (select lead_id, canal, min(em) as em from chegadas where formulario_id = ? and em >= ? group by lead_id, canal) c group by canal order by n desc, canal`, id, somar(hoje(), -90)),
      chegadas: chegadas('c.formulario_id = ?', 200, id),
    }
  },
}

const cor = (x: unknown) => {
  if (typeof x !== 'string' || !/^#[0-9a-f]{6}$/i.test(x)) throw new Falha('Confira a cor')
  return x.toLowerCase()
}
const um_de = (x: unknown, l: readonly { id: string }[], nome: string) => v.opcao(x, l.map((o) => o.id), nome) as never
const objeto = (x: unknown): Record<string, any> => {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) throw new Falha('Pedido mal formado')
  return x
}
function lerCampos(x: unknown): CampoForm[] {
  if (!Array.isArray(x) || !x.length) throw new Falha('Coloque pelo menos uma pergunta')
  if (x.length > 30) throw new Falha('São no máximo 30 perguntas')
  const ids = new Set<string>()
  const l = x.map((bruto): CampoForm => {
    const c = objeto(bruto)
    const tipo = v.opcao(c.tipo, TIPOS_CAMPO.map((t) => t.id), 'o tipo da pergunta') as CampoForm['tipo']
    const id = tipoCampo(tipo).cadastro ? tipo : v.livre(c.id, 6)
    if (!tipoCampo(tipo).cadastro && !/^c\d{1,4}$/.test(id)) throw new Falha('Pedido mal formado')
    if (ids.has(id)) throw new Falha(`"${tipoCampo(tipo).nome}" aparece duas vezes`)
    ids.add(id)
    const nome = v.texto(c.nome, 'o nome da pergunta', tipo === 'aviso' || tipo === 'aceite' ? 400 : 120)
    const opcoes = temOpcoes(tipo) && Array.isArray(c.opcoes) ? [...new Set(c.opcoes.slice(0, 30).map((o) => v.livre(o, 80)).filter(Boolean))] : []
    if (temOpcoes(tipo) && opcoes.length < 2) throw new Falha(`Coloque pelo menos duas opções em "${nome}"`)
    return { id, tipo, nome, ajuda: v.livre(c.ajuda, 200), exemplo: v.livre(c.exemplo, 80), obrigatorio: tipo === 'nome' || (tipo !== 'aviso' && !!c.obrigatorio), meia: !!c.meia, opcoes }
  })
  if (!ids.has('nome')) throw new Falha('O nome da pessoa precisa estar no formulário')
  const falar = l.filter((c) => c.tipo === 'telefone' || c.tipo === 'email')
  if (!falar.length) throw new Falha('Peça o telefone ou o e-mail, para dar para responder')
  // com um só jeito de falar, ele não pode ficar em branco
  if (!falar.some((c) => c.obrigatorio)) falar[0].obrigatorio = true
  return l
}
function lerEstilo(x: Record<string, any>): Estilo {
  const imagem = x.imagem || ''
  if (imagem && (typeof imagem !== 'string' || imagem.length > 900_000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(imagem))) throw new Falha('Use uma imagem PNG, JPG ou WebP menor')
  return {
    arranjo: um_de(x.arranjo, ARRANJOS, 'onde fica a capa'), ritmo: um_de(x.ritmo, RITMOS, 'o ritmo'), fundo: cor(x.fundo), capa: cor(x.capa), botao: cor(x.botao),
    desenho: um_de(x.desenho, DESENHOS, 'o desenho'), vivo: !!x.vivo, letra: um_de(x.letra, LETRAS, 'a letra'), tamanho: v.inteiro(x.tamanho, 'o tamanho do título', 50, 150), maiusculas: !!x.maiusculas,
    alinhar: um_de(x.alinhar, LADOS, 'o alinhamento'), cantos: um_de(x.cantos, CANTOS, 'os cantos'), campo: um_de(x.campo, CAMPOS_ESTILO, 'o jeito dos campos'), entrada: um_de(x.entrada, ENTRADAS, 'a entrada'),
    icone: /^[a-z_]{0,20}$/.test(x.icone ?? '') ? (x.icone ?? '') : '', imagem, veu: v.inteiro(x.veu, 'a cor sobre a imagem', 0, 95), marca: !!x.marca,
  }
}
function lerFim(x: Record<string, any>): Formulario['fim'] {
  const acao = v.opcao(x.acao, ['nada', 'link', 'whatsapp'], 'o que vem depois')
  const link = v.livre(x.link, 300)
  const fone = lerFone(v.livre(x.fone, 30))
  if (acao === 'link' && !/^https?:\/\/[^\s"<>]+$/i.test(link)) throw new Falha('O endereço de depois do envio começa com https://')
  if (acao === 'whatsapp' && fone.length !== 10 && fone.length !== 11) throw new Falha('Confira o WhatsApp de depois do envio, com o DDD')
  return { titulo: v.texto(x.titulo, 'o título de depois do envio', 60), texto: v.livre(x.texto, 400), acao, botao: acao === 'nada' ? v.livre(x.botao, 40) : v.texto(x.botao, 'o botão de depois do envio', 40), link: acao === 'link' ? link : '', fone: acao === 'whatsapp' ? fone : '', mensagem: v.livre(x.mensagem, 300), festa: !!x.festa }
}
/** O link é um só entre todas as empresas do mesmo servidor. */
function lerCodigo(x: unknown, id: number | null, antes: string) {
  const codigo = apelido(v.livre(x, 40))
  if (!codigo) return antes || Array.from(randomBytes(10), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('')
  if (codigo === antes) return codigo
  if (codigo.length < 4) throw new Falha('O fim do link precisa de pelo menos 4 letras')
  const usado = () => numero('select count(*) from formularios where codigo = ? and id <> ?', codigo, id ?? 0) > 0
  if (usado() || (WEB && procurar(usado))) throw new Falha('Esse link já está em uso. Escolha outro', 409)
  return codigo
}
export const acoes = {
  'formulario.salvar': (ctx: Ctx, a: { id?: number | null; form: Formulario }): { id: number; aviso: string } => {
    if (!mudaFormulario(ctx)) throw new Falha('Seu cargo não muda os formulários', 403)
    const x = objeto(a.form)
    const antes = a.id ? aberto(a.id) : null
    if (!antes && formularios().length >= 30) throw new Falha('São no máximo 30 formulários. Apague um que não usa mais', 409)
    const canais: string[] = []
    for (const c of (Array.isArray(x.canais) ? x.canais : []).slice(0, 12)) {
      const nome = v.livre(c, 30)
      if (apelido(nome) && !canais.some((o) => apelido(o) === apelido(nome))) canais.push(nome)
    }
    let para = String(x.para)
    if (para !== 'roda' && para !== 'sem') {
      para = String(v.id(para))
      if (!ativa(Number(para))) throw new Falha('Essa pessoa não está mais ativa')
    }
    const novo: Formulario = {
      codigo: lerCodigo(x.codigo, antes?.id ?? null, antes?.codigo ?? ''),
      nome: v.texto(x.nome, 'o nome do formulário', 60),
      ativo: !!x.ativo,
      ate: x.ate ? v.dia(x.ate, 'o último dia') : '',
      titulo: v.texto(x.titulo, 'o título', 80),
      texto: v.livre(x.texto, 400),
      botao: v.texto(x.botao, 'o texto do botão', 40),
      rodape: v.livre(x.rodape, 300),
      campos: lerCampos(x.campos),
      estilo: lerEstilo(objeto(x.estilo)),
      fim: lerFim(objeto(x.fim)),
      para,
      canais,
      resposta: v.livre(x.resposta, 600) || RESPOSTA,
    }
    const dados = JSON.stringify(novo)
    let id = antes?.id
    if (id) atualizar('formularios', id, { codigo: novo.codigo, dados })
    else id = inserir('formularios', { codigo: novo.codigo, dados, criado_em: agora() })
    const abriu = recebendo(novo) && !(antes && recebendo(antes))
    ctx.registrar(`${antes ? (abriu ? 'Abriu' : antes.ativo && !novo.ativo ? 'Fechou' : 'Mudou') : 'Criou'} o formulário ${novo.nome}`)
    return { id, aviso: abriu ? 'Formulário aberto. Já dá para usar o link' : antes?.ativo && !novo.ativo ? 'Formulário fechado' : 'Formulário salvo' }
  },
  /** Muda só o que veio. É por aqui que o Pégaso mexe em um formulário. */
  'formulario.ajustar': (ctx: Ctx, a: { id: number; muda?: Record<string, unknown>; estilo?: Record<string, unknown>; pergunta?: string }) => {
    if (!mudaFormulario(ctx)) throw new Falha('Seu cargo não muda os formulários', 403)
    const { id, ...f } = aberto(a.id)
    const pergunta = v.livre(a.pergunta, 120)
    return acoes['formulario.salvar'](ctx, { id, form: { ...f, ...a.muda, codigo: f.codigo, estilo: { ...f.estilo, ...a.estilo }, campos: pergunta ? [...f.campos, campo('curto', { id: novoId(f.campos), nome: pergunta })] : f.campos } as Formulario })
  },
  /** Os leads que vieram por ele continuam no banco. */
  'formulario.apagar': (ctx: Ctx, a: { id: number }) => {
    if (!mudaFormulario(ctx)) throw new Falha('Seu cargo não muda os formulários', 403)
    const f = aberto(a.id)
    // o banco reaproveita números: sem isto, um formulário novo herdaria os pedidos do apagado
    rodar('update chegadas set formulario_id = null where formulario_id = ?', f.id)
    rodar('delete from formularios where id = ?', f.id)
    ctx.registrar(`Apagou o formulário ${f.nome}`)
    return { aviso: 'Formulário apagado. Os leads continuam no banco' }
  },
}
