/**
 * O som do vídeo, criado do zero aqui mesmo: nenhuma gravação de fora, nada com direito autoral.
 * A música é em ré maior, a 120 batidas por minuto, e os efeitos usam as mesmas notas para combinar com ela.
 */
import { BATIDA, ENTRA } from './montagem.mjs'

export const TAXA = 48000
/** O volume da música. Os efeitos ficam na frente. */
const MUSICA = 0.46
/** `x` vai de -1 (esquerda) a 1 (direita): o som sai do lado em que a coisa acontece. */
export type Marca = { t: number; nome: string; x: number }
type Partes = { inicios: readonly number[]; fim: number; dura: number; letras: number[]; marcas: Marca[] }

const hz = (nota: number) => 440 * 2 ** ((nota - 69) / 12)
const ACORDES = [
  { baixo: 38, notas: [62, 66, 69, 74] },
  { baixo: 33, notas: [61, 64, 69, 73] },
  { baixo: 35, notas: [62, 66, 71, 74] },
  { baixo: 31, notas: [62, 67, 71, 74] },
]
/** Ré pentatônica: qualquer sequência destas notas soa bem sobre os quatro acordes. */
const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88, 90, 93]

export async function trilha({ inicios, fim, dura, letras, marcas }: Partes): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil(dura * TAXA), TAXA)
  let semente = 7
  const acaso = () => ((semente = (semente * 16807) % 2147483647) / 2147483647) * 2 - 1
  const chiado = c.createBuffer(1, TAXA * 2, TAXA)
  const cd = chiado.getChannelData(0)
  for (let i = 0; i < cd.length; i++) cd[i] = acaso()

  /* ---------- mesa ---------- */
  const ganho = (v: number, para: AudioNode) => {
    const g = c.createGain()
    g.gain.value = v
    g.connect(para)
    return g
  }
  const curva = c.createWaveShaper()
  curva.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(((i - 1024) / 1024) * 1.5) / Math.tanh(1.5))
  curva.oversample = '4x'
  curva.connect(c.destination)
  const cola = c.createDynamicsCompressor()
  cola.threshold.value = -16
  cola.ratio.value = 3
  cola.attack.value = 0.006
  cola.release.value = 0.16
  cola.connect(curva)
  const musica = ganho(MUSICA, cola)
  const efeitos = ganho(1, cola)
  // a sala: um eco curto e escuro, para os sons não parecerem colados no ouvido
  const sala = c.createConvolver()
  const ri = c.createBuffer(2, TAXA * 1.7, TAXA)
  for (let k = 0; k < 2; k++) {
    const d = ri.getChannelData(k)
    let baixo = 0
    for (let i = 0; i < d.length; i++) {
      const p = i / d.length
      baixo += (acaso() - baixo) * (0.55 - 0.42 * p)
      d[i] = baixo * (1 - p) ** 3.4 * Math.min(1, i / 300)
    }
  }
  sala.buffer = ri
  sala.connect(ganho(0.5, cola))
  const eco = c.createDelay(1)
  eco.delayTime.value = BATIDA * 0.75
  const volta = ganho(0.34, eco)
  eco.connect(volta)
  eco.connect(ganho(0.5, musica))
  eco.connect(ganho(0.2, sala))

  /* ---------- instrumentos ---------- */
  const env = (t: number, sobe: number, pico: number, cai: number, para: AudioNode) => {
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(pico, t + sobe)
    g.gain.exponentialRampToValueAtTime(0.0001, t + sobe + cai)
    g.connect(para)
    return g
  }
  const lado = (x: number, para: AudioNode) => {
    const p = c.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, x))
    p.connect(para)
    return p
  }
  type Tom = { de: number; ate?: number; em?: number; tipo?: OscillatorType; pico: number; sobe?: number; cai: number; x?: number; sala?: number; para?: AudioNode; desafina?: number }
  const tom = (t: number, o: Tom) => {
    if (t < 0) return
    const g = env(t, o.sobe ?? 0.003, o.pico, o.cai, lado(o.x ?? 0, o.para ?? efeitos))
    if (o.sala) g.connect(ganho(o.sala, sala))
    const s = c.createOscillator()
    s.type = o.tipo ?? 'sine'
    s.frequency.setValueAtTime(o.de, t)
    if (o.ate) s.frequency.exponentialRampToValueAtTime(o.ate, t + (o.em ?? o.cai))
    s.detune.value = o.desafina ?? 0
    s.connect(g)
    s.start(t)
    s.stop(t + (o.sobe ?? 0.003) + o.cai + 0.05)
  }
  type Sopro = { tipo?: BiquadFilterType; de: number; ate?: number; q?: number; pico: number; sobe?: number; cai: number; x?: number; ateX?: number; sala?: number; para?: AudioNode }
  const sopro = (t: number, o: Sopro) => {
    if (t < 0) return
    const fimS = t + (o.sobe ?? 0.002) + o.cai
    const p = lado(o.x ?? 0, o.para ?? efeitos)
    if (o.ateX !== undefined) p.pan.setValueAtTime(o.x ?? 0, t), p.pan.linearRampToValueAtTime(o.ateX, fimS)
    const g = env(t, o.sobe ?? 0.002, o.pico, o.cai, p)
    if (o.sala) g.connect(ganho(o.sala, sala))
    const f = c.createBiquadFilter()
    f.type = o.tipo ?? 'bandpass'
    f.Q.value = o.q ?? 1
    f.frequency.setValueAtTime(o.de, t)
    if (o.ate) f.frequency.exponentialRampToValueAtTime(o.ate, fimS)
    const s = c.createBufferSource()
    s.buffer = chiado
    s.loop = true
    s.connect(f)
    f.connect(g)
    s.start(t, Math.abs(acaso()) * 1.5)
    s.stop(fimS + 0.05)
  }
  /** Sino de metal: uma onda mexe na frequência da outra. */
  const sino = (t: number, nota: number, pico: number, cai = 1.1, x = 0) => {
    const f = hz(nota)
    const g = env(t, 0.002, pico, cai, lado(x, efeitos))
    g.connect(ganho(0.45, sala))
    const s = c.createOscillator()
    const m = c.createOscillator()
    const forca = env(t, 0.001, f * 1.6, cai * 0.4, s.frequency as unknown as AudioNode)
    s.frequency.value = f
    m.frequency.value = f * 3.01
    m.connect(forca)
    s.connect(g)
    for (const n of [s, m]) n.start(t), n.stop(t + cai + 0.1)
  }
  /** Tecla de madeira, como uma marimba. */
  const madeira = (t: number, nota: number, pico: number, x = 0, cai = 0.32) => {
    tom(t, { de: hz(nota), pico, cai, x, sala: 0.25 })
    tom(t, { de: hz(nota) * 3.93, pico: pico * 0.3, cai: 0.05, x })
    sopro(t, { de: 2600, pico: pico * 0.22, cai: 0.012, x })
  }

  /* ---------- efeitos ---------- */
  const impacto = (t: number, forca = 1) => {
    tom(t, { de: 120, ate: 37, em: 0.24, pico: 0.85 * forca, cai: 0.62 })
    tom(t, { de: 220, ate: 70, em: 0.07, tipo: 'triangle', pico: 0.4 * forca, cai: 0.12 })
    sopro(t, { tipo: 'lowpass', de: 2400, ate: 160, pico: 0.42 * forca, cai: 0.3, sala: 0.7 })
    sopro(t, { tipo: 'highpass', de: 5000, pico: 0.08 * forca, cai: 0.05 })
  }
  /** O ar que as penas empurram: um sopro grande e cinco pontas, uma por faixa. */
  const varrida = (t: number, de = -0.9, ate = 0.9, forca = 1) => {
    sopro(t, { de: 260, ate: 2600, q: 0.8, pico: 0.34 * forca, sobe: 0.24, cai: 0.3, x: de, ateX: ate, sala: 0.35 })
    for (let i = 0; i < 5; i++) sopro(t + 0.05 + i * 0.05, { de: 1500 + i * 480, ate: 4200 + i * 500, q: 2.2, pico: 0.1 * forca, sobe: 0.09, cai: 0.13, x: de * 0.6, ateX: ate })
  }
  const bateAsa = (t: number, forca = 1, x = 0) => {
    sopro(t, { tipo: 'lowpass', de: 240, ate: 900, pico: 0.5 * forca, sobe: 0.1, cai: 0.2, x, sala: 0.3 })
    sopro(t + 0.05, { de: 1300, ate: 700, q: 0.7, pico: 0.14 * forca, sobe: 0.07, cai: 0.17, x })
    tom(t + 0.04, { de: 92, ate: 58, pico: 0.22 * forca, sobe: 0.05, cai: 0.18 })
  }
  const conta = (t: number, x: number) => {
    // o número corre no começo e freia no fim, como na tela
    for (let i = 0; i < 16; i++) madeira(t + 1 - (1 - i / 16) ** 0.25 * 1, PENTA[Math.min(PENTA.length - 1, 3 + Math.floor(i * 0.6))], 0.05 + i * 0.003, x, 0.1)
  }
  let toque = 0
  const FAZ: Record<string, (t: number, x: number) => void> = {
    aperta: (t, x) => {
      sopro(t, { de: 1900, q: 1.4, pico: 0.85, cai: 0.018, x })
      tom(t, { de: 320, ate: 150, pico: 0.42, cai: 0.04, x })
    },
    solta: (t, x) => {
      sopro(t, { de: 3300, q: 1.8, pico: 0.5, cai: 0.014, x })
      madeira(t + 0.01, PENTA[5 + (toque++ % 4)], 0.2, x, 0.22)
    },
    tecla: (t, x) => {
      const v = 0.75 + acaso() * 0.25
      sopro(t, { de: 2300 + acaso() * 600, q: 1.1, pico: 0.42 * v, cai: 0.02, x: x + acaso() * 0.12 })
      tom(t, { de: 210 + acaso() * 40, ate: 120, pico: 0.15 * v, cai: 0.03, x })
    },
    espaco: (t, x) => {
      sopro(t, { de: 1100, q: 0.9, pico: 0.34, cai: 0.03, x })
      tom(t, { de: 150, ate: 90, pico: 0.22, cai: 0.045, x })
    },
    envia: (t, x) => {
      tom(t, { de: hz(62), ate: hz(86), em: 0.13, tipo: 'triangle', pico: 0.24, cai: 0.2, x, sala: 0.3 })
      sopro(t, { de: 900, ate: 5200, pico: 0.16, sobe: 0.05, cai: 0.14, x })
    },
    resposta: (t, x) => {
      madeira(t, 74, 0.26, x)
      madeira(t + 0.1, 69, 0.22, x)
      madeira(t + 0.2, 81, 0.26, x)
    },
    certo: (t, x) => {
      sino(t, 81, 0.16, 0.7, x)
      sino(t + 0.11, 86, 0.2, 1.1, x)
    },
    aviso: (t, x) => {
      for (const [i, n] of [86, 81, 86, 90].entries()) sino(t + i * 0.125, n, 0.22 - i * 0.015, 1, x)
    },
    missao: (t, x) => {
      for (const [i, n] of [74, 78, 81, 86].entries()) tom(t + i * 0.075, { de: hz(n), tipo: 'square', pico: 0.075, cai: i === 3 ? 0.4 : 0.1, x, sala: 0.5 })
      sino(t + 0.3, 93, 0.09, 0.9, x)
      estouro(t + 0.05, 0.5)
    },
    pega: (t, x) => {
      tom(t, { de: hz(57), ate: hz(74), em: 0.09, tipo: 'triangle', pico: 0.32, cai: 0.13, x, sala: 0.2 })
      sopro(t, { de: 700, ate: 2600, pico: 0.14, sobe: 0.04, cai: 0.1, x })
    },
    larga: (t, x) => {
      tom(t, { de: 170, ate: 55, em: 0.1, pico: 0.65, cai: 0.24, x, sala: 0.25 })
      sopro(t, { tipo: 'lowpass', de: 1800, ate: 300, pico: 0.3, cai: 0.09, x })
    },
    rola: (t) => sopro(t, { de: 420, ate: 900, q: 0.8, pico: 0.09, sobe: 0.3, cai: 0.45 }),
    troca: (t) => varrida(t, 0.6, -0.7, 0.75),
    conta,
    asas: (t, x) => [0, 0.22, 0.44].forEach((d, i) => bateAsa(t + d, 0.8 - i * 0.18, x)),
    festa: (t) => {
      varrida(t, -0.9, 0.9, 1.1)
      for (let i = 0; i < 5; i++) madeira(t + i * 0.06, PENTA[i + 2], 0.16, -0.6 + i * 0.3)
      impacto(t + 0.56, 1)
      estouro(t + 0.58, 1)
      // cada letra de "Vendeu!" cai com a sua nota
      ;[62, 66, 69, 74, 78, 81, 86].forEach((n, i) => {
        const q = t + 0.72 + i * 0.056
        tom(q, { de: hz(n), tipo: 'sawtooth', pico: 0.085, cai: 0.3, x: -0.6 + i * 0.2, sala: 0.4 })
        madeira(q, n + 12, 0.17, -0.6 + i * 0.2)
      })
      for (const n of [50, 57, 62, 66, 69, 74]) for (const d of [-7, 7]) tom(t + 1.16, { de: hz(n), tipo: 'sawtooth', pico: 0.05, sobe: 0.02, cai: 1.5, x: d / 12, desafina: d, sala: 0.5 })
      // a caixa registradora no valor
      sopro(t + 1.3, { de: 3800, q: 3, pico: 0.3, cai: 0.03 })
      sino(t + 1.34, 95, 0.2, 0.7, -0.15)
      sino(t + 1.42, 98, 0.24, 1.3, 0.15)
      estouro(t + 1.38, 0.9)
    },
  }
  /** Papel picado: um estouro e depois muitos estalos que vão rareando. */
  function estouro(t: number, forca: number) {
    sopro(t, { tipo: 'highpass', de: 1400, pico: 0.3 * forca, cai: 0.09, sala: 0.5 })
    tom(t, { de: 420, ate: 90, em: 0.06, pico: 0.3 * forca, cai: 0.09 })
    for (let i = 0; i < 46 * forca; i++) sopro(t + 0.06 + ((acaso() + 1) / 2) ** 1.8 * 1.5, { tipo: 'highpass', de: 4200 + acaso() * 1800, pico: 0.05 * forca, cai: 0.018, x: acaso() })
  }

  /* ---------- música ---------- */
  const abafa = c.createBiquadFilter()
  abafa.type = 'lowpass'
  abafa.frequency.value = 9000
  abafa.connect(musica)
  const bumbo = (t: number, v = 1) => {
    tom(t, { de: 145, ate: 46, em: 0.08, pico: 0.62 * v, cai: 0.24, para: musica })
    sopro(t, { de: 3200, pico: 0.07 * v, cai: 0.008, para: musica })
  }
  const palma = (t: number) => [0, 0.011, 0.024].forEach((d, i) => sopro(t + d, { de: 1700, q: 0.9, pico: i === 2 ? 0.24 : 0.13, cai: i === 2 ? 0.13 : 0.012, para: musica, sala: 0.18 }))
  const prato = (t: number, v: number, cai = 0.035) => sopro(t, { tipo: 'highpass', de: 7600, pico: v, cai, x: 0.25, para: musica })
  const baixo = (t: number, nota: number, d: number) => {
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(900, t)
    f.frequency.exponentialRampToValueAtTime(170, t + d)
    f.Q.value = 4
    f.connect(musica)
    tom(t, { de: hz(nota), tipo: 'sawtooth', pico: 0.24, cai: d, para: f })
    tom(t, { de: hz(nota), pico: 0.34, cai: d, para: musica })
  }
  const pinga = (t: number, nota: number, v: number, x: number) => {
    for (const d of [-6, 6]) tom(t, { de: hz(nota), tipo: 'triangle', pico: v, cai: 0.26, x: x + d / 40, desafina: d, para: abafa })
    tom(t, { de: hz(nota + 12), pico: v * 0.4, cai: 0.14, x, para: abafa })
    tom(t, { de: hz(nota), tipo: 'triangle', pico: v * 0.6, cai: 0.16, para: eco })
  }
  const cama = (t: number, d: number, notas: number[], v = 0.028) => {
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 850
    f.connect(musica)
    f.connect(ganho(0.35, sala))
    for (const n of notas) for (const s of [-9, 8]) {
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(v, t + 0.18)
      g.gain.setValueAtTime(v, t + d - 0.12)
      g.gain.linearRampToValueAtTime(0, t + d + 0.1)
      g.connect(f)
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = hz(n)
      o.detune.value = s
      o.connect(g)
      o.start(t)
      o.stop(t + d + 0.15)
    }
  }
  const DESENHO = [0, 2, 3, 1, 2, 0, 3, 2]
  let volta4 = 0
  inicios.forEach((ini, cap) => {
    const acaba = inicios[cap + 1] ?? fim
    for (let b = ini; b < acaba - 0.01; b += 2) {
      const ultimo = cap === inicios.length - 1 && b + 2 >= acaba - 0.01
      const a = ACORDES[ultimo ? 1 : volta4++ % 4]
      const d = Math.min(2, acaba - b)
      cama(b, d, a.notas)
      for (let q = 0; q < d - 0.01; q += 0.125) {
        const t = b + q
        // no título a batida para; ela volta quando a tela entra
        const solto = t - ini >= ENTRA - 0.01
        const resta = acaba - t
        const n = Math.round(q / 0.125)
        if (n % 2 === 0) pinga(t, a.notas[DESENHO[(n / 2) % 8]] + (cap % 2 ? 12 : 0), solto ? 0.07 : 0.045, n % 4 ? 0.45 : -0.45)
        if (!solto) {
          if (n % 4 === 0 && t - ini > 0.6) prato(t, 0.05)
          continue
        }
        if (n % 4 === 0 && resta > 0.3) bumbo(t)
        if (n % 8 === 4 && resta > 0.3) palma(t)
        prato(t, n % 4 === 2 ? 0.13 : n % 2 ? 0.026 : 0.045, n % 4 === 2 ? 0.07 : 0.025)
        if ([0, 3, 6].includes(n % 8)) baixo(t, a.baixo + (n % 16 === 14 ? 12 : 0), 0.3)
      }
    }
  })
  // a música abre espaço para os momentos grandes
  const abaixa = (t: number, para: number, ate: number) => {
    musica.gain.setTargetAtTime(para, t, 0.03)
    musica.gain.setTargetAtTime(MUSICA, ate, 0.16)
  }

  /* ---------- roteiro do som ---------- */
  // abertura: cinco penas chegam, a cor enche, a asa vira a marca
  for (let i = 0; i < 5; i++) {
    sopro(i * 0.125, { de: 380 + i * 120, ate: 2400 + i * 300, q: 0.9, pico: 0.26, sobe: 0.16, cai: 0.24, x: -0.9, ateX: 0.3, sala: 0.3 })
    madeira(0.3 + i * 0.125, [50, 57, 62, 66, 69][i], 0.3, -0.5 + i * 0.2, 0.5)
  }
  cama(0.3, 2.1, [50, 57, 62], 0.03)
  sopro(1.35, { de: 300, ate: 6500, q: 1.1, pico: 0.3, sobe: 1.05, cai: 0.1, sala: 0.4 })
  tom(1.4, { de: hz(50), ate: hz(74), em: 1.05, tipo: 'sawtooth', pico: 0.05, sobe: 1, cai: 0.1, sala: 0.4 })
  impacto(2.5, 1.15)
  for (const n of [38, 50, 57, 62, 66, 69, 76]) for (const d of [-6, 6]) tom(2.5, { de: hz(n), tipo: 'sawtooth', pico: 0.036, sobe: 0.015, cai: 1.7, desafina: d, x: d / 14, sala: 0.45 })
  sino(2.5, 86, 0.14, 1.6)
  for (const [i, d] of [2.75, 2.98].entries()) bateAsa(d, 0.55 - i * 0.2)

  inicios.forEach((t, i) => {
    const volta = i % 2 ? -1 : 1
    varrida(t - 0.03, -0.9 * volta, 0.9 * volta)
    // as letras do título sobem a escala e o corpo dele bate no tempo
    for (let k = 0; k < letras[i]; k++) madeira(t + 0.37 + k * 0.028, PENTA[(k + i) % 10], 0.07, -0.7 + (k / letras[i]) * 1.4, 0.14)
    impacto(t + 0.5, 0.9)
    // a tela desce e encaixa
    sopro(t + ENTRA - 0.3, { de: 2200, ate: 320, q: 0.8, pico: 0.24, sobe: 0.2, cai: 0.2, sala: 0.25 })
    tom(t + ENTRA, { de: 130, ate: 52, em: 0.1, pico: 0.5, cai: 0.2 })
    // sobe antes do próximo título
    const f = inicios[i + 1] ?? fim
    sopro(f - 0.75, { tipo: 'highpass', de: 1200, ate: 7000, pico: 0.075, sobe: 0.72, cai: 0.05 })
  })
  for (const m of marcas) {
    FAZ[m.nome]?.(m.t, m.x * 0.6)
    if (m.nome === 'festa') abaixa(m.t, 0.12, m.t + 1.9)
    if (m.nome === 'aviso' || m.nome === 'missao') abaixa(m.t, 0.34, m.t + 0.7)
  }
  // o capítulo do Pégaso abre com as asas dele
  if (inicios[4]) for (let k = 0; k < 3; k++) bateAsa(inicios[4] + 0.5 + k * 0.3, 0.8 - k * 0.15, 0.4)

  // fecho: uma nota por pena e o acorde final, que fica soando
  varrida(fim - 0.03)
  for (let i = 0; i < 5; i++) {
    impacto(fim + 0.75 + i * 0.125, 0.3 + i * 0.05)
    madeira(fim + 0.75 + i * 0.125, [62, 66, 69, 74, 78][i], 0.34, -0.5, 0.5)
    sopro(fim + 0.5 + i * 0.125, { de: 600, ate: 2800, pico: 0.16, sobe: 0.14, cai: 0.14, x: -0.9, ateX: 0.2 })
  }
  impacto(fim + 1.5, 1.15)
  estouro(fim + 1.52, 0.7)
  for (const n of [26, 38, 50, 57, 62, 66, 69, 74, 76]) for (const d of [-7, 7]) tom(fim + 1.5, { de: hz(n), tipo: 'sawtooth', pico: 0.036, sobe: 0.02, cai: 3.3, desafina: d, x: d / 11, sala: 0.5 })
  ;[86, 90, 93, 98].forEach((n, i) => sino(fim + 1.5 + i * 0.125, n, 0.13 - i * 0.015, 2.4, -0.3 + i * 0.2))
  for (let k = 0; k < 3; k++) bateAsa(fim + 1.2 + k * 0.92, 0.6 - k * 0.12, 0.35)

  const b = await c.startRendering()
  // mesmo volume sempre: o pico fica logo abaixo do limite
  let pico = 0
  for (let k = 0; k < 2; k++) for (const v of b.getChannelData(k)) pico = Math.max(pico, Math.abs(v))
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k)
    const n = d.length
    for (let i = 0; i < n; i++) d[i] *= (0.89 / pico) * Math.min(1, (n - i) / (TAXA * 0.6))
  }
  return b
}

