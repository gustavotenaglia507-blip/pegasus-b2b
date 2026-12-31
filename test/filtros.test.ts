import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import { type Comparavel, type Filtros, type Molde, type Venda, SEM_FILTRO, padroes, parecenca, passa, quantosFiltros } from '../shared/filtros.ts'
process.env.PEGASUS_DADOS = ':memory:'
const { semear } = await import('../server/semente.ts')
const { cnaesDoRamo, consultas, fora } = await import('../server/gemeos.ts')
const { fora: casa } = await import('../server/casa.ts')
const { fora: receita } = await import('../server/fora.ts')
const { consultas: equipe } = await import('../server/equipe.ts')
const { montar } = await import('../server/sessao.ts')
const { rodar, todos, um } = await import('../server/bd.ts')
before(() => semear())

const BASE = '2026-12-31'
const e = (x: Partial<Comparavel> = {}): Comparavel => ({ empresa: 'Padaria São João', razao: 'Sao Joao Paes Ltda', bairro: 'Boa Viagem', telefone: '(81) 98888-7777', telefone2: '', email: '', contato: 'Rita', porte: 'Microempresa', mei: false, simples: true, filial: false, capital: 50_000, aberta_em: '2020-01-10', cidade: 'Recife', uf: 'PE', ...x })
const f = (x: Partial<Filtros>, y: Partial<Comparavel> = {}) => passa(e(y), { ...SEM_FILTRO, ...x }, BASE)

test('cada filtro separa quem passa de quem não passa', () => {
  assert.ok(f({}))
  assert.deepEqual([f({ nome: 'sao joao' }), f({ nome: 'paes' }), f({ nome: 'mercado' })], [true, true, false])
  assert.deepEqual([f({ bairro: 'boa viágem' }), f({ bairro: 'centro' })], [true, false])
  assert.deepEqual([f({ ddd: '81' }), f({ ddd: '11' })], [true, false])
  assert.deepEqual([f({ portes: ['micro', 'grande'] }), f({ portes: ['mei'] }), f({ portes: ['mei'] }, { mei: true }), f({ portes: ['micro'] }, { mei: true })], [true, false, true, false])
  assert.deepEqual([f({ idade: 'ate10' }), f({ idade: 'novas' }), f({ idade: 'novas' }, { aberta_em: '2026-12-01' }), f({ idade: 'ate2' }, { aberta_em: '2026-12-01' })], [true, false, true, true])
  assert.deepEqual([f({ capital: 'c100' }), f({ capital: 'c100' }, { capital: 100_000 }), f({ capital: 'c1000' }, { capital: 100_000 })], [true, false, true])
  assert.deepEqual([f({ unidade: 'matriz' }), f({ unidade: 'filial' })], [true, false])
  assert.deepEqual([f({ imposto: 'simples' }), f({ imposto: 'fora' }), f({ imposto: 'fora' }, { simples: false })], [true, false, true])
  assert.deepEqual([f({ fone: 'celular' }), f({ fone: 'fixo' }), f({ fone: 'fixo' }, { telefone2: '(81) 3222-1111' })], [true, false, true])
  assert.deepEqual([f({ comEmail: true }), f({ semContador: true }, { email: 'a@contabilidade.com' }), f({ comSocio: true }, { contato: '' })], [false, false, false])
  // dado que a Receita não informou não passa
  assert.deepEqual([f({ capital: 'c10' }, { capital: null }), f({ idade: 'antigas' }, { aberta_em: null }), f({ imposto: 'fora' }, { simples: null })], [false, false, false])
  assert.equal(quantosFiltros({ ...SEM_FILTRO, portes: ['mei', 'micro'], capital: 'mais', comEmail: true }), 3)
})

test('a semelhança só compara o que o modelo informa', () => {
  const m: Molde = { nome: 'X', ramo: 'Padarias', cnaes: [4721102], uf: 'PE', cidades: ['Recife'], bairro: 'Centro', porte: 'micro', aberta_em: '2019-05-01', capital: 20_000, filial: false }
  assert.deepEqual(parecenca(m, e(), BASE), { iguais: ['porte', 'idade', 'capital', 'filial', 'cidade'], de: 6 })
  assert.deepEqual(parecenca({ ...m, cidades: [], bairro: null, porte: null, aberta_em: null, capital: null, filial: null }, e(), BASE), { iguais: [], de: 0 })
})

test('o padrão pede dez vendas e não se engana com uma venda de sorte', () => {
  const v = (ramo: string, n: number, ganhou: boolean, valor = 100): Venda[] => Array.from({ length: n }, () => ({ ramo, porte: 'Pequeno porte', cidade: 'Natal', uf: 'RN', valor, ganhou }))
  assert.deepEqual(padroes(v('Padarias', 9, true)), [])
  const p = padroes([...v('Padarias', 12, true), ...v('Padarias', 4, false), ...v('Hotéis', 3, true), ...v('Hotéis', 12, false), ...v('Sorte', 1, true, 9999)])
  assert.deepEqual(p.map((x) => x.ramo), ['Padarias', 'Hotéis'])
  assert.deepEqual([p[0].taxa, p[0].porte, p[0].lugares], [0.75, 'pequena', [{ cidade: 'Natal', uf: 'RN', n: 12 }]])
})

