import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { haQuanto, hoje, hora } from '../../shared/datas.ts'
import { plural, primeiroNome } from '../../shared/numeros.ts'
import type { Proposta } from '../../server/peg.ts'
import { type Resposta, buscarFora, cliente, pedir, useFazer, useVer } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { useEu } from '../kit/eu.tsx'
import { Icone } from '../marca/icone.tsx'
import { type Humor, Pegaso } from '../marca/peg.tsx'

type Cartao = Proposta & { feito?: 'sim' | 'nao' | 'indo' }
type Fala = { de: 'eu' | 'peg'; texto: string; erro?: boolean; creditos?: number; cartoes?: Cartao[] }
const SUGESTOES = ['Quem eu ligo hoje?', 'Como foi a semana?', 'Quais negócios estão parados?', 'Qual o melhor horário para ligar?', 'Me lembre amanhã às 9h de revisar a fila']

/** O botão da Peg no canto e a conversa que abre dele. */
export function Peg() {
  const [aberta, setAberta] = useState(false)
  const [vendo, setVendo] = useState<'conversa' | 'historico'>('conversa')
  const [id, setId] = useState<number | null>(null)
  const [falas, setFalas] = useState<Fala[]>([])
  const [texto, setTexto] = useState('')
  const [indo, setIndo] = useState(false)
  const [falando, setFalando] = useState(false)
  const [teste, setTeste] = useState(false)
  const plano = useVer('plano', {}, aberta).data
  const resta = plano?.ia ? Math.max(0, plano.creditos - plano.gasto.creditos) : null
  const fim = useRef<HTMLDivElement>(null)
  // trocar de conversa no meio de uma pergunta descarta a resposta que ainda ia chegar na tela
  const vez = useRef(0)
  const humor: Humor = indo ? 'pensando' : falando ? 'falando' : 'parada'
  useEffect(() => {
    if (falas.at(-1)?.de !== 'peg') return
    setFalando(true)
    const t = setTimeout(() => setFalando(false), 1400)
    return () => clearTimeout(t)
  }, [falas.length])
  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'nearest' })
  }, [falas, indo, aberta, vendo])

  const trocar = (novo: number | null, l: Fala[]) => {
    vez.current++
    setIndo(false)
    setId(novo)
    setFalas(l)
    setVendo('conversa')
  }
  const perguntar = async (t: string) => {
    if (!t.trim() || indo) return
    const minha = ++vez.current
    setFalas((l) => [...l, { de: 'eu', texto: t.trim() }])
    setTexto('')
    setIndo(true)
    try {
      const r = await buscarFora('peg.perguntar', { conversa: id, texto: t.trim() })
      void cliente.invalidateQueries({ queryKey: ['peg.conversas'] })
      void cliente.invalidateQueries({ queryKey: ['plano'] })
      if (vez.current !== minha) return
      setId(r.conversa)
      setTeste(!r.ia)
      setFalas((l) => [...l, { de: 'peg', texto: r.texto, creditos: r.creditos, cartoes: r.propostas }])
    } catch (e) {
      if (vez.current === minha) setFalas((l) => [...l, { de: 'peg', texto: (e as Error).message, erro: true }])
    } finally {
      if (vez.current === minha) setIndo(false)
    }
  }
  const marcar = (i: number, k: number, feito: Cartao['feito']) => setFalas((l) => l.map((f, x) => (x === i ? { ...f, cartoes: f.cartoes?.map((c, y) => (y === k ? { ...c, feito } : c)) } : f)))
  const confirmar = async (i: number, k: number, c: Cartao) => {
    marcar(i, k, 'indo')
    try {
      const r = await pedir<{ aviso?: string }>(`fazer/${c.nome}`, c.dados)
      marcar(i, k, 'sim')
      dizer(r.aviso || 'Feito')
      void cliente.invalidateQueries()
    } catch (e) {
      marcar(i, k, undefined)
      dizer((e as Error).message, { mal: true })
    }
  }
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void perguntar(texto)
  }

  if (!aberta)
    return (
      <>
      <ResumoDoDia conversar={() => setAberta(true)} />
      <button type="button" className="peg-botao" onClick={() => setAberta(true)} aria-label="Falar com a Peg" title="Peg">
        <Pegaso t={48} />
      </button>
      </>
    )
  return (
    <aside className="peg" aria-label="Conversa com a Peg" onKeyDown={(e) => e.key === 'Escape' && setAberta(false)}>
      <header>
        <Pegaso t={44} humor={humor} />
        <strong>Peg{resta !== null && <small data-pouco={resta < plano!.creditos * 0.15 || undefined}>{plural(resta, 'crédito', 'créditos')}</small>}</strong>
        <button type="button" className="botao limpo menor" aria-pressed={vendo === 'historico'} onClick={() => setVendo(vendo === 'historico' ? 'conversa' : 'historico')} aria-label="Histórico de conversas" title="Histórico"><Icone nome="relogio" t={18} /></button>
        <button type="button" className="botao limpo menor" onClick={() => trocar(null, [])} aria-label="Nova conversa" title="Nova conversa"><Icone nome="mais" t={16} /></button>
        <button type="button" className="botao limpo menor" onClick={() => setAberta(false)} aria-label="Fechar" title="Fechar"><Icone nome="fechar" t={14} /></button>
      </header>
      {vendo === 'historico' ? <Historico atual={id} abrir={trocar} /> : (
        <>
          <div className="peg-falas" role="log" aria-live="polite">
            {!falas.length && (
              <>
                <p className="peg-fala">Oi, eu sou a Peg. Consulto a fila, os leads, os negócios, a agenda, os clientes, a equipe e o histórico de cada empresa. Escrevo mensagens e deixo lembretes, reuniões e anotações prontos para você confirmar.</p>
                <Resumo />
                <div className="peg-sugestoes">{SUGESTOES.map((s) => <button key={s} type="button" className="botao menor" onClick={() => perguntar(s)}>{s}</button>)}</div>
              </>
            )}
            {falas.map((f, i) => (
              <div key={i} className="peg-vez" data-eu={f.de === 'eu' || undefined}>
                <p className="peg-fala" data-eu={f.de === 'eu' || undefined} data-erro={f.erro || undefined}>{f.texto}</p>
                {f.cartoes?.map((c, k) => (
                  <div key={k} className="peg-cartao" data-feito={c.feito}>
                    <p>{c.resumo}</p>
                    {c.feito === 'sim' ? <span><Icone nome="confere" t={14} />Feito</span> : c.feito === 'nao' ? <span>Deixado de lado</span> : <span><button type="button" className="botao principal menor" disabled={c.feito === 'indo'} onClick={() => confirmar(i, k, c)}>Confirmar</button><button type="button" className="botao menor" disabled={c.feito === 'indo'} onClick={() => marcar(i, k, 'nao')}>Agora não</button></span>}
                  </div>
                ))}
                {f.de === 'peg' && !f.erro && <div className="peg-pe">{!!f.creditos && <span>Gastou {plural(f.creditos, 'crédito', 'créditos')}</span>}<button type="button" className="peg-copiar" onClick={() => navigator.clipboard.writeText(f.texto).then(() => dizer('Copiado'), () => dizer('Não consegui copiar', { mal: true }))}><Icone nome="copiar" t={12} />Copiar</button></div>}
              </div>
            ))}
            {indo && <p className="peg-fala q">Consultando</p>}
            <div ref={fim} />
          </div>
          <form onSubmit={enviar}>
            <input className="entrada" aria-label="Sua mensagem" placeholder={resta === 0 ? 'Os créditos voltam no dia 1º' : 'Peça algo à Peg'} disabled={resta === 0} maxLength={1000} autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} />
            <button type="submit" className="botao principal" disabled={indo || !texto.trim()} aria-label="Enviar"><Icone nome="seta" t={16} /></button>
          </form>
          <small className="q">{teste ? 'Modo de teste, sem IA: respostas prontas.' : 'Respostas feitas por IA podem errar. O que você digita vai ao DeepSeek, na China.'}</small>
        </>
      )}
    </aside>
  )
}

