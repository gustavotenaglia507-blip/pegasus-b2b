import assert from 'node:assert/strict'
import { before, test } from 'node:test'
process.env.PEGASUS_DADOS = ':memory:'
const { semear } = await import('../server/semente.ts')
const { acoes, consultas } = await import('../server/registro.ts')
const { montar } = await import('../server/sessao.ts')
const { numero, rodar, um, todos, transacao } = await import('../server/bd.ts')
const { soltarAvisos } = await import('../server/avisos.ts')
const { agora, hoje, paraMomento, somar, somarUteis, proximoUtil } = await import('../shared/datas.ts')
const { letraSobre, somarProposta } = await import('../shared/proposta.ts')
const { lerPct } = await import('../shared/numeros.ts')

const como = (id: number) => montar(id)!
const nega = (f: () => unknown, status = 403) => assert.throws(() => transacao(f), (e: { status?: number }) => e.status === status)
const daqui = (min: number) => paraMomento(new Date(Date.now() + min * 60_000))
const leadDe = (id: number, n = 0) => todos<{ id: number }>("select id from leads where dono_id = ? and etapa = 'contato' order by id", id)[n].id
const negocioDe = (id: number, n = 0) => todos<{ id: number; lead_id: number; valor: number; etapa: string }>("select id, lead_id, valor, etapa from negocios where dono_id = ? and situacao = 'aberto' order by id", id)[n]
before(() => {
  semear()
  rodar('delete from reunioes')
})

test('conversa rápida no negócio: sem resposta não tira de parado, com volta cria lembrete do dono', () => {
  const n = negocioDe(7)
  rodar("update negocios set mexido_em = '2020-01-02T10:00:00' where id = ?", n.id)
  acoes['negocio.registrar'](como(7), { id: n.id, tipo: 'whatsapp', resultado: 'sem_resposta' })
  assert.equal(um<{ mexido_em: string }>('select mexido_em from negocios where id = ?', n.id)!.mexido_em, '2020-01-02T10:00:00')
  const volta = somarUteis(hoje(), 2)
  acoes['negocio.registrar'](como(4), { id: n.id, tipo: 'ligacao', resultado: 'conversou', voltar_em: volta })
  const a = um<{ autor_id: number; proxima_em: string; publico: string }>('select autor_id, proxima_em, publico from avisos order by id desc limit 1')!
  assert.deepEqual({ ...a }, { autor_id: 7, proxima_em: `${volta}T09:00:00`, publico: 'eu' })
  nega(() => acoes['negocio.registrar'](como(7), { id: n.id, tipo: 'ligacao', resultado: 'conversou', voltar_em: hoje() }), 400)
})

test('reunião: tira da fila até o dia, não deixa dois no mesmo horário e respeita o cargo', () => {
  const [a, b] = [leadDe(7), leadDe(7, 1)]
  const dia = proximoUtil(somar(hoje(), 3))
  const { id } = acoes['reuniao.marcar'](como(7), { lead: a, em: `${dia}T10:00`, duracao: 60 })
  assert.equal(um<{ proximo_em: string }>('select proximo_em from leads where id = ?', a)!.proximo_em, dia)
  nega(() => acoes['reuniao.marcar'](como(7), { lead: b, em: `${dia}T10:30` }), 409)
  acoes['reuniao.marcar'](como(7), { lead: b, em: `${dia}T11:00` })
  nega(() => acoes['reuniao.marcar'](como(7), { lead: b, em: `${somar(hoje(), -1)}T11:00` }), 400)
  nega(() => consultas.reuniao(como(8), { id }))
  nega(() => acoes['reuniao.encerrar'](como(7), { id, situacao: 'feita' }), 409)
  assert.ok(consultas.reuniao(como(4), { id }).preparo.length >= 2)
  acoes['reuniao.cancelar'](como(7), { id })
  assert.ok(!consultas.agenda(como(7), {}).reunioes.some((r) => r.id === id))
})

