import assert from 'node:assert/strict'
import { before, test } from 'node:test'
process.env.PEGASUS_DADOS = ':memory:'
const { semear } = await import('../server/semente.ts')
const { acoes, consultas } = await import('../server/registro.ts')
const { montar } = await import('../server/sessao.ts')
const { numero, rodar, um, transacao } = await import('../server/bd.ts')
const { soltarAvisos } = await import('../server/avisos.ts')
const { abertoCom, formularios, publico, receber: receberEm } = await import('../server/formulario.ts')
const { FORMULARIO, MODELOS, TEMAS, apelido, campo, lerCidade } = await import('../shared/formulario.ts')
const { hoje } = await import('../shared/datas.ts')

const como = (id: number) => montar(id)!
const nega = (f: () => unknown, status = 403) => assert.throws(() => transacao(f), (e: { status?: number }) => e.status === status)
const lead = (id: number) => um<{ empresa: string; telefone: string; dono_id: number | null; etapa: string; origem: string; proximo_em: string | null; cidade: string; uf: string }>('select * from leads where id = ?', id)!
const primeiro = () => formularios()[0]
const salvar = (x = {}) => acoes['formulario.salvar'](como(1), { id: primeiro()?.id, form: { ...FORMULARIO, codigo: '', ativo: true, ...x } })
const receber = (a: Record<string, unknown>) => receberEm(primeiro().codigo, a)
const pedido = (n: number, x = {}) => ({ nome: 'Rita Lemos', telefone: `(11) 97000-${String(n).padStart(4, '0')}`, empresa: `Loja ${n}`, de: 'instagram', ...x })
before(() => semear())

