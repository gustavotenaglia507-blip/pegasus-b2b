import { RESULTADOS, type Tipo, nomeTipo } from '../../shared/comercial.ts'
import { quando } from '../../shared/datas.ts'
import { primeiroNome } from '../../shared/numeros.ts'
import { Icone, type NomeIcone } from '../marca/icone.tsx'

const DESENHO: Record<string, NomeIcone> = { ligacao: 'ligacao', whatsapp: 'whatsapp', email: 'email', reuniao: 'reuniao', proposta: 'proposta', nota: 'nota', etapa: 'etapa', qualificado: 'qualificado', ganho: 'ganho', perdido: 'perdido', missao: 'missao', reconhecimento: 'reconhecimento' }

type Item = { id: number; tipo: string; resultado: string; texto: string; em: string; pontos: number; quem?: string; empresa?: string | null }
export function Historia({ l, mostrarPontos }: { l: Item[]; mostrarPontos?: boolean }) {
  if (!l.length) return <p className="apoio">Nenhuma conversa registrada ainda.</p>
  return (
    <ol className="historia">
      {l.map((a) => {
        const r = a.tipo === 'reconhecimento' ? `de ${a.resultado}` : RESULTADOS.find((x) => x.id === a.resultado)?.nome.toLowerCase()
        return (
          <li key={a.id} data-bom={['conversou', 'interessado'].includes(a.resultado) || ['ganho', 'qualificado', 'reuniao', 'proposta', 'missao', 'reconhecimento'].includes(a.tipo) || undefined}>
            <Icone nome={DESENHO[a.tipo] ?? 'nota'} t={20} />
            <span>
              {a.empresa && <b>{a.empresa}, </b>}
              {a.empresa ? nomeTipo[a.tipo as Tipo].toLowerCase() : nomeTipo[a.tipo as Tipo]}
              {r && `, ${r}`}
            </span>
            {mostrarPontos ? <span className="pontos">{a.pontos ? `+${a.pontos}` : ''}</span> : <time>{quando(a.em)}</time>}
            {(a.texto || a.quem || mostrarPontos) && <p>{[a.texto, mostrarPontos ? quando(a.em) : a.quem && primeiroNome(a.quem)].filter(Boolean).join(a.texto.endsWith('.') ? ' ' : ', ')}</p>}
          </li>
        )
      })}
    </ol>
  )
}
