import { CADENCIA_PADRAO, type Canal, ETAPAS_LEAD, type EtapaLead, type Passo, RESULTADOS, UFS, preencher } from '../shared/comercial.ts'
import { type Data, agora, diferenca, hoje, proximoUtil, somar, somarUteis } from '../shared/datas.ts'
import { ehCelular, foneBonito, lerCnpj, lerFone, plural, primeiroNome, semAcento } from '../shared/numeros.ts'
import { type Valor, atualizar, inserir, lista, numero, rodar, todos, um } from './bd.ts'
import { PEDIU, chegadasDe, respostaPara } from './formulario.ts'
import { type Festa, juntarFestas, registrar } from './jogo.ts'
import { proximaReuniao } from './reunioes.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha, achar } from './validar.ts'

export type Lead = {
  id: number
  empresa: string
  cnpj: string | null
  segmento: string
  porte: string
  cidade: string
  uf: string
  endereco: string
  telefone: string
  telefone2: string
  email: string
  site: string
  contato: string
  contato_cargo: string
  origem: string
  etapa: EtapaLead
  dono_id: number | null
  dono: string | null
  passo: number
  proximo_em: Data | null
  combinado: number
  motivo: string
  nota: string
  criado_em: string
  mexido_em: string
}
const SQL = 'select l.*, p.nome as dono from leads l left join pessoas p on p.id = l.dono_id'
const SEM_EMAIL = "exists(select 1 from email_nao x where x.email = lower(trim(l.email)))"
const ETAPAS = ETAPAS_LEAD.map((e) => e.id) as unknown as readonly EtapaLead[]
export const cadencia = (): Passo[] => JSON.parse(um<{ cadencia: string }>('select cadencia from empresa')?.cadencia ?? 'null') ?? CADENCIA_PADRAO
const nomeEmpresa = () => um<{ nome: string }>('select nome from empresa')?.nome ?? ''

/** Só o que está com quem a pessoa enxerga. Lead sem dono aparece para quem distribui. */
export const visiveis = (ctx: Ctx, foco?: unknown) => {
  if (foco === 'sem') return ctx.eu.distribui_leads ? 'l.dono_id is null' : '0'
  const meus = `l.dono_id in (${lista(ctx.foco(foco))})`
  return !foco && ctx.eu.distribui_leads ? `(${meus} or l.dono_id is null)` : meus
}
export function abrir(ctx: Ctx, id: unknown): Lead {
  const l = achar(um<Lead>(`${SQL} where l.id = ?`, v.id(id)), 'Lead')
  ctx.exigirVer(l.dono_id)
  return l
}
/** O canal do passo, trocado quando falta telefone ou e-mail. */
export function canalPossivel(c: Canal, l: Pick<Lead, 'telefone' | 'email'>): Canal {
  const fone = lerFone(l.telefone)
  if (c === 'email') return l.email ? c : ehCelular(l.telefone) ? 'whatsapp' : 'ligacao'
  if (!fone) return l.email ? 'email' : c
  return c === 'whatsapp' && !ehCelular(l.telefone) ? 'ligacao' : c
}
const POR_DIA = 25
/** Espalha leads novos pelos próximos dias úteis, sem passar de 25 por dia para cada pessoa. */
function agendar(dono: number, quantos: number): Data[] {
  const l: Data[] = []
  let dia = proximoUtil(hoje())
  let cabe = POR_DIA - numero("select count(*) from leads where dono_id = ? and proximo_em <= ? and etapa in ('novo','contato','qualificado')", dono, dia)
  while (l.length < quantos) {
    if (cabe-- > 0) l.push(dia)
    else {
      dia = proximoUtil(somar(dia, 1))
      cabe = POR_DIA - numero("select count(*) from leads where dono_id = ? and proximo_em = ?", dono, dia)
    }
  }
  return l
}
const naPonta = (ctx: Ctx) => {
  const ponta = todos<{ id: number }>(`select p.id from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 1 and c.alcance = 'proprio' and p.id in (${lista(ctx.vejo)}) order by (select count(*) from leads l where l.dono_id = p.id and l.etapa in ('novo','contato')), p.id`).map((p) => p.id)
  return ponta.length ? ponta : [ctx.eu.id]
}
/** Quem vai receber: uma pessoa, a roda da equipe ou ninguém ainda. */
function donos(ctx: Ctx, para: unknown): (number | null)[] {
  if (!ctx.eu.distribui_leads) return [ctx.eu.id]
  if (para === 'roda') return naPonta(ctx)
  if (para === 'sem') return [null]
  const id = para ? v.id(para) : ctx.eu.id
  ctx.exigirVer(id)
  if (!numero('select count(*) from pessoas where id = ? and ativo = 1', id)) throw new Falha('Essa pessoa não está mais ativa')
  return [id]
}

