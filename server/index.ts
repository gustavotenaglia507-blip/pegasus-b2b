import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http'
import { join } from 'node:path'
import { getRequestListener } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { compress } from 'hono/compress'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { streamSSE } from 'hono/streaming'
import { agora } from '../shared/datas.ts'
import { chegaram, soltarAvisos, ultimaEntrega } from './avisos.ts'
import { RAIZ, WEB, copiar, noBanco, numero, temEsquema, todos, transacao, um } from './bd.ts'
import { abrirTodas, criar, emCada, entrarWeb, lerCracha, procurar } from './empresas.ts'
import { abertoCom, publico, receber } from './formulario.ts'
import { MOTIVOS } from '../shared/email.ts'
import { VOLTA, comecar as comecarGoogle, terminar } from './google.ts'
import { completarCelulares } from './leads.ts'
import { acoes, consultas, fora } from './registro.ts'
import { comecar, semear } from './semente.ts'
import { COOKIE, type Ctx, DIAS_SESSAO, abrirSessao, entrar, lerSessao, sair } from './sessao.ts'
import { Falha } from './validar.ts'
import { conectar, contar, desistir, soltar } from './vivo.ts'

// chaves de API, fora do Git. Variável já definida no sistema tem preferência
if (existsSync(join(RAIZ, '.env'))) process.loadEnvFile(join(RAIZ, '.env'))
const DEV = process.argv.includes('--dev')
const HOST = process.env.HOST ?? '127.0.0.1'
const PORTA = Number(process.env.PORT ?? 5100)

if (WEB) abrirTodas()
else {
  if (!temEsquema()) semear()
  transacao(completarCelulares)
}
const soltarTodos = () => (WEB ? emCada(() => void soltarAvisos()) : void soltarAvisos())
soltarTodos()
setInterval(() => {
  try {
    soltarTodos()
  } catch (e) {
    console.error('Avisos:', e)
  }
}, 5_000).unref()

type Env = { Variables: { ctx: Ctx } }
const app = new Hono<Env>()
/** Na web, o endereço de verdade vem de quem hospeda: a última parte do cabeçalho é a que o visitante não inventa. */
const ip = (c: { env: unknown; req: { header(n: string): string | undefined } }) => (WEB && (c.req.header('x-real-ip') ?? c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim())) || ((c.env as { incoming?: IncomingMessage }).incoming?.socket.remoteAddress ?? '')
const batidas = new Map<string, { n: number; ate: number }>()
function frear(chave: string, max: number, janela = 600_000) {
  const t = Date.now()
  const b = batidas.get(chave)
  if (!b || b.ate < t) {
    if (batidas.size > 5000) for (const [k, x] of batidas) if (x.ate < t) batidas.delete(k)
    batidas.set(chave, { n: 1, ate: t + janela })
  } else if (++b.n > max) throw new Falha('Muitas tentativas. Espere alguns minutos', 403)
}

app.onError((e, c) => {
  if (e instanceof Falha) return c.json({ erro: e.message }, e.status)
  if (e instanceof SyntaxError) return c.json({ erro: 'Pedido mal formado' }, 400)
  console.error(e)
  return c.json({ erro: 'Algo quebrou no servidor. O erro ficou registrado na janela dele' }, 500)
})
app.use('*', async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'same-origin')
  // só o formulário público pode aparecer dentro de outro site
  const solto = c.req.path.startsWith('/f/')
  if (!solto) c.header('X-Frame-Options', 'DENY')
  if (!DEV) c.header('Content-Security-Policy', `default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors ${solto ? '*' : "'none'"}; form-action 'self'`)
})
app.use('/api/*', async (c, next) => {
  // toda escrita precisa vir da própria página
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    const origem = c.req.header('origin')
    if (origem && new URL(origem).host !== c.req.header('host')) throw new Falha('Origem não autorizada', 403)
    if (!(c.req.header('content-type') ?? '').startsWith('application/json')) throw new Falha('Pedido mal formado')
  }
  await next()
  c.header('Cache-Control', 'no-store')
})
if (!DEV) app.use(async (c, next) => (c.req.path === '/api/vivo' ? next() : compress()(c, next)))

