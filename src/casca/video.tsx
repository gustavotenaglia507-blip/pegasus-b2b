import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { useEu } from '../kit/eu.tsx'
import { Icone } from '../marca/icone.tsx'
import capa from '../video/apresentacao.jpg'
import filme from '../video/apresentacao.mp4'
import { ABRE, CAP, CAPITULOS, DURA } from '../video/roteiro.ts'

const chave = (id: number) => `pegasus:video:${id}`
/** Abre o vídeo de qualquer lugar. */
export const verVideo = () => dispatchEvent(new Event('ver-video'))

/** O vídeo que explica o sistema. Abre sozinho na primeira entrada de cada pessoa e depois fica no menu dela. */
export function Video() {
  const eu = useEu()
  const [aberto, setAberto] = useState(() => {
    try {
      return !localStorage.getItem(chave(eu.id))
    } catch {
      return false
    }
  })
  useEffect(() => {
    const f = () => setAberto(true)
    addEventListener('ver-video', f)
    return () => removeEventListener('ver-video', f)
  }, [])
  if (!aberto) return null
  return (
    <Card
      aoFechar={() => {
        try {
          localStorage.setItem(chave(eu.id), '1')
        } catch {}
        setAberto(false)
      }}
    />
  )
}

function Card({ aoFechar }: { aoFechar: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null)
  const v = useRef<HTMLVideoElement>(null)
  const [t, setT] = useState(0)
  const [toca, setToca] = useState(false)
  const [fim, setFim] = useState(false)
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!caixa.current?.open) caixa.current?.showModal()
  }, [])
  // baixa inteiro antes de tocar: um vídeo pausado prenderia uma das seis conexões que o navegador dá ao sistema
  useEffect(() => {
    const corta = new AbortController()
    let url = ''
    fetch(filme, { signal: corta.signal })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => setSrc((url = URL.createObjectURL(b))))
      .catch(() => !corta.signal.aborted && setSrc(filme))
    return () => {
      corta.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [])
  useEffect(() => {
    if (src && !matchMedia('(prefers-reduced-motion: reduce)').matches) v.current?.play().catch(() => {})
  }, [src])
  useEffect(() => {
    if (!toca) return
    let r = requestAnimationFrame(function passo() {
      setT(v.current?.currentTime ?? 0)
      r = requestAnimationFrame(passo)
    })
    return () => cancelAnimationFrame(r)
  }, [toca])
  const tocar = () => {
    const x = v.current
    if (!x) return
    if (x.paused) void x.play().catch(() => {})
    else x.pause()
  }
  const ir = (i: number) => {
    const x = v.current
    if (!x || !src) return
    x.currentTime = ABRE + i * CAP + 0.02
    setT(x.currentTime)
    void x.play().catch(() => {})
  }
  const agora = Math.min(CAPITULOS.length - 1, Math.floor((t - ABRE) / CAP))
  return (
    <dialog ref={caixa} className="filme" aria-labelledby="filme-nome" onClose={aoFechar} onClick={(e) => e.target === caixa.current && caixa.current.close()}>
      <div className="filme-quadro">
        <video ref={v} src={src || undefined} poster={capa} muted playsInline preload="auto" onClick={tocar} onPlay={() => (setToca(true), setFim(false))} onPause={() => setToca(false)} onEnded={() => (setFim(true), setT(DURA))} onSeeked={() => setT(v.current?.currentTime ?? 0)} aria-label="Vídeo sem som. Os textos de cada parte estão nos botões abaixo." />
        {src && !toca && (
          <button type="button" className="filme-tocar" onClick={tocar} autoFocus={fim}>
            <Icone nome={fim ? 'repetir' : 'tocar'} t={30} />
            {fim ? 'Ver de novo' : t > 0 ? 'Continuar' : 'Assistir'}
          </button>
        )}
      </div>
      <header>
        <div data-parte={agora >= 0 && !fim ? '' : undefined}>
          <h2 id="filme-nome">O sistema em {Math.round(DURA)} segundos</h2>
          <p>Clique em uma parte para ir direto a ela.</p>
          {/* no celular o texto do vídeo fica pequeno, então ele se repete aqui */}
          {agora >= 0 && !fim && <p className="filme-legenda"><strong>{CAPITULOS[agora].titulo}</strong>{CAPITULOS[agora].frase}</p>}
        </div>
        <button type="button" className="botao principal alto" onClick={() => caixa.current?.close()}>
          {fim ? 'Começar' : 'Pular'}
          <Icone nome="seta" t={20} />
        </button>
      </header>
      <ol>
        {CAPITULOS.map((c, i) => (
          <li key={c.titulo}>
            <button type="button" onClick={() => ir(i)} aria-label={`${c.titulo}. ${c.frase}`} aria-current={i === agora && !fim ? 'step' : undefined} style={{ '--p': Math.max(0, Math.min(1, (t - ABRE - i * CAP) / CAP)) } as CSSProperties}>
              <Icone nome={c.icone} t={26} />
              <span>{c.titulo}</span>
            </button>
          </li>
        ))}
      </ol>
    </dialog>
  )
}
