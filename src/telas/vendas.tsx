import { useEffect, useMemo, useState } from 'react'
import { ETAPAS_NEGOCIO, type EtapaNegocio, MOTIVOS_PERDA } from '../../shared/comercial.ts'
import { curta, diaFalado, hoje, mesLongo } from '../../shared/datas.ts'
import { nomeCurto, plural, primeiroNome, reais, reaisCurto } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { useArraste } from '../kit/arraste.ts'
import { comemorar } from '../kit/comemora.tsx'
import { useEu } from '../kit/eu.tsx'
import { Abertura, Caixa, Campo, Dinheiro, EscolhaPessoa, Gaveta, Numero, Opcoes, Pronto, Rosto, SelecaoPessoa, Vazio, useParam } from '../kit/pecas.tsx'
import { Icone, type NomeIcone } from '../marca/icone.tsx'
import { useNavigate } from 'react-router'
import { BotaoReuniao } from './agenda.tsx'
import { Historia } from './historia.tsx'
import { Contatos } from './leads.tsx'
import { DESENHO_ETAPA } from './painel.tsx'
import { Perdas } from './perdas.tsx'

type D = Resposta<'vendas'>
type N = D['negocios'][number]
type Fim = { n: Pick<N, 'id' | 'empresa' | 'valor'>; tipo: 'ganho' | 'perdido' }

export default function Vendas() {
  const eu = useEu()
  const [pessoa, setPessoa] = useParam('pessoa')
  const [visao, setVisao] = useParam('visao')
  const [aberto, setAberto] = useParam('negocio')
  const [novo, setNovo] = useState(false)
  const [fim, setFim] = useState<Fim | null>(null)
  const q = useVer('vendas', { pessoa: pessoa ? Number(pessoa) : null })
  const d = q.data
  return (
    <>
      <Abertura
        titulo="Campo de vendas"
        icone="vendas"
        frase={d && (d.negocios.length ? <><strong>{reaisCurto(d.total)}</strong> em {plural(d.negocios.length, 'negócio aberto', 'negócios abertos')}. {d.parados > 0 && <><span className="ruim">{plural(d.parados, 'está parado', 'estão parados')}</span> há mais de uma semana.</>}</> : 'Nenhum negócio aberto agora.')}
      >
        <EscolhaPessoa valor={pessoa} aoMudar={setPessoa} />
        <Opcoes rotulo="Visão" valor={visao || 'quadro'} aoMudar={(v) => setVisao(v === 'quadro' ? null : v)} opcoes={[{ id: 'quadro', nome: 'Quadro', icone: 'todos' as NomeIcone }, ...(eu.gere ? [{ id: 'campo', nome: 'Por pessoa', icone: 'equipe' as NomeIcone }] : []), { id: 'fechados', nome: 'Fechados', icone: 'cadeado' as NomeIcone }, ...(eu.gere ? [{ id: 'perdas', nome: 'Perdas', icone: 'perdido' as NomeIcone }] : [])]} />
        <button type="button" className="botao principal" onClick={() => setNovo(true)}><Icone nome="mais" t={16} />Novo negócio</button>
      </Abertura>
      <Pronto q={q} altura={520}>
        {(d) => (visao === 'perdas' && eu.gere ? <Perdas pessoa={pessoa ? Number(pessoa) : null} /> : visao === 'fechados' ? <Fechados d={d} abrir={setAberto} /> : visao === 'campo' && eu.gere ? <Campos d={d} abrir={setAberto} /> : <Quadro d={d} abrir={setAberto} fechar={setFim} gere={eu.gere} />)}
      </Pronto>
      <NegocioAberto id={aberto ? Number(aberto) : null} aoFechar={() => setAberto(null)} fechar={setFim} />
      <EscolherLead aberto={novo} aoFechar={() => setNovo(false)} aoCriar={(id) => { setNovo(false); setAberto(id) }} />
      <Fechar fim={fim} aoFechar={() => setFim(null)} />
    </>
  )
}