const corpo = async (c: { req: { json(): Promise<unknown> } }) => {
  const x = await c.req.json()
  if (typeof x !== 'object' || x === null || Array.isArray(x)) throw new Falha('Pedido mal formado')
  return x as Record<string, unknown>
}
const lembrar = (c: Parameters<typeof setCookie>[0], token: string) => setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: DIAS_SESSAO * 86400, secure: new URL(c.req.url).protocol === 'https:' || (WEB && c.req.header('x-forwarded-proto') === 'https') })
const ehExemplo = () => numero('select exemplo from empresa') === 1

// ---------- porta de entrada ----------
app.get('/api/saude', (c) => c.json({ ok: true }))
app.get('/api/porta', (c) => {
  if (WEB) return c.json({ empresa: '', exemplo: false, web: true, perfis: [] })
  const e = um<{ nome: string; exemplo: number }>('select nome, exemplo from empresa')!
  return c.json({
    empresa: e.nome,
    exemplo: !!e.exemplo,
    // nomes só aparecem na empresa de exemplo, onde todos são fictícios
    perfis: e.exemplo ? todos<{ id: number; nome: string; cargo: string; alcance: string }>('select p.id, p.nome, c.nome as cargo, c.alcance from pessoas p join cargos c on c.id = p.cargo_id where p.ativo = 1 group by c.id having p.id = min(p.id) order by c.nivel') : [],
  })
})
app.post('/api/entrar', async (c) => {
  frear(`entrar:${ip(c)}`, 12)
  const a = await corpo(c)
  lembrar(c, (WEB ? entrarWeb : entrar)(String(a.email ?? ''), String(a.senha ?? '')))
  return c.json({ ok: true })
})
app.post('/api/exemplo', async (c) => {
  if (WEB || !ehExemplo()) throw new Falha('A empresa de exemplo já foi substituída', 403)
  const id = Number((await corpo(c)).id)
  if (!numero('select count(*) from pessoas where id = ? and ativo = 1 and senha is null', id)) throw new Falha('Perfil não encontrado', 404)
  lembrar(c, abrirSessao(id))
  return c.json({ ok: true })
})
app.post('/api/comecar', async (c) => {
  frear(`comecar:${ip(c)}`, 5)
  if (WEB) {
    lembrar(c, criar(await corpo(c)))
    return c.json({ ok: true })
  }
  // depois que a empresa é de verdade, ninguém apaga por aqui
  if (!ehExemplo()) throw new Falha('Este sistema já tem uma empresa', 403)
  const a = await corpo(c)
  const id = comecar(a, () => copiar(`exemplo-${agora().replace(/\D/g, '')}.db`))
  lembrar(c, abrirSessao(id))
  contar({ tipo: 'mudou' })
  return c.json({ ok: true })
})
app.post('/api/sair', (c) => {
  const t = getCookie(c, COOKIE)
  const x = WEB ? lerCracha(t) : null
  if (x) noBanco(x.banco, () => sair(x.token))
  else if (t && !WEB) sair(t)
  deleteCookie(c, COOKIE, { path: '/' })
  return c.json({ ok: true })
})

// ---------- formulário público ----------
const noFormulario = <T>(codigo: string, f: () => T): T => {
  const b = WEB ? procurar(() => abertoCom(codigo)) : null
  if (WEB ? !b : !abertoCom(codigo)) throw new Falha('Este formulário não está mais aberto', 404)
  return b ? noBanco(b, f) : f()
}
app.get('/api/formulario/:codigo', (c) => c.json(noFormulario(c.req.param('codigo'), () => publico(c.req.param('codigo')))))
app.post('/api/formulario/:codigo', bodyLimit({ maxSize: 16_384, onError: () => { throw new Falha('Texto longo demais') } }), async (c) => {
  const codigo = c.req.param('codigo')
  frear(`formulario:${ip(c)}`, 10)
  const a = await corpo(c)
  // campo que só robô preenche: finge que deu certo
  if (a.site) return c.json({ ok: true })
  noFormulario(codigo, () => {
    frear(`formulario-dia:${codigo}`, 300, 86_400_000)
    transacao(() => receber(codigo, a))
    soltarAvisos()
    contar({ tipo: 'mudou' })
  })
  return c.json({ ok: true })
})