/** Comprime em AAC, que toca em qualquer navegador e celular. */
export async function comprimir(b: AudioBuffer, atraso: number) {
  const config = { codec: 'mp4a.40.2', sampleRate: TAXA, numberOfChannels: 2, bitrate: 160_000 }
  if (!(await AudioEncoder.isConfigSupported(config)).supported) throw new Error('Este navegador não grava AAC. Use o Edge ou o Chrome')
  const partes: Uint8Array[] = []
  let extra: Uint8Array | undefined
  let falha: unknown
  const enc = new AudioEncoder({
    output(p, m) {
      const d = new Uint8Array(p.byteLength)
      p.copyTo(d)
      partes.push(d)
      const x = m?.decoderConfig?.description
      if (x) extra = new Uint8Array(x instanceof ArrayBuffer ? x : (x as Uint8Array).slice().buffer)
    },
    error: (e) => (falha = e),
  })
  enc.configure(config)
  // o compressor atrasa o som em alguns milésimos: começa adiantado para compensar
  for (let i = atraso; i < b.length; i += 9600) {
    const n = Math.min(9600, b.length - i)
    const data = new Float32Array(n * 2)
    for (let k = 0; k < 2; k++) data.set(b.getChannelData(k).subarray(i, i + n), k * n)
    enc.encode(new AudioData({ format: 'f32-planar', sampleRate: TAXA, numberOfFrames: n, numberOfChannels: 2, timestamp: ((i - atraso) / TAXA) * 1e6, data }))
  }
  await enc.flush()
  if (falha) throw falha
  return { partes, extra: extra!, taxa: TAXA }
}