/** Por onde começar hoje, em poucas linhas. */
function Resumo({ aoIr }: { aoIr?: () => void }) {
  const d = useVer('peg.resumo').data
  if (!d) return null
  if (!d.itens.length && !d.lembretes.length) return <p className="peg-fala">Nada atrasado hoje.</p>
  return (
    <ul className="peg-resumo">
      {d.lembretes.map((l) => <li key={l.id}><Link to="/avisos" onClick={aoIr}><strong>{hora(l.proxima_em)}: {l.titulo}</strong><small>Seu lembrete</small></Link></li>)}
      {d.itens.map((a) => <li key={a.chave} data-critico={a.critico || undefined}><Link to={a.rota} onClick={aoIr}><strong>{a.titulo}</strong><small>{a.texto}</small></Link></li>)}
      {d.comece.length > 0 && <li><Link to="/prospeccao" onClick={aoIr}><strong>Comece por {d.comece[0].empresa}</strong><small>{[d.comece[0].motivo, ...d.comece.slice(1).map((c) => `depois ${c.empresa}`)].join(', ')}</small></Link></li>}
    </ul>
  )
}
/** Aparece sozinho uma vez por dia para cada pessoa. */
function ResumoDoDia({ conversar }: { conversar: () => void }) {
  const eu = useEu()
  const chave = `peg-resumo-${eu.id}`
  const [mostra, setMostra] = useState(() => { try { return localStorage.getItem(chave) !== hoje() } catch { return false } })
  const d = useVer('peg.resumo', {}, mostra).data
  const tem = !!d && d.itens.length + d.lembretes.length > 0
  useEffect(() => {
    if (mostra && tem) try { localStorage.setItem(chave, hoje()) } catch {}
  }, [mostra, tem])
  if (!mostra || !tem) return null
  const h = new Date().getHours()
  return (
    <section className="peg-dia" aria-label="Resumo do dia">
      <header><strong>{h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}, {primeiroNome(eu.nome)}</strong><button type="button" className="botao limpo menor" aria-label="Fechar o resumo" onClick={() => setMostra(false)}><Icone nome="fechar" t={12} /></button></header>
      <Resumo aoIr={() => setMostra(false)} />
      <button type="button" className="botao menor" onClick={() => { setMostra(false); conversar() }}>Conversar com a Peg</button>
    </section>
  )
}

