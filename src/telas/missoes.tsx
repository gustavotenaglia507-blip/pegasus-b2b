import { hoje, diferenca } from '../../shared/datas.ts'
import { METRICAS, type Metrica } from '../../shared/jogo.ts'
import { inteiro } from '../../shared/numeros.ts'
import { Icone, type NomeIcone } from '../marca/icone.tsx'

export const DESENHO_METRICA: Record<string, NomeIcone> = { atividades: 'ligacao', ligacoes: 'ligacao', conversas: 'conversou', qualificados: 'qualificado', reunioes: 'reuniao', propostas: 'proposta', vendas: 'ganho' }

export const unidade = (m: string, n: number) => {
  const x = METRICAS.find((k) => k.id === (m as Metrica))!
  return n === 1 ? x.um : x.varios
}
export const prazo = (ate: string) => {
  const n = diferenca(hoje(), ate)
  return n < 0 ? 'terminou' : n === 0 ? 'termina hoje' : n === 1 ? 'termina amanhã' : `faltam ${n} dias`
}
export function Missoes({ l }: { l: { id: number; titulo: string; metrica: string; alvo: number; premio: number; ate: string; feito: number }[] }) {
  return (
    <ul className="missoes">
      {l.map((m) => {
        const ok = m.feito >= m.alvo
        return (
          <li key={m.id} data-ok={ok || undefined}>
            <Icone nome={DESENHO_METRICA[m.metrica] ?? 'missao'} t={72} cheio={m.feito / m.alvo} />
            <div>
              <strong>{m.titulo}</strong>
              <p>{inteiro(Math.min(m.feito, m.alvo))} de {inteiro(m.alvo)} {unidade(m.metrica, m.alvo)}</p>
              <span className="q">{ok ? 'Cumprida' : prazo(m.ate)}</span>
            </div>
            <b className="premio">+{m.premio}</b>
          </li>
        )
      })}
    </ul>
  )
}
