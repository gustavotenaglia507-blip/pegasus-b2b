import { type CSSProperties, useEffect, useState } from 'react'
import { CANAIS, type Canal, type Passo, RESULTADOS, type Resultado, nomeCanal } from '../../shared/comercial.ts'
import { diaFalado, haQuanto, hoje, proximoUtil, somar, somarUteis } from '../../shared/datas.ts'
import { assuntoPadrao } from '../../shared/email.ts'
import type { Molde } from '../../shared/filtros.ts'
import { inteiro, lerFone, plural, porcento } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { Link } from 'react-router'
import { dizer } from '../kit/ditos.tsx'
import { useEu } from '../kit/eu.tsx'
import { Barras } from '../kit/graficos.tsx'
import { Abas, Abertura, Bloco, Campo, EscolhaPessoa, Numero, Opcoes, Pena, Pronto, Rosto, Vazio, useParam } from '../kit/pecas.tsx'
import { Icone, type NomeIcone, iconeDoRamo } from '../marca/icone.tsx'
import { jaRegistrou, saiu } from '../kit/retorno.ts'
import { BotaoReuniao } from './agenda.tsx'
import { Bloqueio, PeDoEmail, useCorreio, useMandar } from './escrever.tsx'
import { Garimpo } from './garimpo.tsx'
import { Gemeos } from './gemeos.tsx'
import { Historia } from './historia.tsx'
import { Etapa, NovoNegocio } from './leads.tsx'

type D = Resposta<'fila'>
type L = D['fila'][number]
export default function Prospeccao() {
  const eu = useEu()
  const [aba, setAba] = useParam('aba')
  const [pessoa, setPessoa] = useParam('pessoa')
  const q = useVer('fila', { pessoa: pessoa ? Number(pessoa) : null })
  const d = q.data
  const [molde, setMolde] = useState<Molde | null>(null)
  return (
    <>
      <Abertura
        titulo="Prospecção"
        icone="prospeccao"
        frase={d && (d.total ? <><strong>{plural(d.total, 'empresa', 'empresas')}</strong> na fila de hoje. {d.feitosHoje ? `${plural(d.feitosHoje, 'contato feito', 'contatos feitos')} até agora.` : 'Nenhum contato feito ainda.'}</> : 'A fila de hoje terminou.')}
      >
        {(!aba || aba === 'numeros') && <EscolhaPessoa valor={pessoa} aoMudar={setPessoa} />}
      </Abertura>
      <Abas valor={aba || 'fila'} aoMudar={(v) => setAba(v === 'fila' ? null : v)} abas={[{ id: 'fila', nome: 'Fila de hoje', icone: 'ligacao', n: d?.total }, { id: 'empresas', nome: 'Buscar empresas', icone: 'busca' }, { id: 'gemeos', nome: 'Clientes gêmeos', icone: 'gemeos' }, { id: 'cadencia', nome: 'Cadência', icone: 'repetir' }, { id: 'numeros', nome: 'Resultados', icone: 'ranking' }]} />
      {aba === 'empresas' ? <Garimpo key={molde ? JSON.stringify(molde) : 'livre'} molde={molde} largar={() => setMolde(null)} /> : aba === 'gemeos' ? <Gemeos procurar={(m) => { setMolde(m); setAba('empresas') }} /> : aba === 'cadencia' ? <Pronto q={q}>{(d) => <Cadencia passos={d.passos} muda={eu.distribui} />}</Pronto> : aba === 'numeros' ? <Pronto q={q}>{(d) => <Resultados d={d} />}</Pronto> : <Pronto q={q} altura={520}>{(d) => <Fila d={d} varios={eu.gere} />}</Pronto>}
    </>
  )
}

function Trilho({ d }: { d: D }) {
  if (!d.metaDia) return null
  const n = d.metaDia
  if (n > 40) return <div className="trilho"><Pena parte={d.feitosHoje / n}><strong>{d.feitosHoje}</strong> de {n} contatos no dia</Pena></div>
  return (
    <div className="trilho">
      <div className="passos-dia" role="meter" aria-valuenow={d.feitosHoje} aria-valuemin={0} aria-valuemax={n} aria-label="Contatos de hoje">
        {Array.from({ length: n }, (_, i) => <i key={i} data-ok={i < d.feitosHoje || undefined} />)}
      </div>
      <span className="q">{d.feitosHoje >= n ? `Meta do dia batida, ${d.feitosHoje} contatos` : `${d.feitosHoje} de ${n} contatos no dia`}</span>
    </div>
  )
}

