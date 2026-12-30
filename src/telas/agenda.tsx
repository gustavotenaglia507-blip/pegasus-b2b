import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { SEMANA, agora, diaDaSemana, diaFalado, diaUtil, hoje, hora, listaDias, proximoUtil, quando, somar, somarUteis } from '../../shared/datas.ts'
import { nomeCurto, plural } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { useEu } from '../kit/eu.tsx'
import { Abertura, Bloco, Caixa, Campo, EscolhaPessoa, Gaveta, Pronto, Rosto, Vazio, useParam } from '../kit/pecas.tsx'
import { Icone } from '../marca/icone.tsx'
import { Contatos, NovoNegocio } from './leads.tsx'

type D = Resposta<'agenda'>
type R = D['reunioes'][number]
const DURACOES = [15, 30, 45, 60, 90, 120]
export default function Agenda() {
  const eu = useEu()
  const [pessoa, setPessoa] = useParam('pessoa')
  const [aberta, setAberta] = useParam('reuniao')
  const [nova, setNova] = useState<string | null>(null)
  const q = useVer('agenda', { pessoa: pessoa ? Number(pessoa) : null })
  const d = q.data
  const deHoje = d?.reunioes.filter((r) => r.em.startsWith(d.hoje) && r.situacao === 'marcada') ?? []
  const proxima = d?.reunioes.find((r) => r.em > d.agora && r.situacao === 'marcada') ?? d?.depois[0]
  return (
    <>
      <Abertura titulo="Agenda" icone="reuniao" frase={d && <>{deHoje.length ? <><strong>{plural(deHoje.length, 'reunião', 'reuniões')}</strong> hoje. </> : 'Nenhuma reunião hoje. '}{proxima && <>A próxima é com {proxima.empresa}, {quando(proxima.em)}.</>}</>}>
        <EscolhaPessoa valor={pessoa} aoMudar={setPessoa} />
        <button type="button" className="botao principal" onClick={() => setNova('')}><Icone nome="mais" t={16} />Marcar reunião</button>
      </Abertura>
      <Pronto q={q}>
        {(d) => (
          <>
            {d.semDesfecho.length > 0 && (
              <Bloco cheio="geral" titulo="Como terminaram?" className="sem-desfecho">
                <ul className="linhas">{d.semDesfecho.map((r) => <Linha key={r.id} r={r} gere={eu.gere} abrir={setAberta} acao="Registrar" />)}</ul>
              </Bloco>
            )}
            <div className="agenda-rola">
              <div className="agenda" data-setor="vendas">
                {listaDias(d.hoje, somar(d.hoje, 13)).map((dia) => {
                  const l = d.reunioes.filter((r) => r.em.startsWith(dia))
                  return (
                    <div key={dia} data-cheio={dia === d.hoje ? 'vendas' : undefined} data-folga={!diaUtil(dia) || undefined}>
                      <button type="button" className="agenda-dia" title="Marcar neste dia" onClick={() => setNova(dia)}><strong className="cartaz">{Number(dia.slice(8))}</strong><span>{dia === d.hoje ? 'hoje' : SEMANA[diaDaSemana(dia)]}</span></button>
                      {l.slice(0, 5).map((r) => <button key={r.id} type="button" className="agenda-item" data-feita={r.situacao !== 'marcada' || undefined} title={r.empresa} onClick={() => setAberta(r.id)}><span>{hora(r.em)}</span>{r.empresa}</button>)}
                      {l.length > 5 && <span className="q">Mais {l.length - 5}</span>}
                    </div>
                  )
                })}
              </div>
            </div>
            {!d.reunioes.length && !d.depois.length && !d.passadas.length && <div className="bloco"><Vazio icone="reuniao" titulo="Nenhuma reunião marcada">Escolha um dia acima para marcar a primeira. O lembrete chega meia hora antes, com um resumo da empresa.</Vazio></div>}
            <div className="colunas duas">
              {d.depois.length > 0 && <Bloco titulo="Mais para a frente" setor="vendas"><ul className="linhas">{d.depois.map((r) => <Linha key={r.id} r={r} gere={eu.gere} abrir={setAberta} />)}</ul></Bloco>}
              {d.passadas.length > 0 && <Bloco titulo="Últimos 30 dias" setor="vendas"><ul className="linhas">{d.passadas.map((r) => <Linha key={r.id} r={r} gere={eu.gere} abrir={setAberta} />)}</ul></Bloco>}
            </div>
          </>
        )}
      </Pronto>
      <ReuniaoAberta id={aberta ? Number(aberta) : null} aoFechar={() => setAberta(null)} />
      <MarcarReuniao aberta={nova !== null} dia={nova || undefined} aoFechar={() => setNova(null)} />
    </>
  )
}
function Linha({ r, gere, abrir, acao }: { r: R; gere: boolean; abrir: (id: number) => void; acao?: string }) {
  return (
    <li>
      <div><button type="button" onClick={() => abrir(r.id)}><strong>{r.empresa}</strong></button><p className="q">{[quando(r.em), gere && r.dono && nomeCurto(r.dono), r.situacao === 'faltou' && 'não apareceu'].filter(Boolean).join(', ')}</p></div>
      {acao ? <button type="button" className="botao menor" onClick={() => abrir(r.id)}>{acao}</button> : gere && <Rosto nome={r.dono} tamanho={30} />}
    </li>
  )
}