function Historico({ atual, abrir }: { atual: number | null; abrir: (id: number | null, l: Fala[]) => void }) {
  const q = useVer('peg.conversas')
  const [certeza, setCerteza] = useState<number | null>(null)
  const apagar = useFazer('peg.apagar')
  const ler = async (id: number) => {
    try {
      abrir(id, (await pedir<Resposta<'peg.conversa'>>('ver/peg.conversa', { id })).falas)
    } catch (e) {
      dizer((e as Error).message, { mal: true })
    }
  }
  if (q.isError) return <p className="peg-falas">{q.error.message}</p>
  if (!q.data) return <div className="peg-falas q">Carregando</div>
  if (!q.data.length) return <p className="peg-falas q">As conversas com a Peg aparecem aqui. Só você vê as suas.</p>
  return (
    <ul className="peg-falas peg-historico">
      {q.data.map((c) => (
        <li key={c.id} data-atual={c.id === atual || undefined}>
          <button type="button" onClick={() => ler(c.id)}><strong>{c.titulo}</strong><small>{haQuanto(c.mexida_em)}{c.creditos ? `, ${plural(c.creditos, 'crédito', 'créditos')}` : ''}</small></button>
          {certeza === c.id ? <button type="button" className="botao perigo menor" disabled={apagar.indo} onClick={() => apagar.rodar({ id: c.id }, { onSuccess: () => { if (c.id === atual) abrir(null, []) } })}>Apagar</button> : <button type="button" className="botao limpo menor" aria-label={`Apagar ${c.titulo}`} title="Apagar" onClick={() => setCerteza(c.id)}><Icone nome="descartado" t={15} /></button>}
        </li>
      ))}
    </ul>
  )
}
