import { useSyncExternalStore } from 'react'
import type { Canal } from '../../shared/comercial.ts'

/** Com quem a pessoa acabou de abrir a ligação, o WhatsApp ou o e-mail. */
export type Saida = { tipo: 'lead' | 'negocio' | 'cliente'; id: number; lead: number; empresa: string; canal: Canal; em: number }
const CHAVE = 'pegasus:retorno'
const VALE = 3 * 3_600_000
// guardado na aba: no celular, o navegador pode recarregar a página enquanto a pessoa fala
const ler = (): Saida | null => {
  try {
    const x = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null') as Saida | null
    return x && Date.now() - x.em < VALE ? x : null
  } catch {
    return null
  }
}
let saida = ler()
let pronta = !!saida
let espera: ReturnType<typeof setTimeout> | undefined
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())
const mostrar = () => {
  if (!saida || pronta || Date.now() - saida.em < 1200) return
  clearTimeout(espera)
  pronta = true
  avisar()
}
const voltou = () => void (!document.hidden && mostrar())
export function saiu(x: Omit<Saida, 'em'>) {
  saida = { ...x, em: Date.now() }
  pronta = false
  try { sessionStorage.setItem(CHAVE, JSON.stringify(saida)) } catch {}
  removeEventListener('focus', voltou)
  document.removeEventListener('visibilitychange', voltou)
  addEventListener('focus', voltou)
  document.addEventListener('visibilitychange', voltou)
  // no computador, o discador às vezes abre sem tirar o foco daqui
  clearTimeout(espera)
  espera = setTimeout(voltou, 6000)
}
export function resolver() {
  saida = null
  pronta = false
  clearTimeout(espera)
  try { sessionStorage.removeItem(CHAVE) } catch {}
  avisar()
}
/** A mesma conversa registrada pela tela dispensa a pergunta. */
export const jaRegistrou = (tipo: Saida['tipo'], id: number) => void (saida?.tipo === tipo && saida.id === id && resolver())
export const useRetorno = () => useSyncExternalStore((f) => (ouvintes.add(f), () => ouvintes.delete(f)), () => (pronta ? saida : null))
