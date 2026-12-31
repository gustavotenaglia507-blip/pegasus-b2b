import assert from 'node:assert/strict'
import { before, test } from 'node:test'
process.env.PEGASUS_DADOS = ':memory:'
const { semear } = await import('../server/semente.ts')
const { acoes, consultas, reservar } = await import('../server/planos.ts')
const { fora } = await import('../server/casa.ts')
const { fora: receita } = await import('../server/fora.ts')
const { completarCelulares } = await import('../server/leads.ts')
const { montar } = await import('../server/sessao.ts')
const { rodar, um } = await import('../server/bd.ts')
before(() => semear())

const empresa = (cnpj: string) => ({ cnpj, razao_social: 'PADARIA TESTE LTDA', nome_fantasia: '', situacao_cadastral: { situacao_atual: 'ATIVA' }, endereco: { municipio: 'NATAL', uf: 'RN', logradouro: 'R JUNDIAI', numero: '10', bairro: 'TIROL', cep: '59020120' }, porte_empresa: { descricao: 'Micro Empresa' }, capital_social: 50000, atividade_principal: { codigo: '4721102', descricao: 'Padaria' }, contato_telefonico: [{ completo: '84-32000714' }, { completo: '84-999990714' }], contato_email: [{ email: 'a@teste.com', valido: false }, { email: 'b@teste.com', valido: true }], mei: { optante: false }, simples: { optante: true }, quadro_societario: [{ nome: 'FULANA DE TAL', qualificacao_socio: 'Sócio-Administrador' }] })
async function comCasa<T>(resposta: () => Response, f: (corpos: any[]) => Promise<T>) {
  const corpos: any[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (_: unknown, o: { body: string }) => (corpos.push(JSON.parse(o.body)), resposta())) as typeof fetch
  process.env.CASADOSDADOS_API_KEY = 'teste'
  try {
    return await f(corpos)
  } finally {
    globalThis.fetch = original
    delete process.env.CASADOSDADOS_API_KEY
  }
}
const pedir = (x: object = {}) => fora['empresas.completas'](montar(1)!, { ramos: [4721102], uf: 'RN', cidades: [2408102], quantas: 10, filtros: { comEmail: true }, ...x })

test('a busca completa traz celular e e-mail, conta só o que veio e não repete empresa', async () => {
  const gasto = () => consultas.plano(montar(1)!).gasto.empresas
  await comCasa(() => Response.json({ total: 5, cnpjs: [empresa('33000167000101')] }), async (corpos) => {
    const r = await pedir()
    assert.deepEqual([r.empresas[0].telefone, r.empresas[0].email, r.empresas[0].contato, r.empresas[0].porte], ['(84) 99999-0714', 'b@teste.com', 'Fulana de Tal', 'Microempresa'])
    assert.equal(gasto(), 1)
    assert.deepEqual([corpos[0].municipio, corpos[0].uf, corpos[0].limite], [['natal'], ['rn'], 10])
    assert.equal((await receita['empresas.ficha'](montar(1)!, { cnpj: '33000167000101' })).capital, 5_000_000)
    assert.equal(corpos.length, 1)
    await pedir({ continua: r.continua })
    assert.ok(corpos[1].excluir.cnpj.includes('33000167000101'))
    await assert.rejects(fora['empresas.completas'](montar(4)!, { quantas: 10, continua: r.continua! }), /expirou/)
  })
  const antes = gasto()
  await comCasa(() => new Response('', { status: 500 }), () => assert.rejects(pedir(), /não conseguiu/))
  assert.equal(gasto(), antes)
})

test('o plano corta no limite e só a direção troca', () => {
  const sobra = 50 - consultas.plano(montar(1)!).gasto.empresas
  assert.equal(reservar('empresas', 500).n, sobra)
  assert.throws(() => reservar('empresas', 1), /acabaram/)
  assert.throws(() => acoes['plano.trocar'](montar(4)!, { plano: 'pro' }), /direção/)
  acoes['plano.trocar'](montar(1)!, { plano: 'pro' })
  assert.equal(reservar('empresas', 10).n, 10)
})

test('celular guardado sem o 9 é completado; fixo fica como está', () => {
  rodar("update leads set telefone = '(84) 9974-7640', telefone2 = '(84) 3089-0338' where id = 1")
  completarCelulares()
  assert.deepEqual({ ...um('select telefone, telefone2 from leads where id = 1')! }, { telefone: '(84) 99974-7640', telefone2: '(84) 3089-0338' })
  assert.equal(completarCelulares(), 0)
})