/** Quantas amostras o compressor atrasa: comprime um estalo, abre de novo e vê onde ele foi parar. */
export async function medirAtraso() {
  const b = new AudioBuffer({ length: TAXA, numberOfChannels: 2, sampleRate: TAXA })
  const centro = TAXA / 2
  for (let k = 0; k < 2; k++) for (let i = -40; i <= 40; i++) b.getChannelData(k)[centro + i] = Math.cos(i / 6) * 0.8 * (0.5 + 0.5 * Math.cos((Math.PI * i) / 40))
  const { partes, extra } = await comprimir(b, 0)
  const som: number[] = []
  const dec = new AudioDecoder({
    output(a) {
      const d = new Float32Array(a.numberOfFrames)
      a.copyTo(d, { planeIndex: 0, format: 'f32-planar' })
      for (const v of d) som.push(v)
      a.close()
    },
    error: console.error,
  })
  dec.configure({ codec: 'mp4a.40.2', sampleRate: TAXA, numberOfChannels: 2, description: extra })
  partes.forEach((data, i) => dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: ((i * 1024) / TAXA) * 1e6, data: data as BufferSource })))
  await dec.flush()
  let onde = 0
  som.forEach((v, i) => v > som[onde] && (onde = i))
  return Math.max(0, onde - centro)
}

