import { type PointerEvent as Ponteiro, useEffect, useRef, useState } from 'react'

/**
 * Arrastar com mouse, caneta ou dedo. O cartão acompanha a mão; no toque, começa ao segurar.
 * Os destinos são elementos com `data-alvo`. Esc desiste.
 */
export function useArraste({ pode, aoSoltar }: { pode?: (id: number, alvo: string) => boolean; aoSoltar: (id: number, alvo: string) => void }) {
  const [levando, setLevando] = useState<number | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const regras = useRef({ pode, aoSoltar })
  regras.current = { pode, aoSoltar }
  const parar = useRef<(() => void) | null>(null)
  useEffect(() => () => parar.current?.(), [])

  const pegar = (id: number) => ({
    draggable: false,
    onDragStart: (e: { preventDefault: () => void }) => e.preventDefault(),
    onPointerDown: (ev: Ponteiro<HTMLElement>) => {
      if (ev.button !== 0 || !ev.isPrimary) return
      parar.current?.()
      const el = ev.currentTarget
      const toque = ev.pointerType === 'touch'
      const inicio = { x: ev.clientX, y: ev.clientY }
      let agora = inicio
      let copia: HTMLElement | null = null
      let alvo: string | null = null
      let quadro = 0
      let folga = { x: 0, y: 0 }

      const comecar = () => {
        const r = el.getBoundingClientRect()
        folga = { x: inicio.x - r.left, y: inicio.y - r.top }
        copia = el.cloneNode(true) as HTMLElement
        copia.classList.add('na-mao')
        copia.setAttribute('aria-hidden', 'true')
        copia.style.width = `${r.width}px`
        document.body.append(copia)
        document.documentElement.dataset.arrastando = ''
        getSelection()?.removeAllRanges()
        if (toque) navigator.vibrate?.(12)
        setLevando(id)
        andar()
      }
      const andar = () => {
        if (!copia) return
        copia.style.translate = `${agora.x - folga.x}px ${agora.y - folga.y}px`
        const embaixo = document.elementFromPoint(agora.x, agora.y)
        const novo = embaixo?.closest<HTMLElement>('[data-alvo]')?.dataset.alvo ?? null
        const vale = novo !== null && (regras.current.pode?.(id, novo) ?? true) ? novo : null
        if (vale !== alvo) setSobre((alvo = vale))
        // perto da borda, a tela anda junto
        const passo = (p: number, fim: number) => (p < 56 ? (p - 56) / 4 : p > fim - 56 ? (p - fim + 56) / 4 : 0)
        const v = passo(agora.y, innerHeight)
        if (v && !embaixo?.closest('.destinos')) scrollBy(0, v)
        const lado = passo(agora.x, innerWidth)
        if (lado) el.closest('[data-rola]')?.scrollBy(lado, 0)
        quadro = requestAnimationFrame(andar)
      }
      const terminar = (soltou: boolean) => {
        clearTimeout(espera)
        cancelAnimationFrame(quadro)
        removeEventListener('pointermove', mover)
        removeEventListener('pointerup', soltar)
        removeEventListener('pointercancel', cancelar)
        removeEventListener('keydown', tecla, true)
        removeEventListener('touchmove', segurarTela)
        removeEventListener('contextmenu', semMenu)
        parar.current = null
        if (!copia) return
        const c = copia
        copia = null
        delete document.documentElement.dataset.arrastando
        const destino = soltou ? alvo : null
        // o clique que vem depois de soltar não pode abrir a ficha
        const engolir = (e: Event) => { e.preventDefault(); e.stopPropagation() }
        addEventListener('click', engolir, { capture: true, once: true })
        setTimeout(() => removeEventListener('click', engolir, true), 60)
        setLevando(null)
        setSobre(null)
        if (destino === null && el.isConnected && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          const r = el.getBoundingClientRect()
          c.animate({ translate: `${r.left}px ${r.top}px` }, { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' }).finished.finally(() => c.remove())
        } else c.remove()
        if (destino !== null) regras.current.aoSoltar(id, destino)
      }
      const mover = (e: PointerEvent) => {
        if (e.pointerId !== ev.pointerId) return
        agora = { x: e.clientX, y: e.clientY }
        if (copia) return
        const longe = Math.hypot(agora.x - inicio.x, agora.y - inicio.y)
        if (toque ? longe > 10 : longe > 6) toque ? terminar(false) : comecar()
      }
      const soltar = (e: PointerEvent) => {
        if (e.pointerId !== ev.pointerId) return
        agora = { x: e.clientX, y: e.clientY }
        if (copia) cancelAnimationFrame(quadro), andar()
        terminar(true)
      }
      const cancelar = () => terminar(false)
      const tecla = (e: KeyboardEvent) => { if (copia && e.key === 'Escape') e.preventDefault(), e.stopPropagation(), terminar(false) }
      const segurarTela = (e: TouchEvent) => { if (copia && e.cancelable) e.preventDefault() }
      const semMenu = (e: Event) => { if (toque) e.preventDefault() }
      const espera = toque ? setTimeout(comecar, 320) : 0
      addEventListener('pointermove', mover)
      addEventListener('pointerup', soltar)
      addEventListener('pointercancel', cancelar)
      addEventListener('keydown', tecla, true)
      addEventListener('touchmove', segurarTela, { passive: false })
      addEventListener('contextmenu', semMenu)
      parar.current = () => terminar(false)
    },
  })
  return { levando, sobre, pegar }
}
