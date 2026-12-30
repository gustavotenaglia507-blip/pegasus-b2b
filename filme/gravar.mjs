/**
 * Regrava o vídeo de apresentação: sobe o sistema com um exemplo novo em banco temporário,
 * fotografa as telas no Edge ou no Chrome e grava src/video/apresentacao.mp4. Não toca nos seus dados.
 * `node filme/gravar.mjs --fotos 1,5,9` só monta uma folha com esses instantes em filme/telas/folha.jpg;
 * `--mesmas-telas` reaproveita as telas já fotografadas.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const RAIZ = join(import.meta.dirname, '..')
const TELAS = join(import.meta.dirname, 'telas')
const PORTA = 5190
const URL_ = `http://127.0.0.1:${PORTA}`
const arg = (n) => process.argv[process.argv.indexOf(n) + 1]
const soFotos = process.argv.includes('--fotos')
const dorme = (ms) => new Promise((r) => setTimeout(r, ms))
const programas = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
const navegador = programas.find(existsSync)
if (!navegador) throw new Error('Preciso do Edge ou do Chrome instalado')

mkdirSync(TELAS, { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'pegasus-video-'))
const servidor = spawn(process.execPath, ['server/index.ts', '--dev'], { cwd: RAIZ, env: { ...process.env, PORT: String(PORTA), HOST: '127.0.0.1', PEGASUS_DADOS: join(temp, 'exemplo.db') }, stdio: 'inherit' })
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
  }
  const cdp = (method, params = {}) => new Promise((ok, nao) => {
    const id = ++n
    espera.set(id, (m) => (m.error ? nao(new Error(`${method}: ${m.error.message}`)) : ok(m.result)))
    ws.send(JSON.stringify({ id, method, params, sessionId: sessao }))
  })
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' })
  sessao = (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId
  await cdp('Page.enable')
  const rodar = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  /** Abre a tela e só segue com os dados carregados e as animações de entrada no fim. */
  const ir = async (rota, seletor = '.casca') => {
    await cdp('Page.navigate', { url: URL_ + rota })
    for (let i = 0; i < 80; i++) {
      await dorme(250)
      if (await rodar(`document.readyState === 'complete' && !!document.querySelector(${JSON.stringify(seletor)}) && !document.querySelector('.espera')`)) break
    }
    await dorme(2400)
  }
  const entrar = (id) => rodar(`fetch('/api/exemplo',{method:'POST',headers:{'content-type':'application/json'},body:'{"id":${id}}'}).then(r=>r.status)`)
  const foto = async (nome) => writeFileSync(join(TELAS, `${nome}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
  const clicar = (seletor) => rodar(`document.querySelector(${JSON.stringify(seletor)}).click()`)

  if (!process.argv.includes('--mesmas-telas')) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false })
    await ir('/', '.porta')
    await entrar(1)
    // não é a vez de o próprio vídeo abrir
    await rodar(`for (let i = 1; i < 40; i++) localStorage.setItem('pegasus:video:' + i, '1')`)
    await ir('/')
    await rodar(`document.querySelector('.exemplo')?.remove()`)
    await foto('painel')
    await rodar(`document.querySelector('.hoje').scrollIntoView({block:'start'})`)
    await dorme(900)
    await foto('painel2')
    await ir('/prospeccao?aba=empresas')
    await foto('ramos')
    await clicar('.ramos.grandes button:nth-child(4)')
    await dorme(600)
    await foto('ramos2')
    await ir('/leads', '.tabela')
    await foto('leads')
    await ir('/hierarquia', '.no')
    await foto('arvore')
    await ir('/equipe')
    await foto('equipe')
    await ir('/avisos', '.agenda')
    await foto('agenda')
    await entrar(7)
    await ir('/ranking', '.ranking')
    await foto('ranking')
    await ir('/equipe/7', '.perfil-topo')
    await foto('nivel')
    await ir('/prospeccao', '.contato')
    await foto('fila')
    await rodar(`scrollBy(0, document.querySelector('.resultados').getBoundingClientRect().top - 330)`)
    await dorme(500)
    await foto('fila2')
    await clicar('.resultados button:nth-child(2)')
    await dorme(700)
    await foto('fila3')
    await ir('/vendas', '.negocio')
    await foto('vendas')
    await rodar(`(async () => {
      scrollTo(0, 0)
      const a = document.querySelectorAll('.negocio')[1], r = a.getBoundingClientRect()
      const ev = (t, x, y) => { const e = new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: y }); t === 'pointerdown' ? a.dispatchEvent(e) : document.dispatchEvent(e) }
      ev('pointerdown', r.x + 60, r.y + 40)
      for (const [x, y] of [[r.x + 90, r.y + 60], [640, 700], [560, 790]]) { ev('pointermove', x, y); await new Promise((f) => setTimeout(f, 90)) }
    })()`)
    await dorme(700)
    await foto('arrasta')
    await ir('/avisos')
    console.log('Esperando um aviso chegar na hora marcada')
    await rodar(`(() => { const d = new Date(Date.now() + 60000), z = (n) => String(n).padStart(2, '0'); return fetch('/api/fazer/aviso.agendar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ titulo: 'Ligar para a Clínica Estrela', texto: 'Mauro pediu para confirmar o prazo.', publico: 'eu', alvo: [], repete: 'nunca', primeira_em: d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()), confirma: false }) }).then((r) => r.status) })()`)
    for (let i = 0; i < 100 && !(await rodar(`!!document.querySelector('.chegada')`)); i++) await dorme(1000)
    await dorme(2600)
    await foto('chegou')
  }

  await cdp('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
  await ir('/filme/filme.html', '#quadro')
  await rodar('preparar()')
  if (soFotos) writeFileSync(join(TELAS, 'folha.jpg'), Buffer.from(await rodar(`folha([${arg('--fotos')}])`), 'base64'))
  else {
    console.log(`Gravando ${await rodar('DURA')} segundos`)
    const video = Buffer.from(await rodar('gravar(60, 2_800_000)'), 'base64')
    writeFileSync(join(RAIZ, 'src', 'video', 'apresentacao.mp4'), video)
    writeFileSync(join(RAIZ, 'src', 'video', 'apresentacao.jpg'), Buffer.from(await rodar('foto(3.4)'), 'base64'))
    console.log(`src/video/apresentacao.mp4, ${(video.length / 1048576).toFixed(1)} MB`)
  }
  await cdp('Browser.close').catch(() => {})
} catch (e) {
  console.error('Não gravou:', e)
  process.exitCode = 1
} finally {
  servidor.kill()
  edge.kill()
  await dorme(800)
  try {
    rmSync(temp, { recursive: true, force: true })
  } catch {}
  process.exit()
}
