import { hoje } from '../shared/datas.ts'
import { emArvore } from '../shared/hierarquia.ts'
import { nivelDe, sequencia } from '../shared/jogo.ts'
import { semAcento } from '../shared/numeros.ts'
import { atualizar, lista, numero, rodar, todos, um } from './bd.ts'
import { ajuste } from './ajustes.ts'
import { naoLidos } from './avisos.ts'
import { pontosDe, porDia } from './jogo.ts'
import { temMarca } from './planos.ts'
import { paraVoltar } from './clientes.ts'
import { reunioesDeHoje } from './reunioes.ts'
import { cadencia, visiveis } from './leads.ts'
import { type Ctx, confere, guardarSenha } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'

export const consultas = {
  eu: (ctx: Ctx) => {
    const { eu } = ctx
    const gente = todos<{ id: number; nome: string; gestor_id: number | null; cargo: string; nivel: number; alcance: string }>(`select p.id, p.nome, p.gestor_id, c.nome as cargo, c.nivel, c.alcance from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 1 and p.id in (${lista(ctx.vejo)}) order by c.nivel, p.nome`)
    const pontos = pontosDe(eu.id)
    const pd = porDia(eu.id)
    return {
      id: eu.id, nome: eu.nome, email: eu.email, cargo: eu.cargo, nivel: eu.nivel, alcance: eu.alcance, provisoria: !!eu.provisoria, meta_dia: eu.meta_dia,
      gere: ctx.gere, pessoas: !!eu.gere_pessoas, publica: !!eu.publica_avisos, distribui: !!eu.distribui_leads,
      empresa: um<{ nome: string; exemplo: number }>('select nome, exemplo from empresa')!,
      equipe: emArvore(gente).map((p) => ({ id: p.id, nome: p.nome, cargo: p.cargo, prof: p.nivel, ponta: p.alcance === 'proprio' })),
      avisos: naoLidos(eu.id),
      fila: numero("select count(*) from leads where dono_id = ? and etapa in ('novo','contato','qualificado') and proximo_em <= ?", eu.id, hoje()),
      reunioes: reunioesDeHoje(ctx, eu.id).length,
      voltar: paraVoltar(ctx, eu.id),
      jogo: { ...nivelDe(pontos), pontos, sequencia: sequencia(pd, eu.meta_dia, hoje()).atual, hoje: pd.get(hoje()) ?? 0 },
    }
  },
  buscar: (ctx: Ctx, a: { q: string }) => {
    const q = v.livre(a.q, 60)
    if (q.length < 2) return { leads: [], negocios: [], pessoas: [] }
    const c = `%${q}%`
    const s = semAcento(q)
    return {
      leads: todos<{ id: number; empresa: string; cidade: string; etapa: string; segmento: string }>(`select l.id, l.empresa, l.cidade, l.etapa, l.segmento from leads l where ${visiveis(ctx)} and (l.empresa like ? or l.contato like ? or l.telefone like ?) order by l.mexido_em desc limit 7`, c, c, c),
      negocios: todos<{ id: number; empresa: string; valor: number; situacao: string }>(`select n.id, l.empresa, n.valor, n.situacao from negocios n join leads l on l.id = n.lead_id where n.dono_id in (${lista(ctx.vejo)}) and (l.empresa like ? or n.titulo like ?) order by n.situacao = 'aberto' desc, n.mexido_em desc limit 5`, c, c),
      pessoas: todos<{ id: number; nome: string; cargo: string }>('select p.id, p.nome, c.nome as cargo from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 1 order by c.nivel, p.nome').filter((p) => semAcento(p.nome).includes(s)).slice(0, 5),
    }
  },
  empresa: (ctx: Ctx) => ({
    nome: um<{ nome: string }>('select nome from empresa')!.nome,
    muda: ctx.eu.nivel === 1,
    marca: ajuste('marca'),
    pro: temMarca(),
    comissao: ctx.eu.nivel === 1 ? ajuste('comissao') : null,
    cadencia: cadencia(),
    contagem: { pessoas: numero('select count(*) from pessoas where ativo = 1'), leads: numero('select count(*) from leads'), negocios: numero('select count(*) from negocios') },
    historico: ctx.eu.alcance === 'empresa' ? todos<{ id: number; em: string; texto: string; quem: string | null }>('select h.id, h.em, h.texto, p.nome as quem from historico h left join pessoas p on p.id = h.pessoa_id order by h.id desc limit 40') : [],
  }),
}

export const acoes = {
  'conta.senha': (ctx: Ctx, a: { atual: string; nova: string }) => {
    const p = um<{ senha: string | null }>('select senha from pessoas where id = ?', ctx.eu.id)!
    if (!confere(String(a.atual ?? ''), p.senha)) throw new Falha('A senha atual não confere', 403)
    atualizar('pessoas', ctx.eu.id, { senha: guardarSenha(a.nova), provisoria: 0 })
    rodar('delete from sessoes where pessoa_id = ? and token <> ?', ctx.eu.id, ctx.token)
    return { aviso: 'Senha trocada' }
  },
  'empresa.nome': (ctx: Ctx, a: { nome: string }) => {
    if (ctx.eu.nivel !== 1) throw new Falha('Só a direção muda os dados da empresa', 403)
    rodar('update empresa set nome = ?', v.texto(a.nome, 'o nome da empresa', 80))
    return { aviso: 'Nome salvo' }
  },
}
