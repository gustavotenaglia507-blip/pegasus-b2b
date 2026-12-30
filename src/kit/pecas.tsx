import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { iniciais, inteiro, lerReais, reais } from '../../shared/numeros.ts'
import type { Setor } from '../marca/asa.tsx'
import { Icone, type NomeIcone } from '../marca/icone.tsx'
import { useEu } from './eu.tsx'

/** Um pedaço do endereço como estado: a tela filtrada pode ser salva e mandada. */
export function useParam(nome: string): [string, (v: string | number | null) => void] {
  const [p, set] = useSearchParams()
  return [
    p.get(nome) ?? '',
    (v) =>
      set(
        (a) => {
          const x = new URLSearchParams(a)
          if (v === null || v === '') x.delete(nome)
          else x.set(nome, String(v))
          return x
        },
        { replace: true },
      ),
  ]
}

export function Abertura({ titulo, icone, frase, children }: { titulo: string; icone: NomeIcone; frase?: ReactNode; children?: ReactNode }) {
  useEffect(() => {
    document.title = `${titulo} · Pegasus enterprises`
  }, [titulo])
  return (
    <header className="abertura">
      <div className="abertura-nome">
        <Icone nome={icone} t={100} monta />
        <Letras>{titulo}</Letras>
      </div>
      <p className="frase">{frase}</p>
      {children && <div className="acoes">{children}</div>}
    </header>
  )
}
/** O título sobe letra por letra. Para quem ouve a página, continua sendo uma frase só. */
export function Letras({ children, className }: { children: string; className?: string }) {
  let i = 0
  return (
    <h1 className={className} aria-label={children} key={children}>
      {children.split(' ').map((p, k) => (
        <span key={k} aria-hidden="true">
          {k > 0 && ' '}
          <span className="palavra">{[...p].map((l) => <span key={i} className="letra" style={{ '--i': i++ } as CSSProperties}>{l}</span>)}</span>
        </span>
      ))}
    </h1>
  )
}
const parado = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches
/** Um número que conta até o valor, e de um valor até o outro. O valor final já ocupa o lugar, para nada pular. */
export function Numero({ v, como = inteiro }: { v: number; como?: (n: number) => string }) {
  const [x, setX] = useState(() => (parado() ? v : 0))
  const atual = useRef(x)
  useEffect(() => {
    const de = atual.current
    const chegar = () => setX((atual.current = v))
    if (de === v || parado()) return chegar()
    const t0 = performance.now()
    let r = requestAnimationFrame(function passo(t) {
      const p = Math.min(1, Math.max(0, (t - t0) / 1000))
      if (p === 1) return chegar()
      setX((atual.current = de + (v - de) * (1 - (1 - p) ** 4)))
      r = requestAnimationFrame(passo)
    })
    // aba escondida não recebe quadros: garante o valor certo
    const fim = setTimeout(chegar, 1400)
    return () => {
      cancelAnimationFrame(r)
      clearTimeout(fim)
    }
  }, [v])
  if (x === v) return <>{como(v)}</>
  return <span className="numero"><span aria-hidden="true">{como(Number.isInteger(v) ? Math.round(x) : x)}</span><span>{como(v)}</span></span>
}
export function Bloco({ titulo, icone, lado, setor, cheio, className = '', children }: { titulo?: ReactNode; icone?: NomeIcone; cheio?: Setor | 'geral'; lado?: ReactNode; setor?: Setor; className?: string; children: ReactNode }) {
  return (
    <section className={`bloco ${className}`} data-setor={setor} data-cheio={cheio}>
      {titulo && (
        <header>
          <h2>{icone && <Icone nome={icone} t={38} />}{titulo}</h2>
          {lado}
        </header>
      )}
      {children}
    </section>
  )
}
/** A pessoa: um corte da pena e um tom, os dois tirados do nome. Direção sai em prata. */
const sorte = (t: string) => [...t].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7)
export function Rosto({ nome, tamanho = 28, neutro }: { nome: string | null; tamanho?: number; neutro?: boolean }) {
  const s = sorte(nome ?? '')
  return <span data-corte={s % 4} data-tom={(s >> 3) % 3} className={`rosto ${nome ? '' : 'vago'} ${neutro ? 'neutro' : ''}`} data-letras={nome ? iniciais(nome) : ''} style={{ '--t': `${tamanho}px` } as CSSProperties} title={nome ?? 'Sem dono'} aria-hidden="true" />
}
export function Medida({ parte, marca, fina, rotulo }: { parte: number; marca?: number; fina?: boolean; rotulo?: string }) {
  const p = Math.max(0, Math.min(1, parte))
  return (
    <span className={`medida ${fina ? 'fina' : ''}`} role="meter" aria-valuenow={Math.round(parte * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={rotulo ?? 'Andamento'}>
      <span style={{ width: `${p * 100}%` }} hidden={p <= 0} />
      {marca !== undefined && marca > 0 && marca < 1 && <i style={{ left: `${marca * 100}%` }} />}
    </span>
  )
}
export function Opcoes<T extends string>({ valor, aoMudar, opcoes, rotulo, larga }: { valor: T; aoMudar: (v: T) => void; opcoes: readonly { id: T; nome: string; icone?: NomeIcone }[]; rotulo: string; larga?: boolean }) {
  return (
    <div className={`opcoes ${larga ? 'larga' : ''}`} role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === valor} onClick={() => aoMudar(o.id)}>
          {o.icone && <Icone nome={o.icone} t={18} />}
          {o.nome}
        </button>
      ))}
    </div>
  )
}
export function Abas<T extends string>({ valor, aoMudar, abas }: { valor: T; aoMudar: (v: T) => void; abas: readonly { id: T; nome: string; n?: number; icone?: NomeIcone }[] }) {
  return (
    <div className="abas" role="tablist">
      {abas.map((a) => (
        <button key={a.id} type="button" role="tab" aria-selected={a.id === valor} onClick={() => aoMudar(a.id)}>
          {a.icone && <Icone nome={a.icone} t={20} />}
          {a.nome}
          {a.n !== undefined && <span>{a.n}</span>}
        </button>
      ))}
    </div>
  )
}
export function Campo({ nome, dica, toda, children }: { nome: string; dica?: ReactNode; toda?: boolean; children: ReactNode }) {
  return (
    <label className={`campo ${toda ? 'toda' : ''}`}>
      <span>{nome}</span>
      {children}
      {dica && <small>{dica}</small>}
    </label>
  )
}
/** Dinheiro digitado como a pessoa quiser: 12.500, 12500,00 ou 12,5 mil. */
export function Dinheiro({ valor, aoMudar, ...p }: { valor: number | null; aoMudar: (v: number | null) => void; id?: string; required?: boolean; autoFocus?: boolean; 'data-foco'?: boolean }) {
  const [t, setT] = useState(valor ? reais(valor) : '')
  const [foco, setFoco] = useState(false)
  useEffect(() => {
    // com o campo em foco só troca o texto se o valor veio de fora, não de quem digita
    if (!foco || !Object.is(t.trim() ? lerReais(t) : null, valor)) setT(valor ? reais(valor) : '')
  }, [valor, foco])
  return (
    <input
      {...p}
      className="entrada"
      inputMode="decimal"
      placeholder="R$ 0,00"
      value={t}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onChange={(e) => {
        setT(e.target.value)
        aoMudar(e.target.value.trim() ? lerReais(e.target.value) : null)
      }}
    />
  )
}
export function Vazio({ titulo, icone = 'novo', children, acao }: { titulo: string; icone?: NomeIcone; children?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="vazio">
      <Icone nome={icone} t={110} monta />
      <div>
        <strong>{titulo}</strong>
        <p>{children}</p>
        {acao}
      </div>
    </div>
  )
}
export function Espera({ altura = 180 }: { altura?: number }) {
  return <div className="espera" style={{ '--altura': `${altura}px` } as CSSProperties} role="status" aria-label="Carregando" />
}
/** Guarda o lugar enquanto carrega e conta o que houve se falhar. */
export function Pronto<T>({ q, altura, children }: { q: { data: T | undefined; error: Error | null; refetch: () => unknown }; altura?: number; children: (d: T) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>
  if (q.error)
    return (
      <Vazio icone="perdido" titulo="Não deu para carregar" acao={<button type="button" className="botao" onClick={() => q.refetch()}>Tentar de novo</button>}>
        {q.error.message}
      </Vazio>
    )
  return <Espera altura={altura ?? 420} />
}

function useDialogo(aberto: boolean, aoFechar: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    // o autofoco do React acontece com a caixa ainda fechada, então se perde; aqui ele vale
    if (aberto && !d.open) d.showModal(), d.querySelector<HTMLElement>('[data-foco]')?.focus()
    if (!aberto && d.open) d.close()
  }, [aberto])
  const props = {
    ref,
    onCancel: (e: React.SyntheticEvent) => {
      if (e.target !== ref.current) return
      e.preventDefault()
      aoFechar()
    },
    onMouseDown: (e: React.MouseEvent) => e.target === ref.current && aoFechar(),
  }
  return props
}
export function Gaveta({ aberta, aoFechar, titulo, frase, larga, setor, pe, children }: { aberta: boolean; aoFechar: () => void; titulo: ReactNode; frase?: ReactNode; larga?: boolean; setor?: Setor; pe?: ReactNode; children: ReactNode }) {
  const d = useDialogo(aberta, aoFechar)
  const id = useId()
  return (
    <dialog {...d} className={`gaveta ${larga ? 'larga' : ''}`} data-setor={setor} aria-labelledby={id}>
      {aberta && (
        <>
          <header>
            <div>
              <h2 id={id}>{titulo}</h2>
              {frase && <p>{frase}</p>}
            </div>
            <button type="button" className="fechar" aria-label="Fechar" title="Fechar" onClick={aoFechar}>
              <Icone nome="fechar" t={18} />
            </button>
          </header>
          <div className="corpo">{children}</div>
          {pe && <footer>{pe}</footer>}
        </>
      )}
    </dialog>
  )
}
export function Caixa({ aberta, aoFechar, titulo, children, pe }: { aberta: boolean; aoFechar: () => void; titulo: string; children?: ReactNode; pe: ReactNode }) {
  const d = useDialogo(aberta, aoFechar)
  const id = useId()
  return (
    <dialog {...d} className="caixa-dialogo" aria-labelledby={id}>
      {aberta && (
        <>
          <header>
            <h2 id={id}>{titulo}</h2>
          </header>
          <div className="corpo">{children}</div>
          <footer>{pe}</footer>
        </>
      )}
    </dialog>
  )
}