function situacao(n: N, base: string): { texto: string; ruim: boolean } {
  if (n.frio) return { texto: `${n.parado} dias sem conversa`, ruim: true }
  if (n.venceu) return { texto: `Previsão venceu ${diaFalado(n.previsao, base)}`, ruim: true }
  return { texto: `Fecha ${diaFalado(n.previsao, base)}`, ruim: false }
}
function Quadro({ d, abrir, fechar, gere }: { d: D; abrir: (id: number) => void; fechar: (f: Fim) => void; gere: boolean }) {
  const [mudou, setMudou] = useState<Record<number, EtapaNegocio>>({})
  const mover = useFazer('negocio.mover')
  useEffect(() => setMudou({}), [d])
  const l = useMemo(() => d.negocios.map((n) => ({ ...n, etapa: mudou[n.id] ?? n.etapa })), [d, mudou])
  const irPara = (n: N, etapa: EtapaNegocio) => {
    if (n.etapa === etapa) return
    setMudou((m) => ({ ...m, [n.id]: etapa }))
    mover.rodar({ id: n.id, etapa }, { onError: () => setMudou({}) })
  }
  const { levando, sobre, pegar } = useArraste({
    aoSoltar: (id, alvo) => {
      const n = l.find((x) => x.id === id)
      if (!n) return
      if (alvo === 'ganho' || alvo === 'perdido') fechar({ n, tipo: alvo })
      else irPara(n, alvo as EtapaNegocio)
    },
  })
  const alvo = (id: string) => ({ 'data-alvo': id, 'data-sobre': sobre === id || undefined })
  return (
    <>
      <div className="quadro" data-rola>
        {ETAPAS_NEGOCIO.map((e, k) => {
          const meus = l.filter((n) => n.etapa === e.id)
          return (
            <section key={e.id} className="coluna" data-campo={k} {...alvo(e.id)} aria-label={e.nome}>
              <header>
                <Icone nome={DESENHO_ETAPA[e.id]} t={84} monta />
                <h2>{e.nome}, {meus.length}</h2>
                <p className="cartaz"><Numero v={meus.reduce((s, n) => s + n.valor, 0)} como={reaisCurto} /></p>
              </header>
              <ul>
                {meus.map((n) => {
                  const s = situacao(n, d.hoje)
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        className="negocio"
                        {...pegar(n.id)}
                        data-levando={levando === n.id || undefined}
                        onClick={() => abrir(n.id)}
                        onKeyDown={(ev) => {
                          const m = ev.altKey ? { ArrowRight: 1, ArrowLeft: -1 }[ev.key] : 0
                          const x = m && ETAPAS_NEGOCIO[k + m]
                          if (x) ev.preventDefault(), irPara(n, x.id)
                        }}
                      >
                        <strong>{n.empresa}</strong>
                        <span className="negocio-valor">{reaisCurto(n.valor)}{gere && <Rosto nome={n.dono} tamanho={30} />}</span>
                        {n.proximo && <span className="negocio-proximo">{n.proximo}</span>}
                        <small data-ruim={s.ruim || undefined}><Icone nome={s.ruim ? 'relogio' : 'reuniao'} t={14} />{s.texto}</small>
                      </button>
                    </li>
                  )
                })}
                {!meus.length && <li className="coluna-vazia">Arraste um negócio para cá</li>}
              </ul>
            </section>
          )
        })}
      </div>
      <p className="q dica-quadro">Arraste para mudar de etapa. No celular, segure. No teclado, Alt e as setas.</p>
      {levando !== null && (
        <div className="destinos">
          <div {...alvo('ganho')}><Icone nome="ganho" t={72} monta /><strong className="cartaz">Vendeu</strong></div>
          <div {...alvo('perdido')}><Icone nome="perdido" t={72} monta /><strong className="cartaz">Perdeu</strong></div>
        </div>
      )}
    </>
  )
}

