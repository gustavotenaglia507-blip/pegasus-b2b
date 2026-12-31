/**
 * Regrava o vídeo de apresentação. Sobe o sistema com um exemplo novo em banco temporário, usa cada tela de verdade
 * (filme/cenas.mjs), fotografa quadro a quadro e monta tudo em src/video/apresentacao.mp4. Não toca nos seus dados.
 *   --cenas vende,pede     grava de novo só essas cenas e para
 *   --mesmas-cenas         reaproveita as cenas gravadas e só monta
 *   --som                  com as cenas gravadas, só cria o som em filme/telas/som.wav, com o desenho dele em som.jpg
 *   --fotos 1,5,9          com as cenas gravadas, monta uma folha com esses instantes em filme/telas/folha.jpg
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CENAS } from './cenas.mjs'
import { PALCO, tempos } from './montagem.mjs'

const RAIZ = join(import.meta.dirname, '..')
const TELAS = join(import.meta.dirname, 'telas')
const PORTA = 5190
const URL_ = `http://127.0.0.1:${PORTA}`
const QPS = 30
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null)
const dorme = (ms) => new Promise((r) => setTimeout(r, ms))
const vai = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
const programas = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
const navegador = programas.find(existsSync)
if (!navegador) throw new Error('Preciso do Edge ou do Chrome instalado')

mkdirSync(TELAS, { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'pegasus-video-'))
// sem chaves: nada do vídeo sai para a internet nem gasta saldo
const servidor = spawn(process.execPath, ['--import', './filme/hora.js', 'server/index.ts', '--dev'], { cwd: RAIZ, env: { ...process.env, PORT: String(PORTA), HOST: '127.0.0.1', PEGASUS_DADOS: join(temp, 'exemplo.db'), DEEPSEEK_API_KEY: '', CASADOSDADOS_API_KEY: '' }, stdio: 'inherit' })
const edge = spawn(navegador, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(temp, 'navegador')}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
try {
  const endereco = await new Promise((r) => {
    let t = ''
    edge.stderr.on('data', (d) => {
      const m = (t += d).match(/ws:\/\/\S+/)
      if (m) r(m[0])
    })
  })
  for (let i = 0; i < 60 && !(await fetch(URL_).then((r) => r.ok, () => false)); i++) await dorme(500)
  const ws = new WebSocket(endereco)
  await new Promise((r) => (ws.onopen = r))
  const espera = new Map()
  let n = 0
  let sessao
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id) espera.get(m.id)(m), espera.delete(m.id)
    else if (m.method === 'Runtime.exceptionThrown') console.log('Erro na página:', m.params.exceptionDetails.exception?.description?.slice(0, 300))
  }
  const cdp = (method, params = {}) => new Promise((ok, nao) => {
    const id = ++n
    espera.set(id, (m) => (m.error ? nao(new Error(`${method}: ${m.error.message}`)) : ok(m.result)))
    ws.send(JSON.stringify({ id, method, params, sessionId: sessao }))
  })
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' })
  sessao = (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId
  await cdp('Page.enable')
  await cdp('Runtime.enable')
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true })
  const rodar = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const abrir = async (rota, seletor) => {
    await cdp('Page.navigate', { url: URL_ + rota })
    for (let i = 0; i < 80; i++) {
      await dorme(250)
      if (await rodar(`document.readyState === 'complete' && !!document.querySelector(${JSON.stringify(seletor)}) && !document.querySelector('.espera')`)) break
    }
    await dorme(1200)
  }
  const post = (caminho, corpo) => rodar(`fetch('/api/${caminho}',{method:'POST',headers:{'content-type':'application/json'},body:${JSON.stringify(JSON.stringify(corpo))}}).then(async r=>{if(!r.ok)throw new Error(r.status+' '+await r.text());return r.json().catch(()=>null)})`)
  const entrar = (id) => post('exemplo', { id })

  const gravarCena = async (nome) => {
    const c = CENAS[nome]
    const L = c.larg
    const A = Math.round((L * PALCO) / 1920)
    const pasta = join(TELAS, nome)
    rmSync(pasta, { recursive: true, force: true })
    mkdirSync(pasta, { recursive: true })
    await cdp('Emulation.setDeviceMetricsOverride', { width: L, height: A, deviceScaleFactor: 2, mobile: false })
    if (c.quem) await entrar(c.quem)
    await rodar(`for (let i = 1; i < 60; i++) localStorage.setItem('pegasus:video:' + i, '1')`)
    await abrir(c.rota, c.solto ? '.convite' : '.casca')
    const pular = async (r) => rodar(`history.pushState(null,'',${JSON.stringify(r)}); dispatchEvent(new PopStateEvent('popstate', { state: null }))`)
    // some com o que é só da empresa de exemplo e com o aviso de falta de chave, que não aparece para quem tem a IA
    await rodar(`(() => { const s = document.createElement('style'); s.textContent = '.exemplo, .peg-dia { display: none !important } html { scrollbar-gutter: auto !important }' + (${!c.menu} ? ' :root { --asa: 0px !important } .lateral { display: none !important } .peg { width: calc(300vw / 7) }' : ''); document.head.append(s) })()`)
    if (c.de) await pular(c.de), await dorme(1800)
    let [mx, my] = c.rato
    let aperta = false
    let cam = [0, 0, L]
    let tween = null
    let i = 0
    const quadros = []
    const marcas = []
    const rato = (type) => cdp('Input.dispatchMouseEvent', { type, x: mx, y: my, button: aperta || type === 'mouseReleased' ? 'left' : 'none', buttons: aperta ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 })
    await rato('mouseMoved')
    await dorme(300)
    await rodar('__prender()')
    if (c.de) await pular(c.rota), await dorme(250)
    const quadro = async () => {
      await rodar(`__passo(${1000 / QPS})`)
      if (tween) {
        const p = Math.min(1, (i - tween.i) / tween.n)
        cam = tween.de.map((v, k) => v + (tween.ate[k] - v) * vai(p))
        if (p === 1) tween = null
      }
      const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 88, optimizeForSpeed: true })
      writeFileSync(join(pasta, `${i}.jpg`), Buffer.from(data, 'base64'))
      quadros.push([Math.round(mx * 10) / 10, Math.round(my * 10) / 10, aperta ? 1 : 0, ...cam.map((v) => Math.round(v * 10) / 10)])
      i++
    }
    const achar = async (alvo) => {
      const { s, t } = typeof alvo === 'string' ? { s: alvo } : alvo
      const r = await rodar(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(s)})].find((e) => ${t ? `e.textContent.includes(${JSON.stringify(t)})` : 'true'}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height] })()`)
      if (!r) throw new Error(`Cena ${nome}: não achei ${s} ${t ?? ''}`)
      return r
    }
    const x = {
      camera(ate, ms = 0) {
        if (ms) tween = { de: cam, ate, i, n: Math.round((ms * QPS) / 1000) }
        else cam = ate
      },
      /** Anota algo que o som precisa acompanhar, agora ou daqui a pouco. */
      marca(nome, depois = 0) {
        marcas.push([i + (depois * QPS) / 1000, nome])
      },
      async espera(ms) {
        for (let k = Math.round((ms * QPS) / 1000); k > 0; k--) await quadro()
      },
      async vaiA(ax, ay, ms) {
        const [bx, by] = [mx, my]
        const q = Math.max(1, Math.round((ms * QPS) / 1000))
        // a mão faz uma curva leve
        const arco = Math.min(60, Math.hypot(ax - bx, ay - by) * 0.12)
        for (let k = 1; k <= q; k++) {
          const p = vai(k / q)
          mx = bx + (ax - bx) * p
          my = by + (ay - by) * p - Math.sin(p * Math.PI) * arco
          await rato('mouseMoved')
          await quadro()
        }
      },
      async vai(alvo, ms) {
        const [a, b, w, h] = await achar(alvo)
        // para ao lado do texto, e não em cima dele
        await x.vaiA(a + (w > 260 ? w * 0.72 : w * 0.8), b + (h > 90 ? Math.min(h * 0.7, 90) : h * 0.66), ms)
      },
      async aperta(sim) {
        marcas.push([i, sim ? 'aperta' : 'solta'])
        if (sim) aperta = true, await rato('mousePressed')
        else await rato('mouseReleased'), (aperta = false)
      },
      async clica(alvo, ms) {
        await x.vai(alvo, ms)
        await x.espera(70)
        await x.aperta(true)
        await x.espera(70)
        await x.aperta(false)
        await dorme(450)
      },
      async arrasta(de, ate, ms) {
        // pega o cartão pela esquerda e solta à direita do nome do destino, para as duas coisas continuarem legíveis
        const [a, b, w, h] = await achar(de)
        await x.vaiA(a + w * 0.22, b + h * 0.8, 600)
        await x.aperta(true)
        await x.espera(100)
        await x.vaiA(mx + 30, my + 30, 200)
        x.marca('pega')
        await dorme(200)
        await x.espera(120)
        const [c2, d2, w2, h2] = await achar(ate)
        await x.vaiA(c2 + w2 * 0.72, d2 + h2 * 0.45, ms)
        await x.espera(300)
        await x.aperta(false)
        x.marca('larga')
        await dorme(400)
      },
      async digita(t, ms) {
        for (const l of t) x.marca(l === ' ' ? 'espaco' : 'tecla'), await cdp('Input.insertText', { text: l }), await x.espera(ms)
      },
      /** Esc, sem mostrar a janela abrindo. */
      async fecha() {
        const k = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }
        await cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...k })
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...k })
        await dorme(300)
      },
      async tecla(key) {
        x.marca('envia')
        const k = { key, code: key, windowsVirtualKeyCode: 13, text: '\r' }
        await cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...k })
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...k })
        await dorme(700)
      },
      /** Já começa com o alvo a `topo` do alto da tela, sem mostrar a rolagem. */
      async salta(alvo, topo) {
        const [, y] = await achar(alvo)
        await rodar(`scrollTo({ top: scrollY + ${y - topo}, behavior: 'instant' })`)
      },
      /** Rola até o alvo ficar a `topo` do alto da tela. */
      async rola(alvo, topo, ms) {
        const [, y] = await achar(alvo)
        const de = await rodar('scrollY')
        x.marca('rola')
        const q = Math.round((ms * QPS) / 1000)
        for (let k = 1; k <= q; k++) await rodar(`scrollTo({ top: ${de + (y - topo) * vai(k / q)}, behavior: 'instant' })`), await quadro()
      },
      /** Alguém preenche o formulário lá fora. */
      async pedido() {
        await post('formulario/orcamento-boreal', { ...PEDIDO, nome: 'Marina Duarte', telefone: '11 97000-1234' }).catch((e) => console.log(String(e)))
        await dorme(900)
      },
    }
    const t0 = Date.now()
    await c.faz(x)
    writeFileSync(join(pasta, 'cena.json'), JSON.stringify({ qps: QPS, larg: L, quadros, marcas }))
    console.log(`Cena ${nome}: ${(i / QPS).toFixed(1)} s, gravada em ${Math.round((Date.now() - t0) / 1000)} s`)
  }

  const PEDIDO = { c1: 'Uma reposição' }
  if (!['--mesmas-cenas', '--fotos', '--som'].some((x) => process.argv.includes(x))) {
    for (const f of ['hora.js', 'relogio.js']) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(join(import.meta.dirname, f), 'utf8') })
    await abrir('/', '.porta')
    await entrar(1)
    const campo = (tipo, id, nome, extra) => ({ id, tipo, nome, ajuda: '', exemplo: '', obrigatorio: true, meia: false, opcoes: [], ...extra })
    await post('fazer/formulario.salvar', { id: null, form: {
      codigo: 'orcamento-boreal', nome: 'Orçamento', ativo: true, ate: '', titulo: 'Peça seu orçamento', texto: 'Três perguntas, menos de um minuto.', botao: 'Pedir orçamento', rodape: '', para: '7', canais: ['Instagram'], resposta: 'Oi, {contato}. Recebi seu pedido.',
      campos: [campo('escolha', 'c1', 'O que você precisa?', { opcoes: ['Começar do zero', 'Uma reposição', 'Trocar o que já uso'] }), campo('nome', 'nome', 'Seu nome'), campo('telefone', 'telefone', 'Seu WhatsApp')],
      estilo: { arranjo: 'lado', ritmo: 'passo', fundo: '#f2f3f5', capa: '#83c4ad', botao: '#83c4ad', desenho: 'penas', vivo: true, letra: 'larga', tamanho: 100, maiusculas: false, alinhar: 'esquerda', cantos: 'pena', campo: 'cheio', entrada: 'letras', icone: 'proposta', imagem: '', veu: 60, marca: true },
      fim: { titulo: 'Recebido', texto: 'Ana fala com você ainda hoje.', acao: 'nada', botao: '', link: '', fone: '', mensagem: '', festa: true },
    } })
    const so = arg('--cenas')?.split(',')
    for (const nome of so ?? Object.keys(CENAS)) await gravarCena(nome)
    if (so) throw 'pronto'
  }
  const cena = (n) => JSON.parse(readFileSync(join(TELAS, n, 'cena.json'), 'utf8'))
  writeFileSync(join(RAIZ, 'src', 'video', 'tempos.json'), `${JSON.stringify((({ inicios, fim, dura }) => ({ inicios, fim, dura }))(tempos((n) => cena(n).quadros.length / cena(n).qps)))}\n`)
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
  await abrir('/filme/filme.html', '#quadro')
  await rodar('preparar()')
  if (process.argv.includes('--som')) {
    const r = JSON.parse(await rodar('ouvir()'))
    writeFileSync(join(TELAS, 'som.jpg'), Buffer.from(r.imagem, 'base64'))
    writeFileSync(join(TELAS, 'som.wav'), Buffer.from(r.wav, 'base64'))
    console.log(`Atraso do compressor: ${await rodar('medirAtraso()')} amostras\n${r.medidas}`)
    throw 'pronto'
  }
  if (arg('--fotos')) writeFileSync(join(TELAS, 'folha.jpg'), Buffer.from(await rodar(`folha([${arg('--fotos')}])`), 'base64'))
  else {
    console.log(`Gravando ${await rodar('DURA')} segundos`)
    const video = Buffer.from(await rodar('gravar(60, 2_500_000)'), 'base64')
    writeFileSync(join(RAIZ, 'src', 'video', 'apresentacao.mp4'), video)
    writeFileSync(join(RAIZ, 'src', 'video', 'apresentacao.jpg'), Buffer.from(await rodar('foto(CAPA)'), 'base64'))
    console.log(`src/video/apresentacao.mp4, ${(video.length / 1048576).toFixed(1)} MB`)
  }
} catch (e) {
  if (e !== 'pronto') console.error('Não gravou:', e), (process.exitCode = 1)
} finally {
  servidor.kill()
  edge.kill()
  await dorme(800)
  try {
    rmSync(temp, { recursive: true, force: true })
  } catch {}
  process.exit()
}
