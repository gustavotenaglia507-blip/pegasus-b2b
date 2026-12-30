/** Cria a empresa de exemplo (tudo fictício) ou começa uma de verdade, vazia. */
import { CADENCIA_PADRAO, type Canal, type EtapaNegocio, MOTIVOS_PERDA, type Resultado } from '../shared/comercial.ts'
import { type Data, agora, diaDaSemana, diaUtil, hoje, inicioDaSemana, inicioDoMes, fimDoMes, listaDias, paraMomento, proximoUtil, somar, somarMeses } from '../shared/datas.ts'
import { proximaSaida, type Repeticao, type Publico } from '../shared/avisos.ts'
import { PONTOS, PONTOS_CONVERSA, conquistasDe, pontosDaVenda } from '../shared/jogo.ts'
import { reaisCurto, semAcento } from '../shared/numeros.ts'
import { MOTIVOS_VOLTA } from '../shared/clientes.ts'
import { ajustar } from './ajustes.ts'
import { criarEsquema, esvaziar, inserir, numero, rodar, todos, transacao, um } from './bd.ts'
import { conferir, medidas } from './jogo.ts'
import { guardarSenha } from './sessao.ts'
import * as v from './validar.ts'

const CARGOS = [
  { id: 1, nome: 'Direção', nivel: 1, alcance: 'empresa', gere_pessoas: 1, publica_avisos: 1, distribui_leads: 1 },
  { id: 2, nome: 'Gerência', nivel: 2, alcance: 'empresa', gere_pessoas: 1, publica_avisos: 1, distribui_leads: 1 },
  { id: 3, nome: 'Supervisão', nivel: 3, alcance: 'equipe', gere_pessoas: 1, publica_avisos: 1, distribui_leads: 1 },
  { id: 4, nome: 'Consultoria', nivel: 4, alcance: 'proprio', gere_pessoas: 0, publica_avisos: 0, distribui_leads: 0 },
]
export function comecar(a: Record<string, unknown>, copiar: () => unknown): number {
  const m = { empresa: v.texto(a.empresa, 'o nome da empresa', 80), nome: v.texto(a.nome, 'o seu nome', 80), email: v.email(a.email), senha: guardarSenha(String(a.senha ?? '')) }
  copiar()
  return transacao(() => {
    esvaziar()
    inserir('empresa', { id: 1, nome: m.empresa, exemplo: 0, cadencia: JSON.stringify(CADENCIA_PADRAO), criada_em: agora() })
    for (const c of CARGOS) inserir('cargos', c)
    return inserir('pessoas', { nome: m.nome, email: m.email, senha: m.senha, cargo_id: 1, gestor_id: null, entrou_em: hoje() })
  })
}