/** Põe o 9 nos celulares guardados antes dessa regra existir. Rodar de novo não muda nada. */
export function completarCelulares() {
  let n = 0
  for (const l of todos<{ id: number; telefone: string; telefone2: string }>("select id, telefone, telefone2 from leads where telefone <> '' or telefone2 <> ''")) {
    const novo = (t: string) => (t && t.replace(/\D/g, '').replace(/^55(?=\d{10}$)/, '').length === 10 && ehCelular(t) ? foneBonito(t) : t)
    const m = { telefone: novo(l.telefone), telefone2: novo(l.telefone2) }
    if (m.telefone !== l.telefone || m.telefone2 !== l.telefone2) atualizar('leads', l.id, m), n++
  }
  return n
}

type Entrada = Partial<Record<'empresa' | 'cnpj' | 'segmento' | 'porte' | 'cidade' | 'uf' | 'endereco' | 'telefone' | 'telefone2' | 'email' | 'site' | 'contato' | 'contato_cargo' | 'nota', string | null>>
function campos(e: Entrada) {
  const uf = v.livre(e.uf, 2).toUpperCase()
  const cnpj = v.livre(e.cnpj, 20)
  if (cnpj && !lerCnpj(cnpj)) throw new Falha(`O CNPJ ${cnpj} não confere`)
  const site = v.livre(e.site, 160)
  return {
    empresa: v.texto(e.empresa, 'o nome da empresa', 120),
    cnpj: cnpj ? lerCnpj(cnpj) : null,
    segmento: v.livre(e.segmento, 80),
    porte: v.livre(e.porte, 40),
    cidade: v.livre(e.cidade, 80),
    uf: (UFS as readonly string[]).includes(uf) ? uf : '',
    endereco: v.livre(e.endereco, 200),
    telefone: foneBonito(v.livre(e.telefone, 30)),
    telefone2: foneBonito(v.livre(e.telefone2, 30)),
    email: v.livre(e.email, 120).toLowerCase(),
    site: /^(javascript|data|vbscript):/i.test(site) ? '' : site,
    contato: v.livre(e.contato, 80),
    contato_cargo: v.livre(e.contato_cargo, 80),
    nota: v.livre(e.nota, 2000),
  }
}
type Campos = ReturnType<typeof campos>
/** Evita duas pessoas ligando para a mesma empresa. */
export function conhecidas() {
  const cnpj = new Set<string>()
  const fone = new Set<string>()
  const nome = new Set<string>()
  const chave = (e: { empresa: string; cidade: string }) => `${semAcento(e.empresa)}|${semAcento(e.cidade)}`
  const por = (e: { cnpj: string | null; telefone: string; telefone2: string; empresa: string; cidade: string }) => {
    if (e.cnpj) cnpj.add(e.cnpj)
    for (const f of [lerFone(e.telefone), lerFone(e.telefone2)]) if (f) fone.add(f)
    nome.add(chave(e))
  }
  for (const l of todos<Lead>('select cnpj, telefone, telefone2, empresa, cidade from leads')) por(l)
  return { por, tem: (e: { cnpj: string | null; telefone: string; telefone2?: string; empresa: string; cidade: string }) => (!!e.cnpj && cnpj.has(e.cnpj)) || (!!lerFone(e.telefone) && fone.has(lerFone(e.telefone))) || (!!e.telefone2 && fone.has(lerFone(e.telefone2))) || nome.has(chave(e)) }
}
export function guardar(ctx: Ctx, l: Campos[], para: unknown, origem: string) {
  const ja = conhecidas()
  const novos: Campos[] = []
  for (const e of l) if (!ja.tem(e)) ja.por(e), novos.push(e)
  if (!novos.length) throw new Falha(l.length === 1 ? 'Essa empresa já está no banco de leads' : 'Todas essas empresas já estão no banco de leads', 409)
  const quem = donos(ctx, para)
  const ids: number[] = []
  quem.forEach((dono, k) => {
    const meus = novos.filter((_, i) => i % quem.length === k)
    const dias = dono === null ? [] : agendar(dono, meus.length)
    meus.forEach((e, i) => ids.push(inserir('leads', { ...e, origem, dono_id: dono, proximo_em: dias[i] ?? null, criado_em: agora(), mexido_em: agora() })))
  })
  ctx.registrar(`Guardou ${plural(novos.length, 'lead', 'leads')}`)
  const pulou = l.length - novos.length
  return { aviso: `${plural(novos.length, 'lead guardado', 'leads guardados')}${pulou ? `. ${plural(pulou, 'já estava', 'já estavam')} no banco` : ''}`, id: ids[0], n: novos.length }
}