// ---------- dentro ----------
app.use('/api/*', async (c, next) => {
  if (WEB) {
    const x = lerCracha(getCookie(c, COOKIE))
    if (!x) throw new Falha('Entre para continuar', 401)
    c.set('ctx', x.ctx)
    return noBanco(x.banco, next)
  }
  const ctx = lerSessao(getCookie(c, COOKIE))
  if (!ctx) throw new Falha('Entre para continuar', 401)
  c.set('ctx', ctx)
  await next()
})
const tem = <T extends object>(o: T, k: string): k is Extract<keyof T, string> => Object.hasOwn(o, k)
const LIVRES = new Set(['eu', 'conta.senha'])
const travar = (ctx: Ctx, nome: string) => {
  if (ctx.eu.provisoria && !LIVRES.has(nome)) throw new Falha('Troque a senha provisória para continuar', 403)
}
app.post('/api/ver/:nome', async (c) => {
  const nome = c.req.param('nome')
  if (!tem(consultas, nome)) throw new Falha('Consulta desconhecida', 404)
  travar(c.var.ctx, nome)
  return c.json((consultas[nome] as (x: Ctx, a: unknown) => unknown)(c.var.ctx, await corpo(c)) as object)
})
app.post('/api/fora/:nome', async (c) => {
  const nome = c.req.param('nome')
  if (!tem(fora, nome)) throw new Falha('Consulta desconhecida', 404)
  travar(c.var.ctx, nome)
  return c.json((await (fora[nome] as (x: Ctx, a: unknown) => Promise<unknown>)(c.var.ctx, await corpo(c))) as object)
})
app.post('/api/fazer/:nome', async (c) => {
  const nome = c.req.param('nome')
  if (!tem(acoes, nome)) throw new Falha('Ação desconhecida', 404)
  travar(c.var.ctx, nome)
  const a = await corpo(c)
  try {
    const r = transacao(() => (acoes[nome] as (x: Ctx, a: unknown) => unknown)(c.var.ctx, a))
    soltar()
    contar({ tipo: 'mudou', aba: c.req.header('x-aba') })
    if (nome.startsWith('aviso.')) soltarAvisos()
    return c.json(r as object)
  } catch (e) {
    desistir()
    throw e
  }
})
app.get('/api/vivo', (c) =>
  streamSSE(c, async (s) => {
    const eu = c.var.ctx.eu.id
    const desde = Number(c.req.query('desde'))
    const fim = conectar({ pessoa: eu, mandar: (r) => void s.writeSSE({ data: JSON.stringify(r) }).catch(() => {}) })
    s.onAbort(() => void fim())
    await s.writeSSE({ event: 'marca', data: String(ultimaEntrega()) })
    if (desde >= 0 && c.req.query('desde')) for (const r of chegaram(eu, desde)) await s.writeSSE({ data: JSON.stringify(r) })
    while (!s.aborted) {
      await s.writeSSE({ event: 'pulso', data: '' })
      await s.sleep(25_000)
    }
    fim()
  }),
)
// ---------- conectar o Gmail: vai ao Google e volta, sempre para a mesma pessoa ----------
const naEmpresa = (gmail: string) => `/empresa?gmail=${gmail}`
const motivoDe = (e: Falha) => Object.entries(MOTIVOS).find(([, t]) => t === e.message)?.[0] ?? 'falhou'
app.get('/api/google/conectar', (c) => {
  try {
    travar(c.var.ctx, 'google')
    if (ehExemplo()) throw new Falha(MOTIVOS.exemplo, 409)
    return c.redirect(comecarGoogle(c.var.ctx, WEB && process.env.PEGASUS_ENDERECO ? process.env.PEGASUS_ENDERECO : new URL(c.req.url).origin))
  } catch (e) {
    if (!(e instanceof Falha)) throw e
    return c.redirect(naEmpresa(motivoDe(e)))
  }
})
app.get(VOLTA, async (c) => {
  try {
    travar(c.var.ctx, 'google')
    await terminar(c.var.ctx, { code: c.req.query('code'), state: c.req.query('state'), error: c.req.query('error') })
    contar({ tipo: 'mudou' }, [c.var.ctx.eu.id])
    return c.redirect(naEmpresa('ok'))
  } catch (e) {
    if (!(e instanceof Falha)) throw e
    return c.redirect(naEmpresa(motivoDe(e)))
  }
})
app.all('/api/*', () => {
  throw new Falha('Endereço desconhecido', 404)
})