test('só quem cuida da empresa inteira mexe no formulário, e o link não muda ao salvar', () => {
  for (const id of [4, 7]) nega(() => acoes['formulario.salvar'](como(id), { form: { ...FORMULARIO, ativo: true } }))
  assert.equal(abertoCom(''), false)
  salvar()
  const { codigo, id } = primeiro()
  assert.equal(codigo.length, 10)
  assert.ok(abertoCom(codigo))
  salvar({ titulo: 'Outro' })
  assert.equal(primeiro().codigo, codigo)
  nega(() => consultas.formulario(como(7), { id }))
  const c = consultas.formularios(como(7))
  assert.deepEqual([c.muda, c.formularios.length, c.formularios[0].chegaram], [false, 1, null])
  // o visitante não descobre quem recebe
  for (const k of ['para', 'codigo', 'canais', 'resposta', 'nome']) assert.ok(!(k in publico(codigo)))
  salvar({ ativo: false })
  assert.equal(abertoCom(codigo), false)
  salvar()
})
test('pedido novo vira lead para hoje, em rodízio, com aviso e na frente da fila', () => {
  const donos = Array.from({ length: 4 }, (_, i) => receber(pedido(i, { cidade: 'Campinas - sp', mensagem: 'Quero um orçamento' })).dono)
  assert.equal(new Set(donos).size, 4)
  const id = numero("select id from leads where empresa = 'Loja 0'")
  const l = lead(id)
  assert.deepEqual([l.origem, l.proximo_em, l.cidade, l.uf], ['Formulário, Instagram', hoje(), 'Campinas', 'SP'])
  soltarAvisos()
  assert.equal(numero("select count(*) from entregas where pessoa_id = ? and titulo = 'Loja 0 pediu contato'", donos[0]), 1)
  const f = consultas.fila(como(donos[0]!), {}).fila
  assert.equal(f[0].id, id)
  assert.match(f[0].fala, /Recebi seu pedido/)
  acoes['lead.contato'](como(donos[0]!), { id, canal: 'whatsapp', resultado: 'sem_resposta' })
  assert.ok(!consultas.fila(como(donos[0]!), {}).fila.some((x) => x.pediu))
})
test('quem já está no banco não duplica, não perde o dono e não tem o cadastro trocado', () => {
  const a = receber(pedido(50))
  rodar("update leads set etapa = 'descartado', motivo = 'Sem interesse', proximo_em = null, dono_id = 8 where id = ?", a.lead)
  const antes = numero('select count(*) from leads')
  const b = receber(pedido(50, { empresa: 'Nome Trocado', telefone: '+55 11 97000-0050' }))
  assert.deepEqual([b.lead, b.dono, b.novo], [a.lead, 8, false])
  assert.equal(numero('select count(*) from leads'), antes)
  const l = lead(a.lead)
  assert.deepEqual([l.empresa, l.etapa, l.proximo_em], ['Loja 50', 'novo', hoje()])
  assert.equal(consultas.lead(como(8), { id: a.lead }).chegadas.length, 2)
  // empresa de mesmo nome com outro telefone é outra pessoa
  assert.ok(receber(pedido(51, { empresa: 'Loja 50' })).novo)
})
test('sem dono avisa quem distribui; pessoa que saiu cai no rodízio', () => {
  salvar({ para: 'sem' })
  const a = receber(pedido(60))
  assert.equal(a.dono, null)
  assert.ok(numero("select count(*) from avisos where titulo = 'Loja 60 pediu contato' and autor_id = 1"))
  assert.equal(numero("select count(*) from avisos where titulo = 'Loja 60 pediu contato' and autor_id = 7"), 0)
  salvar({ para: '9' })
  assert.equal(receber(pedido(61)).dono, 9)
  rodar('update pessoas set ativo = 0 where id = 9')
  assert.notEqual(receber(pedido(62)).dono, 9)
  rodar('update pessoas set ativo = 1 where id = 9')
  nega(() => salvar({ para: '9999' }), 400)
})
test('confere o que chega e só aceita o que foi pedido', () => {
  salvar({ campos: [campo('nome'), campo('telefone'), campo('empresa'), campo('email', { obrigatorio: true })] })
  nega(() => receber(pedido(70)), 400)
  nega(() => receber(pedido(70, { email: 'torto' })), 400)
  nega(() => receber(pedido(70, { email: 'a@b.com', telefone: '123' })), 400)
  const { lead: id } = receber(pedido(70, { email: 'A@b.com', empresa: '', cidade: 'Santos', de: 'inventado', dono_id: 1 }))
  const l = lead(id)
  assert.deepEqual([l.empresa, l.cidade, l.origem], ['Rita Lemos', '', 'Formulário, Link direto'])
  const c = consultas.formulario(como(1), { id: primeiro().id }).canais
  assert.ok(c.some((x) => x.canal === 'Instagram' && x.n >= 8))
})
test('lugares repetidos somem e a cidade se separa do estado', () => {
  salvar({ canais: ['Instagram', 'instagram ', '', 'Cartão de visita'] })
  assert.deepEqual(primeiro().canais, ['Instagram', 'Cartão de visita'])
  assert.equal(apelido('Cartão de visita'), 'cartao-de-visita')
  assert.deepEqual(lerCidade('Embu-Guaçu'), { cidade: 'Embu-Guaçu', uf: '' })
  assert.deepEqual(lerCidade('Rio de Janeiro/RJ'), { cidade: 'Rio de Janeiro', uf: 'RJ' })
})
test('perguntas livres: cada tipo confere a sua resposta e tudo chega junto com o pedido', () => {
  const r = acoes['formulario.salvar'](como(1), { form: { ...FORMULARIO, nome: 'Orçamento', ativo: true, codigo: 'Meu Orçamento', resposta: 'Oi, {contato}. É sobre o orçamento.', campos: [campo('nome'), campo('email'), campo('escolha', { nome: 'O que precisa?', opcoes: ['Site', 'Loja', 'Site'], obrigatorio: true }), campo('varias', { id: 'c2', nome: 'Extras?', opcoes: ['A', 'B', 'C'] }), campo('nota', { id: 'c3', nome: 'Nota?' }), campo('data', { id: 'c4', nome: 'Quando?' }), campo('aviso', { id: 'c5' })] } })
  const cod = 'meu-orcamento'
  assert.ok(abertoCom(cod))
  // sem telefone no formulário, o e-mail vira obrigatório sozinho
  nega(() => receberEm(cod, { nome: 'Bia', c1: 'Site' }), 400)
  nega(() => receberEm(cod, { nome: 'Bia', email: 'bia@x.com' }), 400)
  nega(() => receberEm(cod, { nome: 'Bia', email: 'bia@x.com', c1: 'Outra' }), 400)
  nega(() => receberEm(cod, { nome: 'Bia', email: 'bia@x.com', c1: 'Site', c3: '9' }), 400)
  const x = receberEm(cod, { nome: 'Bia', email: 'bia@x.com', c1: 'Site', c2: ['A', 'C'], c3: '5', c4: '2030-02-01', c5: 'x', c9: 'y' })
  assert.deepEqual(consultas.lead(como(1), { id: x.lead }).chegadas[0].respostas, [{ p: 'O que precisa?', r: 'Site' }, { p: 'Extras?', r: 'A, C' }, { p: 'Nota?', r: '5 de 5' }, { p: 'Quando?', r: '1 fev 2030' }])
  assert.match(consultas.fila(como(x.dono!), {}).fila.find((l) => l.id === x.lead)!.fala, /sobre o orçamento/)
  // outro lead sem telefone não é confundido com este
  assert.ok(receberEm(cod, { nome: 'Leo', email: 'leo@x.com', c1: 'Loja' }).novo)
  assert.equal(consultas.formulario(como(1), { id: r.id }).chegadas.length, 2)
  const base = consultas.formulario(como(1), { id: r.id }).form
  nega(() => acoes['formulario.salvar'](como(1), { form: { ...base } }), 409)
  for (const ruim of [{ campos: [campo('nome')] }, { campos: [campo('telefone')] }, { campos: [campo('nome'), campo('telefone'), campo('telefone')] }, { estilo: { ...base.estilo, capa: 'red;}' } }, { estilo: { ...base.estilo, imagem: 'https://x.com/a.png' } }, { fim: { ...base.fim, acao: 'link', link: 'javascript:alert(1)' } }, { codigo: 'ab' }])
    nega(() => acoes['formulario.salvar'](como(1), { id: r.id, form: { ...base, ...ruim } as never }), 400)
  acoes['formulario.salvar'](como(1), { id: r.id, form: { ...base, ate: '2020-01-01' } })
  assert.equal(abertoCom(cod), false)
  acoes['formulario.apagar'](como(1), { id: r.id })
  assert.ok(um('select id from leads where id = ?', x.lead))
  nega(() => acoes['formulario.apagar'](como(7), { id: primeiro().id }))
})
test('modelos e temas prontos passam pela conferência; o formulário da versão antiga é aproveitado', () => {
  for (const m of MODELOS) for (const t of TEMAS) {
    const r = acoes['formulario.salvar'](como(1), { form: { ...m.form, estilo: { ...m.form.estilo, ...t.estilo } } })
    acoes['formulario.apagar'](como(1), { id: r.id })
  }
  rodar('delete from formularios')
  rodar("insert into ajustes (chave, valor) values ('formulario', ?)", JSON.stringify({ codigo: 'antigo1234', ativo: true, titulo: 'Oi', texto: 'T', obrigado: 'Valeu', perguntas: { empresa: 'sim', email: 'opcional', cidade: 'nao', segmento: 'nao', mensagem: 'opcional' }, para: 'roda', canais: ['Site'] }))
  assert.ok(abertoCom('antigo1234'))
  const f = primeiro()
  assert.deepEqual([f.titulo, f.fim.texto, f.campos.map((c) => c.id)], ['Oi', 'Valeu', ['nome', 'telefone', 'empresa', 'email', 'mensagem']])
  assert.equal(numero("select count(*) from ajustes where chave = 'formulario'"), 0)
})
