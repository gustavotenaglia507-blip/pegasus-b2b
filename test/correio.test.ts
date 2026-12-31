import assert from 'node:assert/strict'
import { before, beforeEach, test } from 'node:test'
import { ENVIAR, googleFalso } from './google-falso.ts'
process.env.PEGASUS_DADOS = ':memory:'
const { semear } = await import('../server/semente.ts')
const { acoes, consultas, fora } = await import('../server/correio.ts')
const { comecar, contaDe, terminar } = await import('../server/google.ts')
const { acoes: leads, consultas: ver } = await import('../server/leads.ts')
const { acoes: equipe } = await import('../server/equipe.ts')
const { montar } = await import('../server/sessao.ts')
const { numero, rodar, todos, um } = await import('../server/bd.ts')
const falso = googleFalso()
let alvo = 0
const mandar = (id: number, x: object = {}, quem = 7) => fora['email.enviar'](montar(quem)!, { lead: id, assunto: 'Uma ideia', texto: 'Oi, tudo bem?', ...x })
const ir = (quem: number) => new URL(comecar(montar(quem)!, 'http://localhost:5100')).searchParams
const conectar = (quem = 7) => {
  const p = ir(quem)
  falso.provas.set('codigo', p.get('code_challenge')!)
  return terminar(montar(quem)!, { code: 'codigo', state: p.get('state')! })
}
before(() => {
  semear()
  Object.assign(process.env, { GOOGLE_CLIENTE_ID: 'pegasus.test', GOOGLE_CLIENTE_SEGREDO: 'segredo' })
})
beforeEach(async () => {
  rodar('delete from emails')
  rodar('delete from contas_email')
  rodar("delete from ajustes where chave = 'email_limite'")
  rodar('update empresa set exemplo = 0')
  Object.assign(falso.modo, { email: 'Ana@Gmail.test', escopo: `openid ${ENVIAR}`, caiu: false, envio: 200, mudo: false })
  await conectar()
  const { id } = um<{ id: number }>("select id from leads where dono_id = 7 and etapa = 'contato' limit 1")!
  alvo = id
  rodar('delete from atividades where lead_id = ?', id)
  rodar("update leads set email = 'dono@alvo.test', etapa = 'novo', passo = 0, combinado = 0 where id = ?", id)
  falso.cartas.length = falso.soltos.length = falso.pedidos.length = 0
})