test('lembrete da reunião sai meia hora antes, uma vez só, para o dono', () => {
  const l = leadDe(8)
  acoes['reuniao.marcar'](como(4), { lead: l, em: daqui(120) })
  const r = um<{ id: number }>('select max(id) as id from reunioes')!.id
  const avisos = () => numero("select count(*) from avisos where autor_id = 8 and titulo like '%reunião com%'")
  soltarAvisos()
  assert.equal(avisos(), 0)
  rodar('update reunioes set em = ? where id = ?', daqui(20), r)
  soltarAvisos()
  soltarAvisos()
  assert.equal(avisos(), 1)
  assert.equal(numero("select count(*) from entregas e join avisos a on a.id = e.aviso_id where e.pessoa_id = 8 and a.titulo like '%reunião com%'"), 1)
})

test('reunião feita conta pontos; quem faltou volta para a fila', () => {
  const [a, b] = [leadDe(9), leadDe(9, 1)]
  for (const lead of [a, b]) {
    acoes['reuniao.marcar'](como(9), { lead, em: daqui(lead === a ? 60 : 200) })
    rodar('update reunioes set em = ? where lead_id = ?', daqui(-90), lead)
  }
  assert.equal(consultas.agenda(como(9), {}).semDesfecho.length, 2)
  const id = (lead: number) => um<{ id: number }>('select id from reunioes where lead_id = ?', lead)!.id
  assert.equal(acoes['reuniao.encerrar'](como(9), { id: id(a), situacao: 'feita' }).festa?.pontos, 40)
  acoes['reuniao.encerrar'](como(9), { id: id(b), situacao: 'faltou' })
  assert.equal(um<{ proximo_em: string }>('select proximo_em from leads where id = ?', b)!.proximo_em, somarUteis(hoje(), 1))
  nega(() => acoes['reuniao.encerrar'](como(9), { id: id(a), situacao: 'feita' }), 409)
})

test('proposta: soma, salva, envia uma vez e muda o valor do negócio', () => {
  assert.deepEqual(somarProposta([{ nome: 'a', qtd: 1.5, preco: 1001 }, { nome: 'b', qtd: 2, preco: 500 }], 100), { soma: 2502, desconto: 100, total: 2402 })
  const n = todos<{ id: number }>("select id from negocios where dono_id = 7 and situacao = 'aberto' and etapa = 'diagnostico'")[0] ?? negocioDe(7)
  const { id } = acoes['proposta.criar'](como(7), { negocio: n.id })
  const base = { id, desconto: 0, validade: somar(hoje(), 10), condicoes: 'À vista', observacoes: '' }
  nega(() => acoes['proposta.salvar'](como(7), { ...base, desconto: 999_999, itens: [{ nome: 'x', qtd: 1, preco: 100 }] }), 400)
  nega(() => acoes['proposta.salvar'](como(7), { ...base, itens: [{ nome: 'x', qtd: 0, preco: 100 }] }), 400)
  acoes['proposta.salvar'](como(7), { ...base, itens: [{ nome: 'Licença', qtd: 2, preco: 150_000 }] })
  nega(() => consultas.proposta(como(8), { id }))
  nega(() => acoes['proposta.salvar'](como(8), { ...base, itens: [] }))
  acoes['proposta.enviada'](como(7), { id })
  assert.equal(consultas.negocio(como(7), { id: n.id }).valor, 300_000)
  nega(() => acoes['proposta.enviada'](como(7), { id }), 409)
  nega(() => acoes['proposta.apagar'](como(7), { id }), 409)
  const copia = acoes['proposta.copiar'](como(7), { id }).id
  assert.equal(consultas.proposta(como(7), { id: copia }).condicoes, 'À vista')
  acoes['proposta.apagar'](como(7), { id: copia })
})

test('marca: só a direção, logo só no plano pago e só imagem', () => {
  nega(() => acoes['empresa.marca'](como(2), { dados: 'x' }))
  rodar("delete from ajustes where chave = 'marca'")
  const logo = 'data:image/png;base64,iVBORw0KGgo='
  acoes['plano.trocar'](como(1), { plano: 'gratis' })
  nega(() => acoes['empresa.marca'](como(1), { logo }))
  acoes['empresa.marca'](como(1), { dados: 'CNPJ 1' })
  acoes['plano.trocar'](como(1), { plano: 'pro' })
  acoes['empresa.marca'](como(1), { logo, cor: '#ffcc00' })
  nega(() => acoes['empresa.marca'](como(1), { logo: 'data:image/svg+xml;base64,AAAA' }), 400)
  nega(() => acoes['empresa.marca'](como(1), { cor: 'red;}' }), 400)
  const p = um<{ id: number }>('select id from propostas limit 1')!.id
  assert.equal(consultas.proposta(como(1), { id: p }).marca.logo, logo)
  acoes['plano.trocar'](como(1), { plano: 'gratis' })
  assert.equal(consultas.proposta(como(1), { id: p }).marca.logo, '')
  assert.deepEqual([letraSobre('#ffcc00'), letraSobre('#1f4f7a')], ['#131519', '#ffffff'])
})

