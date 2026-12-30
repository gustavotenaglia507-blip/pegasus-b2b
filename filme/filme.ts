/**
 * O vídeo de apresentação, desenhado quadro a quadro em um canvas de 1920 x 1080.
 * Cada capítulo abre com a cor e o ícone, e depois mostra a tela de verdade.
 * `npm run video` captura as telas, desenha tudo e grava src/video/apresentacao.mp4.
 */
import '@fontsource-variable/anek-latin/wdth.css'
import { ASA } from '../src/marca/geometria.ts'
import { D, type NomeIcone } from '../src/marca/icone.tsx'
import { ENTERPRISES, PEGASUS } from '../src/marca/nome.ts'
import { ABRE, CAP, DURA, CAPITULOS as ROTEIRO } from '../src/video/roteiro.ts'
import { mp4 } from './mp4.ts'

const L = 1920
const A = 1080
const C = { n0: '#131519', n2: '#282b30', prata: '#f2f3f5', cobre: '#db9e7f', verdete: '#83c4ad', latao: '#cfc281', aco: '#87b8d9' }
const tela = document.querySelector('canvas')!
const c = tela.getContext('2d', { alpha: false, willReadFrequently: true })!

/* ---------- tempo ---------- */
const parte = (t: number, de: number, dura: number) => Math.max(0, Math.min(1, (t - de) / dura))
const sai = (x: number) => 1 - (1 - x) ** 4
const vai = (x: number) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2)
const mola = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2)
const entre = (a: number, b: number, x: number) => a + (b - a) * x

/* ---------- traço ---------- */
/** Uma pena: reta em cima, ponta curva embaixo à direita. */
function pena(x: number, y: number, w: number, h: number, ponta = h * 1.375) {
  const p = Math.min(ponta, Math.max(0, w))
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + w, y)
  c.ellipse(x + w - p, y, p, h, 0, 0, Math.PI / 2)
  c.lineTo(x, y + h)
  c.closePath()
}
type Texto = { tam: number; peso?: number; cor?: string; aperto?: number; largo?: string }
function escrever(t: string, x: number, y: number, o: Texto) {
  c.font = `${o.peso ?? 800} ${o.tam}px "Anek Latin Variable"`
  c.fontStretch = (o.largo ?? 'expanded') as CanvasFontStretch
  c.letterSpacing = `${(o.aperto ?? -0.045) * o.tam}px`
  c.fillStyle = o.cor ?? C.n0
  c.fillText(t, x, y)
  return c.measureText(t).width
}
/** Letra por letra, subindo com mola. */
function subir(t: string, x: number, y: number, o: Texto, k: number) {
  let i = 0
  for (const l of t) {
    const p = parte(k, i * 0.028, 0.42)
    const antes = medir(t.slice(0, i), o)
    if (p > 0) {
      c.save()
      c.globalAlpha *= Math.min(1, p * 3)
      c.translate(x + antes, y + (1 - mola(p)) * o.tam * 0.6)
      c.rotate((1 - mola(p)) * 0.16)
      escrever(l, 0, 0, o)
      c.restore()
    }
    i++
  }
}
const medir = (t: string, o: Texto) => {
  c.font = `${o.peso ?? 800} ${o.tam}px "Anek Latin Variable"`
  c.fontStretch = (o.largo ?? 'expanded') as CanvasFontStretch
  c.letterSpacing = `${(o.aperto ?? -0.045) * o.tam}px`
  return c.measureText(t).width
}
const linhas = (t: string, max: number, o: Texto) => {
  const l = ['']
  for (const p of t.split(' ')) {
    const x = `${l.at(-1)} ${p}`.trim()
    if (medir(x, o) > max && l.at(-1)) l.push(p)
    else l[l.length - 1] = x
  }
  return l
}
/** Quebra em linhas de tamanho parecido, sem deixar palavra sozinha embaixo. */
const equilibrar = (t: string, max: number, o: Texto) => {
  const n = linhas(t, max, o).length
  let w = max
  while (n > 1 && w > 300 && linhas(t, w - 20, o).length === n) w -= 20
  return linhas(t, w, o)
}
function icone(nome: NomeIcone, x: number, y: number, t: number, cor: string, k = 9) {
  c.fillStyle = cor
  D[nome].forEach((d, i) => {
    const p = mola(parte(k, i * 0.11, 0.55))
    if (p <= 0) return
    c.save()
    c.translate(x + t / 2, y + t)
    c.rotate((1 - p) * -0.3)
    c.scale(p, p)
    c.translate(-t / 2, -t)
    c.scale(t / 24, t / 24)
    c.fill(new Path2D(d), 'evenodd')
    c.restore()
  })
}
/** Cinco penas cobrem o quadro com a cor do capítulo. */
function cobrir(cor: string, k: number) {
  const h = A / 5
  c.fillStyle = cor
  for (let i = 0; i < 5; i++) {
    const p = vai(parte(k, i * 0.055, 0.5))
    if (p > 0) pena(-10, i * h - 1, p * (L + h * 1.6), h + 2), c.fill()
  }
}

