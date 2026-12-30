/** Um MP4 com uma única trilha H.264, com o índice na frente para tocar sem baixar tudo. */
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

export function mp4(partes: { dados: Uint8Array; chave: boolean }[], avcC: Uint8Array, w: number, h: number, fps: number) {
  const n = partes.length
  const ftyp = caixa('ftyp', letras('isom'), u32(512), letras('isomiso2avc1mp41'))
  const moov = (inicio: number) =>
    caixa(
      'moov',
      caixa('mvhd', u32(0, 0, 0, fps, n, 0x10000), u16(0x100, 0), u32(0, 0), MATRIZ, u32(0, 0, 0, 0, 0, 0, 2)),
      caixa(
        'trak',
        caixa('tkhd', u32(3, 0, 0, 1, 0, n, 0, 0), u16(0, 0, 0, 0), MATRIZ, u32(w << 16, h << 16)),
        caixa(
          'mdia',
          caixa('mdhd', u32(0, 0, 0, fps, n), u16(0x55c4, 0)),
          caixa('hdlr', u32(0, 0), letras('vide'), u32(0, 0, 0), letras('Video\0')),
          caixa(
            'minf',
            caixa('vmhd', u32(1), u16(0, 0, 0, 0)),
            caixa('dinf', caixa('dref', u32(0, 1), caixa('url ', u32(1)))),
            caixa(
              'stbl',
              caixa('stsd', u32(0, 1), caixa('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(w, h), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), caixa('avcC', avcC))),
              caixa('stts', u32(0, 1, n, 1)),
              caixa('stss', u32(0, partes.filter((p) => p.chave).length, ...partes.flatMap((p, i) => (p.chave ? [i + 1] : [])))),
              caixa('stsc', u32(0, 1, 1, n, 1)),
              caixa('stsz', u32(0, 0, n, ...partes.map((p) => p.dados.length))),
              caixa('stco', u32(0, 1, inicio)),
            ),
          ),
        ),
      ),
    )
  const inicio = ftyp.length + moov(0).length + 8
  return juntar([ftyp, moov(inicio), caixa('mdat', ...partes.map((p) => p.dados))])
}
