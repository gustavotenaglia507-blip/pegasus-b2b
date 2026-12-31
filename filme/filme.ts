/**
 * O vídeo de apresentação, montado quadro a quadro em um canvas de 1920 x 1080.
 * Cada capítulo abre com a cor e o título enorme, e depois mostra o sistema sendo usado (filme/cenas.mjs).
 * `npm run video` grava as cenas, monta tudo e salva src/video/apresentacao.mp4.
 */
import '@fontsource-variable/anek-latin/wdth.css'
import { ASA } from '../src/marca/geometria.ts'
import { D, type NomeIcone } from '../src/marca/icone.tsx'
import { ENTERPRISES, PEGASUS } from '../src/marca/nome.ts'
import { PEGASO } from '../src/marca/peg.tsx'
import { CAPITULOS, DURA, FIM_CAPITULOS, INICIOS, capituloEm, fimDe } from '../src/video/roteiro.ts'
import { mp4 } from './mp4.ts'
import { ENTRA, MONTAGEM, PALCO, tempos } from './montagem.mjs'
import { type Marca, comprimir, medirAtraso, retrato, trilha, wav } from './som.ts'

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
/** Letra por letra, com mola: 0 sobe, 1 cai de cima, 2 vem enorme e carimba, 3 desliza de lado. */
function subir(t: string, x: number, y: number, o: Texto, k: number, jeito = 0) {
  let i = 0
  for (const l of t) {
    const p = parte(k, i * 0.028, 0.42)
    const antes = medir(t.slice(0, i), o)
    if (p > 0) {
      const q = 1 - mola(p)
      c.save()
      c.globalAlpha *= Math.min(1, p * 3)
      c.translate(x + antes + (jeito === 3 ? q * o.tam * 2.4 : 0), y + (jeito === 0 ? q * o.tam * 0.6 : jeito === 1 ? -q * o.tam * 1.3 : 0))
      c.rotate(q * [0.16, -0.3, 0, 0.12][jeito])
      if (jeito === 2) {
        const m = medir(l, o) / 2
        c.translate(m, -o.tam * 0.35)
        c.scale(1 + q * 1.7, 1 + q * 1.7)
        c.translate(-m, o.tam * 0.35)
      }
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
/** Cinco penas cobrem o quadro com a cor do capítulo. Cada capítulo vem de um lado: esquerda, cima, direita, baixo. */
function cobrir(cor: string, k: number, de = 0) {
  c.save()
  c.translate(L / 2, A / 2)
  c.rotate((de * Math.PI) / 2)
  // de pé, o quadro é visto deitado: as faixas ficam mais largas e correm menos
  const [w, h] = de % 2 ? [A, L / 5] : [L, A / 5]
  c.translate(-w / 2, (-h * 5) / 2)
  c.fillStyle = cor
  for (let i = 0; i < 5; i++) {
    const p = vai(parte(k, i * 0.045, 0.42))
    if (p > 0) pena(-10, i * h - 1, p * (w + h * 1.6), h + 2), c.fill()
  }
  c.restore()
}

/* ---------- cenas gravadas ---------- */
type Cena = { qps: number; /** largura da janela em que foi gravada */ larg: number; marcas: [quadro: number, nome: string][]; quadros: [x: number, y: number, aperta: number, cx: number, cy: number, cw: number][] }
const cenas = new Map<string, Cena>()
/** Quanto cada cena acelera para o capítulo durar segundos inteiros. */
const ritmo = new Map<string, number>()
const fotos = new Map<string, ImageBitmap>()
type Vista = { nome: string; i: number }
const vista = (nome: string, t: number): Vista => {
  const c = cenas.get(nome)!
  return { nome, i: Math.max(0, Math.min(c.quadros.length - 1, Math.floor(t * c.qps * ritmo.get(nome)!))) }
}
const duraCena = (nome: string) => cenas.get(nome)!.quadros.length / cenas.get(nome)!.qps / ritmo.get(nome)!
async function carregar(l: Vista[]) {
  const quer = new Set(l.map((v) => `${v.nome}/${v.i}`))
  for (const [k, img] of fotos) if (!quer.has(k)) img.close(), fotos.delete(k)
  await Promise.all([...quer].filter((k) => !fotos.has(k)).map(async (k) => fotos.set(k, await createImageBitmap(await (await fetch(`/filme/telas/${k}.jpg`)).blob()))))
}
const foto = (v: Vista) => fotos.get(`${v.nome}/${v.i}`)!
function mostrar(v: Vista) {
  const { quadros, qps, larg } = cenas.get(v.nome)!
  const [mx, my, , cx, cy, cw] = quadros[v.i]
  const img = foto(v)
  const f = img.width / larg
  c.drawImage(img, cx * f, cy * f, cw * f, ((cw * PALCO) / L) * f, 0, 0, L, PALCO)
  const e = L / cw
  const [x, y] = [(mx - cx) * e, (my - cy) * e]
  // a onda do clique começa quando o botão desce
  for (let k = 0; k < 14; k++) {
    const j = v.i - k
    if (j < 1 || !quadros[j][2] || quadros[j - 1][2]) continue
    const p = k / qps / 0.46
    c.strokeStyle = C.prata
    c.globalAlpha = 1 - p
    c.lineWidth = 12 * (1 - p)
    c.beginPath()
    c.arc((quadros[j][0] - cx) * e, (quadros[j][1] - cy) * e, 16 + 120 * sai(p), 0, 7)
    c.stroke()
    c.globalAlpha = 1
  }
  c.save()
  c.translate(x, y)
  const s = 2.7 * (quadros[v.i][2] ? 0.84 : 1)
  c.scale(s, s)
  c.beginPath()
  for (const [i, [px, py]] of [[0, 0], [0, 21], [5.4, 16.2], [9, 24], [12.6, 22.4], [9.2, 14.8], [16, 14.8]].entries()) i ? c.lineTo(px, py) : c.moveTo(px, py)
  c.closePath()
  c.lineJoin = 'round'
  c.strokeStyle = C.n0
  c.lineWidth = 3.6
  c.stroke()
  c.fillStyle = C.prata
  c.fill()
  c.restore()
}

/* ---------- marca ---------- */
const CORES = [C.cobre, C.verdete, C.latao, C.aco, C.prata]
const CAMINHOS = ASA.penas.map((d) => new Path2D(d))
/** O Pégaso batendo as asas, dentro de um quadrado de lado `t`. */
const CAVALO = PEGASO.map((d) => new Path2D(d))
function pegaso(x: number, y: number, t: number, cor: string, k: number) {
  c.save()
  c.translate(x, y + Math.sin(k * 3.4) * t * 0.012)
  c.scale(t / 960, t / 960)
  c.translate(-156, -145)
  c.fillStyle = cor
  CAVALO.forEach((d, i) => {
    const p = mola(parte(k, i > 2 ? 0 : 0.12 + (2 - i) * 0.09, 0.55))
    if (p <= 0) return
    c.save()
    if (i < 3) {
      // cada pena gira pela raiz, a de cima abre mais
      c.translate(620, 800)
      c.rotate((1 - p) * 0.9 + Math.sin(k * 6.8 - (2 - i) * 0.35) * (0.05 + i * 0.045))
      c.scale(p, p)
      c.translate(-620, -800)
    } else c.globalAlpha *= Math.min(1, p)
    c.fill(d)
    c.restore()
  })
  c.restore()
}
const desenho = (nome: NomeIcone | 'pegaso', x: number, y: number, t: number, cor: string, k: number) => (nome === 'pegaso' ? pegaso(x - t * 0.06, y - t * 0.06, t * 1.12, cor, k) : icone(nome, x, y, t, cor, k))

/* ---------- abertura ---------- */
/** O que passa dentro de cada pena: cena, segundo em que começa e o pedaço da tela [x, y, largura]. */
const JANELAS: [nome: string, de: number, x: number, y: number, w: number][] = [
  ['pontua', 2.8, -112, 24, 770],
  ['pede', 0.1, -38, 262, 570],
  ['vende', 5.3, 205, 288, 1040],
  ['vende', 0.1, 350, 362, 620],
  ['meta', 0.7, 0, 200, 1240],
]
const janela = (i: number, t: number) => vista(JANELAS[i][0], JANELAS[i][1] + t)
function abertura(t: number) {
  c.fillStyle = C.n0
  c.fillRect(0, 0, L, A)
  const junta = vai(parte(t, 1.8, 0.7))
  const [x, y, h] = [entre(270, 190, junta), entre(-14, 388, junta), entre(1108, 264, junta)]
  const e = h / ASA.altura
  const cheia = parte(t, 1.45, 0.35)
  const faixa = ASA.altura / 5
  CAMINHOS.forEach((d, i) => {
    const p = sai(parte(t, i * 0.125, 0.7))
    if (p <= 0) return
    const bate = Math.sin((t - 2.5 - i * 0.1) * 6) * Math.exp(-Math.max(0, t - 2.5) * 2.6) * (t > 2.5 + i * 0.1 ? 0.9 : 0)
    c.save()
    c.translate(x + (p - 1) * 2300 + bate * e, y)
    c.scale(e, e)
    c.clip(d)
    if (cheia < 1) {
      const [, , jx, jy, jw] = JANELAS[i]
      c.fillStyle = CORES[i]
      if (jx < 0) c.fillRect(0, i * faixa, ASA.largura, faixa)
      const img = foto(janela(i, t))
      const f = img.width / cenas.get(JANELAS[i][0])!.larg
      const w = ASA.largura
      c.drawImage(img, jx * f, jy * f, jw * f, ((jw * faixa) / w) * f, 0, i * faixa, w, faixa)
    }
    // a cor sobe por dentro da pena
    c.fillStyle = CORES[i]
    const s = vai(cheia)
    if (s > 0) c.fillRect(0, (i + 1 - s) * faixa - 0.1, ASA.largura, faixa * s + 0.2)
    c.restore()
  })
  const k = parte(t, 2.28, 0.55)
  if (k <= 0) return
  c.save()
  c.beginPath()
  c.rect(530, 280, 1400, 400)
  c.clip()
  c.translate(530, 536 + (1 - sai(k)) * 260)
  c.scale(6.05, 6.05)
  c.fillStyle = C.prata
  c.fill(new Path2D(PEGASUS))
  c.translate(1.5, 21.5)
  c.fillStyle = '#c5c8ce'
  c.fill(new Path2D(ENTERPRISES))
  c.restore()
}

/* ---------- capítulos ---------- */
const TINTAS = [C.aco, C.cobre, C.latao, C.verdete, C.latao, C.prata, C.aco, C.cobre]
/** O título ocupa o quadro: o maior tamanho em que as duas linhas cabem. */
function cartaz(titulo: string) {
  const corte = titulo.lastIndexOf(' ')
  const l = [titulo.slice(0, corte), titulo.slice(corte + 1)]
  const maior = Math.max(...l.map((x) => medir(x, { tam: 100 })))
  return { l, tam: Math.min(400, (1720 / maior) * 100) }
}
function palco(i: number, t: number) {
  // canto de baixo em forma de pena, com a cor do capítulo aparecendo atrás
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(L, 0)
  c.lineTo(L, PALCO - 96)
  c.ellipse(L - 130, PALCO - 96, 130, 96, 0, 0, Math.PI / 2)
  c.lineTo(0, PALCO)
  c.closePath()
  c.clip()
  c.fillStyle = C.n0
  c.fillRect(0, 0, L, PALCO)
  let de = 0
  for (const [k, nome] of MONTAGEM[i].entries()) {
    const d = duraCena(nome)
    if (t >= de) {
      const p = k ? vai(parte(t, de, 0.5)) : 1
      c.save()
      if (p < 1) pena(-10, 0, p * (L + 900), PALCO, 900), c.clip()
      mostrar(vista(nome, t - de))
      c.restore()
    }
    de += d
  }
}
const vistasDo = (i: number, t: number) => {
  let de = 0
  return MONTAGEM[i].map((nome) => {
    const v = vista(nome, t - de)
    de += duraCena(nome)
    return v
  })
}
function capitulo(i: number, t: number) {
  const { titulo, frase, icone: ic } = CAPITULOS[i]
  const cor = TINTAS[i]
  const de = i % 4
  cobrir(cor, t, de)
  if (t < 0.36) return
  // o título bate no tempo e o quadro inteiro treme com ele
  const treme = t > 0.5 ? Math.exp(-(t - 0.5) * 11) : 0
  c.save()
  c.translate(Math.sin(t * 95) * 16 * treme, Math.cos(t * 83) * 20 * treme)
  const desce = vai(parte(t, ENTRA - 0.56, 0.42))
  const entra = vai(parte(t, ENTRA - 0.32, 0.5))
  // o desenho gigante atrás do título, só um tom abaixo da cor
  if (desce < 1) {
    c.save()
    c.globalAlpha = 0.16 * (1 - desce)
    desenho(ic, 1010 + Math.sin(t * 2) * 14, 70, 960, C.n0, t - 0.36)
    c.restore()
  }
  if (t > ENTRA - 0.32) {
    c.save()
    c.beginPath()
    c.rect(-40, -40, L + 80, PALCO + 40)
    c.clip()
    const falta = 1 - entra
    c.translate([0, -L, 0, L][de] * falta, [-PALCO, 0, PALCO, 0][de] * falta)
    palco(i, t - ENTRA)
    c.restore()
  }
  const { l, tam } = cartaz(titulo)
  const o: Texto = { tam: entre(tam, 68, desce) }
  const x1 = medir(`${l[0]} `, o) + o.tam * 0.08
  const alto = 540 - tam * 0.02
  subir(l[0], entre(90, 178, desce), entre(alto, 1005, desce), o, t - 0.36, i % 4)
  subir(l[1], entre(90, 178 + x1, desce), entre(alto + tam * 0.86, 1005, desce), o, t - 0.44, i % 4)
  c.restore()
  const f = parte(t, ENTRA + 0.42, 0.4)
  if (f <= 0) return
  desenho(ic, 58, 961, 90, C.n0, t - ENTRA - 0.42)
  c.save()
  c.globalAlpha = f
  escrever(frase, 181, 1048 + (1 - sai(f)) * 22, { tam: 31, peso: 560, aperto: -0.012, largo: 'semi-expanded' })
  // em que capítulo está
  CAPITULOS.forEach((_, k) => {
    c.globalAlpha = f * (k === i ? 1 : 0.24)
    pena(1524 + k * 43, 994, 36, 24)
    c.fillStyle = C.n0
    c.fill()
  })
  c.restore()
}
function fecho(t: number) {
  cobrir(C.n0, t)
  if (t < 0.45) return
  const faz: [string, NomeIcone | 'pegaso', string][] = [['Leads', 'leads', C.cobre], ['Vendas', 'vendas', C.verdete], ['Pégaso', 'pegaso', C.latao], ['Formulários', 'formulario', C.aco], ['Equipe', 'equipe', C.prata]]
  const e = 172
  faz.forEach(([n, ic, cor], i) => {
    const p = sai(parte(t, 0.45 + i * 0.125, 0.6))
    if (p <= 0) return
    const y = 92 + i * (e + 9)
    const w = 1180 - 58 * i - 8 * i * i
    c.save()
    // o ombro da asa
    c.beginPath()
    c.moveTo(-10, A)
    c.lineTo(-10, 520)
    c.ellipse(420, 520, 430, 428, 0, Math.PI, Math.PI * 1.5)
    c.lineTo(L, 92)
    c.lineTo(L, A)
    c.closePath()
    c.clip()
    c.translate((p - 1) * 1500 + Math.sin((t - 1.3 - i * 0.1) * 5) * Math.exp(-Math.max(0, t - 1.3) * 1.6) * (t > 1.3 + i * 0.1 ? 26 : 0), 0)
    c.fillStyle = cor
    pena(-60, y, w + 50, e)
    c.fill()
    const ombro = [250, 96, 40, 40, 40][i]
    desenho(ic, ombro + 40, y + 41, 90, C.n0, t - 0.75 - i * 0.125)
    escrever(n, ombro + 172, y + 117, { tam: 92 })
    c.restore()
  })
  pegaso(1250, 190, 320, C.latao, t - 1.2)
  subir('Pode', 1190, 690, { tam: 132, cor: C.prata }, t - 1.4, 2)
  subir('começar', 1190, 814, { tam: 132, cor: C.prata }, t - 1.46, 2)
}

async function quadro(t: number) {
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  const i = t < FIM_CAPITULOS ? capituloEm(t) : CAPITULOS.length
  if (i < 0) {
    await carregar(JANELAS.map((_, k) => janela(k, t)))
    return abertura(t)
  }
  const dentro = t - (INICIOS[i] ?? FIM_CAPITULOS)
  const antes = dentro < 0.8 && i > 0 ? fimDe(i - 1) - INICIOS[i - 1] : 0
  await carregar([...(i < CAPITULOS.length ? vistasDo(i, dentro - ENTRA) : []), ...(antes ? vistasDo(i - 1, antes - ENTRA) : []), ...(!i ? JANELAS.map((_, k) => janela(k, INICIOS[0])) : [])])
  // o quadro anterior continua embaixo enquanto a cor nova cobre
  if (antes) capitulo(i - 1, antes)
  else if (!i && dentro < 0.8) abertura(INICIOS[0])
  if (i < CAPITULOS.length) capitulo(i, dentro)
  else fecho(dentro)
}

/* ---------- som ---------- */
/** O que acontece nas cenas, já no tempo do vídeo e com o lado da tela em que aparece. */
const marcasDoVideo = (): Marca[] =>
  MONTAGEM.flatMap((l, i) => {
    let de = INICIOS[i] + ENTRA
    return l.flatMap((nome) => {
      const { marcas, quadros, qps } = cenas.get(nome)!
      const ini = de
      de += duraCena(nome)
      return marcas.map(([q, n]) => {
        const [mx, , , cx, , cw] = quadros[Math.min(quadros.length - 1, Math.round(q))]
        return { t: ini + q / qps / ritmo.get(nome)!, nome: n, x: Math.max(-1, Math.min(1, ((mx - cx) / cw) * 2 - 1)) }
      })
    })
  }).sort((a, b) => a.t - b.t)
const compor = () => trilha({ inicios: INICIOS, fim: FIM_CAPITULOS, dura: DURA, letras: CAPITULOS.map((x) => x.titulo.length), marcas: marcasDoVideo() })

/* ---------- para o gravador ---------- */
const b64 = async (b: Blob) => {
  const u = new Uint8Array(await b.arrayBuffer())
  let s = ''
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768))
  return btoa(s)
}
Object.assign(window, {
  DURA,
  CAPA: INICIOS[2] + 7.2,
  async preparar() {
    await Promise.all(['800 100px', '560 50px'].map((f) => document.fonts.load(`${f} "Anek Latin Variable"`, 'Aãç')))
    for (const n of Object.keys(MONTAGEM).flatMap((k) => MONTAGEM[Number(k)])) cenas.set(n, await (await fetch(`/filme/telas/${n}/cena.json`)).json())
    const { ritmos } = tempos((n) => cenas.get(n)!.quadros.length / cenas.get(n)!.qps)
    MONTAGEM.forEach((l, i) => l.forEach((n) => ritmo.set(n, ritmos[i])))
  },
  quadro,
  async foto(t: number, tipo = 'image/jpeg') {
    await quadro(t)
    return b64(await new Promise<Blob>((r) => tela.toBlob((b) => r(b!), tipo, 0.88)))
  },
  /** Vários instantes em uma folha só, para conferir de uma vez. */
  async folha(ts: number[]) {
    const f = new OffscreenCanvas(1920, Math.ceil(ts.length / 3) * 360)
    const g = f.getContext('2d')!
    for (const [i, t] of ts.entries()) await quadro(t), g.drawImage(tela, (i % 3) * 640, Math.floor(i / 3) * 360, 636, 358)
    return b64(await f.convertToBlob({ type: 'image/jpeg', quality: 0.9 }))
  },
  medirAtraso,
  async ouvir() {
    const b = await compor()
    const r = await retrato(b, marcasDoVideo(), INICIOS)
    return JSON.stringify({ medidas: r.medidas, imagem: await b64(r.imagem), wav: await b64(wav(b)) })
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
      await quadro(i / fps)
      const f = new VideoFrame(c.getImageData(0, 0, L, A).data, { format: 'RGBX', codedWidth: L, codedHeight: A, timestamp: (i * 1e6) / fps, duration: 1e6 / fps })
      enc.encode(f, { keyFrame: i % (fps * 2) === 0 })
      f.close()
      if (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4))
      if (falha) throw falha
    }
    await enc.flush()
    const som = await comprimir(await compor(), await medirAtraso())
    return b64(new Blob([mp4({ partes, avcC: extra!, w: L, h: A, fps }, som) as BlobPart]))
  },
})
