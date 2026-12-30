/** Propostas comerciais. A tela mostra a folha e o navegador salva em PDF: nada sai daqui sozinho. */
import { type Data, agora, hoje, somar } from '../shared/datas.ts'
import { reaisCurto } from '../shared/numeros.ts'
import { type ItemProposta, numeroProposta, somarProposta } from '../shared/proposta.ts'
import { ajustar, ajuste } from './ajustes.ts'
import { atualizar, inserir, rodar, todos, um } from './bd.ts'
import { registrar } from './jogo.ts'
import { temMarca } from './planos.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha, achar } from './validar.ts'

type Linha = { id: number; negocio_id: number; autor_id: number; itens: string; desconto: number; validade: Data; condicoes: string; observacoes: string; situacao: 'rascunho' | 'enviada'; enviada_em: string | null; criada_em: string; lead_id: number; dono_id: number; aberto: number; etapa: string }
const SQL = "select p.*, n.lead_id, n.dono_id, n.etapa, n.situacao = 'aberto' as aberto from propostas p join negocios n on n.id = p.negocio_id"
const abrir = (ctx: Ctx, id: unknown) => {
  const p = achar(um<Linha>(`${SQL} where p.id = ?`, v.id(id)), 'Proposta')
  ctx.exigirVer(p.dono_id)
  return { ...p, itens: JSON.parse(p.itens) as ItemProposta[] }
}
const rascunho = (ctx: Ctx, id: unknown) => {
  const p = abrir(ctx, id)
  if (p.situacao !== 'rascunho') throw new Falha('Essa proposta já foi enviada. Faça uma cópia para mudar', 409)
  if (!p.aberto) throw new Falha('Esse negócio já foi fechado', 409)
  return p
}
export const propostasDe = (negocio: number) => todos<{ id: number; itens: string; desconto: number; situacao: string; validade: Data; criada_em: string }>('select id, itens, desconto, situacao, validade, criada_em from propostas where negocio_id = ? order by id desc', negocio).map(({ itens, ...p }) => ({ ...p, numero: numeroProposta(p.id), total: somarProposta(JSON.parse(itens), p.desconto).total }))

