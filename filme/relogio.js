/**
 * Entra na página antes de tudo e segura o tempo dela. Solta, a página corre normal.
 * Presa, cada `__passo(ms)` anda um pouco: animações, contagens e esperas avançam juntas, e a gravação sai lisa mesmo que cada foto demore.
 */
;(() => {
  const real = { raf: requestAnimationFrame.bind(window), caf: cancelAnimationFrame.bind(window), st: setTimeout.bind(window), ct: clearTimeout.bind(window), agora: performance.now.bind(performance) }
  let preso = false
  let v = 0
  let n = 1e9
  const quadros = new Map()
  const esperas = new Map()
  const tempos = new Map()
  performance.now = () => (preso ? v : real.agora())
  const pedir = (f) => {
    const id = ++n
    if (preso) quadros.set(id, f)
    else {
      const r = real.raf((t) => {
        if (!quadros.delete(id)) return
        preso ? quadros.set(id, f) : f(t)
      })
      quadros.set(id, r)
    }
    return id
  }
  window.requestAnimationFrame = pedir
  window.cancelAnimationFrame = (id) => {
    const r = quadros.get(id)
    if (typeof r === 'number') real.caf(r)
    quadros.delete(id)
  }
  // espera curta é trabalho interno do React e das buscas: essa continua no tempo de verdade
  window.setTimeout = (f, ms = 0, ...a) => {
    if (!preso || ms < 30 || typeof f !== 'function') return real.st(f, ms, ...a)
    esperas.set(++n, { em: v + ms, f: () => f(...a) })
    return n
  }
  window.clearTimeout = (id) => (esperas.delete(id) ? undefined : real.ct(id))
  const animacoes = (dt) => {
    for (const a of document.getAnimations()) {
      if (a.playState === 'finished' || a.playState === 'idle') continue
      const novo = !tempos.has(a)
      if (novo) {
        a.pause()
        tempos.set(a, 0)
      } else if (!dt) continue
      const t = tempos.get(a) + (novo ? 0 : dt)
      tempos.set(a, t)
      const fim = a.effect?.getComputedTiming().endTime ?? 0
      if (t >= fim) a.finish()
      else a.currentTime = t
    }
  }
  const folga = () => new Promise((r) => real.raf(() => real.raf(r)))
  window.__prender = () => {
    v = real.agora()
    preso = true
    for (const a of document.getAnimations()) if (a.playState === 'running') a.pause(), tempos.set(a, Number(a.currentTime ?? 0))
  }
  window.__passo = async (dt) => {
    v += dt
    for (const [id, e] of [...esperas]) if (e.em <= v && esperas.delete(id)) e.f()
    const l = [...quadros].filter(([, f]) => typeof f === 'function')
    for (const [id] of l) quadros.delete(id)
    for (const [, f] of l) f(v)
    animacoes(dt)
    await folga()
    // o que nasceu neste quadro começa do zero no próximo
    animacoes(0)
  }
})()
