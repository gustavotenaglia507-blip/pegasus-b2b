import { useQuery } from '@tanstack/react-query'
import type { FormularioPublico } from '../../shared/formulario.ts'
import { pedir } from '../kit/api.ts'
import { Vazio } from '../kit/pecas.tsx'
import { Convite } from './convite.tsx'

/** Aberta por quem não tem conta, em /f/código. `?de=` diz de onde a pessoa veio. */
export default function Pagina() {
  const codigo = encodeURIComponent(location.pathname.split('/')[2] ?? '')
  const q = useQuery({ queryKey: ['publico', codigo], queryFn: () => pedir<FormularioPublico>(`formulario/${codigo}`), staleTime: Infinity, refetchOnWindowFocus: false })
  if (q.error) return <main className="convite-fechada"><Vazio icone="cadeado" titulo={q.error.message}>Peça um link novo para a empresa.</Vazio></main>
  if (!q.data) return null
  return <main className="convite-pagina"><Convite d={q.data} aoEnviar={(x) => pedir(`formulario/${codigo}`, { ...x, de: new URLSearchParams(location.search).get('de') ?? '' })} /></main>
}