/** Linhas são pessoas, colunas são etapas; a largura de cada negócio é o valor dele. */
function Campos({ d, abrir }: { d: D; abrir: (id: number) => void }) {
  const gente = d.pessoas.map((p) => ({ ...p, l: d.negocios.filter((n) => n.dono_id === p.id) })).filter((p) => p.l.length).map((p) => ({ ...p, total: p.l.reduce((s, n) => s + n.valor, 0) })).sort((a, b) => b.total - a.total)
  if (!gente.length) return <div className="bloco"><Vazio icone="negocio" titulo="Nenhum negócio aberto">Um lead vira negócio quando demonstra interesse.</Vazio></div>
  const maior = Math.max(...gente.flatMap((p) => ETAPAS_NEGOCIO.map((e) => p.l.filter((n) => n.etapa === e.id).reduce((s, n) => s + n.valor, 0))))
  return (
    <div className="bloco">
      <div className="rola">
        <table className="campo-gente">
          <thead><tr><th>Pessoa</th>{ETAPAS_NEGOCIO.map((e) => <th key={e.id}><Icone nome={DESENHO_ETAPA[e.id]} t={18} /> {e.nome}</th>)}<th className="num">Em aberto</th></tr></thead>
          <tbody>
            {gente.map((p) => (
              <tr key={p.id}>
                <th scope="row"><span className="pessoa"><Rosto nome={p.nome} tamanho={40} /><span>{p.nome}<small>{plural(p.l.length, 'negócio', 'negócios')}</small></span></span></th>
                {ETAPAS_NEGOCIO.map((e) => (
                  <td key={e.id}>
                    <div className="lotes">
                      {p.l.filter((n) => n.etapa === e.id).sort((a, b) => b.valor - a.valor).map((n) => <button key={n.id} type="button" className="lote" data-ruim={n.frio || n.venceu || undefined} style={{ width: `calc(${(100 * n.valor) / maior}% - 3px)` }} title={`${n.empresa}, ${reaisCurto(n.valor)}, ${situacao(n, d.hoje).texto.toLowerCase()}`} aria-label={`${n.empresa}, ${reaisCurto(n.valor)}`} onClick={() => abrir(n.id)} />)}
                    </div>
                  </td>
                ))}
                <td className="num"><strong>{reaisCurto(p.total)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="legenda"><li><i className="lote-chave" />Um negócio, com a largura do valor</li><li><i className="lote-chave" data-ruim />Parado ou com previsão vencida</li></ul>
    </div>
  )
}

function Fechados({ d, abrir }: { d: D; abrir: (id: number) => void }) {
  const total = d.ganhos.reduce((s, n) => s + n.valor, 0)
  const lista = (l: D['ganhos'], perdido: boolean) => l.length ? (
    <ul className="linhas">
      {l.slice(0, 40).map((n) => <li key={n.id}><div><button type="button" onClick={() => abrir(n.id)}><strong>{n.empresa}</strong></button><p className="q">{[perdido ? n.motivo : '', nomeCurto(n.dono), curta(n.fechado_em!)].filter(Boolean).join(', ')}</p></div><strong>{reaisCurto(n.valor)}</strong></li>)}
    </ul>
  ) : <p className="apoio">{perdido ? 'Nenhum negócio perdido neste mês.' : 'Nenhuma venda neste mês ainda.'}</p>
  const maxMotivo = Math.max(1, ...d.motivos.map((m) => m.n))
  return (
    <div className="colunas tres">
      <section className="bloco" data-cheio="vendas"><Icone nome="ganho" t={96} monta /><p className="numerao cartaz"><Numero v={total} como={reaisCurto} /></p><header><h2>{plural(d.ganhos.length, 'venda', 'vendas')} em {mesLongo(d.hoje)}</h2></header>{d.comissao !== null && <p style={{ marginBottom: 16 }}>Comissão de <strong>{reais(d.comissao)}</strong></p>}{lista(d.ganhos, false)}</section>
      <section className="bloco"><Icone nome="perdido" t={96} monta /><p className="numerao cartaz"><Numero v={d.perdidos.reduce((s, n) => s + n.valor, 0)} como={reaisCurto} /></p><header><h2>{plural(d.perdidos.length, 'perdido', 'perdidos')} em {mesLongo(d.hoje)}</h2></header>{lista(d.perdidos, true)}</section>
      <section className="bloco"><header><h2>Motivos em 90 dias</h2></header>
        <ul className="canais">{d.motivos.map((m) => <li key={m.motivo}><div><strong>{m.motivo}</strong><span>{m.n}</span></div><span className="medida"><span style={{ width: `${(100 * m.n) / maxMotivo}%` }} /></span></li>)}</ul>
        {!d.motivos.length && <p className="apoio">Nenhum motivo registrado.</p>}
      </section>
    </div>
  )
}

const FEITOS = [['reuniao', 'Reunião'], ['proposta', 'Proposta enviada'], ['ligacao', 'Ligação'], ['whatsapp', 'WhatsApp'], ['email', 'E-mail'], ['nota', 'Só anotar']] as const satisfies [NomeIcone, string][]
function NegocioAberto({ id, aoFechar, fechar }: { id: number | null; aoFechar: () => void; fechar: (f: Fim) => void }) {
  const eu = useEu()
  const q = useVer('negocio', { id: id ?? 0 }, id !== null)
  const n = q.data?.id === id ? q.data : undefined
  const [tipo, setTipo] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [proximo, setProximo] = useState('')
  const [valor, setValor] = useState<number | null>(null)
  const ir = useNavigate()
  const propor = useFazer('proposta.criar', (r) => ir(`/proposta/${r.id}`))
  const mover = useFazer('negocio.mover')
  const editar = useFazer('negocio.editar')
  const reabrir = useFazer('negocio.reabrir')
  const registrar = useFazer('negocio.registrar', () => { setTipo(null); setTexto('') })
  useEffect(() => { setTipo(null); setTexto(''); if (n) setProximo(n.proximo), setValor(n.valor) }, [n?.id, n?.proximo, n?.valor])
  const aberto = n?.situacao === 'aberto'
  return (
    <Gaveta
      aberta={id !== null}
      aoFechar={aoFechar}
      setor="vendas"
      titulo={n?.empresa ?? 'Negócio'}
      frase={n && [n.titulo, n.cidade, primeiroNome(n.dono)].filter(Boolean).join(', ')}
      pe={n && (aberto ? <><button type="button" className="botao principal" onClick={() => fechar({ n, tipo: 'ganho' })}><Icone nome="ganho" t={18} />Vendeu</button><button type="button" className="botao" onClick={() => fechar({ n, tipo: 'perdido' })}><Icone nome="perdido" t={15} />Perdeu</button></> : <button type="button" className="botao" disabled={reabrir.indo} onClick={() => reabrir.rodar({ id: n.id })}><Icone nome="repetir" t={16} />Reabrir negócio</button>)}
    >
      {q.error && !n ? <Vazio titulo="Não deu para abrir">{q.error.message}</Vazio> : !n ? <div className="espera" /> : (
        <>
          <section>
            <p className="numerao cartaz">{reais(n.valor)}</p>
            {aberto ? (
              <>
                <p className={`apoio ${n.parado > 7 ? 'ruim' : ''}`} style={{ marginBottom: 18 }}>{n.parado > 0 ? `${plural(n.parado, 'dia', 'dias')} desde a última conversa` : 'Última conversa hoje'}</p>
                <Opcoes larga rotulo="Etapa" valor={n.etapa} aoMudar={(etapa) => mover.rodar({ id: n.id, etapa })} opcoes={ETAPAS_NEGOCIO.map((e) => ({ id: e.id, nome: e.nome, icone: DESENHO_ETAPA[e.id] }))} />
              </>
            ) : <p className="apoio">{n.situacao === 'ganho' ? `Venda fechada em ${curta(n.fechado_em!)}` : `Perdido em ${curta(n.fechado_em!)}. ${n.motivo}`}</p>}
          </section>
          <section><h3>{n.contato || 'Contato'}</h3><Contatos l={{ telefone: n.telefone, email: n.email, site: '' }} de={aberto ? { tipo: 'negocio', id: n.id, lead: n.lead_id, empresa: n.empresa } : undefined} />{aberto && <div style={{ marginTop: 14 }}><BotaoReuniao lead={{ id: n.lead_id, empresa: n.empresa }} proxima={n.reuniao} /></div>}</section>
          {(aberto || n.propostas.length > 0) && (
            <section>
              <h3>Propostas</h3>
              {n.propostas.length > 0 && <ul className="linhas" style={{ marginBottom: 14 }}>{n.propostas.map((p) => <li key={p.id}><div><button type="button" onClick={() => ir(`/proposta/${p.id}`)}><strong>Proposta {p.numero}</strong></button><p className="q">{p.situacao === 'enviada' ? `Enviada, vale até ${curta(p.validade)}` : 'Rascunho'}</p></div><strong>{reaisCurto(p.total)}</strong></li>)}</ul>}
              {aberto && <button type="button" className="botao" disabled={propor.indo} onClick={() => propor.rodar({ negocio: n.id })}><Icone nome="proposta" t={18} />Nova proposta</button>}
            </section>
          )}
          {aberto && (
            <>
              <section>
                <h3>Registrar</h3>
                <div className="ramos">{FEITOS.map(([k, nome]) => <button key={k} type="button" aria-pressed={tipo === k} onClick={() => setTipo(tipo === k ? null : k)}><Icone nome={k} t={18} />{nome}</button>)}</div>
                {tipo && (
                  <form className="pilha" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); registrar.rodar({ id: n.id, tipo, texto, proximo }) }}>
                    <Campo nome="Como foi"><textarea className="entrada" autoFocus data-foco required={tipo === 'nota'} value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
                    <Campo nome="Próximo passo"><input className="entrada" value={proximo} maxLength={200} onChange={(e) => setProximo(e.target.value)} /></Campo>
                    <div className="acoes"><button className="botao principal" disabled={registrar.indo}>Salvar registro</button></div>
                  </form>
                )}
              </section>
              <section>
                <h3>Dados do negócio</h3>
                <div className="grade-campos">
                  <Campo nome="Valor"><span onBlur={() => valor !== null && valor !== n.valor && editar.rodar({ id: n.id, valor })}><Dinheiro valor={valor} aoMudar={setValor} /></span></Campo>
                  <Campo nome="Deve fechar em"><input className="entrada" type="date" value={n.previsao} onChange={(e) => e.target.value && editar.rodar({ id: n.id, previsao: e.target.value })} /></Campo>
                  {!tipo && <Campo nome="Próximo passo" toda><input className="entrada" value={proximo} maxLength={200} onChange={(e) => setProximo(e.target.value)} onBlur={() => proximo !== n.proximo && editar.rodar({ id: n.id, proximo })} /></Campo>}
                  {eu.gere && <Campo nome="Responsável" toda><SelecaoPessoa valor={String(n.dono_id)} aoMudar={(v) => editar.rodar({ id: n.id, dono: Number(v) })} /></Campo>}
                </div>
              </section>
            </>
          )}
          <section><h3>Histórico</h3><Historia l={n.historia} /></section>
        </>
      )}
    </Gaveta>
  )
}

function Fechar({ fim, aoFechar }: { fim: Fim | null; aoFechar: () => void }) {
  const [valor, setValor] = useState<number | null>(null)
  const [motivo, setMotivo] = useState('')
  const [renova, setRenova] = useState('0')
  const ganhar = useFazer('negocio.ganhar', () => {
    if (fim) comemorar({ empresa: fim.n.empresa, valor: valor ?? fim.n.valor })
    aoFechar()
  })
  const perder = useFazer('negocio.perder', aoFechar)
  useEffect(() => { if (fim) setValor(fim.n.valor), setMotivo(''), setRenova('0') }, [fim])
  const ganhou = fim?.tipo === 'ganho'
  return (
    <Caixa
      aberta={!!fim}
      aoFechar={aoFechar}
      titulo={ganhou ? `Venda para ${fim?.n.empresa}` : `Por que ${fim?.n.empresa} não fechou?`}
      pe={<><button type="button" className="botao" onClick={aoFechar}>Cancelar</button>{ganhou ? <button type="button" className="botao principal" disabled={!valor || ganhar.indo} onClick={() => ganhar.rodar({ id: fim!.n.id, valor: valor!, renova: Number(renova) })}>Fechar venda</button> : <button type="button" className="botao principal" disabled={!motivo.trim() || perder.indo} onClick={() => perder.rodar({ id: fim!.n.id, motivo })}>Registrar perda</button>}</>}
    >
      {ganhou ? <div className="pilha"><Campo nome="Valor fechado"><Dinheiro valor={valor} aoMudar={setValor} autoFocus data-foco /></Campo><div className="campo"><span>O contrato renova?</span><Opcoes larga rotulo="Renovação" valor={renova} aoMudar={setRenova} opcoes={[{ id: '0', nome: 'Não' }, { id: '6', nome: 'Em 6 meses' }, { id: '12', nome: 'Em 1 ano' }]} /><small>O sistema lembra de acompanhar, pedir indicação{renova === '0' ? ' e vender de novo.' : ', vender de novo e renovar.'}</small></div></div> : (
        <div className="pilha">
          <div className="ramos">{MOTIVOS_PERDA.map((m) => <button key={m} type="button" aria-pressed={motivo === m} onClick={() => setMotivo(m)}>{m}</button>)}</div>
          <Campo nome="Ou escreva"><input className="entrada" value={motivo} maxLength={120} onChange={(e) => setMotivo(e.target.value)} /></Campo>
        </div>
      )}
    </Caixa>
  )
}

function EscolherLead({ aberto, aoFechar, aoCriar }: { aberto: boolean; aoFechar: () => void; aoCriar: (id: number) => void }) {
  const [t, setT] = useState('')
  const [lead, setLead] = useState<{ id: number; empresa: string } | null>(null)
  const [valor, setValor] = useState<number | null>(null)
  const [titulo, setTitulo] = useState('')
  const [previsao, setPrevisao] = useState('')
  const q = useVer('leads', { busca: t, ordem: 'mexido', mostra: 8 }, aberto && !lead)
  const criar = useFazer('negocio.criar', (r) => aoCriar(r.id))
  useEffect(() => { if (aberto) setT(''), setLead(null), setValor(null), setTitulo(''), setPrevisao('') }, [aberto])
  const l = q.data?.leads.filter((x) => x.etapa !== 'negocio') ?? []
  return (
    <Gaveta aberta={aberto} aoFechar={aoFechar} setor="vendas" titulo="Novo negócio" frase={lead ? lead.empresa : 'Escolha a empresa no banco de leads.'} pe={lead && <><button type="button" className="botao principal" disabled={valor === null || !previsao || criar.indo} onClick={() => criar.rodar({ lead: lead.id, titulo, valor: valor!, previsao })}>Abrir negócio</button><button type="button" className="botao" onClick={() => setLead(null)}>Trocar empresa</button></>}>
      {lead ? (
        <div className="grade-campos">
          <Campo nome="O que vai vender" toda><input className="entrada" value={titulo} autoFocus data-foco onChange={(e) => setTitulo(e.target.value)} /></Campo>
          <Campo nome="Valor esperado"><Dinheiro valor={valor} aoMudar={setValor} /></Campo>
          <Campo nome="Deve fechar em"><input className="entrada" type="date" min={hoje()} value={previsao} onChange={(e) => setPrevisao(e.target.value)} /></Campo>
        </div>
      ) : (
        <>
          <input className="entrada" type="search" autoFocus data-foco placeholder="Nome, contato ou telefone" aria-label="Buscar empresa" value={t} onChange={(e) => setT(e.target.value)} />
          <ul className="linhas escolher">{l.map((x) => <li key={x.id}><button type="button" onClick={() => setLead(x)}><strong>{x.empresa}</strong><span className="q">{[x.segmento, x.cidade].filter(Boolean).join(', ')}</span></button></li>)}</ul>
          {q.data && !l.length && <p className="apoio" style={{ marginTop: 16 }}>Nenhuma empresa livre com esse nome. Cadastre em Banco de leads.</p>}
        </>
      )}
    </Gaveta>
  )
}