test('os gêmeos saem das vendas que a pessoa pode ver, e o ramo escrito vira código', async () => {
  assert.deepEqual([cnaesDoRamo('Padaria'), cnaesDoRamo('farmacias')], [[4721102, 1091102], [4771701]])
  assert.deepEqual(cnaesDoRamo(''), [])
  assert.deepEqual([cnaesDoRamo('Moda e vestuário'), cnaesDoRamo('Drogaria'), cnaesDoRamo('Materiais de construção')], [[4781400], [4771701], [4744099, 4744005]])
  assert.ok(!cnaesDoRamo('Distribuidoras').includes(6612602))
  // todo código do dicionário precisa existir na lista da Receita, e todo ramo do exemplo precisa virar código
  const existem = new Set((JSON.parse(readFileSync('shared/atividades.json', 'utf8')) as [number, string][]).map(([id]) => id))
  for (const x of ['moda', 'distribuidora', 'construção', 'mercado', 'oficina', 'autopeças', 'churrascaria', 'lanchonete', 'confeitaria', 'odonto', 'clínica', 'veterinário', 'barbearia', 'pousada', 'papelaria', 'ótica', 'contador', 'imobiliária', 'transporte', 'móveis']) assert.ok(cnaesDoRamo(x).length && cnaesDoRamo(x).every((c) => existem.has(c)), x)
  for (const { segmento } of todos<{ segmento: string }>("select distinct segmento from leads where segmento <> ''")) assert.ok(cnaesDoRamo(segmento).length, segmento)
  const d = consultas.gemeos(montar(1)!, {})
  assert.ok(d.padroes.length > 0 && d.padroes.every((p) => p.cnaes.length && p.ganhos >= 3))
  const meus = consultas.gemeos(montar(7)!, {})
  assert.ok(meus.ganhas < d.ganhas)
  const deOutro = todos<{ id: number }>("select l.id from leads l join negocios n on n.lead_id = l.id where n.situacao = 'ganho' and l.dono_id = 8 limit 1")[0].id
  await assert.rejects(fora['gemeos.molde'](montar(7)!, { id: deOutro }))
  const m = await fora['gemeos.molde'](montar(1)!, { id: d.clientes[0].id })
  assert.deepEqual([m.nome, m.cidades, m.capital], [d.clientes[0].empresa, [d.clientes[0].cidade], null])
})

test('os filtros viram o pedido certo em cada fonte', async () => {
  const original = globalThis.fetch
  const urls: string[] = []
  const corpos: any[] = []
  globalThis.fetch = (async (u: string, o: { body?: string }) => (urls.push(String(u)), o.body && corpos.push(JSON.parse(o.body)), Response.json({ data: [], total: 0, cnpjs: [] }))) as typeof fetch
  process.env.CASADOSDADOS_API_KEY = 'teste'
  try {
    await receita['empresas.buscar'](montar(1)!, { ramos: [4721102], uf: 'RN', cidades: [2408102, 2403251], secundaria: true })
    const q = new URL(urls[0]).searchParams
    assert.deepEqual([q.get('cnae'), q.get('cnae_fiscal'), q.get('municipio')], ['4721102', null, '2408102,2403251'])
    const pedir = (filtros: Partial<Filtros>) => casa['empresas.completas'](montar(1)!, { ramos: [4721102], uf: 'RN', quantas: 1, filtros })
    await pedir({ portes: ['mei'], capital: 'c100', unidade: 'filial', ddd: '84', bairro: 'Tirol', imposto: 'fora', fone: 'fixo' })
    const c = corpos[0]
    assert.deepEqual([c.mei, c.porte_empresa, c.capital_social, c.matriz_filial, c.ddd, c.bairro, c.simples, c.mais_filtros.somente_fixo], [{ optante: true }, undefined, { minimo: 10_000, maximo: 99_999 }, 'FILIAL', ['84'], ['tirol'], { excluir_optante: true }, true])
    await pedir({ portes: ['pequena', 'grande'], idade: 'ate5' })
    assert.deepEqual([corpos[1].porte_empresa, corpos[1].mei], [{ codigos: ['03', '05'] }, { excluir_optante: true }])
    assert.ok(corpos[1].data_abertura.inicio < corpos[1].data_abertura.fim)
  } finally {
    globalThis.fetch = original
    delete process.env.CASADOSDADOS_API_KEY
  }
})

test('o céu fecha quando a equipe fica longe da meta', () => {
  rodar('update pessoas set meta = 0')
  assert.equal(equipe.ranking(montar(7)!, {}).clima, null)
  rodar('update pessoas set meta = 100000000000')
  assert.ok(['chuva', 'limpo'].includes(equipe.ranking(montar(7)!, {}).clima!))
  const dono = um<{ dono_id: number; id: number }>("select dono_id, id from negocios where situacao = 'ganho' and dono_id = 7 limit 1")!
  rodar("update negocios set fechado_em = strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime') where id = ?", dono.id)
  assert.ok(equipe.ranking(montar(7)!, {}).pessoas.find((p) => p.id === 7)!.vendeuHoje)
})