export const consultas = {
  leads: (ctx: Ctx, a: { busca?: string; etapa?: string; dono?: string | number | null; segmento?: string; uf?: string; ordem?: string; mostra?: number }) => {
    const meus = visiveis(ctx, a.dono)
    const onde = [meus]
    const p: Valor[] = []
    const termo = v.livre(a.busca, 80)
    if (termo) {
      const n = termo.replace(/\D/g, '')
      onde.push(`(l.empresa like ? or l.contato like ? or l.email like ? or l.cidade like ? or l.segmento like ?${n.length >= 4 ? " or l.cnpj like ? or replace(replace(replace(replace(l.telefone,'(',''),')',''),'-',''),' ','') like ?" : ''})`)
      p.push(...Array<string>(5).fill(`%${termo}%`), ...(n.length >= 4 ? [`%${n}%`, `%${n}%`] : []))
    }
    if (a.segmento) onde.push('l.segmento = ?'), p.push(v.livre(a.segmento, 80))
    if (a.uf) onde.push('l.uf = ?'), p.push(v.livre(a.uf, 2))
    const base = onde.join(' and ')
    const porEtapa = new Map(todos<{ etapa: EtapaLead; n: number }>(`select l.etapa, count(*) as n from leads l where ${base} group by 1`, ...p).map((e) => [e.etapa, e.n]))
    const etapa = a.etapa ? v.opcao(a.etapa, ETAPAS, 'a etapa') : null
    const ordem = { novos: 'l.criado_em desc, l.id desc', nome: 'l.empresa collate nocase', proximo: "coalesce(l.proximo_em,'9'), l.id", mexido: 'l.mexido_em desc' }[v.opcao(a.ordem || 'novos', ['novos', 'nome', 'proximo', 'mexido'], 'a ordem')]
    const mostra = v.inteiro(a.mostra ?? 60, 'quantos', 1, 5000)
    return {
      hoje: hoje(),
      leads: todos<Lead>(`${SQL} where ${base}${etapa ? ` and l.etapa = '${etapa}'` : ''} order by ${ordem} limit ${mostra}`, ...p),
      achados: etapa ? (porEtapa.get(etapa) ?? 0) : [...porEtapa.values()].reduce((x, y) => x + y, 0),
      etapas: ETAPAS_LEAD.map((e) => ({ ...e, n: porEtapa.get(e.id) ?? 0 })),
      paraHoje: numero(`select count(*) from leads l where ${meus} and l.etapa in ('novo','contato','qualificado') and l.proximo_em <= ?`, hoje()),
      semDono: ctx.eu.distribui_leads ? numero('select count(*) from leads where dono_id is null') : 0,
      segmentos: todos<{ nome: string; n: number }>(`select l.segmento as nome, count(*) as n from leads l where ${meus} and l.segmento <> '' group by 1 order by 2 desc limit 60`),
      ufs: todos<{ nome: string; n: number }>(`select l.uf as nome, count(*) as n from leads l where ${meus} and l.uf <> '' group by 1 order by 2 desc`),
    }
  },
  lead: (ctx: Ctx, a: { id: number }) => {
    const l = abrir(ctx, a.id)
    return {
      ...l,
      reuniao: proximaReuniao(l.id),
      sem_email: numero(`select ${SEM_EMAIL} from leads l where l.id = ?`, l.id) === 1,
      chegadas: chegadasDe(l.id),
      historia: todos<{ id: number; tipo: string; resultado: string; texto: string; em: string; quem: string; pontos: number }>('select a.id, a.tipo, a.resultado, a.texto, a.em, a.pontos, p.nome as quem from atividades a join pessoas p on p.id = a.pessoa_id where a.lead_id = ? order by a.em desc, a.id desc limit 60', l.id),
      negocios: todos<{ id: number; titulo: string; valor: number; etapa: string; situacao: string }>(`select id, titulo, valor, etapa, situacao from negocios where lead_id = ? and dono_id in (${lista(ctx.vejo)}) order by id desc`, l.id),
    }
  },
  /** A fila do dia: primeiro quem combinou, depois quem está mais atrasado. */
  fila: (ctx: Ctx, a: { pessoa?: number | null }) => {
    const ids = ctx.foco(a.pessoa)
    const onde = `l.dono_id in (${lista(ids)})`
    const passos = cadencia()
    const empresa = nomeEmpresa()
    const base = hoje()
    // pediu contato pelo formulário e ninguém respondeu ainda: passa na frente de todos
    const fila = todos<Lead & { pediu: string | null; sem_email: number }>(`${SQL.replace('l.*,', `l.*, ${PEDIU} as pediu, ${SEM_EMAIL} as sem_email,`)} where ${onde} and l.etapa in ('novo','contato','qualificado') and l.proximo_em <= ? order by pediu is null, pediu, l.combinado desc, l.proximo_em, l.etapa = 'qualificado' desc, l.passo desc, l.id limit 120`, base).map((l) => {
      const passo = passos[Math.min(l.passo, passos.length - 1)]
      const fala = l.pediu ? respostaPara(l.id) : l.combinado ? 'Oi, {contato}. {eu}, da {empresa}. Combinamos de falar hoje. Pode ser agora?' : passo.texto
      return { ...l, canal: canalPossivel(l.pediu ? 'whatsapp' : passo.canal, l), celular: ehCelular(l.telefone), atraso: diferenca(l.proximo_em!, base), fala: preencher(fala, { contato: primeiroNome(l.contato), eu: primeiroNome(ctx.eu.nome), empresa, cliente: l.empresa, segmento: l.segmento.toLowerCase(), cidade: l.cidade }) }
    })
    const de = somar(base, -30)
    const canais = todos<{ canal: Canal; n: number; respostas: number }>(`select tipo as canal, count(*) as n, sum(resultado in ('conversou','interessado','sem_interesse')) as respostas from atividades where pessoa_id in (${lista(ids)}) and tipo in ('ligacao','whatsapp','email') and em >= ? group by 1`, de)
    const horas = todos<{ hora: number; n: number; respostas: number }>(`select cast(substr(em,12,2) as integer) as hora, count(*) as n, sum(resultado in ('conversou','interessado','sem_interesse')) as respostas from atividades where pessoa_id in (${lista(ids)}) and tipo = 'ligacao' and em >= ? group by 1 having hora between 8 and 18 order by 1`, somar(base, -90))
    return {
      hoje: base,
      passos,
      fila,
      total: numero(`select count(*) from leads l where ${onde} and l.etapa in ('novo','contato','qualificado') and l.proximo_em <= ?`, base),
      proximos: todos<{ dia: Data; n: number }>(`select l.proximo_em as dia, count(*) as n from leads l where ${onde} and l.etapa in ('novo','contato','qualificado') and l.proximo_em > ? group by 1 order by 1 limit 5`, base),
      feitosHoje: numero(`select count(*) from atividades where pessoa_id in (${lista(ids)}) and tipo in ('ligacao','whatsapp','email') and em >= ?`, base),
      metaDia: numero(`select coalesce(sum(p.meta_dia),0) from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 1 and p.id in (${lista(ids)}) and (c.alcance = 'proprio' or p.id = ${ids.length === 1 ? ids[0] : 0})`),
      canais,
      horas,
    }
  },
}

