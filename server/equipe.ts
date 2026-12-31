import { type Data, PERIODOS, hoje, inicioDaSemana, inicioDoMes, fimDoMes, intervalo, listaDias, somar, somarMeses, uteis, agora, diaUtil } from '../shared/datas.ts'
import { ALCANCES, abaixoDe, podeResponderA } from '../shared/hierarquia.ts'
import { METRICAS, PONTOS_RECONHECIMENTO, nivelDe, ritmo, sequencia } from '../shared/jogo.ts'
import { plural, primeiroNome } from '../shared/numeros.ts'
import { atualizar, inserir, lista, numero, rodar, todos, um } from './bd.ts'
import { comissaoDe, pctDe, temComissao } from './comissao.ts'
import { type Conta, conquistas, contas, meses, metaDe, missoesDe, pontosDe, porDia, registrar, somarContas } from './jogo.ts'
import { type Ctx, type Pessoa, SQL_PESSOA, guardarSenha, senhaProvisoria } from './sessao.ts'
import * as v from './validar.ts'
import { Falha, achar } from './validar.ts'

export type Cargo = { id: number; nome: string; nivel: number; alcance: Pessoa['alcance']; gere_pessoas: number; publica_avisos: number; distribui_leads: number }
const cargos = () => todos<Cargo>('select * from cargos order by nivel, nome')
const pessoa = (id: unknown) => achar(um<Pessoa>(`${SQL_PESSOA} where p.id = ?`, v.id(id)), 'Pessoa')

/** Mexe em alguém quem gere pessoas, enxerga a pessoa e está acima dela. A direção mexe em todos. */
export const podeGerir = (ctx: Ctx, p: Pessoa) => !!ctx.eu.gere_pessoas && ctx.ve(p.id) && (ctx.eu.nivel === 1 || (p.nivel > ctx.eu.nivel && p.id !== ctx.eu.id))
function gerir(ctx: Ctx, id: unknown): Pessoa {
  const p = pessoa(id)
  if (!podeGerir(ctx, p)) throw new Falha(`Seu cargo não muda o cadastro de ${primeiroNome(p.nome)}`, 403)
  return p
}
const direcaoAtiva = () => numero('select count(*) from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 1 and c.nivel = 1')
function cargoPermitido(ctx: Ctx, id: unknown): Cargo {
  const c = achar(cargos().find((x) => x.id === v.id(id)), 'Cargo')
  if (ctx.eu.nivel !== 1 && c.nivel <= ctx.eu.nivel) throw new Falha(`Só alguém acima de ${ctx.eu.cargo} dá o cargo ${c.nome}`, 403)
  return c
}
function gestorPermitido(ctx: Ctx, quem: number | null, gestor: unknown): number | null {
  const g = v.idOuNada(gestor)
  if (g === null) {
    if (ctx.eu.nivel !== 1) throw new Falha('Escolha a quem essa pessoa responde')
    return null
  }
  ctx.exigirVer(g)
  const alvo = pessoa(g)
  if (!alvo.ativo) throw new Falha(`${primeiroNome(alvo.nome)} não está mais na equipe`)
  if (quem !== null && !podeResponderA(ctx.gente, quem, g)) throw new Falha(`${primeiroNome(alvo.nome)} já está abaixo dessa pessoa`, 409)
  return g
}

