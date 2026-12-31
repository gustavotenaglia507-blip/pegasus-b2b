import assert from 'node:assert/strict'
import { before, test } from 'node:test'
process.env.PEGASUS_DADOS = ':memory:'
delete process.env.DEEPSEEK_API_KEY
const { semear } = await import('../server/semente.ts')
const { acoes, consultas, fora } = await import('../server/peg.ts')
const { acoes: todas } = await import('../server/registro.ts')
const { montar } = await import('../server/sessao.ts')
const { hoje } = await import('../shared/datas.ts')
const { rodar, todos, um, numero } = await import('../server/bd.ts')

// cada pergunta do teste chega um minuto depois da outra, para não bater no limite por minuto
const relogio = Date.now
let minutos = 0
Date.now = () => relogio() + 61_000 * minutos
const perguntar = (id: number, texto: string, conversa?: number) => (minutos++, 0) || fora['peg.perguntar'](montar(id)!, { texto, conversa })
type Pedido = { messages: { role: string; content: string }[] }
/** Finge o DeepSeek: primeiro chama a ferramenta, depois responde com o que `fim` disser. */
async function comIA<T>(nome: string, args: object, fim: (saida: string) => string, f: (enviado: string[]) => Promise<T>) {
  const enviado: string[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (_: unknown, o: { body: string }) => {
    enviado.push(o.body)
    const ultima = (JSON.parse(o.body) as Pedido).messages.at(-1)!
    const message = ultima.role === 'user' ? { role: 'assistant', content: null, tool_calls: [{ id: 'a', type: 'function', function: { name: nome, arguments: JSON.stringify(args) } }] } : { role: 'assistant', content: fim(ultima.content) }
    return new Response(JSON.stringify({ choices: [{ message }] }))
  }) as typeof fetch
  process.env.DEEPSEEK_API_KEY = 'teste'
  try {
    return await f(enviado)
  } finally {
    globalThis.fetch = original
    delete process.env.DEEPSEEK_API_KEY
  }
}
before(() => {
  semear()
  // no fim da tarde a fila do exemplo já terminou: deixa uma empresa para hoje a qualquer hora
  rodar("update leads set proximo_em = ?, etapa = 'contato' where id = (select id from leads where dono_id = 7 and etapa in ('novo','contato') limit 1)", hoje())
})

test('sem chave o Pégaso responde em modo de teste com os dados do sistema', async () => {
  const r = await perguntar(7, 'Quem eu ligo hoje?')
  assert.equal(r.ia, false)
  assert.match(r.texto, /para falar hoje|terminou/)
  assert.doesNotMatch(r.texto, /\[(empresa|contato) \d+\]/)
})

test('para a IA vão códigos no lugar de nomes e anotações, e nada de telefone ou e-mail', async () => {
  const alvo = um<{ id: number }>("select l.id from leads l join atividades a on a.lead_id = l.id where l.dono_id = 7 and a.texto <> '' limit 1")!.id
  const segredos = [
    ...todos<{ empresa: string; contato: string; telefone: string; email: string }>('select empresa, contato, telefone, email from leads').flatMap((l) => [l.empresa, l.contato, l.telefone, l.email]),
    ...todos<{ nome: string }>('select nome from pessoas').map((p) => p.nome),
    ...todos<{ texto: string }>('select distinct texto from atividades where lead_id = ? and length(texto) > 12', alvo).map((a) => a.texto),
  ].filter(Boolean)
  for (const [nome, args] of [['fila_de_hoje', {}], ['historico_da_empresa', { empresa: `[empresa ${alvo}]` }], ['negocios_abertos', {}], ['negocios_fechados', {}], ['ranking', { periodo: 'mes' }], ['quando_ligar', {}]] as const)
    await comIA(nome, args, () => 'ok', async (enviado) => {
      await perguntar(7, 'Oi')
      const tudo = enviado.join('')
      assert.ok(enviado.length === 2 && !JSON.parse(enviado[1]).messages.at(-1).content.includes('"erro"'), nome)
      for (const s of segredos) assert.ok(!tudo.includes(s), `${nome} mandou para a IA: ${s}`)
    })
})