/** Mandou e-mail: a pessoa ainda vai ler. Vai para o próximo passo da cadência; no último, espera três dias em vez de sair da fila. */
export function emailSaiu(ctx: Ctx, id: number): string {
  const l = abrir(ctx, id)
  if (l.etapa === 'negocio' || l.etapa === 'descartado') return ''
  const base = hoje()
  const proximo = l.combinado || l.etapa === 'qualificado' ? undefined : cadencia()[l.passo + 1]
  const dia = proximo ? proximoUtil(somar(base, Math.max(1, proximo.espera))) : somarUteis(base, 3)
  editar(ctx, l, { etapa: l.etapa === 'novo' ? 'contato' : l.etapa, proximo_em: dia, ...(proximo && { passo: l.passo + 1 }) })
  return `Volta em ${plural(diferenca(base, dia), 'dia', 'dias')}`
}
const editar = (ctx: Ctx, l: Lead, m: Record<string, Valor>) => atualizar('leads', l.id, { ...m, mexido_em: agora() })
export const acoes = {
  'lead.criar': (ctx: Ctx, a: { lead: Entrada; para?: unknown }) => guardar(ctx, [campos(a.lead)], a.para, 'Cadastro'),
  'lead.importar': (ctx: Ctx, a: { leads: Entrada[]; para?: unknown }) => {
    if (!Array.isArray(a.leads) || !a.leads.length) throw new Falha('A planilha está vazia')
    if (a.leads.length > 3000) throw new Falha('São no máximo 3.000 linhas por vez')
    const bons: Campos[] = []
    let ruins = 0
    for (const e of a.leads) {
      try {
        bons.push(campos(lerCnpj(String(e.cnpj ?? '')) ? e : { ...e, cnpj: '' }))
      } catch {
        ruins++
      }
    }
    if (!bons.length) throw new Falha('Nenhuma linha tem o nome da empresa')
    const r = guardar(ctx, bons, a.para, 'Planilha')
    return { ...r, aviso: r.aviso + (ruins ? `. ${plural(ruins, 'linha sem nome ficou', 'linhas sem nome ficaram')} de fora` : '') }
  },
  'lead.editar': (ctx: Ctx, a: { id: number; lead: Entrada }) => {
    const l = abrir(ctx, a.id)
    const c = campos({ ...l, ...a.lead })
    if (c.cnpj && numero('select count(*) from leads where cnpj = ? and id <> ?', c.cnpj, l.id)) throw new Falha('Outro lead já usa esse CNPJ', 409)
    const voltou = l.etapa === 'descartado' && l.motivo === 'Contato errado' && c.telefone !== l.telefone
    editar(ctx, l, { ...c, ...(voltou && { etapa: 'novo', motivo: '', passo: 0, proximo_em: proximoUtil(hoje()) }) })
    return { aviso: voltou ? 'Contato corrigido. O lead voltou para a fila' : 'Lead atualizado' }
  },
  'lead.retomar': (ctx: Ctx, a: { id: number }) => {
    const l = abrir(ctx, a.id)
    if (l.etapa !== 'descartado') throw new Falha('Esse lead não está descartado', 409)
    editar(ctx, l, { etapa: 'novo', motivo: '', passo: 0, combinado: 0, proximo_em: proximoUtil(hoje()) })
    return { aviso: `${l.empresa} voltou para a fila` }
  },
  'leads.distribuir': (ctx: Ctx, a: { ids?: number[]; semDono?: boolean; para: unknown }) => {
    if (!ctx.eu.distribui_leads) throw new Falha('Seu cargo não distribui leads', 403)
    const ids = a.semDono ? todos<{ id: number }>('select id from leads where dono_id is null order by id').map((l) => l.id) : v.ids(a.ids, 'os leads')
    if (!ids.length) throw new Falha('Nenhum lead sem dono')
    const leads = todos<Lead>(`${SQL} where l.id in (${lista(ids)}) order by l.id`)
    for (const l of leads) ctx.exigirVer(l.dono_id)
    const quem = donos(ctx, a.para)
    quem.forEach((dono, k) => {
      const meus = leads.filter((_, i) => i % quem.length === k)
      const parados = meus.filter((l) => !l.proximo_em || l.etapa === 'novo')
      const dias = dono === null ? [] : agendar(dono, parados.length)
      for (const l of meus) {
        const i = parados.indexOf(l)
        const ativo = !['descartado', 'negocio'].includes(l.etapa)
        editar(ctx, l, { dono_id: dono, ...(i >= 0 && ativo && { proximo_em: dias[i] ?? null }) })
      }
    })
    ctx.registrar(`Distribuiu ${plural(leads.length, 'lead', 'leads')}`)
    const n = Math.min(quem.length, leads.length)
    return { aviso: `${plural(leads.length, 'lead distribuído', 'leads distribuídos')}${n > 1 ? ` entre ${n} pessoas` : ''}` }
  },
  'leads.apagar': (ctx: Ctx, a: { ids: number[] }) => {
    if (!ctx.eu.distribui_leads) throw new Falha('Seu cargo não apaga leads', 403)
    const ids = v.ids(a.ids, 'os leads')
    for (const l of todos<Lead>(`${SQL} where l.id in (${lista(ids)})`)) ctx.exigirVer(l.dono_id)
    const presos = numero(`select count(distinct lead_id) from negocios where lead_id in (${lista(ids)})`)
    if (presos) throw new Falha(`${plural(presos, 'lead tem', 'leads têm')} negócio e não pode ser apagado`, 409)
    rodar(`delete from leads where id in (${lista(ids)})`)
    ctx.registrar(`Apagou ${plural(ids.length, 'lead', 'leads')}`)
    return { aviso: `${plural(ids.length, 'lead apagado', 'leads apagados')}` }
  },
  /** O que aconteceu no contato. Daqui sai a próxima data sozinha. */
  'lead.contato': (ctx: Ctx, a: { id: number; canal: string; resultado: string; texto?: string; voltar_em?: string }) => {
    const l = abrir(ctx, a.id)
    if (l.etapa === 'negocio') throw new Falha('Essa empresa já virou negócio. Registre a conversa em Vendas', 409)
    if (l.etapa === 'descartado') throw new Falha('Esse lead já saiu da fila', 409)
    const canal = v.opcao(a.canal, ['ligacao', 'whatsapp', 'email'], 'o canal')
    const resultado = v.opcao(a.resultado, RESULTADOS.map((r) => r.id), 'o que aconteceu') as (typeof RESULTADOS)[number]['id']
    const texto = v.livre(a.texto, 1000)
    const passos = cadencia()
    const base = hoje()
    let aviso = ''
    let festa: Festa = registrar({ pessoa: ctx.eu.id, tipo: canal, lead: l.id, resultado, texto })
    if (resultado === 'sem_resposta') {
      const proximo = passos[l.passo + 1]
      if (l.combinado || l.etapa === 'qualificado') {
        const dia = proximoUtil(somar(base, 1))
        editar(ctx, l, { proximo_em: dia, etapa: l.etapa === 'novo' ? 'contato' : l.etapa })
        aviso = 'Volta no próximo dia útil'
      } else if (proximo) {
        const dia = proximoUtil(somar(base, Math.max(1, proximo.espera)))
        editar(ctx, l, { passo: l.passo + 1, etapa: 'contato', proximo_em: dia })
        aviso = `Volta em ${plural(diferenca(base, dia), 'dia', 'dias')}`
      } else {
        editar(ctx, l, { etapa: 'descartado', motivo: 'Não respondeu', proximo_em: null, passo: l.passo + 1 })
        aviso = 'Fim da cadência. O lead saiu da fila'
      }
    } else if (resultado === 'conversou') {
      const dia = a.voltar_em ? v.dia(a.voltar_em) : proximoUtil(somar(base, 2))
      if (dia < base) throw new Falha('A data de volta já passou')
      editar(ctx, l, { etapa: l.etapa === 'qualificado' ? 'qualificado' : 'contato', combinado: 1, proximo_em: dia })
      aviso = 'Conversa registrada'
    } else if (resultado === 'interessado') {
      if (l.etapa !== 'qualificado') festa = juntarFestas(festa, registrar({ pessoa: ctx.eu.id, tipo: 'qualificado', lead: l.id }))
      const dia = a.voltar_em ? v.dia(a.voltar_em) : proximoUtil(somar(base, 1))
      editar(ctx, l, { etapa: 'qualificado', combinado: 1, proximo_em: dia })
      aviso = 'Lead qualificado'
    } else {
      editar(ctx, l, { etapa: 'descartado', motivo: resultado === 'errado' ? 'Contato errado' : texto.slice(0, 80) || 'Sem interesse', proximo_em: null })
      aviso = 'O lead saiu da fila'
    }
    return { aviso, festa }
  },
  'cadencia.mudar': (ctx: Ctx, a: { passos: Passo[] }) => {
    if (!ctx.eu.distribui_leads) throw new Falha('Seu cargo não muda a cadência', 403)
    if (!Array.isArray(a.passos) || !a.passos.length || a.passos.length > 10) throw new Falha('A cadência precisa de 1 a 10 passos')
    const l = a.passos.map((p, i) => ({ espera: i ? v.inteiro(p.espera, 'os dias de espera', 1, 60) : 0, canal: v.opcao(p.canal, ['ligacao', 'whatsapp', 'email'], 'o canal') as Canal, texto: v.texto(p.texto, 'o texto do passo', 1500) }))
    rodar('update empresa set cadencia = ?', JSON.stringify(l))
    ctx.registrar('Mudou a cadência de prospecção')
    return { aviso: 'Cadência salva' }
  },
}
export { campos }