export const consultas = {
  equipe: (ctx: Ctx, a: { periodo?: string }) => {
    const base = hoje()
    const periodo = v.opcao(a.periodo ?? 'mes', PERIODOS, 'o período')
    const { de } = intervalo(periodo, base)
    const gente = todos<Pessoa>(`${SQL_PESSOA} where p.ativo = 1 and p.id in (${lista(ctx.vejo)}) order by c.nivel, p.nome`)
    const c = contas(gente.map((p) => p.id), de, base)
    const inicio = somar(base, -20)
    const dias = listaDias(inicio, base).filter(diaUtil)
    const mes = inicioDoMes(base)
    const doMes = contas(gente.map((p) => p.id), mes, base)
    return {
      hoje: base,
      dias,
      pessoas: gente.map((p) => {
        const abaixo = abaixoDe(ctx.gente, p.id)
        const pd = porDia(p.id, somar(base, -120))
        const pontos = pontosDe(p.id)
        const meta = metaDe(abaixo)
        const vendidoMes = somarContas(abaixo.map((i) => doMes.get(i)).filter((x): x is Conta => !!x)).vendido
        return {
          ...p,
          equipe: abaixo.length - 1,
          conta: c.get(p.id)!,
          vendidoMes,
          metaMes: meta,
          ritmo: ritmo(vendidoMes, meta, uteis(mes, base), uteis(mes, fimDoMes(base))),
          hoje: pd.get(base) ?? 0,
          dias: dias.map((d) => pd.get(d) ?? 0),
          sequencia: sequencia(pd, p.meta_dia, base).atual,
          nivelJogo: nivelDe(pontos).nivel,
          pontos,
          leads: numero("select count(*) from leads where dono_id = ? and etapa in ('novo','contato','qualificado')", p.id),
          negocios: numero("select count(*) from negocios where dono_id = ? and situacao = 'aberto'", p.id),
          ultima: um<{ em: string }>("select max(em) as em from atividades where pessoa_id = ? and tipo not in ('missao','reconhecimento')", p.id)?.em ?? null,
        }
      }),
    }
  },
  /** O perfil inteiro para quem é da linha de comando; para colegas, só a parte do jogo. */
  perfil: (ctx: Ctx, a: { id: number }) => {
    const p = pessoa(a.id)
    const base = hoje()
    const completo = p.id === ctx.eu.id || (ctx.gere && ctx.ve(p.id))
    if (!p.ativo && !completo) throw new Falha('Pessoa: não encontrei', 404)
    const pontos = pontosDe(p.id)
    const pd = porDia(p.id)
    const gestor = p.gestor_id ? um<{ id: number; nome: string; cargo: string }>('select p.id, p.nome, c.nome as cargo from pessoas p join cargos c on c.id = p.cargo_id where p.id = ?', p.gestor_id)! : null
    const reconhecimentos = todos<{ id: number; texto: string; em: string; quem: string; pontos: number }>("select a.id, a.texto, a.em, a.resultado as quem, a.pontos from atividades a where a.pessoa_id = ? and a.tipo = 'reconhecimento' order by a.em desc limit 8", p.id)
    const jogo = { ...nivelDe(pontos), pontos, sequencia: sequencia(pd, p.meta_dia, base), semana: contas([p.id], inicioDaSemana(base), base).get(p.id)!.pontos, conquistas: conquistas(p.id, p.meta, p.meta_dia), reconhecimentos }
    const publico = { id: p.id, nome: p.nome, cargo: p.cargo, nivel: p.nivel, ativo: p.ativo, entrou_em: p.entrou_em, gestor }
    if (!completo) return { completo: false as const, pessoa: publico, jogo, gere: false }

    const ids = abaixoDe(ctx.gente, p.id)
    const mes = inicioDoMes(base)
    const daEquipe = somarContas(contas(ids, mes, base).values())
    const meta = metaDe(ids)
    const inicio = inicioDaSemana(somar(base, -7 * 25))
    return {
      completo: true as const,
      pessoa: { ...publico, email: p.email, telefone: p.telefone, cargo_id: p.cargo_id, gestor_id: p.gestor_id, meta: p.meta, meta_dia: p.meta_dia, alcance: p.alcance },
      gere: podeGerir(ctx, p),
      jogo,
      missoes: missoesDe(p.id),
      hojeFeitos: pd.get(base) ?? 0,
      mes: { conta: contas([p.id], mes, base).get(p.id)!, equipe: daEquipe, meta, ritmo: ritmo(daEquipe.vendido, meta, uteis(mes, base), uteis(mes, fimDoMes(base))) },
      comissao: temComissao() ? { mes: comissaoDe(ids, mes), antes: comissaoDe(ids, somarMeses(mes, -1), mes), pct: pctDe(p.id) } : null,
      meses: meses(ids, 6),
      calor: { inicio, dias: listaDias(inicio, base).filter(diaUtil).map((d) => ({ dia: d, n: pd.get(d) ?? 0 })) },
      time: todos<{ id: number; nome: string; cargo: string }>(`select p.id, p.nome, c.nome as cargo from pessoas p join cargos c on c.id = p.cargo_id where p.gestor_id = ? and p.ativo = 1 order by c.nivel, p.nome`, p.id),
      leads: todos<{ etapa: string; n: number }>('select etapa, count(*) as n from leads where dono_id = ? group by 1', p.id),
      negocios: todos<{ id: number; empresa: string; valor: number; etapa: string; previsao: Data; mexido_em: string }>("select n.id, l.empresa, n.valor, n.etapa, n.previsao, n.mexido_em from negocios n join leads l on l.id = n.lead_id where n.dono_id = ? and n.situacao = 'aberto' order by n.valor desc limit 8", p.id),
      atividades: todos<{ id: number; tipo: string; resultado: string; texto: string; em: string; pontos: number; empresa: string | null }>('select a.id, a.tipo, a.resultado, a.texto, a.em, a.pontos, l.empresa from atividades a left join leads l on l.id = a.lead_id where a.pessoa_id = ? order by a.em desc, a.id desc limit 40', p.id),
    }
  },
  ranking: (ctx: Ctx, a: { periodo?: string }) => {
    const base = hoje()
    const periodo = v.opcao(a.periodo ?? 'semana', PERIODOS, 'o período')
    const { de, ate, antesDe, antesAte } = intervalo(periodo, base)
    const gente = todos<{ id: number; nome: string; cargo: string; gestor: string | null }>("select p.id, p.nome, c.nome as cargo, g.nome as gestor from pessoas p join cargos c on c.id = p.cargo_id left join pessoas g on g.id = p.gestor_id where p.ativo = 1 and c.alcance = 'proprio'")
    const ids = gente.map((p) => p.id)
    const [c, x] = [contas(ids, de, base), contas(ids, antesDe, antesAte)]
    const posicao = new Map([...x].sort((p, q) => q[1].pontos - p[1].pontos).map(([id], i) => [id, i + 1]))
    const tinha = [...x.values()].some((y) => y.pontos > 0)
    const vendeu = new Set(todos<{ dono_id: number }>(`select distinct dono_id from negocios where situacao = 'ganho' and fechado_em >= ? and dono_id in (${lista(ids)})`, base).map((n) => n.dono_id))
    // o tempo do céu é de todos: mostra só se a equipe está no ritmo, sem o valor
    const mes = inicioDoMes(base)
    const meta = metaDe(ids)
    const vendido = somarContas(contas(ids, mes, base).values()).vendido
    const esperado = ritmo(vendido, meta, uteis(mes, base), uteis(mes, fimDoMes(base))).esperado
    return {
      hoje: base,
      de,
      ate,
      clima: !meta ? null : vendido >= esperado ? ('limpo' as const) : vendido >= esperado * 0.75 ? ('nuvens' as const) : ('chuva' as const),
      pessoas: gente
        .map((p) => {
          const k = c.get(p.id)!
          // pontos são de todos; os números do trabalho, só de quem responde por eles
          return { ...p, pontos: k.pontos, antes: tinha ? posicao.get(p.id)! : null, nivel: nivelDe(pontosDe(p.id)).nivel, vendeuHoje: vendeu.has(p.id), conta: ctx.ve(p.id) ? k : null }
        })
        .sort((p, q) => q.pontos - p.pontos || p.nome.localeCompare(q.nome)),
      missoes: todos<{ id: number; titulo: string; metrica: string; alvo: number; premio: number; de: Data; ate: Data; equipe_de: number | null; equipe: string | null }>('select m.*, e.nome as equipe from missoes m left join pessoas e on e.id = m.equipe_de where m.ate >= ? order by m.ate, m.id', base).map((m) => {
        const quem = (m.equipe_de === null ? ids : abaixoDe(ctx.gente, m.equipe_de).filter((i) => ids.includes(i)))
        const feitos = m.de <= base ? contas(quem, m.de, m.ate) : new Map<number, Conta>()
        const conta = (i: number) => feitos.get(i)?.[m.metrica as 'vendas'] ?? 0
        return { ...m, participa: quem.length, cumpriram: quem.filter((i) => conta(i) >= m.alvo).map((i) => gente.find((g) => g.id === i)!.nome), meu: quem.includes(ctx.eu.id) ? conta(ctx.eu.id) : null }
      }),
      criaMissao: !!ctx.eu.gere_pessoas,
    }
  },
  hierarquia: (ctx: Ctx) => {
    const base = hoje()
    const gente = todos<Pessoa>(`${SQL_PESSOA} where p.ativo = 1 order by c.nivel, p.nome`)
    const mes = contas(gente.map((p) => p.id), inicioDoMes(base), base)
    const r = (ids: number[]) => ritmo(somarContas(ids.map((i) => mes.get(i)!)).vendido, metaDe(ids), uteis(inicioDoMes(base), base), uteis(inicioDoMes(base), fimDoMes(base)))
    return {
      pessoas: gente.map((p) => {
        const abaixo = abaixoDe(ctx.gente, p.id)
        const x = ctx.ve(p.id) ? r(abaixo) : null
        return { id: p.id, nome: p.nome, gestor_id: p.gestor_id, cargo: p.cargo, cargo_id: p.cargo_id, nivel: p.nivel, equipe: abaixo.length - 1, parte: x?.parte ?? null, atras: !!x && x.atras > 0, gere: podeGerir(ctx, p) }
      }),
      inativos: ctx.eu.gere_pessoas ? todos<{ id: number; nome: string; cargo: string }>(`select p.id, p.nome, c.nome as cargo from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 0 and p.id in (${lista(ctx.vejo)}) order by p.nome`) : [],
      cargos: cargos().map((c) => ({ ...c, n: numero('select count(*) from pessoas where cargo_id = ? and ativo = 1', c.id) })),
      mudaCargos: ctx.eu.nivel === 1,
      gere: !!ctx.eu.gere_pessoas,
    }
  },
}