test('o código vira nome na resposta, e só para quem pode ver a empresa', async () => {
  const alheio = um<{ id: number; empresa: string }>('select id, empresa from leads where dono_id is not null and dono_id <> 7 limit 1')!
  await comIA('fila_de_hoje', {}, (s) => `Comece por ${/\[empresa \d+\]/.exec(s)![0]} e não por [empresa ${alheio.id}].`, async () => {
    const r = await perguntar(7, 'Quem eu ligo hoje?')
    assert.doesNotMatch(r.texto, /\[empresa/)
    assert.ok(!r.texto.includes(alheio.empresa) && r.texto.includes('(sem acesso)'))
  })
})

test('a conversa fica guardada, continua de onde parou e é só de quem perguntou', async () => {
  const a = await perguntar(7, 'Quem eu ligo hoje?')
  const b = await perguntar(7, 'Como foi a semana?', a.conversa)
  assert.equal(b.conversa, a.conversa)
  assert.equal(consultas['peg.conversa'](montar(7)!, { id: a.conversa }).falas.length, 4)
  assert.ok(!consultas['peg.conversas'](montar(1)!).some((c) => c.id === a.conversa))
  assert.throws(() => consultas['peg.conversa'](montar(1)!, { id: a.conversa }), /não encontrei/)
  await assert.rejects(perguntar(4, 'E aí?', a.conversa), /não encontrei/)
  assert.throws(() => acoes['peg.apagar'](montar(1)!, { id: a.conversa }), /não encontrei/)
  acoes['peg.apagar'](montar(7)!, { id: a.conversa })
  assert.equal(numero('select count(*) from peg_falas where conversa_id = ?', a.conversa), 0)
})

test('lembrete e anotação só acontecem depois de confirmar', async () => {
  const antes = numero('select count(*) from avisos')
  await comIA('preparar_lembrete', { titulo: 'Revisar a fila', quando: '2099-01-05T09:00' }, () => 'Confira e confirme.', async () => {
    const r = await perguntar(7, 'Me lembre')
    assert.equal(numero('select count(*) from avisos'), antes)
    assert.equal(r.propostas[0].nome, 'aviso.agendar')
    todas['aviso.agendar'](montar(7)!, r.propostas[0].dados as never)
    assert.equal(numero('select count(*) from avisos'), antes + 1)
  })
  const l = um<{ id: number; nota: string }>("select id, nota from leads where dono_id = 7 and etapa = 'contato' limit 1")!
  await comIA('preparar_anotacao', { empresa: `[empresa ${l.id}]`, texto: 'Prefere falar de manhã' }, () => 'Pronto para confirmar.', async () => {
    const r = await perguntar(7, 'Anote')
    todas['lead.editar'](montar(7)!, r.propostas[0].dados as never)
    assert.equal(um<{ nota: string }>('select nota from leads where id = ?', l.id)!.nota, [l.nota, 'Prefere falar de manhã'].filter(Boolean).join('\n'))
  })
})

test('créditos: cobra pelo tamanho, não cobra falha, para no fim e mostra o gasto de cada um só à direção', async () => {
  const { consultas: planos } = await import('../server/planos.ts')
  const { rodar } = await import('../server/bd.ts')
  rodar('delete from uso')
  rodar('delete from peg_gastos')
  const original = globalThis.fetch
  const antes = process.env.DEEPSEEK_API_KEY
  process.env.DEEPSEEK_API_KEY = 'teste'
  const responder = (tokens: number, status = 200) => { globalThis.fetch = (async () => new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }], usage: { total_tokens: tokens } }), { status })) as typeof fetch }
  try {
    responder(2300)
    const r = await perguntar(1, 'oi')
    assert.deepEqual([r.creditos, r.resta], [3, 297])
    responder(0, 500)
    await assert.rejects(perguntar(1, 'oi'))
    assert.equal(planos.plano(montar(1)!).gasto.creditos, 3)
    assert.equal(consultas['peg.conversas'](montar(1)!).find((c) => c.id === r.conversa)?.creditos, 3)
    // apagar a conversa não devolve crédito
    acoes['peg.apagar'](montar(1)!, { id: r.conversa })
    assert.equal(planos.plano(montar(1)!).pessoas[0].n, 3)
    assert.deepEqual(planos.plano(montar(4)!).pessoas, [])
    // a última tarefa termina mesmo custando mais do que resta
    responder(900_000)
    const fim = await perguntar(1, 'oi')
    assert.deepEqual([fim.creditos, fim.resta], [297, 0])
    await assert.rejects(perguntar(1, 'oi'), /créditos/)
  } finally {
    globalThis.fetch = original
    if (antes === undefined) delete process.env.DEEPSEEK_API_KEY
    else process.env.DEEPSEEK_API_KEY = antes
  }
})