test('conectar pede só o envio, com prova, e guarda a autorização cifrada', async () => {
  const p = ir(7)
  assert.equal(p.get('scope'), `openid email ${ENVIAR}`)
  assert.equal(p.get('redirect_uri'), 'http://localhost:5100/api/google/volta')
  assert.deepEqual([p.get('access_type'), p.get('code_challenge_method')], ['offline', 'S256'])
  assert.equal(contaDe(7)!.email, 'ana@gmail.test')
  assert.doesNotMatch(JSON.stringify(todos('select * from contas_email')), /renova-secreto/)
  assert.doesNotMatch(JSON.stringify(consultas.correio(montar(7)!)), /token|segredo/)
})
test('a volta só vale para quem saiu, uma vez, e com a permissão de enviar', async () => {
  rodar('delete from contas_email')
  const p = ir(7)
  falso.provas.set('codigo', p.get('code_challenge')!)
  await assert.rejects(terminar(montar(8)!, { code: 'codigo', state: p.get('state')! }), /expirou/)
  await assert.rejects(terminar(montar(7)!, { code: 'codigo', state: p.get('state')! }), /expirou/)
  await assert.rejects(terminar(montar(7)!, { code: 'codigo', state: 'inventado' }), /expirou/)
  await assert.rejects(terminar(montar(7)!, { error: 'access_denied', state: ir(7).get('state')! }), /não autorizou/)
  falso.modo.escopo = 'openid email'
  await assert.rejects(conectar(), /permissão de enviar/)
  assert.deepEqual(falso.soltos, ['renova-secreto'])
  assert.equal(contaDe(7), undefined)
  assert.throws(() => comecar(montar(7)!, 'http://192.168.0.9:5100'), /computador onde/)
})
test('o e-mail sai com o texto, o nome de quem vende e como parar, e o lead anda um passo', async () => {
  const r = await mandar(alvo)
  assert.match(r.aviso, /^E-mail enviado\. Volta em/)
  assert.equal(falso.cartas.length, 1)
  assert.equal(falso.cartas[0].para, 'dono@alvo.test')
  assert.match(falso.cartas[0].cru, /^From: .*<ana@gmail\.test>/m)
  assert.match(falso.cartas[0].cru, /Oi, tudo bem\?/)
  assert.match(falso.cartas[0].cru, /responder pedindo/)
  assert.match(falso.cartas[0].cru, /List-Unsubscribe: <mailto:ana@gmail\.test/i)
  const l = ver.lead(montar(7)!, { id: alvo })
  assert.deepEqual([l.passo, l.etapa, l.historia[0].tipo, l.historia[0].texto.startsWith('Assunto: Uma ideia')], [1, 'contato', 'email', true])
})
test('no último passo o lead espera a resposta em vez de sair da fila', async () => {
  rodar('update leads set passo = 9 where id = ?', alvo)
  await mandar(alvo)
  assert.equal(ver.lead(montar(7)!, { id: alvo }).etapa, 'contato')
})
test('dois cliques juntos mandam um e-mail só', async () => {
  const r = await Promise.allSettled([mandar(alvo), mandar(alvo)])
  assert.deepEqual(r.map((x) => x.status).sort(), ['fulfilled', 'rejected'])
  assert.equal(falso.cartas.length, 1)
})
test('contato frio tem limite por conta e por dia; quem já conversou não entra', async () => {
  assert.throws(() => acoes['email.limite'](montar(7)!, { limite: 100 }), /direção/)
  assert.throws(() => acoes['email.limite'](montar(1)!, { limite: 500 }))
  acoes['email.limite'](montar(1)!, { limite: 5 })
  for (let i = 0; i < 5; i++) rodar("insert into emails (pessoa_id, de, para, assunto, frio, em) values (8, 'ana@gmail.test', ?, '', 1, strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'))", `x${i}@x.test`)
  assert.equal(consultas.correio(montar(7)!).frios, 5)
  await assert.rejects(mandar(alvo), /Já saíram 5/)
  leads['lead.contato'](montar(7)!, { id: alvo, canal: 'ligacao', resultado: 'conversou' })
  await mandar(alvo)
  assert.equal(falso.cartas.length, 1)
})
test('quem pediu para parar não recebe, nem cadastrado de novo', async () => {
  acoes['email.parar'](montar(7)!, { lead: alvo })
  assert.equal(ver.lead(montar(7)!, { id: alvo }).sem_email, true)
  await assert.rejects(mandar(alvo), /não receber/)
  const { id } = um<{ id: number }>("select id from leads where dono_id = 7 and etapa = 'contato' and id <> ? limit 1", alvo)!
  rodar("update leads set email = 'Dono@Alvo.test' where id = ?", id)
  await assert.rejects(mandar(id), /não receber/)
  acoes['email.liberar'](montar(7)!, { lead: alvo })
  await mandar(alvo)
})
test('envio recusado não conta nem anda o lead; envio incerto não deixa repetir', async () => {
  falso.modo.envio = 429
  await assert.rejects(mandar(alvo), /limite de envios/)
  falso.modo.envio = 400
  await assert.rejects(mandar(alvo), /recusou esse endereço/)
  assert.equal(numero('select count(*) from emails'), 0)
  falso.modo.mudo = true
  await assert.rejects(mandar(alvo), /Não sei se o e-mail saiu/)
  falso.modo.mudo = false
  falso.modo.envio = 200
  await assert.rejects(mandar(alvo), /Acabou de sair/)
  assert.equal(ver.lead(montar(7)!, { id: alvo }).passo, 0)
  assert.equal(falso.cartas.length, 0)
})
test('acesso retirado no Google desconecta e pede para conectar de novo', async () => {
  falso.modo.caiu = true
  await assert.rejects(mandar(alvo), /Conecte de novo/)
  assert.equal(consultas.correio(montar(7)!).ligado, false)
  assert.equal(numero('select count(*) from emails'), 0)
})
test('desconectar e sair da equipe apagam a autorização', async () => {
  await fora['email.desligar'](montar(7)!)
  assert.deepEqual([contaDe(7), falso.soltos], [undefined, ['renova-secreto']])
  await conectar(8)
  equipe['pessoa.desligar'](montar(1)!, { id: 8, carteira: 7 })
  assert.equal(contaDe(8), undefined)
})
test('não manda no exemplo, sem conta, com campo sobrando nem de lead de outra pessoa', async () => {
  await assert.rejects(mandar(alvo, { texto: 'Oi, {contato}' }), /entre chaves/)
  await assert.rejects(mandar(alvo, { assunto: ' ' }), /assunto/)
  await assert.rejects(mandar(alvo, {}, 9))
  rodar('update empresa set exemplo = 1')
  await assert.rejects(mandar(alvo), /exemplo/)
  rodar('update empresa set exemplo = 0')
  rodar('delete from contas_email')
  await assert.rejects(mandar(alvo), /Conecte o seu Gmail/)
  assert.equal(falso.cartas.length, 0)
})
test('o assunto não injeta cabeçalho', async () => {
  await mandar(alvo, { assunto: 'Oi\r\nBcc: outro@x.test' })
  assert.doesNotMatch(falso.cartas[0].cru, /^Bcc:/im)
})