const ouvir = getRequestListener(app.fetch)
let servidor: ReturnType<typeof createServer>
if (DEV) {
  const { createServer: vite } = await import('vite')
  const v = await vite({ root: RAIZ, server: { middlewareMode: true, ws: { port: PORTA + 1 } } as never, appType: 'spa' })
  servidor = createServer((q: IncomingMessage, r: ServerResponse) => (q.url?.startsWith('/api/') ? void ouvir(q, r) : v.middlewares(q, r)))
} else {
  const dist = join(RAIZ, 'dist')
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('Falta compilar a interface. Rode: npm run build')
    process.exit(1)
  }
  app.use('/assets/*', async (c, next) => {
    await next()
    // arquivo de uma versão antiga: diz que não existe, em vez de devolver a página no lugar dele
    if (c.res.headers.get('content-type')?.startsWith('text/html')) c.res = c.text('Esse arquivo é de uma versão antiga', 404, { 'Cache-Control': 'no-store' })
    if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable')
  })
  // na web, quem ainda não entrou conhece a marca primeiro
  app.get('/', async (c, next) => {
    if (!WEB || new URL(c.req.url).search || lerCracha(getCookie(c, COOKIE))) return next()
    c.header('Cache-Control', 'no-store')
    return c.html(readFileSync(join(dist, 'site', 'index.html'), 'utf8'))
  })
  // o link do formulário, colado em uma conversa, mostra o nome da empresa e não o do sistema
  app.get('/f/:codigo', (c) => {
    const limpo = (t: string) => t.replace(/[&<>"]/g, (x) => `&#${x.charCodeAt(0)};`)
    const html = readFileSync(join(dist, 'index.html'), 'utf8')
    c.header('Cache-Control', 'no-store')
    try {
      const p = noFormulario(c.req.param('codigo'), () => publico(c.req.param('codigo')))
      return c.html(html.replace(/<title>.*?<\/title>/, () => `<title>${limpo(`${p.titulo}, ${p.empresa}`)}</title>`).replace(/(<meta name="description" content=")[^"]*/, (_, x) => x + limpo(p.texto)))
    } catch (e) {
      if (!(e instanceof Falha)) throw e
      return c.html(html, 404)
    }
  })
  app.use('*', serveStatic({ root: dist }))
  app.get('*', (c) => c.html(readFileSync(join(dist, 'index.html'), 'utf8')))
  servidor = createServer(ouvir)
}
servidor.on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `A porta ${PORTA} já está em uso. Feche a outra janela do Pegasus ou use PORT=outra` : e)
  process.exit(1)
})
servidor.listen(PORTA, HOST, () => {
  const url = `http://localhost:${PORTA}`
  console.log(`Pegasus B2B em ${url}`)
  if (process.argv.includes('--abrir') && process.platform === 'win32') execFile('cmd', ['/c', 'start', '', url])
})