test('sem chave, pedidos diretos deixam a ação certa pronta, e ela roda com as regras de sempre', async () => {
  const pedir = async (t: string, quem = 1) => (await perguntar(quem, t))
  const fazer = (p: { nome: string; dados: unknown }, quem = 1) => (todas as unknown as Record<string, (c: unknown, a: unknown) => { id?: number }>)[p.nome](montar(quem)!, p.dados)
  const um_so = async (t: string, nome: string, quem = 1) => { const r = await pedir(t, quem); assert.equal(r.propostas[0]?.nome, nome, `${t} => ${r.texto}`); return r.propostas[0] }
  const novo = await um_so('Criar lead Padaria São João, 11 98888-7777, contato Rita Lemos, em Campinas', 'lead.criar')
  assert.deepEqual(novo.dados.lead, { empresa: 'Padaria São João', telefone: '11 98888-7777', contato: 'Rita Lemos', cidade: 'Campinas' })
  const antes = numero('select count(*) from leads')
  const { id } = fazer(novo)
  assert.equal(numero('select count(*) from leads'), antes + 1)
  // sem acento e com artigo também acha
  assert.equal((await pedir('abrir a padaria sao joao')).ir?.rota, `/leads?lead=${id}`)
  assert.equal((await pedir('Pégaso, me leva para o campo de vendas')).ir?.rota, '/vendas')
  assert.equal((await pedir('Abrir os formulários')).ir?.rota, '/formularios')
  const ligou = await um_so('falei com a Padaria São João: pediu para voltar com preço', 'lead.contato')
  assert.deepEqual([ligou.dados.resultado, ligou.dados.texto, ligou.leve], ['conversou', 'Pediu para voltar com preço', true])
  assert.equal((await um_so('Padaria São João não atendeu', 'lead.contato')).dados.resultado, 'sem_resposta')
  assert.match((await pedir('abrir negócio com a Padaria São João')).texto, /De quanto/)
  const neg = await um_so('Abrir negócio com a Padaria São João de R$ 2.500', 'negocio.criar')
  assert.equal(neg.dados.valor, 250_000)
  fazer(neg)
  const move = await um_so('passar Padaria São João para negociação', 'negocio.mover')
  assert.equal(move.dados.etapa, 'negociacao')
  const reuniao = await um_so('marcar reunião com a Padaria São João amanhã às 14h30 sobre o contrato', 'reuniao.marcar')
  assert.match(String(reuniao.dados.em), /T14:30:00$/)
  assert.equal(reuniao.dados.pauta, 'o contrato')
  const nota = await um_so('Anotar em Padaria São João: abre às 6h todo dia 5', 'negocio.registrar')
  assert.equal(nota.dados.texto, 'Abre às 6h todo dia 5')
  // vender e perder nunca rodam sozinhos
  assert.equal((await um_so('perdi a Padaria São João por preço', 'negocio.perder')).leve, false)
  const venda = await um_so('vendi para a Padaria São João por 3 mil', 'negocio.ganhar')
  assert.deepEqual([venda.dados.valor, venda.leve], [300_000, false])
  fazer(venda)
  const lembra = await um_so('Me lembre amanhã às 9h de revisar a fila', 'aviso.agendar')
  assert.deepEqual([lembra.dados.titulo, String(lembra.dados.primeira_em).slice(11, 16), lembra.leve], ['Revisar a fila', '09:00', true])
  assert.match((await pedir('me lembre de ligar')).texto, /Quando/)
  assert.equal((await um_so('avisar a equipe que a meta mudou', 'aviso.agendar')).leve, false)
  assert.match((await pedir('me dê ideias')).texto, /Pelos seus números:\n• /)
  assert.match((await pedir('blá blá')).texto, /Não entendi/)
})
test('o Pégaso cria e muda formulários, e abrir ao público sempre pede confirmação', async () => {
  const { acoes: f } = await import('../server/formulario.ts')
  const { formularios } = await import('../server/formulario.ts')
  const p = (await perguntar(1, 'criar formulário de orçamento')).propostas[0]
  f['formulario.salvar'](montar(1)!, p.dados as never)
  assert.deepEqual([formularios()[0].nome, formularios()[0].ativo], ['Orçamento', false])
  const cor = (await perguntar(1, 'mudar a cor do formulário para verde')).propostas[0]
  assert.equal(cor.leve, true)
  f['formulario.ajustar'](montar(1)!, cor.dados as never)
  assert.equal(formularios()[0].estilo.capa, '#1f7a4d')
  const titulo = (await perguntar(1, 'trocar o título do formulário de orçamento para Quanto custa?')).propostas[0]
  f['formulario.ajustar'](montar(1)!, titulo.dados as never)
  assert.equal(formularios()[0].titulo, 'Quanto custa')
  const abre = (await perguntar(1, 'publicar formulário orçamento')).propostas[0]
  assert.equal(abre.leve, false)
  f['formulario.ajustar'](montar(1)!, abre.dados as never)
  // no ar, qualquer mudança aparece para quem é de fora
  assert.equal((await perguntar(1, 'mudar o tema do formulário para noite')).propostas[0].leve, false)
  await assert.rejects(perguntar(7, 'publicar formulário orçamento'), /não muda/)
  assert.throws(() => f['formulario.ajustar'](montar(7)!, abre.dados as never), /não muda/)
})
test('com IA, as ferramentas novas agem e não mandam nome de empresa para fora', async () => {
  rodar('delete from uso')
  const l = um<{ id: number; empresa: string }>("select id, empresa from leads l where dono_id = 7 and etapa = 'contato' limit 1")!
  for (const [nome, args, acao] of [['preparar_negocio', { empresa: `[empresa ${l.id}]`, valor: 2500 }, 'negocio.criar'], ['preparar_contato', { empresa: l.empresa, canal: 'whatsapp', resultado: 'interessado' }, 'lead.contato'], ['preparar_venda', { empresa: `[empresa ${l.id}]` }, ''], ['abrir_empresa', { empresa: `[empresa ${l.id}]` }, ''], ['ideias', {}, '']] as const)
    await comIA(nome, args, () => 'ok', async (enviado) => {
      const r = await perguntar(7, 'Faça')
      assert.equal(r.propostas[0]?.nome ?? '', acao, nome)
      if (nome === 'preparar_negocio') assert.equal(r.propostas[0].dados.valor, 250_000)
      if (nome === 'abrir_empresa') assert.equal(r.ir?.rota, `/leads?lead=${l.id}`)
      if (nome !== 'preparar_contato') assert.ok(!enviado.join('').includes(l.empresa), nome)
    })
})
