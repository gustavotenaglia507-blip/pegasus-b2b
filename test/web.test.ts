import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
process.env.PEGASUS_WEB = '1'
process.env.PEGASUS_MAX_EMPRESAS = '2'
const pasta = (process.env.PEGASUS_PASTA = mkdtempSync(join(tmpdir(), 'pegasus-web-')))
const { noBanco, numero, um } = await import('../server/bd.ts')
const { criar, emCada, entrarWeb, lerCracha } = await import('../server/empresas.ts')
const { acoes } = await import('../server/planos.ts')
const { conectar, contar } = await import('../server/vivo.ts')
const conta = (n: number) => ({ empresa: `Empresa ${n}`, nome: `Pessoa ${n}`, email: `p${n}@teste.com`, senha: `senha-${n}-longa` })

test('na web, cada cadastro é uma empresa separada', async () => {
  const [a, b] = [criar(conta(1)), criar(conta(2))].map((x) => ({ cracha: x, ...lerCracha(x)! }))
  const nome = (x: typeof a) => noBanco(x.banco, () => um<{ nome: string }>('select nome from empresa')!.nome)
  assert.deepEqual([nome(a), nome(b)], ['Empresa 1', 'Empresa 2'])
  // o crachá de uma não abre a outra
  assert.equal(lerCracha(`${b.banco.nome}.${a.token}`), null)
  assert.equal(lerCracha(`../${a.cracha}`), null)
  assert.equal(lerCracha(undefined), null)
  // duas ao mesmo tempo não se misturam depois de uma espera
  assert.deepEqual(await Promise.all([a, b].map((x) => noBanco(x.banco, async () => (await new Promise((r) => setTimeout(r, 5)), um<{ nome: string }>('select nome from pessoas')!.nome)))), ['Pessoa 1', 'Pessoa 2'])
  // recado ao vivo fica na empresa, mesmo com pessoas de número igual
  const chegou: string[] = []
  noBanco(a.banco, () => conectar({ pessoa: 1, mandar: () => void chegou.push('a') }))
  noBanco(b.banco, () => conectar({ pessoa: 1, mandar: () => void chegou.push('b') }))
  noBanco(b.banco, () => contar({ tipo: 'mudou' }))
  assert.deepEqual(chegou, ['b'])
  assert.equal(lerCracha(entrarWeb('p2@teste.com', 'senha-2-longa'))!.banco, b.banco)
  assert.throws(() => entrarWeb('p2@teste.com', 'senha-1-longa'), /não conferem/)
  assert.throws(() => noBanco(a.banco, () => acoes['plano.trocar'](a.ctx, { plano: 'pro' })), /venda/)
  let n = 0
  emCada(() => void (n += numero('select count(*) from pessoas')))
  assert.equal(n, 2)
  assert.throws(() => criar(conta(3)), /acabaram/)
  // fora de uma empresa, nada responde
  assert.throws(() => numero('select count(*) from pessoas'))
  assert.equal(readdirSync(pasta).filter((f) => f.endsWith('.db')).length, 2)
})