/* ---------- telas ---------- */
type Olhar = [x: number, y: number, w: number]
type Plano = { img: string; de: Olhar; ate: Olhar; em: number; clique?: { x: number; y: number; em: number } }
type Capitulo = { titulo: string; frase: string; cor: string; icone: NomeIcone; planos: Plano[] }
const JANELA = { x: 110, y: 372, w: 1830, h: 720 }
const imagens = new Map<string, ImageBitmap>()
function mostrar(p: Plano, t: number, fim: number) {
  const k = vai(parte(t, p.em, fim - p.em))
  const o = p.de.map((v, i) => entre(v, p.ate[i], k)) as Olhar
  const img = imagens.get(p.img)!
  const f = img.width / 1440
  const alt = (o[2] * JANELA.h) / JANELA.w
  c.drawImage(img, o[0] * f, o[1] * f, o[2] * f, alt * f, JANELA.x, JANELA.y, JANELA.w, JANELA.h)
  if (!p.clique) return
  const e = JANELA.w / o[2]
  const [cx, cy] = [JANELA.x + (p.clique.x - o[0]) * e, JANELA.y + (p.clique.y - o[1]) * e]
  const q = t - p.clique.em
  if (q > 0 && q < 0.5) {
    c.strokeStyle = C.prata
    c.lineWidth = 10 * (1 - q * 2)
    c.beginPath()
    c.arc(cx, cy, 20 + 150 * sai(q * 2), 0, 7)
    c.stroke()
  }
  const chega = vai(parte(t, p.clique.em - 0.85, 0.75))
  if (chega <= 0) return
  c.save()
  c.translate(entre(cx + 520, cx, chega), entre(cy + 420, cy, chega))
  const s = 3.1 * (q > -0.08 && q < 0.12 ? 0.8 : 1)
  c.scale(s, s)
  c.beginPath()
  for (const [i, [x, y]] of [[0, 0], [0, 21], [5.4, 16.2], [9, 24], [12.6, 22.4], [9.2, 14.8], [16, 14.8]].entries()) i ? c.lineTo(x, y) : c.moveTo(x, y)
  c.closePath()
  c.lineJoin = 'round'
  c.strokeStyle = C.n0
  c.lineWidth = 3.4
  c.stroke()
  c.fillStyle = C.prata
  c.fill()
  c.restore()
}

/* ---------- roteiro ---------- */
const CENAS: { cor: string; planos: Plano[] }[] = [
  { cor: C.aco, planos: [
    { img: 'ramos', de: [150, 250, 1240], ate: [290, 300, 1000], em: 1.3, clique: { x: 745, y: 420, em: 2.75 } },
    { img: 'ramos2', de: [290, 300, 1000], ate: [290, 300, 980], em: 2.75 },
    { img: 'leads', de: [270, 150, 1150], ate: [276, 260, 1110], em: 3.9 } ] },
  { cor: C.prata, planos: [
    { img: 'fila', de: [280, 160, 1140], ate: [560, 270, 860], em: 1.3 },
    { img: 'fila2', de: [560, 250, 860], ate: [560, 262, 860], em: 3.0, clique: { x: 900, y: 448, em: 4.0 } },
    { img: 'fila3', de: [560, 262, 860], ate: [560, 285, 840], em: 4.0 } ] },
  { cor: C.aco, planos: [
    { img: 'vendas', de: [270, 160, 1160], ate: [280, 300, 1140], em: 1.3 },
    { img: 'arrasta', de: [280, 400, 1140], ate: [280, 440, 1120], em: 3.1 } ] },
  { cor: C.cobre, planos: [
    { img: 'ranking', de: [270, 40, 1160], ate: [290, 190, 1000], em: 1.3 },
    { img: 'nivel', de: [276, 20, 1150], ate: [276, 215, 1149], em: 3.5 } ] },
  { cor: C.prata, planos: [
    { img: 'agenda', de: [270, 60, 1160], ate: [276, 215, 1140], em: 1.3 },
    { img: 'chegou', de: [276, 0, 1150], ate: [276, 0, 1100], em: 3.2 } ] },
  { cor: C.cobre, planos: [
    { img: 'arvore', de: [270, 200, 1160], ate: [300, 330, 1080], em: 1.3, clique: { x: 688, y: 584, em: 3.3 } },
    { img: 'equipe', de: [276, 200, 1150], ate: [276, 270, 1150], em: 3.4 } ] },
  { cor: C.prata, planos: [
    { img: 'painel', de: [276, 50, 1150], ate: [276, 190, 1150], em: 1.3 },
    { img: 'painel2', de: [276, 0, 1150], ate: [276, 200, 1150], em: 3.6 } ] },
]
const CAPITULOS: Capitulo[] = CENAS.map((x, i) => ({ ...ROTEIRO[i], ...x }))