function Fila({ d, varios }: { d: D; varios: boolean }) {
  const [id, setId] = useState<number | null>(null)
  // fica aqui, e não na ficha: quem demonstra interesse sai da fila e a ficha desmonta
  const [negocio, setNegocio] = useState<L | null>(null)
  const abrir = negocio && <NovoNegocio key={negocio.id} aberto lead={negocio} aoFechar={() => setNegocio(null)} />
  const atual = d.fila.find((l) => l.id === id) ?? d.fila[0]
  if (!atual)
    return (
      <div className="bloco">
        {abrir}
        <Vazio icone="confere" titulo="Ninguém para procurar agora" acao={<Link className="botao principal" to="/prospeccao?aba=empresas"><Icone nome="busca" t={16} />Buscar empresas</Link>}>{d.proximos[0] ? `A próxima leva é ${diaFalado(d.proximos[0].dia)}, com ${plural(d.proximos[0].n, 'empresa', 'empresas')}.` : 'Busque empresas novas para encher a fila.'}</Vazio>
      </div>
    )
  return (
    <>
      <Trilho d={d} />
      <div className="fila">
        <div className="fila-lista">
          <ol>
            {d.fila.map((l) => (
              <li key={l.id}>
                <button type="button" aria-current={l.id === atual.id || undefined} onClick={() => setId(l.id)}>
                  <Icone nome={CANAL_ICONE[l.canal]} t={20} />
                  <span className="corta">{l.empresa}</span>
                  <small className={l.pediu ? 'pediu' : l.atraso > 0 ? 'ruim' : ''}>{l.pediu ? 'Pediu contato' : l.atraso > 0 ? `${plural(l.atraso, 'dia', 'dias')} de atraso` : l.combinado ? 'Combinado' : nomeCanal[l.canal]}</small>
                  {varios && l.dono && <Rosto nome={l.dono} tamanho={28} />}
                </button>
              </li>
            ))}
          </ol>
          {d.proximos.length > 0 && <p className="q fila-depois">Depois: {d.proximos.slice(0, 3).map((p) => `${p.n} ${diaFalado(p.dia)}`).join(', ')}</p>}
        </div>
        <Contato key={atual.id} l={atual} passos={d.passos} aoFim={(interessou) => {
          if (interessou) setNegocio(atual)
          const i = d.fila.findIndex((x) => x.id === atual.id)
          setId((d.fila[i + 1] ?? d.fila[i - 1])?.id ?? null)
        }} />
        <Ao_lado l={atual} />
      </div>
      {abrir}
    </>
  )
}

