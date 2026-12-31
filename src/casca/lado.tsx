import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { inteiro, nomeCurto } from '../../shared/numeros.ts'
import { cliente, pedir } from '../kit/api.ts'
import { useEu } from '../kit/eu.tsx'
import { Medida, Rosto } from '../kit/pecas.tsx'
import { Asa, type Setor } from '../marca/asa.tsx'
import { Icone, type NomeIcone } from '../marca/icone.tsx'
import { verVideo } from './video.tsx'

type Item = { rota: string; nome: string; icone: NomeIcone; setor?: Setor; n?: number }
export const setorDaRota = (p: string): Setor | undefined => (/^\/(leads|formularios|prospeccao|vendas|agenda|clientes|proposta)/.test(p) ? 'vendas' : /^\/(equipe|ranking|hierarquia)/.test(p) ? 'rh' : undefined)

export function Lado({ aoBuscar }: { aoBuscar: () => void }) {
  const eu = useEu()
  const { pathname } = useLocation()
  const [gaveta, setGaveta] = useState(false)
  const barra = useRef<HTMLElement>(null)
  useEffect(() => setGaveta(false), [pathname])
  useEffect(() => {
    if (!gaveta) return
    barra.current?.querySelector<HTMLElement>('a')?.focus()
    const f = (e: KeyboardEvent) => e.key === 'Escape' && setGaveta(false)
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [gaveta])

  const telas: Item[] = [
    { rota: '/', nome: 'Dashboard', icone: 'painel' },
    { rota: '/avisos', nome: 'Avisos', icone: 'avisos', n: eu.avisos },
    { rota: '/leads', nome: 'Banco de leads', icone: 'leads', setor: 'vendas' },
    { rota: '/prospeccao', nome: 'Prospecção', icone: 'prospeccao', setor: 'vendas', n: eu.fila },
    { rota: '/vendas', nome: 'Campo de vendas', icone: 'vendas', setor: 'vendas' },
    { rota: '/formularios', nome: 'Formulários', icone: 'formulario', setor: 'vendas', n: eu.pedidos },
    { rota: '/clientes', nome: 'Clientes', icone: 'qualificado', setor: 'vendas', n: eu.voltar },
    eu.gere ? { rota: '/equipe', nome: 'Equipe', icone: 'equipe', setor: 'rh' } : { rota: `/equipe/${eu.id}`, nome: 'Seu perfil', icone: 'perfil', setor: 'rh' },
    { rota: '/ranking', nome: 'Ranking', icone: 'ranking', setor: 'rh' },
    { rota: '/hierarquia', nome: 'Hierarquia', icone: 'hierarquia', setor: 'rh' },
  ]
  return (
    <>
      <a className="pular" href="#conteudo">
        Ir para o conteúdo
      </a>
      <header className="topo">
        <button type="button" aria-label="Menu" aria-expanded={gaveta} aria-controls="navegacao" onClick={() => setGaveta(true)}>
          <Asa altura={24} />
        </button>
        <Link to="/" className="lateral-marca" aria-label="Pegasus enterprises, início">
          <span>
            Pegasus <small>enterprises</small>
          </span>
        </Link>
        <button type="button" aria-label="Buscar" onClick={aoBuscar}>
          <Icone nome="busca" t={22} />
        </button>
      </header>
      {gaveta && <div className="lateral-fundo" onClick={() => setGaveta(false)} />}
      <aside ref={barra} className="lateral" id="navegacao" data-aberta={gaveta || undefined}>
        <div className="lateral-topo">
          <Link to="/" className="lateral-marca" aria-label="Pegasus enterprises, início">
            <Asa altura={30} />
            <span>
              Pegasus <small>enterprises</small>
            </span>
          </Link>
          <button
            type="button"
            className="lateral-busca"
            aria-label="Buscar"
            title="Buscar, Ctrl K"
            aria-keyshortcuts="Control+K"
            onClick={() => {
              setGaveta(false)
              aoBuscar()
            }}
          >
            <Icone nome="busca" t={20} />
          </button>
        </div>
        <nav aria-label="Navegação">
          <ul className="penas">
            {telas.map((x, i) => (
              <li key={x.rota} data-setor={x.setor}>
                <NavLink to={x.rota} end={x.rota === '/'} style={{ '--recuo': `${recuo((i * 7) / (telas.length - 1))}px`, '--ombro': `${ombro(i)}px` } as CSSProperties}>
                  <Icone nome={x.icone} t={20} />
                  {x.nome}
                  {!!x.n && <strong>{x.n}</strong>}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <Usuario />
      </aside>
    </>
  )
}

/** Como na asa: cada ponta recua um pouco mais que a anterior, e o ombro empurra as primeiras. */
const recuo = (i: number) => 5 * i + 0.8 * i * i
const ombro = (i: number) => {
  const y = 59 * i + 24
  return y >= 124 ? 0 : Math.round(124 - Math.sqrt(124 ** 2 - (124 - y) ** 2))
}

function Usuario() {
  const eu = useEu()
  const [aberto, setAberto] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const ponta = eu.alcance === 'proprio'
  useEffect(() => {
    if (!aberto) return
    const f = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !caixa.current?.contains(e.target as Node)) setAberto(false)
    }
    addEventListener('pointerdown', f)
    addEventListener('keydown', f)
    return () => {
      removeEventListener('pointerdown', f)
      removeEventListener('keydown', f)
    }
  }, [aberto])
  return (
    <div ref={caixa} className="lateral-usuario" data-setor="rh">
      {aberto && (
        <div className="menu" onClick={() => setAberto(false)}>
          <Link to={`/equipe/${eu.id}`}><Icone nome="perfil" t={18} />Seu perfil</Link>
          <Link to="/empresa"><Icone nome="empresa" t={18} />Conta e empresa</Link>
          <button type="button" onClick={verVideo}><Icone nome="tocar" t={18} />Vídeo de apresentação</button>
          <button
            type="button"
            onClick={async () => {
              await pedir('sair', {}).catch(() => {})
              cliente.clear()
              location.assign('/')
            }}
          >
            <Icone nome="sair" t={18} />
            Sair
          </button>
        </div>
      )}
      <button type="button" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <Rosto nome={eu.nome} tamanho={40} neutro={eu.nivel === 1} />
        <span className="corta">
          {nomeCurto(eu.nome)}
          <small>{ponta ? `Nível ${eu.jogo.nivel}, faltam ${inteiro(eu.jogo.falta)}` : eu.cargo}</small>
        </span>
        {ponta && <Medida fina parte={eu.jogo.parte} rotulo={`Andamento do nível ${eu.jogo.nivel}`} />}
      </button>
    </div>
  )
}