/* a asa da abertura: pena por pena, cada uma na sua cor */
const CORES = [C.cobre, C.verdete, C.latao, C.aco, C.prata]
function asa(x: number, y: number, h: number, k: number, cor: (i: number) => string, fecha = 0) {
  const e = h / ASA.altura
  ASA.penas.forEach((d, i) => {
    const p = sai(parte(k, i * 0.09, 0.7))
    if (p <= 0) return
    const bate = Math.sin((k - 0.9 - i * 0.12) * 5) * Math.exp(-Math.max(0, k - 0.9) * 2.2) * (k > 0.9 + i * 0.12 ? 1.1 : 0)
    c.save()
    c.translate(x + (p - 1) * 2300 + bate * e * 0.8 + fecha * (1700 + i * 260), y)
    c.scale(e, e)
    c.fillStyle = cor(i)
    c.fill(new Path2D(d))
    c.restore()
  })
}
function abertura(t: number) {
  c.fillStyle = C.n0
  c.fillRect(0, 0, L, A)
  const junta = vai(parte(t, 1.35, 0.7))
  asa(entre(405, 190, junta), entre(130, 408, junta), entre(820, 264, junta), t - 0.1, (i) => CORES[i])
  const s = entre(0, 6.05, 1)
  const k = parte(t, 1.75, 0.6)
  if (k > 0) {
    c.save()
    c.beginPath()
    c.rect(530, 300, 1400, 420)
    c.clip()
    c.translate(530, 556 + (1 - sai(k)) * 260)
    c.scale(s, s)
    c.fillStyle = C.prata
    c.fill(new Path2D(PEGASUS))
    c.translate(1.5, 21.5)
    c.fillStyle = '#c5c8ce'
    c.fill(new Path2D(ENTERPRISES))
    c.restore()
  }
}
function capitulo(p: Capitulo, t: number) {
  cobrir(p.cor, t)
  if (t < 0.3) return
  c.save()
  c.beginPath()
  // o texto nasce sobre a cor: some junto com a parte ainda não coberta
  const encolhe = vai(parte(t, 1.25, 0.6))
  const o: Texto = { tam: entre(236, 128, encolhe) }
  const cabe = linhas(p.titulo, 1240, { tam: 236 })
  const duas = cabe.length > 1
  if (duas && encolhe < 1) {
    // duas linhas grandes viram uma só, pequena
    const x1 = medir(`${cabe[0]} `, o)
    subir(cabe[0], entre(110, 110, encolhe), entre(520, 214, encolhe), o, t - 0.34)
    subir(cabe[1], entre(110, 110 + x1, encolhe), entre(738, 214, encolhe), o, t - 0.5)
  } else subir(p.titulo, 110, entre(600, 214, encolhe), o, t - 0.34)
  icone(p.icone, entre(1330, 1640, encolhe), entre(300, 78, encolhe), entre(470, 170, encolhe), C.n0, t - 0.42)
  c.restore()
  const f = parte(t, 1.75, 0.45)
  if (f > 0) {
    c.save()
    c.globalAlpha = f
    const of: Texto = { tam: 45, peso: 560, aperto: -0.012, largo: 'semi-expanded' }
    equilibrar(p.frase, 1420, of).forEach((l, i) => escrever(l, 116, 288 + i * 52 + (1 - sai(f)) * 40, of))
    c.restore()
  }
  const s = sai(parte(t, 1.35, 0.75))
  if (s <= 0) return
  c.save()
  c.translate(0, (1 - s) * 760)
  c.beginPath()
  c.rect(JANELA.x, JANELA.y, JANELA.w, JANELA.h)
  c.clip()
  p.planos.forEach((pl, i) => {
    if (t < pl.em) return
    const seg = p.planos[i + 1]
    if (seg && t > seg.em + 0.6) return
    c.save()
    // clique muda o estado no lugar; troca de tela entra como pena
    const corte = i && !p.planos[i - 1].clique ? vai(parte(t, pl.em, 0.5)) : 1
    if (corte < 1) pena(JANELA.x, JANELA.y, corte * (JANELA.w + 700), JANELA.h, 700), c.clip()
    mostrar(pl, t, seg ? seg.em : CAP)
    c.restore()
  })
  c.restore()
}
function fecho(t: number) {
  cobrir(C.n0, t)
  if (t < 0.45) return
  const faz: [string, NomeIcone, string][] = [['Leads', 'leads', C.cobre], ['Prospecção', 'ligacao', C.verdete], ['Vendas', 'vendas', C.latao], ['Equipe', 'equipe', C.aco], ['Avisos', 'avisos', C.prata]]
  const e = 172
  faz.forEach(([n, ic, cor], i) => {
    const p = sai(parte(t, 0.45 + i * 0.09, 0.7))
    if (p <= 0) return
    const y = 92 + i * (e + 9)
    const w = 1180 - 74 * i - 11 * i * i
    c.save()
    c.beginPath()
    c.moveTo(0, 0)
    // o ombro da asa
    c.moveTo(-10, A)
    c.lineTo(-10, 520)
    c.ellipse(420, 520, 430, 428, 0, Math.PI, Math.PI * 1.5)
    c.lineTo(L, 92)
    c.lineTo(L, A)
    c.closePath()
    c.clip()
    c.translate((p - 1) * 1500, 0)
    c.fillStyle = cor
    pena(-10, y, w, e)
    c.fill()
    const ombro = [250, 96, 40, 40, 40][i]
    icone(ic, ombro + 40, y + 41, 90, C.n0, t - 0.8 - i * 0.09)
    escrever(n, ombro + 172, y + 117, { tam: 92 })
    c.restore()
  })
  subir('Pode', 1120, 512, { tam: 150, cor: C.prata }, t - 1.15)
  subir('começar', 1120, 654, { tam: 150, cor: C.prata }, t - 1.25)
}
function quadro(t: number) {
  c.setTransform(1, 0, 0, 1, 0, 0)
  if (t < ABRE) return abertura(t)
  const i = Math.floor((t - ABRE) / CAP)
  const dentro = t - ABRE - i * CAP
  // o quadro anterior continua embaixo enquanto a cor nova cobre
  if (dentro < 0.8) {
    if (i === 0) abertura(ABRE)
    else capitulo(CAPITULOS[i - 1], CAP)
  }
  if (i < CAPITULOS.length) capitulo(CAPITULOS[i], dentro)
  else fecho(t - ABRE - CAPITULOS.length * CAP)
}

