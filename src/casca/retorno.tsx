import { useState } from 'react'
import { RESULTADOS, type Resultado, nomeCanal } from '../../shared/comercial.ts'
import { hoje, proximoUtil, somar, somarUteis } from '../../shared/datas.ts'
import { useFazer } from '../kit/api.ts'
import { Caixa } from '../kit/pecas.tsx'
import { type Saida, resolver, useRetorno } from '../kit/retorno.ts'
import { Icone } from '../marca/icone.tsx'
import { MarcarReuniao } from '../telas/agenda.tsx'
import { NovoNegocio } from '../telas/leads.tsx'

type Depois = { tipo: 'negocio' | 'reuniao'; lead: { id: number; empresa: string } }
/** Ao voltar da ligação ou do WhatsApp: um toque registra e agenda o retorno. */
export default function Retorno() {
  const x = useRetorno()
  const [depois, setDepois] = useState<Depois | null>(null)
  return (
    <>
      <Caixa aberta={!!x} aoFechar={resolver} titulo={x ? `Como foi com ${x.empresa}?` : ''} pe={<button type="button" className="botao limpo" onClick={resolver}>Não falei agora</button>}>
        {x && <Perguntar key={x.em} x={x} aoFim={(d) => { resolver(); if (d) setDepois({ tipo: d, lead: { id: x.lead, empresa: x.empresa } }) }} />}
      </Caixa>
      {depois?.tipo === 'negocio' && <NovoNegocio aberto lead={depois.lead} aoFechar={() => setDepois(null)} />}
      {depois?.tipo === 'reuniao' && <MarcarReuniao aberta lead={depois.lead} aoFechar={() => setDepois(null)} />}
    </>
  )
}
function Perguntar({ x, aoFim }: { x: Saida; aoFim: (depois?: Depois['tipo']) => void }) {
  const amanha = somarUteis(hoje(), 1)
  const dias = ([['Amanhã', amanha], ['Em 2 dias úteis', somarUteis(hoje(), 2)], ['Em uma semana', proximoUtil(somar(hoje(), 7))], ['Em um mês', proximoUtil(somar(hoje(), 30))]] as [string, string][]).map(([n, d]) => [n === 'Amanhã' && d !== somar(hoje(), 1) ? 'Próximo dia útil' : n, d] as const).filter(([, d], i, l) => l.findIndex((o) => o[1] === d) === i)
  const [volta, setVolta] = useState(somarUteis(hoje(), 2))
  const [texto, setTexto] = useState('')
  const lead = useFazer('lead.contato')
  const negocio = useFazer('negocio.registrar')
  const cliente = useFazer('cliente.feito')
  const indo = lead.indo || negocio.indo || cliente.indo
  const registrar = (r: Resultado, depois?: Depois['tipo']) => {
    const fim = { onSuccess: () => aoFim(depois) }
    if (x.tipo === 'lead') lead.rodar({ id: x.id, canal: x.canal, resultado: r, texto, ...((r === 'conversou' || r === 'interessado') && { voltar_em: volta }) }, fim)
    else if (x.tipo === 'negocio') negocio.rodar({ id: x.id, tipo: x.canal, resultado: r, texto, ...(depois !== 'reuniao' && { voltar_em: r === 'sem_resposta' ? amanha : volta }) }, fim)
    else cliente.rodar({ id: x.id, canal: x.canal, resultado: r, texto }, fim)
  }
  const opcoes = x.tipo === 'lead' ? RESULTADOS : RESULTADOS.slice(0, 2)
  return (
    <div className="pilha retorno" tabIndex={-1} data-foco>
      {x.tipo !== 'cliente' && (
        <div className="campo">
          <span>Se conversou, voltar a falar</span>
          <div className="ramos">{dias.map(([n, d]) => <button key={n} type="button" aria-pressed={volta === d} onClick={() => setVolta(d)}>{n}</button>)}</div>
        </div>
      )}
      <label className="campo"><span>Anotação, se quiser</span><textarea className="entrada" maxLength={900} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <div className="campo">
        <span>{nomeCanal[x.canal]}: toque no que aconteceu</span>
        <div className="retorno-opcoes" data-setor="vendas">
          {opcoes.map((o) => <button key={o.id} type="button" disabled={indo} title={x.tipo === 'lead' ? o.depois : undefined} onClick={() => registrar(o.id, o.id === 'interessado' ? 'negocio' : undefined)}><Icone nome={o.id} t={30} />{o.nome}</button>)}
          <button type="button" disabled={indo} onClick={() => registrar('conversou', 'reuniao')}><Icone nome="reuniao" t={30} />Marcou reunião</button>
        </div>
      </div>
    </div>
  )
}
