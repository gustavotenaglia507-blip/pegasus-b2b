import '@fontsource-variable/anek-latin/wdth.css'
import './estilo/base.css'
import './estilo/kit.css'
import './estilo/casca.css'
import './estilo/telas.css'
import './estilo/movimento.css'
import './estilo/icones.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { type CSSProperties, Component, type ReactNode, StrictMode, Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router'
import { Busca } from './casca/busca.tsx'
import { Lado, setorDaRota } from './casca/lado.tsx'
import { Peg } from './casca/peg.tsx'
import { estaVelha, vigiarVersao } from './kit/versao.ts'
import { Porta, SenhaNova } from './casca/porta.tsx'
import { Video } from './casca/video.tsx'
import { Vivo } from './casca/vivo.tsx'
import { cliente, useVer } from './kit/api.ts'
import { Comemoracao } from './kit/comemora.tsx'
import { Ditos } from './kit/ditos.tsx'
import { EuContexto } from './kit/eu.tsx'
import { Espera, Vazio } from './kit/pecas.tsx'
import { animarIcones } from './marca/anima.ts'

const Painel = lazy(() => import('./telas/painel.tsx'))
const Leads = lazy(() => import('./telas/leads.tsx'))
const Prospeccao = lazy(() => import('./telas/prospeccao.tsx'))
const Vendas = lazy(() => import('./telas/vendas.tsx'))
const Equipe = lazy(() => import('./telas/equipe.tsx'))
const Perfil = lazy(() => import('./telas/perfil.tsx'))
const Ranking = lazy(() => import('./telas/ranking.tsx'))
const Hierarquia = lazy(() => import('./telas/hierarquia.tsx'))
const Avisos = lazy(() => import('./telas/avisos.tsx'))
const Agenda = lazy(() => import('./telas/agenda.tsx'))
const Clientes = lazy(() => import('./telas/clientes.tsx'))
const Proposta = lazy(() => import('./telas/proposta.tsx'))
const Retorno = lazy(() => import('./casca/retorno.tsx'))
const Formularios = lazy(() => import('./telas/formularios.tsx'))
const EditorFormulario = lazy(() => import('./formulario/editor.tsx'))
const PaginaPublica = lazy(() => import('./formulario/pagina.tsx'))
const Empresa = lazy(() => import('./telas/empresa.tsx'))

// a interface foi atualizada com a página aberta: os arquivos antigos sumiram, então recarrega
addEventListener('vite:preloadError', (e) => {
  const ultima = Number(sessionStorage.getItem('recarregou') ?? 0)
  if (Date.now() - ultima < 10_000) return
  e.preventDefault()
  sessionStorage.setItem('recarregou', String(Date.now()))
  location.reload()
})

/** Se uma tela quebrar, só ela sai do ar. O menu continua funcionando. */
class Segura extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false }
  static getDerivedStateFromError() {
    return { erro: true }
  }
  render() {
    if (!this.state.erro) return this.props.children
    return (
      <div style={{ paddingTop: 80 }}>
        <Vazio icone="perdido" titulo="Esta tela parou" acao={<button type="button" className="botao principal" onClick={() => location.reload()}>Abrir de novo</button>}>
          O que estava salvo continua salvo.
        </Vazio>
      </div>
    )
  }
}

/** Ao trocar de tela, cinco penas saem da frente e voltam para o menu. */
let primeira = true
function Varrida() {
  const [sim] = useState(() => !primeira)
  useEffect(() => {
    primeira = false
  }, [])
  return sim ? <div className="varrida" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div> : null
}

function Casca() {
  const eu = useVer('eu')
  const [busca, setBusca] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setBusca(true)
      }
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])
  // com chaves: no Chrome novo scrollTo devolve uma promessa, e o React a tomaria pela limpeza do efeito
  useEffect(() => {
    if (estaVelha()) location.reload()
    scrollTo(0, 0)
  }, [pathname])
  if (!eu.data) return eu.isPending && !eu.error ? null : <Porta />
  if (eu.data.provisoria) return <SenhaNova />
  return (
    <EuContexto.Provider value={eu.data}>
      <div className="casca" data-setor={setorDaRota(pathname)}>
        <Lado aoBuscar={() => setBusca(true)} />
        <main className="tela" id="conteudo">
          <Varrida key={pathname} />
          <Segura key={`tela ${pathname}`}>
          <Suspense fallback={<div style={{ paddingTop: 110 }}><Espera altura={420} /></div>}>
            <Routes>
              <Route index element={<Painel />} />
              <Route path="leads" element={<Leads />} />
              <Route path="formularios" element={<Formularios />} />
              <Route path="formularios/:id" element={<EditorFormulario />} />
              <Route path="formulario" element={<Navigate to="/formularios" replace />} />
              <Route path="prospeccao" element={<Prospeccao />} />
              <Route path="vendas" element={<Vendas />} />
              <Route path="agenda" element={<Agenda />} />
              <Route path="clientes" element={<Clientes />} />
              <Route path="proposta/:id" element={<Proposta />} />
              <Route path="equipe" element={eu.data.gere ? <Equipe /> : <Navigate to={`/equipe/${eu.data.id}`} replace />} />
              <Route path="equipe/:id" element={<Perfil />} />
              <Route path="ranking" element={<Ranking />} />
              <Route path="hierarquia" element={<Hierarquia />} />
              <Route path="avisos" element={<Avisos />} />
              <Route path="empresa" element={<Empresa />} />
              <Route path="*" element={<Vazio titulo="Essa página não existe" acao={<Link className="botao" to="/">Ir para o início</Link>}>Confira o endereço.</Vazio>} />
            </Routes>
          </Suspense>
          </Segura>
        </main>
        <Vivo />
        <Suspense fallback={null}><Retorno /></Suspense>
        <Peg key={`peg ${eu.data.id}`} />
        <Video key={eu.data.id} />
        <Busca aberta={busca} aoFechar={() => setBusca(false)} />
      </div>
    </EuContexto.Provider>
  )
}
animarIcones()
vigiarVersao()
createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={cliente}>
      {/* quem abre o formulário não tem conta: nada do sistema é carregado */}
      {location.pathname.startsWith('/f/') ? <Suspense fallback={null}><PaginaPublica /></Suspense> : (
        <BrowserRouter>
          <Casca />
          <Comemoracao />
          <Ditos />
        </BrowserRouter>
      )}
    </QueryClientProvider>
  </StrictMode>,
)