type Ficha = { nome?: string; email?: string; telefone?: string; cargo_id?: number; gestor_id?: number | null; meta?: number; meta_dia?: number }
export const acoes = {
  'pessoa.criar': (ctx: Ctx, a: Ficha) => {
    if (!ctx.eu.gere_pessoas) throw new Falha('Seu cargo não cadastra pessoas', 403)
    const email = v.email(a.email)
    if (numero('select count(*) from pessoas where email = ?', email)) throw new Falha('Já existe alguém com esse e-mail', 409)
    const cargo = cargoPermitido(ctx, a.cargo_id)
    const senha = senhaProvisoria()
    const nome = v.texto(a.nome, 'o nome', 80)
    const id = inserir('pessoas', { nome, email, telefone: v.livre(a.telefone, 30), cargo_id: cargo.id, gestor_id: gestorPermitido(ctx, null, a.gestor_id ?? (ctx.eu.nivel === 1 ? null : ctx.eu.id)), meta: v.inteiro(a.meta ?? 0, 'a meta', 0, 100_000_000_000), meta_dia: v.inteiro(a.meta_dia ?? 15, 'a meta do dia', 1, 300), senha: guardarSenha(senha), provisoria: 1, entrou_em: hoje() })
    ctx.registrar(`Cadastrou ${nome} como ${cargo.nome}`)
    return { aviso: `${primeiroNome(nome)} entrou na equipe`, id, senha }
  },
  'pessoa.editar': (ctx: Ctx, a: Ficha & { id: number }) => {
    const p = gerir(ctx, a.id)
    const m: Record<string, string | number | null> = {}
    if (a.nome !== undefined) m.nome = v.texto(a.nome, 'o nome', 80)
    if (a.telefone !== undefined) m.telefone = v.livre(a.telefone, 30)
    if (a.email !== undefined) {
      m.email = v.email(a.email)
      if (numero('select count(*) from pessoas where email = ? and id <> ?', m.email, p.id)) throw new Falha('Já existe alguém com esse e-mail', 409)
    }
    if (a.meta !== undefined) m.meta = v.inteiro(a.meta, 'a meta', 0, 100_000_000_000)
    if (a.meta_dia !== undefined) m.meta_dia = v.inteiro(a.meta_dia, 'a meta do dia', 1, 300)
    if (a.cargo_id !== undefined && a.cargo_id !== p.cargo_id) {
      const c = cargoPermitido(ctx, a.cargo_id)
      if (p.nivel === 1 && c.nivel !== 1 && direcaoAtiva() === 1) throw new Falha('A empresa precisa de pelo menos uma pessoa na direção', 409)
      m.cargo_id = c.id
      ctx.registrar(`Mudou ${p.nome} de ${p.cargo} para ${c.nome}`)
    }
    if (a.gestor_id !== undefined && a.gestor_id !== p.gestor_id) {
      m.gestor_id = gestorPermitido(ctx, p.id, a.gestor_id)
      const g = m.gestor_id ? pessoa(m.gestor_id).nome : 'ninguém'
      ctx.registrar(`${p.nome} passou a responder a ${g}`)
    }
    atualizar('pessoas', p.id, m)
    return { aviso: m.gestor_id ? `${primeiroNome(p.nome)} agora responde a ${primeiroNome(pessoa(m.gestor_id).nome)}` : 'Cadastro atualizado' }
  },
  'pessoa.senha': (ctx: Ctx, a: { id: number }) => {
    const p = gerir(ctx, a.id)
    const senha = senhaProvisoria()
    atualizar('pessoas', p.id, { senha: guardarSenha(senha), provisoria: 1 })
    rodar('delete from sessoes where pessoa_id = ? and token <> ?', p.id, ctx.token)
    ctx.registrar(`Criou senha provisória para ${p.nome}`)
    return { aviso: 'Senha provisória criada', senha }
  },
  /** Sai da equipe sem apagar o que fez. A carteira passa para outra pessoa. */
  'pessoa.desligar': (ctx: Ctx, a: { id: number; carteira: number | null }) => {
    const p = gerir(ctx, a.id)
    if (p.id === ctx.eu.id) throw new Falha('Você não pode desligar a si mesmo', 409)
    if (p.nivel === 1 && direcaoAtiva() === 1) throw new Falha('A empresa precisa de pelo menos uma pessoa na direção', 409)
    const abertos = numero("select count(*) from negocios where dono_id = ? and situacao = 'aberto'", p.id)
    const novo = v.idOuNada(a.carteira)
    if (novo === null && abertos) throw new Falha(`Escolha quem fica com ${plural(abertos, 'negócio aberto', 'negócios abertos')}`)
    if (novo !== null) {
      if (novo === p.id) throw new Falha('Escolha outra pessoa para a carteira')
      ctx.exigirVer(novo)
      if (!pessoa(novo).ativo) throw new Falha('Escolha alguém que esteja na equipe')
    }
    rodar("update negocios set dono_id = ? where dono_id = ? and situacao = 'aberto'", novo, p.id)
    rodar('update leads set dono_id = ? where dono_id = ?', novo, p.id)
    rodar('update pessoas set gestor_id = ? where gestor_id = ?', p.gestor_id, p.id)
    rodar('update missoes set equipe_de = ? where equipe_de = ?', p.gestor_id, p.id)
    rodar("update avisos set situacao = 'encerrado', proxima_em = null where autor_id = ? and situacao <> 'encerrado'", p.id)
    atualizar('pessoas', p.id, { ativo: 0 })
    rodar('delete from sessoes where pessoa_id = ?', p.id)
    rodar('delete from contas_email where pessoa_id = ?', p.id)
    ctx.registrar(`Desligou ${p.nome}`)
    return { aviso: `${primeiroNome(p.nome)} saiu da equipe` }
  },
  'pessoa.religar': (ctx: Ctx, a: { id: number }) => {
    const p = gerir(ctx, a.id)
    atualizar('pessoas', p.id, { ativo: 1, ...(p.gestor_id && !pessoa(p.gestor_id).ativo && { gestor_id: ctx.eu.id }) })
    ctx.registrar(`Trouxe ${p.nome} de volta`)
    return { aviso: `${primeiroNome(p.nome)} voltou para a equipe` }
  },
  /** Elogio público. Vale pontos só quando vem de quem está acima, uma vez por dia. */
  'pessoa.reconhecer': (ctx: Ctx, a: { id: number; texto: string }) => {
    const p = pessoa(a.id)
    if (!p.ativo) throw new Falha('Essa pessoa não está mais na equipe', 409)
    if (p.id === ctx.eu.id) throw new Falha('O reconhecimento precisa vir de outra pessoa', 409)
    const texto = v.texto(a.texto, 'o motivo', 240)
    const ja = numero("select count(*) from atividades where pessoa_id = ? and tipo = 'reconhecimento' and resultado = ? and em >= ?", p.id, ctx.eu.nome, hoje())
    if (ja) throw new Falha(`Você já reconheceu ${primeiroNome(p.nome)} hoje`, 409)
    const acima = ctx.gere && ctx.ve(p.id) && p.nivel > ctx.eu.nivel
    inserir('atividades', { pessoa_id: p.id, tipo: 'reconhecimento', resultado: ctx.eu.nome, texto, pontos: acima ? PONTOS_RECONHECIMENTO : 0, em: agora() })
    return { aviso: acima ? `${primeiroNome(p.nome)} ganhou ${PONTOS_RECONHECIMENTO} pontos` : 'Reconhecimento enviado' }
  },
  'cargo.salvar': (ctx: Ctx, a: Partial<Cargo>) => {
    if (ctx.eu.nivel !== 1) throw new Falha('Só a direção muda os cargos', 403)
    const m = { nome: v.texto(a.nome, 'o nome do cargo', 40), nivel: v.inteiro(a.nivel, 'o nível', 1, 9), alcance: v.opcao(a.alcance, ALCANCES, 'o que o cargo enxerga'), gere_pessoas: Number(!!a.gere_pessoas), publica_avisos: Number(!!a.publica_avisos), distribui_leads: Number(!!a.distribui_leads) }
    if (numero('select count(*) from cargos where nome = ? and id <> ?', m.nome, a.id ?? 0)) throw new Falha('Já existe um cargo com esse nome', 409)
    if (a.id) {
      const c = achar(cargos().find((x) => x.id === a.id), 'Cargo')
      if (c.nivel === 1 && (m.nivel !== 1 || m.alcance !== 'empresa' || !m.gere_pessoas) && numero('select count(*) from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 1 and c.nivel = 1 and c.id <> ?', c.id) === 0) throw new Falha('A direção precisa enxergar todos e cuidar da equipe', 409)
      atualizar('cargos', c.id, m)
    } else inserir('cargos', m)
    ctx.registrar(`Salvou o cargo ${m.nome}`)
    return { aviso: `Cargo ${m.nome} salvo` }
  },
  'cargo.apagar': (ctx: Ctx, a: { id: number }) => {
    if (ctx.eu.nivel !== 1) throw new Falha('Só a direção muda os cargos', 403)
    const n = numero('select count(*) from pessoas where cargo_id = ?', v.id(a.id))
    if (n) throw new Falha(`${plural(n, 'pessoa usa', 'pessoas usam')} esse cargo. Mude o cargo delas antes`, 409)
    rodar('delete from cargos where id = ?', v.id(a.id))
    return { aviso: 'Cargo apagado' }
  },
  'missao.criar': (ctx: Ctx, a: { titulo: string; metrica: string; alvo: number; premio: number; de: string; ate: string; equipe_de?: number | null }) => {
    if (!ctx.eu.gere_pessoas) throw new Falha('Seu cargo não cria missões', 403)
    const [de, ate] = [v.dia(a.de, 'o começo'), v.dia(a.ate, 'o fim')]
    if (ate < de || ate < hoje()) throw new Falha('O fim da missão precisa vir depois do começo')
    const equipe = v.idOuNada(a.equipe_de) ?? (ctx.eu.alcance === 'empresa' ? null : ctx.eu.id)
    if (equipe) ctx.exigirVer(equipe)
    inserir('missoes', { titulo: v.texto(a.titulo, 'o nome da missão', 80), metrica: v.opcao(a.metrica, METRICAS.map((m) => m.id), 'o que conta'), alvo: v.inteiro(a.alvo, 'a quantidade', 1, 100_000), premio: v.inteiro(a.premio, 'os pontos', 1, 1000), de, ate, equipe_de: equipe, autor_id: ctx.eu.id })
    return { aviso: 'Missão criada' }
  },
  'missao.encerrar': (ctx: Ctx, a: { id: number }) => {
    const m = achar(um<{ id: number; autor_id: number }>('select id, autor_id from missoes where id = ?', v.id(a.id)), 'Missão')
    if (!ctx.eu.gere_pessoas || (m.autor_id !== ctx.eu.id && ctx.eu.alcance !== 'empresa')) throw new Falha('Só quem criou encerra a missão', 403)
    rodar('delete from missoes where id = ?', m.id)
    return { aviso: 'Missão encerrada. Quem já cumpriu mantém os pontos' }
  },
}
export { registrar }