test('venda agenda o pós-venda e grava a comissão; reabrir desfaz os dois', () => {
  const n = negocioDe(10)
  const conta = () => numero('select count(*) from voltas where negocio_id = ? and feito_em is null', n.id)
  acoes['comissao.mudar'](como(1), { pct: 500 })
  acoes['comissao.mudar'](como(1), { pessoa: 10, pct: 1000 })
  const antes = consultas.vendas(como(10), {}).comissao!
  acoes['negocio.ganhar'](como(10), { id: n.id, valor: 100_000, renova: 12 })
  assert.equal(conta(), 4)
  assert.equal(consultas.vendas(como(10), {}).comissao! - antes, 10_000)
  // mudar a porcentagem não mexe no que já foi vendido
  acoes['comissao.mudar'](como(1), { pessoa: 10, pct: 0 })
  assert.equal(todos<{ pct: number }>('select pct from comissoes where negocio_id = ?', n.id)[0].pct, 1000)
  acoes['negocio.reabrir'](como(10), { id: n.id })
  assert.equal(conta(), 0)
  assert.equal(numero('select count(*) from comissoes where negocio_id = ?', n.id), 0)
  nega(() => acoes['comissao.mudar'](como(2), { pct: 100 }))
  assert.deepEqual([lerPct('7,5'), lerPct('101'), lerPct('x')], [750, null, null])
})

test('clientes: procurar, adiar e só quem responde por eles', () => {
  const n = negocioDe(7, 1)
  acoes['negocio.ganhar'](como(7), { id: n.id, valor: 50_000 })
  rodar("update voltas set em = ? where negocio_id = ? and motivo = 'acompanhar'", hoje(), n.id)
  const x = consultas.clientes(como(7), {}).fazer.find((f) => f.negocio_id === n.id)!
  assert.ok(x.fala.includes('Ana'))
  assert.ok(!/[{}]/.test(x.fala))
  nega(() => acoes['cliente.feito'](como(8), { id: x.id, resultado: 'conversou' }))
  acoes['cliente.feito'](como(7), { id: x.id, canal: 'whatsapp', resultado: 'sem_resposta' })
  assert.equal(um<{ em: string }>('select em from voltas where id = ?', x.id)!.em, somarUteis(hoje(), 2))
  acoes['cliente.feito'](como(7), { id: x.id, resultado: 'conversou' })
  assert.ok(!consultas.clientes(como(7), {}).fazer.some((f) => f.id === x.id))
  acoes['cliente.lembrar'](como(7), { lead: n.lead_id, motivo: 'renovar', em: hoje() })
  acoes['cliente.lembrar'](como(7), { lead: n.lead_id, motivo: 'renovar', em: hoje() })
  assert.equal(numero("select count(*) from voltas where lead_id = ? and motivo = 'renovar' and feito_em is null", n.lead_id), 1)
  assert.ok(consultas.clientes(como(8), {}).clientes.every((c) => c.id !== n.lead_id))
})

test('perdas: só para quem tem equipe, só da equipe, e a conta fecha', () => {
  nega(() => consultas.perdas(como(7), {}))
  const d = consultas.perdas(como(4), {})
  assert.ok(d.pessoas.every((p) => [4, 7, 8, 9, 10].includes(p.id)))
  assert.equal(d.pessoas.reduce((s, p) => s + p.perdidos, 0), d.n)
  assert.equal(d.motivos.reduce((s, m) => s + m.n, 0), d.n)
  assert.equal(d.etapas.reduce((s, e) => s + e.n, 0), d.n)
  assert.ok(agora() > d.de)
})
