import assert from 'node:assert/strict'
import { test } from 'node:test'
import { proximaSaida, saidasEntre } from '../shared/avisos.ts'
import { preencher } from '../shared/comercial.ts'
import { diaUtil, fimDoMes, intervalo, somarMeses, somarUteis } from '../shared/datas.ts'
import { abaixoDe, acimaDe, alcancadas, emArvore, podeResponderA } from '../shared/hierarquia.ts'
import { nivelDe, pontosDaVenda, pontosDoNivel, ritmo, sequencia } from '../shared/jogo.ts'
import { ehCelular, lerCnpj, lerFone, lerReais, reaisCurto } from '../shared/numeros.ts'

const gente = [
  { id: 1, gestor_id: null },
  { id: 2, gestor_id: 1 },
  { id: 3, gestor_id: 1 },
  { id: 4, gestor_id: 2 },
  { id: 5, gestor_id: 4 },
]
test('hierarquia: quem está abaixo, acima e quem enxerga quem', () => {
  assert.deepEqual(abaixoDe(gente, 2), [2, 4, 5])
  assert.deepEqual(acimaDe(gente, 5), [4, 2, 1])
  assert.deepEqual(alcancadas(gente, 3, 'equipe'), [3])
  assert.deepEqual(alcancadas(gente, 5, 'proprio'), [5])
  assert.equal(alcancadas(gente, 3, 'empresa').length, 5)
})
test('hierarquia: ninguém responde a quem está abaixo nem a si mesmo', () => {
  assert.equal(podeResponderA(gente, 2, 5), false)
  assert.equal(podeResponderA(gente, 2, 2), false)
  assert.equal(podeResponderA(gente, 5, 3), true)
  assert.equal(podeResponderA(gente, 5, null), true)
})
test('hierarquia: a árvore mostra todos, mesmo quem tem gestor fora da lista', () => {
  assert.deepEqual(emArvore(gente).map((p) => [p.id, p.nivel]), [[1, 0], [2, 1], [4, 2], [5, 3], [3, 1]])
  assert.equal(emArvore(gente.slice(3)).length, 2)
})
test('níveis: o piso de cada nível é exato', () => {
  assert.equal(nivelDe(0).nivel, 1)
  for (const n of [2, 5, 13]) {
    assert.equal(nivelDe(pontosDoNivel(n)).nivel, n)
    assert.equal(nivelDe(pontosDoNivel(n) - 1).nivel, n - 1)
  }
})
test('venda: o valor conta, com teto', () => {
  assert.equal(pontosDaVenda(0), 100)
  assert.equal(pontosDaVenda(4_800_000), 196)
  assert.equal(pontosDaVenda(9_999_999_999), 300)
})
test('sequência: pula fim de semana e hoje não quebra', () => {
  // 2026-12-28 é segunda
  const m = new Map([['2026-12-23', 9], ['2026-12-24', 8], ['2026-12-25', 8], ['2026-12-28', 10], ['2026-12-29', 8], ['2026-12-30', 2]])
  assert.deepEqual(sequencia(m, 8, '2026-12-30'), { atual: 5, maior: 5 })
  m.set('2026-12-29', 1)
  assert.deepEqual(sequencia(m, 8, '2026-12-30'), { atual: 0, maior: 4 })
})
test('ritmo da meta por dia útil', () => {
  const r = ritmo(50, 100, 10, 20)
  assert.equal(r.esperado, 50)
  assert.equal(r.projecao, 100)
  assert.equal(r.atras, 0)
  assert.equal(ritmo(0, 100, 0, 20).projecao, 0)
})
test('avisos: uma vez, dia útil, semana e mês', () => {
  assert.equal(proximaSaida('2026-12-30T09:00:00', 'nunca', '2026-12-30T09:00:00'), null)
  assert.equal(proximaSaida('2026-12-30T09:00:00', 'nunca', '2026-12-30T08:59:00'), '2026-12-30T09:00:00')
  // sexta às 9h passa para segunda
  assert.equal(proximaSaida('2026-12-18T09:00:00', 'uteis', '2026-12-18T09:00:00'), '2026-12-21T09:00:00')
  assert.equal(proximaSaida('2026-12-19T09:00:00', 'uteis', '2026-12-01T00:00:00'), '2026-12-21T09:00:00')
  assert.equal(proximaSaida('2026-12-28T08:30:00', 'semanal', '2026-12-28T08:30:00'), '2027-01-04T08:30:00')
  assert.equal(proximaSaida('2027-01-31T10:00:00', 'mensal', '2027-01-31T10:00:00'), '2027-02-28T10:00:00')
  assert.equal(proximaSaida('2027-01-31T10:00:00', 'mensal', '2027-02-28T10:00:00'), '2027-03-31T10:00:00')
  // segunda a quinta; a sexta é 1º de janeiro
  assert.equal(saidasEntre('2026-12-28T09:00:00', 'uteis', '2026-12-28T00:00:00', '2027-01-03T23:59:59').length, 4)
})
test('datas: mês curto e intervalos', () => {
  assert.equal(somarMeses('2027-01-31', 1), '2027-02-28')
  assert.equal(fimDoMes('2028-02-10'), '2028-02-29')
  assert.deepEqual(intervalo('trimestre', '2026-12-30'), { de: '2026-10-01', ate: '2026-12-31', antesDe: '2026-07-01', antesAte: '2026-09-30' })
})
test('números: dinheiro, telefone e CNPJ', () => {
  assert.equal(lerReais('R$ 12.500,50'), 1_250_050)
  assert.equal(lerReais('12.500'), 1_250_000)
  assert.equal(lerReais('48 mil'), 4_800_000)
  assert.equal(lerReais('abc'), null)
  assert.equal(reaisCurto(4_800_000), 'R$ 48 mil')
  assert.equal(lerFone('+55 (19) 90000-0714'), '19900000714')
  assert.equal(ehCelular('(19) 3200-0714'), false)
  assert.equal(lerFone('(84) 9974-7640'), '84999747640')
  assert.equal(ehCelular('8488910579'), true)
  assert.equal(lerCnpj('33.000.167/0001-01'), '33000167000101')
  assert.equal(lerCnpj('33.000.167/0001-02'), null)
})
test('fala: sem contato, o texto não fica com buraco', () => {
  assert.equal(preencher('Oi, {contato}. Aqui é {eu}.', { eu: 'Ana' }), 'Oi, tudo bem? Aqui é Ana.')
})
test('dias úteis: feriados nacionais e a Sexta-feira Santa não contam', () => {
  for (const d of ['2026-04-03', '2027-03-26', '2025-04-18', '2027-01-01', '2026-11-20']) assert.equal(diaUtil(d), false, d)
  assert.equal(diaUtil('2026-04-02'), true)
  assert.equal(somarUteis('2026-12-30', 1), '2026-12-31')
  assert.equal(somarUteis('2026-12-30', 2), '2027-01-04')
})
