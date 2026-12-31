import type { ReactNode } from 'react'

const negrito = (t: string): ReactNode[] => t.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : p))
const ITEM = /^\s*(?:[-•*]|(\d+)[.)])\s+(.*)$/
/** Parágrafos, listas e negrito de uma resposta. Só isso: nada do texto vira HTML nem link. */
export function Escrito({ t }: { t: string }) {
  const blocos: { tipo: 'p' | 'ul' | 'ol'; de: number; l: string[] }[] = []
  let novo = true
  for (const linha of t.split('\n')) {
    if (!linha.trim()) { novo = true; continue }
    const m = ITEM.exec(linha)
    const tipo = m ? (m[1] ? 'ol' : 'ul') : 'p'
    const ultimo = blocos.at(-1)
    // linha em branco separa parágrafos, mas não corta uma lista ao meio
    if (ultimo?.tipo === tipo && !(novo && tipo === 'p')) ultimo.l.push(m ? m[2] : linha)
    else blocos.push({ tipo, de: Number(m?.[1] ?? 1), l: [m ? m[2] : linha] })
    novo = false
  }
  return <>{blocos.map((b, i) => (b.tipo === 'p' ? <p key={i}>{negrito(b.l.join('\n'))}</p> : b.tipo === 'ul' ? <ul key={i}>{b.l.map((x, k) => <li key={k}>{negrito(x)}</li>)}</ul> : <ol key={i} start={b.de}>{b.l.map((x, k) => <li key={k}>{negrito(x)}</li>)}</ol>))}</>
}
/** O WhatsApp usa um asterisco só para negrito. */
export const paraCopiar = (t: string) => t.replace(/\*\*(.+?)\*\*/g, '*$1*')
