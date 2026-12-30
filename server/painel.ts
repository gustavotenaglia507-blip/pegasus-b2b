import { DIAS_PARADO, ETAPAS_NEGOCIO, etapaNegocio, type EtapaNegocio } from '../shared/comercial.ts'
import { type Data, type Periodo, PERIODOS, diaUtil, fimDoMes, hoje, hora, inicioDoMes, intervalo, listaDias, somar, uteis } from '../shared/datas.ts'
import { ritmo } from '../shared/jogo.ts'
import { plural, reaisCurto } from '../shared/numeros.ts'
import { lista, numero, todos } from './bd.ts'
import { contas, metaDe, somarContas } from './jogo.ts'
import { visiveis } from './leads.ts'
import { paraVoltar } from './clientes.ts'
import { reunioesDeHoje, semDesfecho } from './reunioes.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'

/** A meta é mensal: a semana pega a parte dela em dias úteis e o trimestre soma três meses. */
export function metaDoPeriodo(meta: number, p: Periodo, base: Data): number {
  if (p === 'mes') return meta
  if (p === 'trimestre') return meta * 3
  const { de } = intervalo('semana', base)
  return Math.round((meta * 5) / Math.max(1, uteis(inicioDoMes(de), fimDoMes(de))))
}

export const consultas = {
  painel: (ctx: Ctx, a: { pessoa?: number | null; periodo?: string }) => {
    const periodo = v.opcao(a.periodo ?? 'mes', PERIODOS, 'o período')
    const ids = ctx.foco(a.pessoa)
    const em = lista(ids)
    const base = hoje()
    const { de, ate, antesDe, antesAte } = intervalo(periodo, base)
    const meta = metaDoPeriodo(metaDe(ids), periodo, base)

    const vendasPorDia = (x: Data, y: Data) => new Map(todos<{ dia: Data; total: number }>(`select substr(fechado_em,1,10) as dia, sum(valor) as total from negocios where situacao = 'ganho' and dono_id in (${em}) and fechado_em >= ? and fechado_em < ? group by 1`, x, somar(y, 1)).map((d) => [d.dia, d.total]))
    /** Soma corrida, um ponto por dia útil; venda de fim de semana entra no próximo ponto. */
    const curva = (x: Data, y: Data, corte: Data) => {
      const mapa = vendasPorDia(x, y)
      let total = 0
      const l: { dia: Data; total: number | null }[] = []
      for (const dia of listaDias(x, y)) {
        total += mapa.get(dia) ?? 0
        if (diaUtil(dia)) l.push({ dia, total: dia <= corte ? total : null })
        else if (l.length && dia === y && dia <= corte) l[l.length - 1].total = total
      }
      return l
    }
    const passados = uteis(de, base)
    const dias = uteis(de, ate)
    const agora = contas(ids, de, base)
    const soma = somarContas(agora.values())
    // compara com o mesmo pedaço do período anterior
    const antesCorte = periodo === 'semana' ? somar(base, -7) : listaDias(antesDe, antesAte).filter(diaUtil)[Math.max(0, passados - 1)] ?? antesAte
    const antes = somarContas(contas(ids, antesDe, antesCorte).values())
    const perdidos = numero(`select count(*) from negocios where situacao = 'perdido' and dono_id in (${em}) and fechado_em >= ? and fechado_em < ?`, de, somar(ate, 1))
    const perdidosAntes = numero(`select count(*) from negocios where situacao = 'perdido' and dono_id in (${em}) and fechado_em >= ? and fechado_em < ?`, antesDe, somar(antesCorte, 1))
    const ciclo = (x: Data, y: Data) => Math.round(numero(`select coalesce(avg(julianday(fechado_em) - julianday(criado_em)),0) from negocios where situacao = 'ganho' and dono_id in (${em}) and fechado_em >= ? and fechado_em < ?`, x, somar(y, 1)))

    const abertos = todos<{ etapa: EtapaNegocio; n: number; total: number }>(`select etapa, count(*) as n, sum(valor) as total from negocios where situacao = 'aberto' and dono_id in (${em}) group by 1`)
    const tocados = numero(`select count(distinct lead_id) from atividades where pessoa_id in (${em}) and tipo in ('ligacao','whatsapp','email') and em >= ? and em < ?`, de, somar(ate, 1))
    const responderam = numero(`select count(distinct lead_id) from atividades where pessoa_id in (${em}) and tipo in ('ligacao','whatsapp','email') and resultado in ('conversou','interessado') and em >= ? and em < ?`, de, somar(ate, 1))
    const viraram = numero(`select count(*) from negocios where dono_id in (${em}) and criado_em >= ? and criado_em < ?`, de, somar(ate, 1))

    const q = a.pessoa ? `?pessoa=${Number(a.pessoa)}` : ''
    const atencao: { chave: string; n: number; titulo: string; texto: string; rota: string; critico: boolean; acao: string }[] = []
    const por = (chave: string, n: number, titulo: string, texto: string, rota: string, acao: string, critico = false) => n > 0 && atencao.push({ chave, n, titulo, texto, rota, critico, acao })
    const meus = visiveis(ctx, a.pessoa ?? null)
    const fila = (cond: string) => numero(`select count(*) from leads l where l.dono_id in (${em}) and l.etapa in ('novo','contato','qualificado') and ${cond}`, base)
    const vencidos = todos<{ n: number; total: number }>(`select count(*) as n, coalesce(sum(valor),0) as total from negocios where situacao = 'aberto' and dono_id in (${em}) and previsao < ?`, base)[0]
    const semana = todos<{ n: number; total: number }>(`select count(*) as n, coalesce(sum(valor),0) as total from negocios where situacao = 'aberto' and etapa = 'fechamento' and dono_id in (${em}) and previsao between ? and ?`, base, somar(base, 7))[0]
    const parados = todos<{ n: number; total: number }>(`select count(*) as n, coalesce(sum(valor),0) as total from negocios where situacao = 'aberto' and dono_id in (${em}) and mexido_em < ?`, somar(base, -DIAS_PARADO))[0]
    const atrasados = fila('l.proximo_em < ?')
    const reunioes = reunioesDeHoje(ctx, a.pessoa ?? null)
    const abertas = semDesfecho(ctx, a.pessoa ?? null).length
    por('reunioes', reunioes.length, plural(reunioes.length, 'reunião hoje', 'reuniões hoje'), reunioes[0] ? `${reunioes[0].empresa} às ${hora(reunioes[0].em)}` : '', `/agenda${q}`, 'Preparar')
    por('desfecho', abertas, plural(abertas, 'reunião sem resultado', 'reuniões sem resultado'), 'Diga como terminou', `/agenda${q}`, 'Registrar', true)
    por('fila', fila('l.proximo_em <= ?'), plural(fila('l.proximo_em <= ?'), 'lead para falar hoje', 'leads para falar hoje'), atrasados ? `${plural(atrasados, 'estava combinado', 'estavam combinados')} para antes` : 'Todos em dia', `/prospeccao${q}`, 'Prospectar', atrasados > 0)
    por('fechar', semana.n, `${plural(semana.n, 'negócio fecha', 'negócios fecham')} em 7 dias`, `${reaisCurto(semana.total)} em Fechamento`, `/vendas${q}`, 'Ver')
    por('parados', parados.n, `${plural(parados.n, 'negócio parado', 'negócios parados')}`, `${reaisCurto(parados.total)} há mais de ${DIAS_PARADO} dias sem conversa`, `/vendas${q}`, 'Retomar', true)
    por('vencidos', vencidos.n, `${plural(vencidos.n, 'previsão vencida', 'previsões vencidas')}`, `${reaisCurto(vencidos.total)} para remarcar`, `/vendas${q}`, 'Remarcar', true)
    const voltar = paraVoltar(ctx, a.pessoa ?? null)
    por('voltar', voltar, plural(voltar, 'cliente para procurar', 'clientes para procurar'), 'Já compraram e podem comprar de novo', `/clientes${q}`, 'Ver')
    if (ctx.eu.distribui_leads && !a.pessoa) {
      const n = numero('select count(*) from leads where dono_id is null')
      por('semdono', n, plural(n, 'lead sem dono', 'leads sem dono'), 'Ninguém está procurando essas empresas', '/leads?dono=sem', 'Distribuir')
    }

    // só para quem dirige, e só até a empresa engrenar
    const passos = ctx.eu.alcance === 'empresa' && ctx.eu.gere_pessoas && !a.pessoa ? [
      { titulo: 'Cadastre a equipe', texto: 'Cargo, gestor e meta de cada pessoa. O sistema cria a senha provisória.', rota: '/hierarquia', acao: 'Cadastrar', feito: numero('select count(*) from pessoas where ativo = 1') > 1 },
      { titulo: 'Traga os primeiros leads', texto: 'Busque empresas reais por ramo e cidade, ou importe a sua planilha.', rota: '/prospeccao?aba=empresas', acao: 'Buscar', feito: numero('select count(*) from leads') > 0 },
      { titulo: 'Ajuste o texto da abordagem', texto: 'A cadência define o canal, o dia e a mensagem de cada tentativa.', rota: '/prospeccao?aba=cadencia', acao: 'Ver cadência', feito: numero("select count(*) from atividades where tipo in ('ligacao','whatsapp','email')") > 0 },
      { titulo: 'Agende o aviso da semana', texto: 'Um horário fixo para a equipe abrir a semana junto.', rota: '/avisos', acao: 'Agendar', feito: numero("select count(*) from avisos where publico <> 'eu'") > 0 },
    ] : []

    const metaMes = new Map(todos<{ id: number; meta: number; nome: string }>(`select id, meta, nome from pessoas where ativo = 1 and meta > 0 and id in (${em})`).map((p) => [p.id, p]))
    return {
      hoje: base,
      passos: passos.some((x) => !x.feito) ? passos : [],
      periodo: { id: periodo, de, ate },
      meta,
      vendido: soma.vendido,
      ritmo: ritmo(soma.vendido, meta, passados, dias),
      faltam: Math.max(0, dias - passados),
      curva: curva(de, ate, base),
      antes: curva(antesDe, antesAte, antesAte),
      numeros: {
        vendas: [soma.vendas, antes.vendas],
        ticket: [soma.vendas ? soma.vendido / soma.vendas : 0, antes.vendas ? antes.vendido / antes.vendas : 0],
        conversas: [soma.conversas, antes.conversas],
        ganho: [soma.vendas + perdidos ? soma.vendas / (soma.vendas + perdidos) : 0, antes.vendas + perdidosAntes ? antes.vendas / (antes.vendas + perdidosAntes) : 0],
        ciclo: [ciclo(de, ate), ciclo(antesDe, antesCorte)],
      },
      funil: [
        { nome: 'Procuradas', n: tocados },
        { nome: 'Responderam', n: responderam },
        { nome: 'Qualificadas', n: soma.qualificados },
        { nome: 'Viraram negócio', n: viraram },
        { nome: 'Compraram', n: soma.vendas },
      ],
      abertos: ETAPAS_NEGOCIO.map((e) => ({ id: e.id, nome: e.nome, n: 0, total: 0, ...abertos.find((x) => x.etapa === e.id) })),
      provavel: Math.round(abertos.reduce((s, x) => s + x.total * etapaNegocio(x.etapa).chance, 0)),
      atencao,
      leads: numero(`select count(*) from leads l where ${meus}`),
      equipe: [...metaMes.values()].map((p) => ({ id: p.id, nome: p.nome, meta: metaDoPeriodo(p.meta, periodo, base), vendido: agora.get(p.id)?.vendido ?? 0, conversas: agora.get(p.id)?.conversas ?? 0 })).sort((x, y) => y.vendido / y.meta - x.vendido / x.meta),
    }
  },
}
