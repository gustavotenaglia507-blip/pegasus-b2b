/** Um MP4 com uma trilha H.264 e uma AAC, com o índice na frente e as duas entrelaçadas a cada segundo, para tocar sem baixar tudo. */
const juntar = (l: Uint8Array[]) => {
  const r = new Uint8Array(l.reduce((s, x) => s + x.length, 0))
  let i = 0
  for (const x of l) r.set(x, i), (i += x.length)
  return r
}
const u32 = (...v: number[]) => {
  const d = new DataView(new ArrayBuffer(v.length * 4))
  v.forEach((x, i) => d.setUint32(i * 4, x))
  return new Uint8Array(d.buffer)
}
const u16 = (...v: number[]) => new Uint8Array(v.flatMap((x) => [x >> 8, x & 255]))
const letras = (t: string) => new TextEncoder().encode(t)
const caixa = (tipo: string, ...l: Uint8Array[]) => {
  const d = juntar(l)
  return juntar([u32(d.length + 8), letras(tipo), d])
}
const MATRIZ = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)
const TEMPO = 600

type Trilha = { partes: Uint8Array[]; /** tique por segundo */ escala: number; /** tiques por parte */ passo: number; tipo: 'vide' | 'soun'; formato: Uint8Array; w?: number; h?: number; chaves?: number[] }
/** Quantas partes cabem em cada pedaço de um segundo. */
const pedacos = (t: Trilha) => {
  const r: number[] = []
  for (let i = 0, s = 1; i < t.partes.length; s++) {
    const ate = Math.min(t.partes.length, Math.max(i + 1, Math.round((s * t.escala) / t.passo)))
    r.push(ate - i)
    i = ate
  }
  return r
}
/** Descritor do AAC, no formato antigo do MPEG-4. */
const esds = (asc: Uint8Array) => {
  const d = (tag: number, ...l: Uint8Array[]) => {
    const x = juntar(l)
    return juntar([new Uint8Array([tag, 0x80, 0x80, 0x80, x.length]), x])
  }
  return caixa('esds', u32(0), d(3, u16(0), new Uint8Array([0]), d(4, new Uint8Array([0x40, 0x15, 0, 0, 0]), u32(160_000, 160_000), d(5, asc)), d(6, new Uint8Array([2]))))
}

export function mp4(video: { partes: { dados: Uint8Array; chave: boolean }[]; avcC: Uint8Array; w: number; h: number; fps: number }, som: { partes: Uint8Array[]; extra: Uint8Array; taxa: number }) {
  const { w, h } = video
  const trilhas: Trilha[] = [
    {
      partes: video.partes.map((p) => p.dados), escala: video.fps, passo: 1, tipo: 'vide', w, h, chaves: video.partes.flatMap((p, i) => (p.chave ? [i + 1] : [])),
      formato: caixa('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(w, h), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), caixa('avcC', video.avcC)),
    },
    {
      partes: som.partes, escala: som.taxa, passo: 1024, tipo: 'soun',
      formato: caixa('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(2, 16, 0, 0), u32(som.taxa * 65536), esds(som.extra)),
    },
  ]
  const cortes = trilhas.map(pedacos)
  // a ordem no arquivo: um segundo de imagem, um segundo de som
  const ordem: Uint8Array[] = []
  const onde: number[][] = [[], []]
  let pos = 0
  const feitas = [0, 0]
  for (let k = 0; k < Math.max(...cortes.map((x) => x.length)); k++)
    trilhas.forEach((t, j) => {
      const n = cortes[j][k]
      if (!n) return
      onde[j].push(pos)
      for (const p of t.partes.slice(feitas[j], feitas[j] + n)) ordem.push(p), (pos += p.length)
      feitas[j] += n
    })
  const dura = (t: Trilha) => Math.round(((t.partes.length * t.passo) / t.escala) * TEMPO)
  const ftyp = caixa('ftyp', letras('isom'), u32(512), letras('isomiso2avc1mp41'))
  const moov = (inicio: number) =>
    caixa(
      'moov',
      caixa('mvhd', u32(0, 0, 0, TEMPO, Math.max(...trilhas.map(dura)), 0x10000), u16(0x100, 0), u32(0, 0), MATRIZ, u32(0, 0, 0, 0, 0, 0, 3)),
      ...trilhas.map((t, j) =>
        caixa(
          'trak',
          caixa('tkhd', u32(3, 0, 0, j + 1, 0, dura(t), 0, 0), u16(0, 0, t.w ? 0 : 0x100, 0), MATRIZ, u32((t.w ?? 0) * 65536, (t.h ?? 0) * 65536)),
          caixa(
            'mdia',
            caixa('mdhd', u32(0, 0, 0, t.escala, t.partes.length * t.passo), u16(0x55c4, 0)),
            caixa('hdlr', u32(0, 0), letras(t.tipo), u32(0, 0, 0), letras(t.w ? 'Video\0' : 'Som\0')),
            caixa(
              'minf',
              t.w ? caixa('vmhd', u32(1), u16(0, 0, 0, 0)) : caixa('smhd', u32(0), u16(0, 0)),
              caixa('dinf', caixa('dref', u32(0, 1), caixa('url ', u32(1)))),
              caixa(
                'stbl',
                caixa('stsd', u32(0, 1), t.formato),
                caixa('stts', u32(0, 1, t.partes.length, t.passo)),
                ...(t.chaves ? [caixa('stss', u32(0, t.chaves.length, ...t.chaves))] : []),
                caixa('stsc', u32(0, cortes[j].length, ...cortes[j].flatMap((n, k) => [k + 1, n, 1]))),
                caixa('stsz', u32(0, 0, t.partes.length, ...t.partes.map((p) => p.length))),
                caixa('stco', u32(0, onde[j].length, ...onde[j].map((x) => x + inicio))),
              ),
            ),
          ),
        ),
      ),
    )
  const inicio = ftyp.length + moov(0).length + 8
  return juntar([ftyp, moov(inicio), caixa('mdat', ...ordem)])
}