/** Equipe inteira ou uma pessoa. Quem tem gente abaixo aparece como equipe. */
export function EscolhaPessoa({ valor, aoMudar, todos = 'Equipe toda', extra }: { valor: string; aoMudar: (v: string | null) => void; todos?: string; extra?: { id: string; nome: string }[] }) {
  const eu = useEu()
  if (!eu.gere) return null
  return (
    <select className="entrada curta" aria-label="Ver dados de" value={valor} onChange={(e) => aoMudar(e.target.value || null)}>
      <option value="">{todos}</option>
      {extra?.map((x) => (
        <option key={x.id} value={x.id}>
          {x.nome}
        </option>
      ))}
      {eu.equipe
        .filter((p) => p.ponta || p.id !== eu.id)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {'\u2003'.repeat(Math.max(0, p.prof - 1))}
            {p.ponta ? p.nome : `Equipe de ${p.nome}`}
          </option>
        ))}
    </select>
  )
}
/** Só pessoas, para escolher dono ou responsável. */
export function SelecaoPessoa({ valor, aoMudar, vazio, soPonta, sem, ...p }: { valor: string; aoMudar: (v: string) => void; vazio?: string; soPonta?: boolean; sem?: number; id?: string; required?: boolean }) {
  const eu = useEu()
  return (
    <select {...p} className="entrada" value={valor} onChange={(e) => aoMudar(e.target.value)}>
      {vazio !== undefined && <option value="">{vazio}</option>}
      {eu.equipe
        .filter((x) => (!soPonta || x.ponta) && x.id !== sem)
        .map((x) => (
          <option key={x.id} value={x.id}>
            {x.nome}, {x.cargo}
          </option>
        ))}
    </select>
  )
}
export const abrirLinha = (f: () => void) => ({
  'data-abre': true,
  tabIndex: 0,
  onClick: (e: React.MouseEvent) => !(e.target as HTMLElement).closest('button,a,input,select,label') && f(),
  onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && e.target === e.currentTarget && f(),
})

/** Uma pena que acende até onde o número chega. O conteúdo é desenhado duas vezes: claro no apagado, tinta no aceso. */
export function Pena({ parte, className = '', children }: { parte: number; className?: string; children: ReactNode }) {
  return (
    <span className={`pena ${className}`} style={{ '--parte': `${Math.max(0, Math.min(1, parte)) * 100}%` } as CSSProperties}>
      <span>{children}</span>
      <span className="pena-acesa" aria-hidden="true">{children}</span>
    </span>
  )
}