// ---------- acaso com semente fixa: o exemplo sai igual toda vez ----------
let s = 20260412
const acaso = () => {
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const entre = (a: number, b: number) => a + acaso() * (b - a)
const int = (a: number, b: number) => Math.floor(entre(a, b + 1))
const um_de = <T>(l: readonly T[]) => l[Math.floor(acaso() * l.length)]
const peso = <T>(l: readonly [T, number][]): T => {
  let x = acaso() * l.reduce((t, [, p]) => t + p, 0)
  for (const [k, p] of l) if ((x -= p) <= 0) return k
  return l[l.length - 1][0]
}

const SEGMENTOS: [string, string[]][] = [
  ['Supermercados', ['Mercado', 'Supermercado', 'Empório']],
  ['Farmácias', ['Farmácia', 'Drogaria']],
  ['Autopeças', ['Autopeças', 'Auto Center']],
  ['Materiais de construção', ['Casa e Obra', 'Depósito', 'Construmais']],
  ['Restaurantes', ['Restaurante', 'Cantina', 'Churrascaria']],
  ['Moda e vestuário', ['Loja', 'Ateliê', 'Boutique']],
  ['Pet shops', ['Pet', 'Agropet']],
  ['Distribuidoras', ['Distribuidora', 'Atacado']],
  ['Papelarias', ['Papelaria', 'Livraria']],
  ['Clínicas', ['Clínica', 'Odonto']],
]
const NOMES = ['Aroeira', 'Bela Vista', 'Boa Safra', 'Campo Novo', 'Cedro', 'Central', 'Colina', 'Dois Irmãos', 'Do Vale', 'Estação', 'Estrela', 'Figueira', 'Flor do Sul', 'Fonte Clara', 'Girassol', 'Horizonte', 'Ipê Amarelo', 'Jacarandá', 'Jardim', 'Lagoa Azul', 'Laranjeiras', 'Mirante', 'Monte Alto', 'Nova Era', 'Ouro Verde', 'Paineiras', 'Pedra Branca', 'Pinheiral', 'Ponto Certo', 'Praça Nove', 'Primavera', 'Recanto', 'Ribeirinha', 'Rio Manso', 'Santa Clara', 'São Bento', 'Serra Alta', 'Sol Nascente', 'Terra Boa', 'Três Marias', 'União', 'Vila Rica', 'Vista Alegre', 'Zona Norte']
const LUGARES: [string, string, number][] = [['Campinas', 'SP', 19], ['São Paulo', 'SP', 11], ['Sorocaba', 'SP', 15], ['Ribeirão Preto', 'SP', 16], ['Jundiaí', 'SP', 11], ['Curitiba', 'PR', 41], ['Londrina', 'PR', 43], ['Joinville', 'SC', 47], ['Belo Horizonte', 'MG', 31], ['Uberlândia', 'MG', 34], ['Goiânia', 'GO', 62], ['Porto Alegre', 'RS', 51]]
const PRENOMES = ['Adriana', 'André', 'Beatriz', 'Carlos', 'Célia', 'Daniel', 'Débora', 'Edson', 'Fabiana', 'Fernando', 'Gilberto', 'Heloísa', 'Ivan', 'Janaína', 'João', 'Leandro', 'Márcia', 'Mauro', 'Neide', 'Paulo', 'Regina', 'Roberto', 'Sandra', 'Sérgio', 'Tânia', 'Vanessa', 'Wagner']
const SOBRENOMES = ['Alencar', 'Barros', 'Cardoso', 'Duarte', 'Esteves', 'Farias', 'Guedes', 'Jardim', 'Lacerda', 'Machado', 'Neves', 'Pacheco', 'Queiroz', 'Ramires', 'Siqueira', 'Teles', 'Vargas']
const PAPEIS = ['Sócio', 'Gerente', 'Compras', 'Administrativo', 'Dono']
const NOTAS_CONVERSA = ['Pediu para ligar depois do almoço.', 'Usa planilha e perde tempo no fechamento.', 'Vai falar com o sócio.', 'Quer ver funcionando em duas lojas.', 'Troca de sistema prevista para o começo do ano.', 'Gostou, mas pediu preço por escrito.', 'O contador indicou outro sistema.', 'Tem 3 caixas e um estoque.']
const TITULOS = ['Gestão de loja', 'Gestão e caixa', 'Pacote multiloja', 'Controle de estoque', 'Gestão completa']
const PROXIMOS = ['Enviar proposta revisada', 'Confirmar número de caixas', 'Marcar demonstração', 'Falar com o financeiro deles', 'Cobrar retorno da diretoria', 'Mandar contrato']

const GENTE: { id: number; nome: string; cargo: number; gestor: number | null; meta?: number; forca?: number; volume?: number }[] = [
  { id: 1, nome: 'Helena Prado', cargo: 1, gestor: null },
  { id: 2, nome: 'Marcos Vilela', cargo: 2, gestor: 1 },
  { id: 3, nome: 'Renata Sato', cargo: 2, gestor: 1 },
  { id: 4, nome: 'Caio Bastos', cargo: 3, gestor: 2 },
  { id: 5, nome: 'Lívia Moura', cargo: 3, gestor: 2 },
  { id: 6, nome: 'Otávio Reis', cargo: 3, gestor: 3 },
  { id: 7, nome: 'Ana Ribeiro', cargo: 4, gestor: 4, meta: 75, forca: 1.35, volume: 1.12 },
  { id: 8, nome: 'Bruno Tavares', cargo: 4, gestor: 4, meta: 65, forca: 1.0, volume: 1.0 },
  { id: 9, nome: 'Camila Nogueira', cargo: 4, gestor: 4, meta: 65, forca: 1.15, volume: 0.95 },
  { id: 10, nome: 'Diego Antunes', cargo: 4, gestor: 4, meta: 50, forca: 0.65, volume: 0.8 },
  { id: 11, nome: 'Elisa Fontes', cargo: 4, gestor: 5, meta: 75, forca: 1.2, volume: 1.18 },
  { id: 12, nome: 'Felipe Rocha', cargo: 4, gestor: 5, meta: 65, forca: 0.9, volume: 1.05 },
  { id: 13, nome: 'Gabriela Lins', cargo: 4, gestor: 5, meta: 50, forca: 0.95, volume: 0.9 },
  { id: 14, nome: 'Igor Matos', cargo: 4, gestor: 6, meta: 65, forca: 0.85, volume: 1.08 },
  { id: 15, nome: 'Juliana Peres', cargo: 4, gestor: 6, meta: 75, forca: 1.25, volume: 1.0 },
  { id: 16, nome: 'Karina Dutra', cargo: 4, gestor: 6, meta: 60, forca: 1.0, volume: 0.92 },
  { id: 17, nome: 'Lucas Amaral', cargo: 4, gestor: 6, meta: 50, forca: 0.8, volume: 0.85 },
]
const META_DIA = 12

type L = { id: number; dono: number; passo: number; proximo: Data | null; combinado: number; etapa: string; motivo: string; mexido: string; hist: { em: string; canal: Canal; r: Resultado; texto: string }[]; criado: string; negocio: boolean }

export function semear() {
  criarEsquema()
  s = 20260412
  transacao(() => {
    esvaziar()
    const base = hoje()
    const jaE = agora()
    inserir('empresa', { id: 1, nome: 'Boreal Sistemas', exemplo: 1, cadencia: JSON.stringify(CADENCIA_PADRAO), criada_em: jaE })
    for (const c of CARGOS) inserir('cargos', c)
    for (const p of GENTE) inserir('pessoas', { id: p.id, nome: p.nome, email: `${semAcento(p.nome).replace(/\s+/g, '.')}@boreal.example`, cargo_id: p.cargo, gestor_id: p.gestor, telefone: `(11) 90000-0${100 + p.id}`, meta: (p.meta ?? 0) * 100_000, meta_dia: META_DIA, entrou_em: somar(base, -int(220, 1100)) })

    let nLead = 0
    const usados = new Set<string>()
    const fichaNova = () => {
      nLead++
      const [segmento, tipos] = um_de(SEGMENTOS)
      const [cidade, uf, ddd] = um_de(LUGARES)
      let empresa = ''
      for (let i = 0; i < 30; i++) {
        empresa = `${um_de(tipos)} ${um_de(NOMES)}`
        if (!usados.has(`${empresa}|${cidade}`)) break
        empresa += ` ${um_de(SOBRENOMES)}`
        if (!usados.has(`${empresa}|${cidade}`)) break
      }
      usados.add(`${empresa}|${cidade}`)
      const fixo = acaso() < 0.25
      const dominio = semAcento(empresa).replace(/[^a-z]/g, '').slice(0, 22)
      return { empresa, segmento, porte: um_de(['Microempresa', 'Pequeno porte', 'Pequeno porte', 'Médio ou grande']), cidade, uf, telefone: `(${ddd}) ${fixo ? `3000-${String(nLead % 10000).padStart(4, '0')}` : `90000-${String(nLead % 10000).padStart(4, '0')}`}`, email: acaso() < 0.7 ? `contato@${dominio}.example` : '', contato: `${um_de(PRENOMES)} ${um_de(SOBRENOMES)}`, contato_cargo: um_de(PAPEIS), origem: peso([['Prospecção', 6], ['Planilha', 2], ['Indicação', 1], ['Site', 1]]) }
    }
    const hora = (d: Data, h: number) => `${d}T${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}`
    const atividade = (pessoa: number, tipo: string, em: string, m: { lead?: number; negocio?: number; resultado?: string; texto?: string; pontos?: number } = {}) => inserir('atividades', { pessoa_id: pessoa, lead_id: m.lead ?? null, negocio_id: m.negocio ?? null, tipo, resultado: m.resultado ?? '', texto: m.texto ?? '', pontos: m.pontos ?? 0, em })

    const inicio = inicioDoMes(somarMeses(base, -5))
    const dias = listaDias(inicio, base).filter(diaUtil)
    const leads: L[] = []
    for (const p of GENTE.filter((x) => x.cargo === 4)) {
      const meus: L[] = []
      const novo = (d: Data) => {
        const f = fichaNova()
        const criado = hora(somar(d, -int(0, 3)), entre(8, 9))
        const id = inserir('leads', { ...f, dono_id: p.id, criado_em: criado, mexido_em: criado })
        const l: L = { id, dono: p.id, passo: 0, proximo: d, combinado: 0, etapa: 'novo', motivo: '', mexido: criado, hist: [], criado, negocio: false }
        meus.push(l)
        return l
      }
      for (const d of dias) {
        const folga = acaso() < 0.03
        const n = folga ? 0 : Math.max(3, Math.round(META_DIA * p.volume! * entre(0.82, 1.3)))
        const fila = meus.filter((l) => l.proximo && l.proximo <= d && ['novo', 'contato', 'qualificado'].includes(l.etapa)).sort((x, y) => y.combinado - x.combinado || x.proximo!.localeCompare(y.proximo!)).slice(0, n)
        while (fila.length < n) fila.push(novo(d))
        // embaralha, para a hora do dia não depender de quem estava combinado
        for (let i = fila.length - 1; i > 0; i--) {
          const k = int(0, i)
          ;[fila[i], fila[k]] = [fila[k], fila[i]]
        }
        const horas = fila.map(() => peso([[8.5, 1], [9.5, 3], [10.5, 4], [11.4, 2.5], [13.5, 2], [14.5, 3], [15.5, 3], [16.5, 2], [17.3, 1]]) + entre(-0.45, 0.45)).sort((x, y) => x - y)
        fila.forEach((l, i) => {
          const em = hora(d, horas[i])
          if (em > jaE) return
          const passo = CADENCIA_PADRAO[Math.min(l.passo, 4)]
          const bom = { 10: 1.45, 11: 1.15, 15: 1.35, 14: 1.1, 8: 0.6, 13: 0.6, 17: 0.75 }[Math.floor(horas[i])] ?? 1
          const canal = passo.canal
          const f = p.forca!
          const r: Resultado = l.combinado ? peso([['sem_resposta', 42], ['conversou', 20], ['interessado', 13 * f], ['sem_interesse', 30]]) : peso([['sem_resposta', 74], ['conversou', 13 * bom], ['interessado', 2.4 * f * bom], ['sem_interesse', 8 * bom], ['errado', 3]])
          const texto = r === 'conversou' || (r === 'interessado' && acaso() < 0.6) ? um_de(NOTAS_CONVERSA) : ''
          const conversa = r === 'conversou' || r === 'interessado'
          atividade(p.id, canal, em, { lead: l.id, resultado: r, texto, pontos: PONTOS[canal] + (conversa ? PONTOS_CONVERSA : 0) })
          l.mexido = em
          if (r === 'sem_resposta') {
            if (l.combinado) l.proximo = proximoUtil(somar(d, 1)), l.passo >= 6 ? ((l.etapa = 'descartado'), (l.motivo = 'Não respondeu'), (l.proximo = null)) : l.passo++
            else if (l.passo < 4) l.passo++, (l.etapa = 'contato'), (l.proximo = proximoUtil(somar(d, CADENCIA_PADRAO[l.passo].espera)))
            else (l.etapa = 'descartado'), (l.motivo = 'Não respondeu'), (l.proximo = null)
          } else if (r === 'conversou') (l.etapa = l.etapa === 'qualificado' ? 'qualificado' : 'contato'), (l.combinado = 1), (l.proximo = proximoUtil(somar(d, int(2, 6))))
          else if (r === 'interessado') {
            if (l.etapa !== 'qualificado') atividade(p.id, 'qualificado', em, { lead: l.id, pontos: PONTOS.qualificado })
            l.etapa = 'qualificado'
            l.combinado = 1
            l.proximo = proximoUtil(somar(d, int(1, 3)))
            if (acaso() < 0.66) negociar(l, d, em)
          } else (l.etapa = 'descartado'), (l.motivo = r === 'errado' ? 'Contato errado' : 'Sem interesse'), (l.proximo = null)
        })
      }
      function negociar(l: L, d: Data, em: string) {
        l.etapa = 'negocio'
        l.proximo = null
        l.combinado = 0
        const valor = Math.round((Math.exp(entre(8.4, 10.85)) * 100) / 50_00) * 50_00
        const ganha = acaso() < 0.4 * (0.7 + p.forca! * 0.35)
        const id = inserir('negocios', { lead_id: l.id, titulo: um_de(TITULOS), valor, dono_id: p.id, previsao: d, criado_em: em, mexido_em: em })
        atividade(p.id, 'etapa', em, { lead: l.id, negocio: id, texto: 'Negócio aberto em Diagnóstico' })
        const etapas: EtapaNegocio[] = ['diagnostico', 'proposta', 'negociacao', 'fechamento']
        const nomes = ['Diagnóstico', 'Proposta', 'Negociação', 'Fechamento']
        const ate = ganha ? 4 : int(1, 4)
        let dia = d
        let etapa = 0
        let mexido = em
        const passar = (min: number, max: number) => {
          dia = proximoUtil(somar(dia, int(min, max)))
          const m = hora(dia, entre(9, 17.5))
          if (m > jaE) return null
          return m
        }
        let m = passar(1, 5)
        if (m) atividade(p.id, 'reuniao', m, { lead: l.id, negocio: id, pontos: PONTOS.reuniao, texto: 'Demonstração feita' }), (mexido = m)
        while (m && etapa + 1 < ate) {
          m = passar(2, 9)
          if (!m) break
          etapa++
          mexido = m
          if (etapa === 1) atividade(p.id, 'proposta', m, { lead: l.id, negocio: id, pontos: PONTOS.proposta, texto: `Proposta de ${reaisCurto(valor)}` })
          atividade(p.id, 'etapa', m, { lead: l.id, negocio: id, texto: `De ${nomes[etapa - 1]} para ${nomes[etapa]}` })
        }
        if (m) m = passar(2, 10)
        const fim = m
        const motivo = um_de(MOTIVOS_PERDA)
        if (fim) {
          rodar('update negocios set situacao = ?, etapa = ?, motivo = ?, fechado_em = ?, mexido_em = ?, previsao = ? where id = ?', ganha ? 'ganho' : 'perdido', etapas[etapa], ganha ? '' : motivo, fim, fim, dia, id)
          atividade(p.id, ganha ? 'ganho' : 'perdido', fim, { lead: l.id, negocio: id, pontos: ganha ? pontosDaVenda(valor) : 0, texto: ganha ? reaisCurto(valor) : motivo })
        } else {
          const falta = [22, 14, 8, 4][etapa]
          const previsao = acaso() < 0.09 ? proximoUtil(somar(base, -int(1, 5))) : proximoUtil(somar(base, int(Math.max(1, falta - 4), falta + 8)))
          // alguns ficaram sem conversa, como acontece
          if (acaso() < 0.2) {
            const frio = `${somar(base, -int(8, 15))}T15:20:00`
            if (frio > em) mexido = frio
          }
          rodar('update negocios set etapa = ?, mexido_em = ?, previsao = ?, proximo = ? where id = ?', etapas[etapa], mexido, previsao, acaso() < 0.75 ? um_de(PROXIMOS) : '', id)
        }
      }
      // a fila de hoje fica do tamanho de um dia de trabalho; o resto se espalha
      const abertos = meus.filter((l) => l.proximo && l.proximo <= base).sort((x, y) => y.combinado - x.combinado)
      const cabem = int(9, 15)
      abertos.forEach((l, i) => (l.proximo = i < 2 ? proximoUtil(somar(base, -int(1, 2))) > base ? base : somar(base, -int(1, 2)) : i < cabem ? base : proximoUtil(somar(base, 1 + Math.floor((i - cabem) / 12)))))
      leads.push(...meus)
    }
    for (const l of leads) rodar('update leads set etapa = ?, passo = ?, proximo_em = ?, combinado = ?, motivo = ?, mexido_em = ? where id = ?', l.etapa, l.passo, l.proximo, l.combinado, l.motivo, l.mexido, l.id)
    for (let i = 0; i < 34; i++) {
      const em = hora(somar(base, -int(0, 2)), 8.2)
      inserir('leads', { ...fichaNova(), origem: um_de(['Site', 'Planilha', 'Prospecção']), dono_id: null, criado_em: em > jaE ? jaE : em, mexido_em: em > jaE ? jaE : em })
    }

    // ---------- missões, elogios e conquistas ----------
    const semana = inicioDaSemana(base)
    for (const m of [
      { titulo: 'Semana do telefone', metrica: 'ligacoes', alvo: 28, premio: 80, de: semana, ate: somar(semana, 4), equipe_de: null, autor_id: 1 },
      { titulo: 'Dez conversas', metrica: 'conversas', alvo: 10, premio: 60, de: semana, ate: somar(semana, 4), equipe_de: null, autor_id: 2 },
      { titulo: 'Fechar bem o mês', metrica: 'vendas', alvo: 4, premio: 150, de: inicioDoMes(base), ate: fimDoMes(base), equipe_de: null, autor_id: 1 },
      { titulo: 'Agenda da equipe', metrica: 'reunioes', alvo: 8, premio: 90, de: inicioDoMes(base), ate: fimDoMes(base), equipe_de: 4, autor_id: 4 },
    ]) inserir('missoes', m)
    for (const [para, de, texto, ha] of [[7, 'Caio Bastos', 'Segurou a negociação sem dar desconto.', 2], [15, 'Otávio Reis', 'A demonstração de terça virou modelo para a equipe.', 4], [11, 'Lívia Moura', 'Recuperou três negócios parados na mesma semana.', 6], [9, 'Caio Bastos', 'Ajudou Diego a montar a primeira proposta.', 9], [16, 'Renata Sato', 'Melhor taxa de resposta do mês.', 12], [7, 'Helena Prado', 'Maior venda do trimestre.', 20]] as [number, string, string, number][]) atividade(para, 'reconhecimento', `${proximoUtil(somar(base, -ha - 2))}T17:10:00`, { resultado: de, texto, pontos: 20 })
    const nth: Record<string, string> = { ligacoes: "tipo = 'ligacao'", conversas: "tipo in ('ligacao','whatsapp','email') and resultado in ('conversou','interessado')", qualificados: "tipo = 'qualificado'", reunioes: "tipo = 'reuniao'", vendas: "tipo = 'ganho'" }
    for (const p of GENTE.filter((x) => x.cargo === 4)) {
      for (const c of conquistasDe(medidas(p.id, p.meta! * 100_000, META_DIA)).filter((x) => x.ganhou)) {
        const cond = nth[c.medida]
        const em = cond ? um<{ em: string }>(`select em from atividades where pessoa_id = ? and ${cond} order by em limit 1 offset ?`, p.id, c.alvo - 1)?.em : null
        inserir('conquistas', { pessoa_id: p.id, chave: c.chave, em: em ?? `${proximoUtil(somar(base, -int(8, 70)))}T18:00:00` })
      }
      conferir(p.id)
    }

    // ---------- avisos ----------
    const segunda = somar(semana, diaDaSemana(base) === 0 ? 1 : 0)
    const aviso = (a: { titulo: string; texto: string; autor: number; publico?: Publico; alvo?: number[]; repete?: Repeticao; primeira: string; confirma?: boolean; saiu?: string[]; lidos?: number }) => {
      const repete = a.repete ?? 'nunca'
      const proxima = proximaSaida(a.primeira, repete, jaE)
      const id = inserir('avisos', { titulo: a.titulo, texto: a.texto, autor_id: a.autor, publico: a.publico ?? 'todos', alvo: JSON.stringify(a.alvo ?? []), repete, primeira_em: a.primeira, proxima_em: proxima, confirma: Number(!!a.confirma), situacao: proxima ? 'agendado' : 'encerrado', criado_em: `${somar(base, -20)}T09:00:00` })
      const quem = GENTE.filter((p) => p.id !== a.autor && (a.publico === 'equipe' ? p.gestor === a.alvo![0] || p.id === a.alvo![0] : a.publico === 'cargo' ? a.alvo!.includes(p.cargo) : true))
      for (const em of (a.saiu ?? []).filter((e) => e <= jaE)) for (const p of quem) {
        const lido = acaso() < (a.lidos ?? 0.95) ? paraMomento(new Date(Math.min(Date.now(), new Date(em).getTime() + int(1, 90) * 60_000))) : null
        inserir('entregas', { aviso_id: id, pessoa_id: p.id, titulo: a.titulo, texto: a.texto, em, lido_em: lido })
      }
    }
    const ultimoUtil = (() => { let d = somar(base, -1); while (!diaUtil(d)) d = somar(d, -1); return d })()
    const amanha = proximoUtil(somar(base, 1))
    aviso({ titulo: 'Abertura da semana', texto: 'Quinze minutos para combinar a semana. Traga os dois negócios que você quer fechar.', autor: 1, repete: 'semanal', primeira: `${somar(segunda, -28)}T08:30:00`, saiu: [`${somar(segunda, -7)}T08:30:00`, `${segunda}T08:30:00`] })
    aviso({ titulo: 'Atualize as previsões', texto: 'Antes de sair, confira a data prevista dos seus negócios abertos.', autor: 2, repete: 'semanal', primeira: `${somar(segunda, -24)}T16:30:00`, saiu: [`${somar(segunda, -3)}T16:30:00`] })
    aviso({ titulo: 'Tabela nova de preços', texto: 'A partir de janeiro, o pacote multiloja passa a incluir o módulo de estoque. Propostas já enviadas mantêm o preço combinado.', autor: 1, primeira: `${ultimoUtil}T10:00:00`, confirma: true, saiu: [`${ultimoUtil}T10:00:00`], lidos: 0.6 })
    aviso({ titulo: 'Fechamento do mês', texto: 'Vendas registradas até as 18h entram na conta deste mês.', autor: 1, repete: 'mensal', primeira: `${somarMeses(inicioDoMes(base), -2, 28)}T09:00:00` })
    aviso({ titulo: 'Conversa de resultado', texto: 'Traga o número de conversas da semana e um ponto em que precisa de ajuda.', autor: 4, publico: 'equipe', alvo: [4], repete: 'semanal', primeira: `${somar(segunda, -18)}T14:00:00`, saiu: [`${somar(segunda, -4)}T14:00:00`] })
    aviso({ titulo: 'Reunião das lideranças', texto: 'Revisão de metas do próximo mês, sala 2.', autor: 1, publico: 'cargo', alvo: [2, 3], primeira: `${amanha}T11:00:00`, confirma: true })
    aviso({ titulo: 'Primeira hora sem reunião', texto: 'Das 9h às 10h30 é hora de prospectar. Reunião interna só depois.', autor: 2, repete: 'uteis', primeira: `${somar(semana, -14)}T08:50:00`, saiu: [`${ultimoUtil}T08:50:00`], lidos: 0.85 })
    aviso({ titulo: 'Conferir comissão da equipe', texto: '', autor: 1, publico: 'eu', primeira: `${proximoUtil(somar(base, 3))}T15:00:00` })

    // ---------- comissão, clientes, reuniões e uma proposta ----------
    ajustar('comissao', { geral: 500, pessoas: {} })
    ajustar('marca', { logo: '', cor: '#1f4f7a', dados: 'Rua das Palmeiras, 120, São Paulo\n(11) 90000-0100' })
    for (const n of todos<{ id: number; lead_id: number; fechado_em: string }>("select id, lead_id, fechado_em from negocios where situacao = 'ganho' and fechado_em >= ? order by fechado_em", somar(base, -100))) {
      const d = n.fechado_em.slice(0, 10)
      for (const m of MOTIVOS_VOLTA) {
        const em = m.dias ? proximoUtil(somar(d, m.dias)) : null
        // quase tudo o que venceu já foi feito
        if (em) inserir('voltas', { lead_id: n.lead_id, negocio_id: n.id, motivo: m.id, em, criada_em: n.fechado_em, feito_em: em < base && (em < somar(base, -4) || acaso() < 0.6) ? `${em}T10:00:00` : null })
      }
    }
    for (const p of GENTE.filter((x) => x.cargo === 4)) {
      const meus = todos<{ id: number; lead_id: number; em: string | null }>("select id, lead_id from negocios where dono_id = ? and situacao = 'aberto' order by valor desc limit 3", p.id)
      meus.forEach((n, i) => {
        const dia = i === 0 && diaUtil(base) && jaE.slice(11) < '16:00' ? base : proximoUtil(somar(base, 1 + i * 2 + int(0, 3)))
        const h = dia === base ? Math.max(Number(jaE.slice(11, 13)) + 2, 14) : 9 + i * 2 + int(0, 1)
        inserir('reunioes', { lead_id: n.lead_id, negocio_id: n.id, em: `${dia}T${String(Math.min(h, 18)).padStart(2, '0')}:${um_de(['00', '30'])}:00`, duracao: um_de([30, 45, 60]), local: um_de(['Por telefone', 'Na empresa do cliente', '']), pauta: um_de(['Mostrar o sistema funcionando', 'Fechar os detalhes da proposta', 'Tirar as dúvidas do dono']), criada_em: jaE })
      })
      if (meus[0]) {
        const v = numero('select valor from negocios where id = ?', meus[0].id)
        const parte = Math.round((v * 0.7) / 100) * 100
        inserir('propostas', { negocio_id: meus[0].id, autor_id: p.id, itens: JSON.stringify([{ nome: 'Licença do sistema por 12 meses', qtd: 1, preco: parte }, { nome: 'Instalação e treinamento da equipe', qtd: 1, preco: v - parte }]), validade: somar(base, 12), condicoes: 'Entrada de 30% e o restante em 3 vezes. Começa em até 10 dias depois do aceite.', criada_em: jaE })
      }
    }
    inserir('historico', { em: jaE, pessoa_id: null, texto: 'Empresa de exemplo criada' })
  })
}

if (process.argv[1]?.endsWith('semente.ts')) {
  criarEsquema()
  const e = um<{ exemplo: number }>('select exemplo from empresa')
  if (e && !e.exemplo) {
    console.error('Este banco já é de uma empresa de verdade. Nada foi mudado.')
    process.exit(1)
  }
  semear()
  console.log(todos('select (select count(*) from leads) as leads, (select count(*) from negocios) as negocios, (select count(*) from atividades) as atividades')[0])
}
