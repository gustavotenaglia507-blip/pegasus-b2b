/** Um fio aberto com cada tela: conta que algo mudou, sem mandar o dado. Cada tela busca o que pode ver. */
import { type Banco, banco } from './bd.ts'
export type Recado =
  | { tipo: 'mudou'; aba?: string }
  | { tipo: 'aviso'; entrega: number; titulo: string; texto: string; autor: string; confirma: boolean }
  | { tipo: 'venda'; quem: string; empresa: string | null }
type Fio = { banco: Banco; pessoa: number; mandar: (r: Recado) => void }
const fios = new Set<Fio>()
export function conectar(x: Omit<Fio, 'banco'>) {
  const f: Fio = { ...x, banco: banco() }
  fios.add(f)
  return () => fios.delete(f)
}
export function contar(r: Recado, para?: readonly number[]) {
  const aqui = banco()
  for (const f of fios) if (f.banco === aqui && (!para || para.includes(f.pessoa))) f.mandar(r)
}
/** Recados presos até a gravação dar certo. */
let presos: [Recado, number[] | undefined][] = []
export const depois = (r: Recado, para?: number[]) => void presos.push([r, para])
export function soltar() {
  const l = presos
  presos = []
  for (const [r, p] of l) contar(r, p)
}
export const desistir = () => void (presos = [])
