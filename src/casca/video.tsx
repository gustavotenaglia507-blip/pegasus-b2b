import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { useEu } from '../kit/eu.tsx'
import { conferirVersao } from '../kit/versao.ts'
import { Icone } from '../marca/icone.tsx'
import { Pegaso } from '../marca/peg.tsx'
import capa from '../video/apresentacao.jpg'
import filme from '../video/apresentacao.mp4'
import { CAPITULOS, DURA, INICIOS, capituloEm, fimDe } from '../video/roteiro.ts'

const chave = (id: number) => `pegasus:video:${id}`
const VOLTAR = 'pegasus:ver-video'
/** Abre o vídeo de qualquer lugar. Uma aba de versão antiga se renova primeiro, porque o vídeo dela não existe mais. */
export async function verVideo() {
  if (await conferirVersao()) return renovar()
  dispatchEvent(new Event('ver-video'))
}
function renovar() {
  try {
    sessionStorage.setItem(VOLTAR, '1')
  } catch {}
  location.reload()
}

/** O vídeo que explica o sistema. Abre sozinho na primeira entrada de cada pessoa e depois fica no menu dela. */
export function Video() {
  const eu = useEu()
  const [aberto, setAberto] = useState(() => {
    try {
      return !!sessionStorage.getItem(VOLTAR) || !localStorage.getItem(chave(eu.id))
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      sessionStorage.removeItem(VOLTAR)
    } catch {}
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
  const quadro = useRef<HTMLDivElement>(null)
  const [t, setT] = useState(0)
  const [toca, setToca] = useState(false)
  const [fim, setFim] = useState(false)
  const [src, setSrc] = useState('')
  const [mudo, setMudo] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const [tenta, setTenta] = useState(0)
  useEffect(() => {
    if (!caixa.current?.open) caixa.current?.showModal()
  }, [])
  // baixa inteiro antes de tocar: um vídeo pausado prenderia uma das seis conexões que o navegador dá ao sistema
  useEffect(() => {
    const corta = new AbortController()
    let url = ''
    fetch(filme, { signal: corta.signal })
      .then((r) => (r.ok && r.headers.get('content-type')?.startsWith('video/') ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => setSrc((url = URL.createObjectURL(b))))
      .catch(async () => {
        if (corta.signal.aborted) return
        if (await conferirVersao()) renovar()
        else setFalhou(true)
      })
    return () => {
      corta.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [tenta])
  // o navegador só deixa tocar com som depois de um clique na página: sem ele, começa mudo e o botão liga
  useEffect(() => {
    const x = v.current
    if (!src || !x || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    x.play().catch((e: Error) => {
      if (e.name !== 'NotAllowedError') return
      x.muted = true
      x.play().catch(() => {})
    })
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
    x.currentTime = INICIOS[i] + 0.02
    setT(x.currentTime)
    void x.play().catch(() => {})
  }
  const agora = capituloEm(t)
  return (
    <dialog ref={caixa} className="filme" aria-labelledby="filme-nome" onClose={aoFechar} onClick={(e) => e.target === caixa.current && caixa.current.close()}>
      <div ref={quadro} className="filme-quadro">
        <video ref={v} src={src || undefined} poster={capa} playsInline preload="auto" onClick={tocar} onPlay={() => (setToca(true), setFim(false))} onPause={() => setToca(false)} onEnded={() => (setFim(true), setT(DURA))} onVolumeChange={(e) => setMudo(e.currentTarget.muted)} onError={() => src && setFalhou(true)} onSeeked={() => setT(v.current?.currentTime ?? 0)} aria-label="Vídeo com música e efeitos, sem narração. Os textos de cada parte estão nos botões abaixo." />
        {src && !falhou && (
          <div className="filme-botoes">
          <button type="button" className="filme-som" data-chama={mudo || undefined} aria-label={mudo ? 'Ligar o som' : 'Desligar o som'} title={mudo ? 'Ligar o som' : 'Desligar o som'} onClick={() => { if (v.current) v.current.muted = !v.current.muted }}>
            <Icone nome={mudo ? 'mudo' : 'som'} t={24} />
            {mudo && 'Ligar o som'}
          </button>
          {document.fullscreenEnabled && (
            <button type="button" className="filme-som" aria-label="Tela cheia" title="Tela cheia" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : quadro.current?.requestFullscreen()?.catch(() => {}))}>
              <Icone nome="cheia" t={22} />
            </button>
          )}
          </div>
        )}
        {!src && !falhou && <p className="filme-espera" role="status">Carregando o vídeo</p>}
        {falhou && (
          <button type="button" className="filme-tocar" onClick={() => { setFalhou(false); setSrc(''); setTenta(tenta + 1) }}>
            <Icone nome="repetir" t={30} />
            O vídeo não carregou. Tentar de novo
          </button>
        )}
        {src && !toca && !falhou && (
          <button type="button" className="filme-tocar" onClick={tocar} autoFocus={fim}>
            <Icone nome={fim ? 'repetir' : 'tocar'} t={30} />
            {fim ? 'Ver de novo' : t > 0 ? 'Continuar' : 'Assistir'}
          </button>
        )}
      </div>
      <header>
        <div data-parte={agora >= 0 && !fim ? '' : undefined}>
          <h2 id="filme-nome">O sistema em um minuto</h2>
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
            <button type="button" onClick={() => ir(i)} title={c.titulo} aria-label={`${c.titulo}. ${c.frase}`} aria-current={i === agora && !fim ? 'step' : undefined} style={{ '--p': Math.max(0, Math.min(1, (t - INICIOS[i]) / (fimDe(i) - INICIOS[i]))) } as CSSProperties}>
              {c.icone === 'pegaso' ? <Pegaso t={28} /> : <Icone nome={c.icone} t={26} />}
              <span>{c.titulo}</span>
            </button>
          </li>
        ))}
      </ol>
    </dialog>
  )
}