/** Desenha a onda e as frequências, com o nome de cada marca, e mede o volume por segundo. */
export async function retrato(b: AudioBuffer, marcas: Marca[], inicios: readonly number[]) {
  const W = 2400
  const linhas = 4
  const H = 330
  const t = new OffscreenCanvas(W, H * linhas)
  const g = t.getContext('2d')!
  g.fillStyle = '#131519'
  g.fillRect(0, 0, W, H * linhas)
  const d = b.getChannelData(0)
  const porLinha = b.duration / linhas
  const N = 1024
  const re = new Float32Array(N)
  const im = new Float32Array(N)
  const fft = () => {
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1
      for (; j & bit; bit >>= 1) j ^= bit
      j ^= bit
      if (i < j) [re[i], re[j]] = [re[j], re[i]]
    }
    im.fill(0)
    for (let l = 2; l <= N; l <<= 1) for (let i = 0; i < N; i += l) for (let k = 0; k < l / 2; k++) {
      const a = (-2 * Math.PI * k) / l
      const [cr, ci] = [Math.cos(a), Math.sin(a)]
      const [p, q] = [i + k, i + k + l / 2]
      const [xr, xi] = [re[q] * cr - im[q] * ci, re[q] * ci + im[q] * cr]
      re[q] = re[p] - xr, im[q] = im[p] - xi, re[p] += xr, im[p] += xi
    }
  }
  for (let x = 0; x < W * linhas; x += 2) {
    const s = Math.floor((x / W) * porLinha * TAXA)
    const y0 = Math.floor(x / W) * H
    for (let i = 0; i < N; i++) re[i] = (d[s + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
    fft()
    for (let y = 0; y < 200; y++) {
      const k = Math.max(1, Math.round(((40 * (16000 / 40) ** (1 - y / 200)) / TAXA) * N))
      const v = Math.max(0, Math.min(1, (20 * Math.log10(Math.hypot(re[k], im[k]) + 1e-6) + 40) / 75))
      g.fillStyle = `hsl(${260 - v * 220} 80% ${v * 62}%)`
      g.fillRect(x % W, y0 + 20 + y, 2, 1)
    }
    let m = 0
    for (let i = 0; i < (porLinha * TAXA * 2) / W; i++) m = Math.max(m, Math.abs(d[s + i] ?? 0))
    g.fillStyle = '#83c4ad'
    g.fillRect(x % W, y0 + 275 - m * 48, 2, m * 96)
  }
  g.font = '15px sans-serif'
  const nota = (q: number, n: string, cor: string, y: number) => {
    const l = Math.floor(q / porLinha)
    const x = ((q % porLinha) / porLinha) * W
    g.fillStyle = cor
    g.fillRect(x, l * H, 1, H - 6)
    g.fillText(n, x + 3, l * H + y)
  }
  inicios.forEach((q, i) => nota(q, `CAPÍTULO ${i + 1}`, '#ffffff', 14))
  marcas.filter((m) => !['tecla', 'espaco', 'solta'].includes(m.nome)).forEach((m, i) => nota(m.t, m.nome, '#cfc281', 34 + (i % 3) * 15))
  const medidas: string[] = []
  for (let s = 0; s < b.duration - 0.5; s++) {
    let soma = 0
    let pico = 0
    for (let i = s * TAXA; i < (s + 1) * TAXA; i++) soma += (d[i] ?? 0) ** 2, (pico = Math.max(pico, Math.abs(d[i] ?? 0)))
    medidas.push(`${s}s ${(10 * Math.log10(soma / TAXA + 1e-9)).toFixed(0)}/${(20 * Math.log10(pico + 1e-6)).toFixed(0)}`)
  }
  return { imagem: await t.convertToBlob({ type: 'image/jpeg', quality: 0.9 }), medidas: medidas.join('  ') }
}
export function wav(b: AudioBuffer) {
  const n = b.length
  const v = new DataView(new ArrayBuffer(44 + n * 4))
  ;[0x52494646, 0, 0x57415645, 0x666d7420].forEach((x, i) => v.setUint32(i * 4, x))
  v.setUint32(4, 36 + n * 4, true), v.setUint32(16, 16, true), v.setUint16(20, 1, true), v.setUint16(22, 2, true)
  v.setUint32(24, TAXA, true), v.setUint32(28, TAXA * 4, true), v.setUint16(32, 4, true), v.setUint16(34, 16, true), v.setUint32(36, 0x64617461), v.setUint32(40, n * 4, true)
  for (let k = 0; k < 2; k++) b.getChannelData(k).forEach((x, i) => v.setInt16(44 + i * 4 + k * 2, Math.max(-1, Math.min(1, x)) * 32767, true))
  return new Blob([v.buffer])
}