const CANAL_ICONE: Record<Canal, NomeIcone> = { ligacao: 'ligacao', whatsapp: 'whatsapp', email: 'email' }
function Contato({ l, passos, aoFim }: { l: L; passos: Passo[]; aoFim: (interessou: boolean) => void }) {
  const [canal, setCanal] = useState<Canal>(l.canal)
  const [fala, setFala] = useState(l.fala)
  const [r, setR] = useState<Resultado | null>(null)
  const [texto, setTexto] = useState('')
  const [volta, setVolta] = useState(somarUteis(hoje(), 2))
  const [assunto, setAssunto] = useState(assuntoPadrao(l.empresa, !!l.pediu))
  const correio = useCorreio()
  const { mandar, indo: mandando } = useMandar(() => aoFim(false))
  // ligada a conta, o e-mail sai daqui mesmo; sem ela, abre o programa do computador
  const daqui = canal === 'email' && !!l.email && !!correio?.ligado
  const fone = lerFone(l.telefone)
  const fazer = useFazer('lead.contato', () => { jaRegistrou('lead', l.id); aoFim(r === 'interessado') })
  const registrar = (x: Resultado) => fazer.rodar({ id: l.id, canal, resultado: x, texto, ...((x === 'conversou' || x === 'interessado') && { voltar_em: volta }) })
  const escolher = (x: Resultado) => {
    if (fazer.indo) return
    setR(x)
    // só o "não respondeu" dispensa explicação; os outros pedem uma confirmação
    if (x === 'sem_resposta') registrar(x)
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input,textarea,select,dialog')) return
      const x = RESULTADOS[Number(e.key) - 1]
      if (x) e.preventDefault(), escolher(x.id)
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  })
  const rota = canal === 'ligacao' ? (fone ? `tel:+55${fone}` : '') : canal === 'whatsapp' ? (fone ? `https://wa.me/55${fone}?text=${encodeURIComponent(fala)}` : '') : l.email ? `mailto:${l.email}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(fala)}` : ''
  const passo = Math.min(l.passo, passos.length - 1)
  const um = somarUteis(hoje(), 1)
  const dias = [[um === somar(hoje(), 1) ? 'Amanhã' : 'Próximo dia útil', um], ['Em 2 dias úteis', somarUteis(hoje(), 2)], ['Em uma semana', proximoUtil(somar(hoje(), 7))], ['Em um mês', proximoUtil(somar(hoje(), 30))]].filter(([, dia], i, l) => l.findIndex((o) => o[1] === dia) === i)
  return (
    <article className="contato">
      <header data-cheio="vendas">
        <Icone nome={iconeDoRamo(l.segmento)} t={150} monta />
        <div>
          <h2 className="cartaz" style={{ '--letras': Math.max(...l.empresa.split(/\s+/).map((p) => p.length)) } as CSSProperties}>{l.empresa}</h2>
          <p>{[l.segmento, l.cidade && `${l.cidade}, ${l.uf}`, l.porte].filter(Boolean).join(', ')}</p>
        </div>
        <p className="contato-quem">
          <strong className="cartaz" style={{ '--letras': (canal === 'email' ? l.email || 'Sem e-mail' : l.telefone || 'Sem telefone').length } as CSSProperties}>{canal === 'email' ? l.email || 'Sem e-mail' : l.telefone || 'Sem telefone'}</strong>
          <span>{l.contato ? <><b>{l.contato}</b>{l.contato_cargo && `, ${l.contato_cargo.toLowerCase()}`}</> : 'Contato não informado'}</span>
        </p>
        <div className="contato-passo">
          <div className="passos" aria-hidden="true">{passos.map((_, i) => <i key={i} data-ok={i < passo || undefined} data-aqui={i === passo || undefined} />)}</div>
          <span>{l.pediu ? 'Pediu contato' : l.combinado ? 'Conversa combinada' : `Passo ${passo + 1} de ${passos.length}`}</span>
        </div>
      </header>
      {l.pediu && <Pedido lead={l.id} />}
      <Opcoes larga rotulo="Canal" valor={canal} aoMudar={setCanal} opcoes={CANAIS_ICONE} />
      {daqui && !l.sem_email && <Campo nome="Assunto"><input className="entrada" maxLength={150} value={assunto} onChange={(e) => setAssunto(e.target.value)} /></Campo>}
      <textarea className="entrada fala" aria-label="O que dizer" value={fala} onChange={(e) => setFala(e.target.value)} />
      <div className="acoes">
        {canal === 'email' && l.sem_email ? null : daqui ? <button type="button" className="botao principal alto" disabled={mandando || !fala.trim() || !assunto.trim()} onClick={() => mandar({ lead: l.id, assunto, texto: fala })}><Icone nome="email" t={24} />{mandando ? 'Enviando' : 'Enviar e-mail'}</button> : rota ? <a className="botao principal alto" href={rota} onClick={() => saiu({ tipo: 'lead', id: l.id, lead: l.id, empresa: l.empresa, canal })} target={canal === 'whatsapp' ? '_blank' : undefined} rel="noreferrer"><Icone nome={CANAL_ICONE[canal]} t={24} />{CANAIS.find((c) => c.id === canal)!.verbo}</a> : <button type="button" className="botao alto" disabled>{canal === 'email' ? 'Sem e-mail' : 'Sem telefone'}</button>}
        <button type="button" className="botao alto" onClick={() => navigator.clipboard.writeText(fala).then(() => dizer('Texto copiado'), () => dizer('O navegador não deixou copiar', { mal: true }))}><Icone nome="copiar" t={20} />Copiar texto</button>
      </div>
      {canal === 'email' && !!l.email && <div className="carta-pe">{!l.sem_email && <PeDoEmail />}<Bloqueio lead={l.id} bloqueado={!!l.sem_email} /></div>}
      <div className="contato-fim">
        <h3>O que aconteceu?</h3>
        <div className="resultados">
          {RESULTADOS.map((x, i) => (
            <button key={x.id} type="button" aria-pressed={r === x.id} disabled={fazer.indo} title={x.depois} style={{ '--i': i, '--recuo': `${[0, 3, 7, 12, 18][i]}%` } as CSSProperties} onClick={() => escolher(x.id)}>
              <Icone nome={x.id} t={48} />
              <span>{x.nome}</span>
              <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
        {r && r !== 'sem_resposta' && (
          <div className="contato-detalhe">
            {(r === 'conversou' || r === 'interessado') && (
              <div className="campo">
                <span>Quando voltar a falar</span>
                <div className="acoes">
                  {dias.map(([n, dia]) => <button key={n} type="button" className={`botao menor ${volta === dia ? 'tinta' : ''}`} aria-pressed={volta === dia} onClick={() => setVolta(dia)}>{n}</button>)}
                  <input className="entrada curta" type="date" aria-label="Outra data" min={hoje()} value={volta} onChange={(e) => e.target.value && setVolta(e.target.value)} />
                </div>
              </div>
            )}
            {r !== 'errado' && <Campo nome={r === 'sem_interesse' ? 'Por que não' : 'O que ficou combinado'}><textarea className="entrada" autoFocus value={texto} maxLength={1000} onChange={(e) => setTexto(e.target.value)} /></Campo>}
            <div className="acoes"><button type="button" className="botao principal" disabled={fazer.indo} onClick={() => registrar(r)}>Registrar</button><span className="q">{RESULTADOS.find((x) => x.id === r)!.depois}</span></div>
          </div>
        )}
      </div>
    </article>
  )
}
function Pedido({ lead }: { lead: number }) {
  const q = useVer('lead', { id: lead })
  const c = q.data?.id === lead ? q.data.chegadas[0] : undefined
  if (!c) return null
  // quem já estava no banco pode ter deixado outro telefone
  const outro = [c.nome, c.telefone, c.email].filter(Boolean).join(', ')
  return <div className="contato-pedido"><strong>Pediu contato {haQuanto(c.em)}, por {c.canal}</strong><p>{outro}</p>{c.respostas.map((r, i) => <p key={i}><b>{r.p}</b> {r.r}</p>)}{c.mensagem && <p>{c.mensagem}</p>}</div>
}
const CANAIS_ICONE = CANAIS.map((c) => ({ id: c.id, nome: c.nome, icone: CANAL_ICONE[c.id] }))
function Ao_lado({ l }: { l: L }) {
  const q = useVer('lead', { id: l.id })
  return (
    <aside className="fila-historia">
      <Etapa etapa={l.etapa} />
      <div style={{ marginBottom: 22 }}><BotaoReuniao lead={l} proxima={q.data?.id === l.id ? q.data.reuniao : null} /></div>
      {l.nota && <p className="fila-nota">{l.nota}</p>}
      {q.data?.id === l.id && <Historia l={q.data.historia.slice(0, 8)} />}
    </aside>
  )
}

function Resultados({ d }: { d: D }) {
  const total = d.canais.reduce((s, c) => s + c.n, 0)
  const melhor = [...d.horas].filter((h) => h.n >= 10).sort((a, b) => b.respostas / b.n - a.respostas / a.n)[0]
  if (!total) return <div className="bloco"><Vazio icone="ligacao" titulo="Nenhum contato registrado">Registre os da fila de hoje para comparar horários e canais.</Vazio></div>
  return (
    <div className="colunas duas">
      <Bloco cheio="vendas" titulo="Ligações atendidas por hora, em 90 dias">
        {melhor && <p className="melhor-hora"><Icone nome="relogio" t={130} monta /><strong className="cartaz">{melhor.hora}h</strong><span>é quando mais atendem: {porcento(melhor.respostas / melhor.n)} das ligações</span></p>}
        <Barras rotulo="Taxa de resposta das ligações por hora do dia" altura={210} formatar={(v) => `${Math.round(v)}%`} dados={d.horas.map((h) => ({ nome: `${h.hora}h`, valor: (100 * h.respostas) / h.n, apagada: h.hora !== melhor?.hora, dica: <><b>{h.hora}h às {h.hora + 1}h</b><span>Ligações <em>{inteiro(h.n)}</em></span><span>Atenderam <em>{inteiro(h.respostas)}</em></span></> }))} />
      </Bloco>
      <Bloco titulo="Respostas por canal, em 30 dias">
        <ul className="respostas">
          {CANAIS.map((c) => {
            const x = d.canais.find((k) => k.canal === c.id)
            const taxa = x?.n ? x.respostas / x.n : 0
            return (
              <li key={c.id}>
                <Icone nome={CANAL_ICONE[c.id]} t={88} cheio={taxa} />
                <strong className="cartaz"><Numero v={taxa} como={porcento} /></strong>
                <p>{c.nome}, {inteiro(x?.respostas ?? 0)} de {inteiro(x?.n ?? 0)}</p>
              </li>
            )
          })}
        </ul>
      </Bloco>
    </div>
  )
}

function Cadencia({ passos, muda }: { passos: Passo[]; muda: boolean }) {
  const [l, setL] = useState(passos)
  const salvar = useFazer('cadencia.mudar')
  const mudou = JSON.stringify(l) !== JSON.stringify(passos)
  const por = (i: number, m: Partial<Passo>) => setL(l.map((p, k) => (k === i ? { ...p, ...m } : p)))
  let dia = 0
  return (
    <>
      <p className="frase" style={{ marginBottom: 20 }}>Quem não responde volta para a fila sozinho, no próximo passo. Use {'{contato}'}, {'{cliente}'}, {'{segmento}'}, {'{cidade}'}, {'{eu}'} e {'{empresa}'} no texto.</p>
      <ol className="cadencia">
        {l.map((p, i) => {
          dia += i ? p.espera : 0
          return (
            <li key={i}>
              <div className="cadencia-dia"><Icone nome={CANAL_ICONE[p.canal]} t={72} /><strong className="cartaz"><small>dia</small>{dia + 1}</strong></div>
              <div className="cadencia-corpo">
                {muda ? (
                  <>
                    <div className="acoes">
                      <Opcoes rotulo="Canal" valor={p.canal} aoMudar={(canal) => por(i, { canal })} opcoes={CANAIS_ICONE} />
                      {i > 0 && <label className="acoes q">depois de <input className="entrada" style={{ width: 70 }} type="number" min={1} max={60} value={p.espera} onChange={(e) => por(i, { espera: Number(e.target.value) })} /> dias</label>}
                      {l.length > 1 && <button type="button" className="botao limpo menor" onClick={() => setL(l.filter((_, k) => k !== i))}>Tirar</button>}
                    </div>
                    <textarea className="entrada" aria-label={`Texto do passo ${i + 1}`} value={p.texto} onChange={(e) => por(i, { texto: e.target.value })} />
                  </>
                ) : <><strong>{nomeCanal[p.canal]}</strong><p style={{ whiteSpace: 'pre-line', color: 'var(--texto2)' }}>{p.texto}</p></>}
              </div>
            </li>
          )
        })}
      </ol>
      {muda && <div className="acoes" style={{ marginTop: 16 }}><button type="button" className="botao principal" disabled={!mudou || salvar.indo} onClick={() => salvar.rodar({ passos: l })}>Salvar cadência</button><button type="button" className="botao" disabled={l.length >= 10} onClick={() => setL([...l, { espera: 3, canal: 'ligacao', texto: '' }])}><Icone nome="mais" t={15} />Novo passo</button></div>}
    </>
  )
}