/* ---------- para o gravador ---------- */
const b64 = async (b: Blob) => {
  const u = new Uint8Array(await b.arrayBuffer())
  let s = ''
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768))
  return btoa(s)
}
Object.assign(window, {
  DURA,
  async preparar() {
    await Promise.all(['800 100px', '560 50px'].map((f) => document.fonts.load(`${f} "Anek Latin Variable"`, 'Aãç')))
    for (const p of CAPITULOS.flatMap((x) => x.planos)) imagens.set(p.img, await createImageBitmap(await (await fetch(`/filme/telas/${p.img}.png`)).blob()))
  },
  quadro,
  async foto(t: number, tipo = 'image/jpeg') {
    quadro(t)
    return b64(await new Promise<Blob>((r) => tela.toBlob((b) => r(b!), tipo, 0.88)))
  },
  /** Vários instantes em uma folha só, para conferir de uma vez. */
  async folha(ts: number[]) {
    const f = new OffscreenCanvas(1920, Math.ceil(ts.length / 3) * 360)
    const g = f.getContext('2d')!
    ts.forEach((t, i) => (quadro(t), g.drawImage(tela, (i % 3) * 640, Math.floor(i / 3) * 360, 636, 358)))
    return b64(await f.convertToBlob({ type: 'image/jpeg', quality: 0.9 }))
  },
  async gravar(fps: number, bitrate: number) {
    const config = { codec: 'avc1.64002a', width: L, height: A, framerate: fps, bitrate, latencyMode: 'quality' as const, hardwareAcceleration: 'prefer-software' as const, avc: { format: 'avc' as const } }
    if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('Este navegador não grava H.264')
    const partes: { dados: Uint8Array; chave: boolean }[] = []
    let extra: Uint8Array | undefined
    let falha: unknown
    const enc = new VideoEncoder({
      output(p, m) {
        const dados = new Uint8Array(p.byteLength)
        p.copyTo(dados)
        partes.push({ dados, chave: p.type === 'key' })
        const d = m?.decoderConfig?.description
        if (d) extra = new Uint8Array(d instanceof ArrayBuffer ? d : (d as Uint8Array).slice().buffer)
      },
      error: (e) => (falha = e),
    })
    enc.configure(config)
    const total = Math.round(DURA * fps)
    for (let i = 0; i < total; i++) {
      quadro(i / fps)
      const f = new VideoFrame(c.getImageData(0, 0, L, A).data, { format: 'RGBX', codedWidth: L, codedHeight: A, timestamp: (i * 1e6) / fps, duration: 1e6 / fps })
      enc.encode(f, { keyFrame: i % (fps * 2) === 0 })
      f.close()
      if (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4))
      if (falha) throw falha
    }
    await enc.flush()
    return b64(new Blob([mp4(partes, extra!, L, A, fps) as BlobPart]))
  },
})