type Ficha = { dia: string; h: string; duracao: number; local: string; pauta: string }
const inicial = (dia?: string): Ficha => {
  const h = Number(agora().slice(11, 13))
  const d = dia ?? proximoUtil(somar(hoje(), 1))
  return { dia: d, h: d === hoje() ? `${String(Math.min(23, h + 1)).padStart(2, '0')}:00` : '10:00', duracao: 30, local: '', pauta: '' }
}
/** Sem empresa, pergunta qual. Com `muda`, troca o horário de uma reunião que já existe. */
export function MarcarReuniao({ aberta, lead, dia, muda, aoFechar }: { aberta: boolean; lead?: { id: number; empresa: string }; dia?: string; muda?: Resposta<'reuniao'>; aoFechar: () => void }) {
  const [quem, setQuem] = useState<{ id: number; empresa: string } | null>(null)
  const [t, setT] = useState('')
  const [f, setF] = useState<Ficha>(inicial)
  const marcar = useFazer('reuniao.marcar', aoFechar)
  const mudar = useFazer('reuniao.mudar', aoFechar)
  useEffect(() => {
    if (!aberta) return
    setQuem(lead ?? (muda ? { id: muda.lead_id, empresa: muda.empresa } : null))
    setT('')
    setF(muda ? { dia: muda.em.slice(0, 10), h: muda.em.slice(11, 16), duracao: muda.duracao, local: muda.local, pauta: muda.pauta } : inicial(dia))
  }, [aberta])
  const q = useVer('leads', { busca: t, ordem: 'mexido', mostra: 8 }, aberta && !quem)
  const l = q.data?.leads.filter((x) => x.etapa !== 'descartado') ?? []
  const por = (m: Partial<Ficha>) => setF({ ...f, ...m })
  return (
    <Caixa aberta={aberta} aoFechar={aoFechar} titulo={muda ? 'Mudar a reunião' : quem ? `Reunião com ${quem.empresa}` : 'Reunião com quem?'} pe={<><button type="button" className="botao" onClick={aoFechar}>Cancelar</button>{quem && <button form="reuniao" className="botao principal" disabled={marcar.indo || mudar.indo}>{muda ? 'Salvar' : 'Marcar'}</button>}</>}>
      {quem ? (
        <form id="reuniao" className="grade-campos" onSubmit={(e) => {
          e.preventDefault()
          const x = { em: `${f.dia}T${f.h}`, duracao: f.duracao, local: f.local, pauta: f.pauta }
          muda ? mudar.rodar({ id: muda.id, ...x }) : marcar.rodar({ lead: quem.id, ...x })
        }}>
          <Campo nome="Dia"><input className="entrada" type="date" required min={hoje()} value={f.dia} autoFocus data-foco onChange={(e) => por({ dia: e.target.value })} /></Campo>
          <Campo nome="Hora"><input className="entrada" type="time" required value={f.h} onChange={(e) => por({ h: e.target.value })} /></Campo>
          <Campo nome="Duração"><select className="entrada" value={f.duracao} onChange={(e) => por({ duracao: Number(e.target.value) })}>{[...new Set([...DURACOES, f.duracao])].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutos` : m % 60 ? `${Math.floor(m / 60)}h${m % 60}` : plural(m / 60, 'hora', 'horas')}</option>)}</select></Campo>
          <Campo nome="Endereço ou link"><input className="entrada" maxLength={200} value={f.local} onChange={(e) => por({ local: e.target.value })} /></Campo>
          <Campo nome="Assunto" toda><input className="entrada" maxLength={500} value={f.pauta} onChange={(e) => por({ pauta: e.target.value })} /></Campo>
        </form>
      ) : (
        <>
          <input className="entrada" type="search" autoFocus data-foco placeholder="Nome, contato ou telefone" aria-label="Buscar empresa" value={t} onChange={(e) => setT(e.target.value)} />
          <ul className="linhas escolher">{l.map((x) => <li key={x.id}><button type="button" onClick={() => setQuem(x)}><strong>{x.empresa}</strong><span className="q">{[x.segmento, x.cidade].filter(Boolean).join(', ')}</span></button></li>)}</ul>
          {q.data && !l.length && <p className="apoio" style={{ marginTop: 16 }}>Nenhuma empresa com esse nome. Cadastre em Banco de leads.</p>}
        </>
      )}
    </Caixa>
  )
}

function ReuniaoAberta({ id, aoFechar }: { id: number | null; aoFechar: () => void }) {
  const q = useVer('reuniao', { id: id ?? 0 }, id !== null)
  const r = q.data?.id === id ? q.data : undefined
  const [fim, setFim] = useState<'feita' | 'faltou' | null>(null)
  const [texto, setTexto] = useState('')
  const [volta, setVolta] = useState('')
  const [mudar, setMudar] = useState(false)
  const [negocio, setNegocio] = useState<{ id: number; empresa: string } | null>(null)
  const encerrar = useFazer('reuniao.encerrar', () => { if (r && fim === 'feita' && !r.negocio_id) setNegocio({ id: r.lead_id, empresa: r.empresa }); setFim(null); aoFechar() })
  const cancelar = useFazer('reuniao.cancelar', aoFechar)
  useEffect(() => { setFim(null); setTexto(''); setMudar(false) }, [id])
  const escolher = (x: 'feita' | 'faltou') => { setFim(x); setVolta(somarUteis(hoje(), x === 'feita' ? 2 : 1)) }
  const chegou = !!r && r.em <= agora()
  const link = r && /^https?:\/\/\S+$/i.test(r.local) ? r.local : null
  return (
    <>
      <Gaveta aberta={id !== null} aoFechar={aoFechar} setor="vendas" titulo={r?.empresa ?? 'Reunião'} frase={r && <span className="maiuscula">{quando(r.em)}, {r.duracao} minutos</span>} pe={r?.situacao === 'marcada' && (fim ? <><button type="button" className="botao principal" disabled={encerrar.indo} onClick={() => encerrar.rodar({ id: r.id, situacao: fim, texto, voltar_em: volta || undefined })}>Salvar</button><button type="button" className="botao" onClick={() => setFim(null)}>Voltar</button></> : <>{chegou && <><button type="button" className="botao principal" onClick={() => escolher('feita')}><Icone nome="confere" t={16} />Aconteceu</button><button type="button" className="botao" onClick={() => escolher('faltou')}>Não apareceu</button></>}{!chegou && link && <a className="botao principal" href={link} target="_blank" rel="noreferrer"><Icone nome="site" t={16} />Entrar</a>}<button type="button" className="botao" onClick={() => setMudar(true)}><Icone nome="editar" t={15} />Mudar</button><button type="button" className="botao limpo" disabled={cancelar.indo} onClick={() => cancelar.rodar({ id: r.id })}>Cancelar reunião</button></>)}>
        {q.error && !r ? <Vazio titulo="Não deu para abrir">{q.error.message}</Vazio> : !r ? <div className="espera" /> : fim ? (
          <div className="pilha">
            <Campo nome={fim === 'feita' ? 'O que ficou combinado' : 'Anotação, se quiser'}><textarea className="entrada" autoFocus maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
            {!r.negocio_id && <Campo nome="Voltar a falar em"><input className="entrada" type="date" min={hoje()} value={volta} onChange={(e) => setVolta(e.target.value)} /></Campo>}
          </div>
        ) : (
          <>
            <section>
              <dl className="fatos">
                <div><dt>Onde</dt><dd>{link ? <a className="elo" href={link} target="_blank" rel="noreferrer">{r.local}</a> : r.local || 'Não informado'}</dd></div>
                <div><dt>Responsável</dt><dd>{r.dono ?? 'Sem dono'}</dd></div>
                {r.pauta && <div style={{ gridColumn: '1 / -1' }}><dt>Assunto</dt><dd>{r.pauta}</dd></div>}
              </dl>
              {r.situacao !== 'marcada' && <p className="apoio" style={{ marginTop: 14 }}>{r.situacao === 'feita' ? 'Aconteceu.' : r.situacao === 'faltou' ? 'A empresa não apareceu.' : 'Cancelada.'}</p>}
            </section>
            <section>
              <h3>Para chegar preparado</h3>
              <dl className="preparo">{r.preparo.map((p) => <div key={p.titulo}><dt>{p.titulo}</dt><dd>{p.texto}</dd></div>)}</dl>
            </section>
            <section><h3>{r.contato || 'Contato'}</h3><Contatos l={{ telefone: r.telefone, email: r.email, site: '' }} /><p style={{ marginTop: 16 }}><Link className="elo" to={r.negocio_id ? `/vendas?negocio=${r.negocio_id}` : `/leads?lead=${r.lead_id}`}>{r.negocio_id ? 'Abrir negócio' : 'Abrir ficha da empresa'}</Link></p></section>
          </>
        )}
        {r && <MarcarReuniao aberta={mudar} muda={r} aoFechar={() => setMudar(false)} />}
      </Gaveta>
      {negocio && <NovoNegocio aberto lead={negocio} aoFechar={() => setNegocio(null)} />}
    </>
  )
}
/** Na ficha da empresa e no negócio: marca, ou mostra a que já existe. */
export function BotaoReuniao({ lead, proxima }: { lead: { id: number; empresa: string }; proxima: { id: number; em: string } | null }) {
  const [aberta, setAberta] = useState(false)
  return (
    <>
      {proxima && <p style={{ marginBottom: 12 }}>Reunião <Link className="elo" to={`/agenda?reuniao=${proxima.id}`}>{diaFalado(proxima.em.slice(0, 10))}, {hora(proxima.em)}</Link></p>}
      <button type="button" className="botao" onClick={() => setAberta(true)}><Icone nome="reuniao" t={18} />{proxima ? 'Marcar outra' : 'Marcar reunião'}</button>
      <MarcarReuniao aberta={aberta} lead={lead} aoFechar={() => setAberta(false)} />
    </>
  )
}