function lerItens(x: unknown): ItemProposta[] {
  if (!Array.isArray(x) || x.length > 60) throw new Falha('Confira os itens da proposta')
  return x.map((i, k) => {
    const qtd = Math.round(Number(i?.qtd) * 100) / 100
    if (!(qtd > 0 && qtd <= 1_000_000)) throw new Falha(`Confira a quantidade do item ${k + 1}`)
    return { nome: v.livre(i.nome, 300), qtd, preco: v.inteiro(i.preco, `o preço do item ${k + 1}`, 0, 100_000_000_000) }
  })
}
export const consultas = {
  proposta: (ctx: Ctx, a: { id: number }) => {
    const p = abrir(ctx, a.id)
    const pro = temMarca()
    const marca = ajuste('marca')
    return {
      ...p,
      aberto: !!p.aberto,
      numero: numeroProposta(p.id),
      cliente: um<{ empresa: string; cnpj: string | null; contato: string; endereco: string; cidade: string; uf: string; email: string; telefone: string }>('select empresa, cnpj, contato, endereco, cidade, uf, email, telefone from leads where id = ?', p.lead_id)!,
      vendedor: um<{ nome: string; email: string; telefone: string }>('select nome, email, telefone from pessoas where id = ?', p.dono_id)!,
      marca: { nome: um<{ nome: string }>('select nome from empresa')!.nome, dados: marca.dados, logo: pro ? marca.logo : '', cor: pro ? marca.cor : '#3a414c' },
      pro,
      direcao: ctx.eu.nivel === 1,
    }
  },
}
export const acoes = {
  'proposta.criar': (ctx: Ctx, a: { negocio: number }) => {
    const n = achar(um<{ id: number; titulo: string; valor: number; dono_id: number; situacao: string }>('select id, titulo, valor, dono_id, situacao from negocios where id = ?', v.id(a.negocio)), 'Negócio')
    ctx.exigirVer(n.dono_id)
    if (n.situacao !== 'aberto') throw new Falha('Esse negócio já foi fechado', 409)
    // o texto das condições costuma se repetir: começa pelo da última proposta desta pessoa
    const ultima = um<{ condicoes: string }>("select condicoes from propostas where autor_id = ? and condicoes <> '' order by id desc limit 1", ctx.eu.id)
    const id = inserir('propostas', { negocio_id: n.id, autor_id: ctx.eu.id, itens: JSON.stringify([{ nome: n.titulo, qtd: 1, preco: n.valor }]), validade: somar(hoje(), 15), condicoes: ultima?.condicoes ?? '', criada_em: agora() })
    return { aviso: '', id }
  },
  'proposta.salvar': (ctx: Ctx, a: { id: number; itens: ItemProposta[]; desconto: number; validade: string; condicoes: string; observacoes: string }) => {
    const p = rascunho(ctx, a.id)
    const itens = lerItens(a.itens)
    const desconto = v.inteiro(a.desconto, 'o desconto', 0, 100_000_000_000)
    if (desconto > somarProposta(itens).soma) throw new Falha('O desconto passou do total')
    atualizar('propostas', p.id, { itens: JSON.stringify(itens), desconto, validade: v.dia(a.validade, 'a validade'), condicoes: v.livre(a.condicoes, 2000), observacoes: v.livre(a.observacoes, 2000) })
    return { aviso: '' }
  },
  /** A pessoa mandou o PDF. O negócio passa a valer o total da proposta. */
  'proposta.enviada': (ctx: Ctx, a: { id: number }) => {
    const p = rascunho(ctx, a.id)
    const { total } = somarProposta(p.itens, p.desconto)
    if (!total) throw new Falha('Coloque pelo menos um item com preço')
    if (p.itens.some((i) => !i.nome)) throw new Falha('Há item sem descrição')
    if (p.validade < hoje()) throw new Falha('A validade já passou')
    atualizar('propostas', p.id, { situacao: 'enviada', enviada_em: agora() })
    atualizar('negocios', p.negocio_id, { valor: total, mexido_em: agora(), ...(p.etapa === 'diagnostico' && { etapa: 'proposta' }) })
    const festa = registrar({ pessoa: ctx.eu.id, tipo: 'proposta', lead: p.lead_id, negocio: p.negocio_id, texto: `Proposta ${numeroProposta(p.id)}, ${reaisCurto(total)}` })
    return { aviso: 'Proposta registrada como enviada', festa }
  },
  'proposta.copiar': (ctx: Ctx, a: { id: number }) => {
    const p = abrir(ctx, a.id)
    if (!p.aberto) throw new Falha('Esse negócio já foi fechado', 409)
    const id = inserir('propostas', { negocio_id: p.negocio_id, autor_id: ctx.eu.id, itens: JSON.stringify(p.itens), desconto: p.desconto, validade: somar(hoje(), 15), condicoes: p.condicoes, observacoes: p.observacoes, criada_em: agora() })
    return { aviso: 'Cópia pronta para mudar', id }
  },
  'proposta.apagar': (ctx: Ctx, a: { id: number }) => {
    const p = abrir(ctx, a.id)
    if (p.situacao !== 'rascunho') throw new Falha('Proposta enviada fica guardada', 409)
    rodar('delete from propostas where id = ?', p.id)
    return { aviso: 'Rascunho apagado' }
  },
  'empresa.marca': (ctx: Ctx, a: { logo?: string; cor?: string; dados?: string }) => {
    if (ctx.eu.nivel !== 1) throw new Falha('Só a direção muda a marca', 403)
    if ((a.logo || a.cor !== undefined) && !temMarca()) throw new Falha('Logo e cor nas propostas fazem parte do plano Pro', 403)
    const m = ajuste('marca')
    if (a.logo !== undefined) {
      if (a.logo && (typeof a.logo !== 'string' || a.logo.length > 600_000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.logo))) throw new Falha('Use uma imagem PNG ou JPG menor')
      m.logo = a.logo
    }
    if (a.cor !== undefined) {
      if (!/^#[0-9a-f]{6}$/i.test(String(a.cor))) throw new Falha('Confira a cor')
      m.cor = a.cor
    }
    if (a.dados !== undefined) m.dados = v.livre(a.dados, 400)
    ajustar('marca', m)
    return { aviso: 'Marca salva' }
  },
}
