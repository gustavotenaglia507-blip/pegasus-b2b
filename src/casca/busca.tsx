import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { type EtapaLead, nomeEtapaLead } from '../../shared/comercial.ts'
import { reaisCurto, semAcento } from '../../shared/numeros.ts'
import { useVer } from '../kit/api.ts'
import { Icone, type NomeIcone, iconeDoRamo } from '../marca/icone.tsx'

const TELAS: [string, string, NomeIcone][] = [['Dashboard', '/', 'painel'], ['Avisos', '/avisos', 'avisos'], ['Banco de leads', '/leads', 'leads'], ['Prospecção', '/prospeccao', 'prospeccao'], ['Buscar empresas novas', '/prospeccao?aba=empresas', 'busca'], ['Campo de vendas', '/vendas', 'vendas'], ['Equipe', '/equipe', 'equipe'], ['Ranking', '/ranking', 'ranking'], ['Hierarquia', '/hierarquia', 'hierarquia'], ['Conta e empresa', '/empresa', 'empresa']]

export function Busca({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (aberta && !ref.current?.open) ref.current?.showModal()
    if (!aberta && ref.current?.open) ref.current.close()
  }, [aberta])
  return (
    <dialog ref={ref} className="busca" aria-label="Buscar" onClose={aoFechar} onMouseDown={(e) => e.target === ref.current && aoFechar()}>
      {aberta && <Dentro aoFechar={aoFechar} />}
    </dialog>
  )
}
function Dentro({ aoFechar }: { aoFechar: () => void }) {
  const [t, setT] = useState('')
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const ir = useNavigate()
  useEffect(() => {
    const x = setTimeout(() => setQ(t.trim()), 140)
    return () => clearTimeout(x)
  }, [t])
  useEffect(() => setI(0), [t])
  const { data } = useVer('buscar', { q }, q.length >= 2)
  const s = semAcento(t.trim())
  const grupos = [
    { nome: 'Telas', itens: TELAS.filter(([n]) => semAcento(n).includes(s)).map(([nome, rota, icone]) => ({ nome, rota, icone, lado: '' })) },
    ...(q.length >= 2 && data
      ? [
          { nome: 'Pessoas', itens: data.pessoas.map((p) => ({ nome: p.nome, icone: 'perfil' as NomeIcone, rota: `/equipe/${p.id}`, lado: p.cargo })) },
          { nome: 'Negócios', itens: data.negocios.map((n) => ({ nome: n.empresa, icone: 'negocio' as NomeIcone, rota: `/vendas?negocio=${n.id}`, lado: reaisCurto(n.valor) })) },
          { nome: 'Leads', itens: data.leads.map((l) => ({ nome: l.empresa, icone: iconeDoRamo(l.segmento), rota: `/leads?lead=${l.id}`, lado: `${l.cidade ? `${l.cidade}, ` : ''}${nomeEtapaLead[l.etapa as EtapaLead].toLowerCase()}` })) },
        ]
      : []),
  ].filter((g) => g.itens.length)
  const todos = grupos.flatMap((g) => g.itens)
  const abrir = (rota: string) => {
    aoFechar()
    ir(rota)
  }
  let k = -1
  return (
    <>
      <div className="busca-campo">
      <Icone nome="busca" t={44} />
      <input
        autoFocus
        value={t}
        onChange={(e) => setT(e.target.value)}
        placeholder="Empresa, pessoa, telefone ou tela"
        aria-label="Buscar"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') e.preventDefault(), setI((x) => Math.min(todos.length - 1, x + 1))
          if (e.key === 'ArrowUp') e.preventDefault(), setI((x) => Math.max(0, x - 1))
          if (e.key === 'Enter' && todos[i]) abrir(todos[i].rota)
        }}
      />
      </div>
      <div className="busca-lista">
        {grupos.map((g) => (
          <section key={g.nome} aria-label={g.nome}>
            {g.itens.map((x) => {
              const meu = ++k
              return (
                <button key={x.rota} type="button" aria-selected={meu === i} onPointerMove={() => setI(meu)} onClick={() => abrir(x.rota)}>
                  <Icone nome={x.icone} t={22} />
                  <span className="corta">{x.nome}</span>
                  <small>{x.lado}</small>
                </button>
              )
            })}
          </section>
        ))}
        {!todos.length && <p style={{ padding: '14px 28px' }}>Nada com esse nome.</p>}
      </div>
    </>
  )
}
