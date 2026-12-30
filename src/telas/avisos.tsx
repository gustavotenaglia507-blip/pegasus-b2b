import { useEffect, useState } from 'react'
import { type Publico, REPETICOES, type Repeticao, dizerRepeticao } from '../../shared/avisos.ts'
import { SEMANA, agora, diaDaSemana, diaUtil, haQuanto, hoje, hora, listaDias, proximoUtil, quando, somar } from '../../shared/datas.ts'
import { nomeCurto, plural } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { useEu } from '../kit/eu.tsx'
import { Abas, Abertura, Campo, Gaveta, Medida, Opcoes, Pronto, Rosto, SelecaoPessoa, Vazio, useParam } from '../kit/pecas.tsx'
import { Icone, type NomeIcone } from '../marca/icone.tsx'

const DESENHO: Record<Publico, NomeIcone> = { todos: 'empresa', equipe: 'equipe', cargo: 'cadeado', pessoas: 'perfil', eu: 'relogio' }
type D = Resposta<'avisos'>
type A = D['agendados'][number]
type Ficha = { id?: number; titulo: string; texto: string; publico: Publico; alvo: number[]; repete: Repeticao; dia: string; h: string; confirma: boolean }
export default function Avisos() {
  const eu = useEu()
  const [aba, setAba] = useParam('aba')
  const [f, setF] = useState<Ficha | null>(null)
  const [vendo, setVendo] = useState<number | null>(null)
  const q = useVer('avisos')
  const d = q.data
  const novos = d?.recebidos.filter((r) => !r.lido_em).length ?? 0
  const saidas = d?.agendados.flatMap((a) => a.saidas.map((s) => ({ s, a }))).sort((x, y) => x.s.localeCompare(y.s)) ?? []
  const novo = (dia?: string) => {
    const agoraH = Number(agora().slice(11, 13))
    const d0 = dia ?? (agoraH < 17 && diaUtil(hoje()) ? hoje() : proximoUtil(somar(hoje(), 1)))
    setF({ titulo: '', texto: '', publico: eu.publica ? 'todos' : 'eu', alvo: [], repete: 'nunca', dia: d0, h: d0 === hoje() ? `${String(Math.min(23, agoraH + 1)).padStart(2, '0')}:00` : '09:00', confirma: false })
  }
  return (
    <>
      <Abertura titulo="Avisos" icone="avisos" frase={d && <>{novos ? <><strong>{plural(novos, 'aviso', 'avisos')}</strong> para ler. </> : 'Tudo lido. '}{saidas[0] && <>O próximo sai {quando(saidas[0].s)}.</>}</>}>
        <button type="button" className="botao principal" onClick={() => novo()}><Icone nome="mais" t={16} />{eu.publica ? 'Agendar aviso' : 'Novo lembrete'}</button>
      </Abertura>
      <Pronto q={q}>
        {(d) => (
          <>
            <Agenda d={d} saidas={saidas} aoDia={novo} aoAbrir={setVendo} />
            <Abas valor={aba || 'recebidos'} aoMudar={(v) => setAba(v === 'recebidos' ? null : v)} abas={[{ id: 'recebidos', nome: 'Recebidos', icone: 'avisos', n: novos || undefined }, { id: 'agendados', nome: d.publica ? 'Agendados' : 'Seus lembretes', icone: 'reuniao', n: d.agendados.filter((a) => a.situacao !== 'encerrado').length }]} />
            {aba === 'agendados' ? <Agendados l={d.agendados} abrir={setVendo} /> : <Recebidos d={d} novos={novos} />}
            <Detalhe a={d.agendados.find((x) => x.id === vendo) ?? null} aoFechar={() => setVendo(null)} editar={(a) => { setVendo(null); setF({ id: a.id, titulo: a.titulo, texto: a.texto, publico: a.publico, alvo: a.alvo, repete: a.repete, dia: (a.proxima_em ?? a.primeira_em).slice(0, 10), h: a.primeira_em.slice(11, 16), confirma: a.confirma }) }} />
            <Escrever f={f} mudar={setF} cargos={d.cargos} publica={d.publica} />
          </>
        )}
      </Pronto>
    </>
  )
}

/** Duas semanas à vista. Cada linha é um aviso na hora em que ele sai. */
function Agenda({ d, saidas, aoDia, aoAbrir }: { d: D; saidas: { s: string; a: A }[]; aoDia: (dia: string) => void; aoAbrir: (id: number) => void }) {
  return (
    <div className="agenda-rola">
      <div className="agenda">
        {listaDias(d.hoje, somar(d.hoje, 13)).map((dia) => {
          const l = saidas.filter((x) => x.s.startsWith(dia))
          return (
            <div key={dia} data-cheio={dia === d.hoje ? 'geral' : undefined} data-hoje={dia === d.hoje || undefined} data-folga={!diaUtil(dia) || undefined}>
              <button type="button" className="agenda-dia" title="Agendar neste dia" onClick={() => aoDia(dia)}><strong className="cartaz">{Number(dia.slice(8))}</strong><span>{dia === d.hoje ? 'hoje' : SEMANA[diaDaSemana(dia)]}</span></button>
              {l.slice(0, 3).map((x) => <button key={x.a.id + x.s} type="button" className="agenda-item" onClick={() => aoAbrir(x.a.id)} title={x.a.titulo}><span>{hora(x.s)}</span>{x.a.titulo}</button>)}
              {l.length > 3 && <span className="q">Mais {l.length - 3}</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
function Recebidos({ d, novos }: { d: D; novos: number }) {
  const ler = useFazer('aviso.ler')
  if (!d.recebidos.length) return <div className="bloco"><Vazio icone="avisos" titulo="Nenhum aviso recebido">Eles chegam na tela, na hora marcada, e ficam guardados aqui.</Vazio></div>
  return (
    <div>
      {novos > 1 && <header className="titulo-bloco"><span className="q">Os que pedem confirmação ficam até você confirmar</span><button type="button" className="botao menor" onClick={() => ler.rodar({})}>Marcar como lidos</button></header>}
      <ul className="recebidos">
        {d.recebidos.map((r) => (
          <li key={r.id} data-novo={!r.lido_em || undefined}>
            <Icone nome={DESENHO[r.publico]} t={48} />
            <div><strong>{r.titulo}</strong>{r.texto && <p>{r.texto}</p>}<span className="q">{r.publico === 'eu' ? 'Seu lembrete' : nomeCurto(r.autor)}, {quando(r.em)}</span></div>
            {r.lido_em ? <span className="q">Lido</span> : <button type="button" className="botao menor principal" disabled={ler.indo} onClick={() => ler.rodar({ id: r.id })}>{r.confirma ? 'Confirmar leitura' : 'Entendi'}</button>}
          </li>
        ))}
      </ul>
    </div>
  )
}
function Agendados({ l, abrir }: { l: A[]; abrir: (id: number) => void }) {
  if (!l.length) return <div className="bloco"><Vazio icone="reuniao" titulo="Nada agendado">Escolha um dia na agenda acima para marcar o primeiro.</Vazio></div>
  return (
    <div>
      <ul className="agendados">
        {l.map((a) => (
          <li key={a.id} data-parado={a.situacao !== 'agendado' || undefined}>
            <button type="button" onClick={() => abrir(a.id)}>
              <Icone nome={DESENHO[a.publico]} t={40} />
              <span><strong>{a.titulo}</strong><span className="q">{a.para}{!a.meu && `, por ${nomeCurto(a.autor)}`}</span></span>
              <span>{a.ritmo}<span className="q">{a.situacao === 'pausado' ? 'Pausado' : a.situacao === 'encerrado' ? 'Já saiu' : `Próximo ${quando(a.proxima_em!)}`}</span></span>
              <span className="agendados-lidos">{a.ultima && a.publico !== 'eu' ? <><Medida fina parte={a.ultima.lidos / a.ultima.n} rotulo="Leram" /><span className="q">{a.ultima.lidos} de {a.ultima.n} leram</span></> : <span className="q">{a.publico === 'eu' ? '' : 'Ainda não saiu'}</span>}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
function Detalhe({ a, aoFechar, editar }: { a: A | null; aoFechar: () => void; editar: (a: A) => void }) {
  const q = useVer('leitura', { id: a?.id ?? 0 }, !!a)
  const pausar = useFazer('aviso.pausar')
  const apagar = useFazer('aviso.apagar', aoFechar)
  return (
    <Gaveta aberta={!!a} aoFechar={aoFechar} titulo={a?.titulo ?? ''} frase={a && `${a.ritmo}. ${a.para}.`} pe={a && <>{a.meu && <button type="button" className="botao principal" onClick={() => editar(a)}>{a.situacao === 'encerrado' ? 'Agendar de novo' : 'Editar'}</button>}{a.situacao !== 'encerrado' && <button type="button" className="botao" disabled={pausar.indo} onClick={() => pausar.rodar({ id: a.id })}>{a.situacao === 'pausado' ? 'Retomar' : 'Pausar'}</button>}<button type="button" className="botao limpo" disabled={apagar.indo} onClick={() => apagar.rodar({ id: a.id })}>Apagar</button></>}>
      {a && (
        <>
          <section>
            {a.texto && <p style={{ whiteSpace: 'pre-line', fontSize: 17 }}>{a.texto}</p>}
            <p className="apoio" style={{ marginTop: 10 }}>{a.situacao === 'agendado' && a.proxima_em ? `Sai ${quando(a.proxima_em)}` : a.situacao === 'pausado' ? 'Pausado, não sai até você retomar' : 'Já terminou'}{a.confirma && '. Pede confirmação de leitura'}</p>
          </section>
          {q.data?.map((s) => {
            const lidos = s.quem.filter((p) => p.lido_em)
            return (
              <section key={s.em}>
                <div className="titulo-bloco"><h3 className="maiuscula">{quando(s.em)}</h3><span className="q">{lidos.length} de {s.quem.length} leram</span></div>
                <ul className="leitores">{s.quem.map((p) => <li key={p.id} data-nao={!p.lido_em || undefined}><Rosto nome={p.nome} tamanho={28} /><span className="corta">{nomeCurto(p.nome)}</span><span className="q">{p.lido_em ? haQuanto(p.lido_em) : 'Não leu'}</span></li>)}</ul>
              </section>
            )
          })}
        </>
      )}
    </Gaveta>
  )
}
function Escrever({ f, mudar, cargos, publica }: { f: Ficha | null; mudar: (f: Ficha | null) => void; cargos: D['cargos']; publica: boolean }) {
  const eu = useEu()
  const fechar = () => mudar(null)
  const criar = useFazer('aviso.agendar', fechar)
  const editar = useFazer('aviso.editar', fechar)
  const [erro, setErro] = useState('')
  useEffect(() => setErro(''), [f?.publico])
  if (!f) return <Gaveta aberta={false} aoFechar={fechar} titulo="" children={null} />
  const por = (m: Partial<Ficha>) => mudar({ ...f, ...m })
  const lideres = eu.equipe.filter((p) => !p.ponta)
  const PUBLICO: { id: Publico; nome: string; icone?: NomeIcone }[] = [{ id: 'todos', nome: eu.alcance === 'empresa' ? 'Todos' : 'Sua equipe' }, { id: 'equipe', nome: 'Equipes' }, { id: 'cargo', nome: 'Cargos' }, { id: 'pessoas', nome: 'Pessoas' }, { id: 'eu', nome: 'Só você' }]
  const alternar = (id: number) => por({ alvo: f.alvo.includes(id) ? f.alvo.filter((x) => x !== id) : [...f.alvo, id] })
  const marcaveis = f.publico === 'equipe' ? lideres.map((p) => ({ id: p.id, nome: p.nome })) : f.publico === 'cargo' ? cargos : f.publico === 'pessoas' ? eu.equipe.filter((p) => f.alvo.includes(p.id)) : []
  const momento = `${f.dia}T${f.h}`
  return (
    <Gaveta aberta aoFechar={fechar} titulo={f.id ? 'Editar aviso' : publica ? 'Agendar aviso' : 'Novo lembrete'} pe={<><button form="aviso" className="botao principal" disabled={criar.indo || editar.indo}>{f.id ? 'Salvar' : 'Agendar'}</button><span className="q">{f.dia && f.h && dizerRepeticao(momento, f.repete)}</span></>}>
      <form id="aviso" className="pilha" onSubmit={(e) => {
        e.preventDefault()
        if (['equipe', 'cargo', 'pessoas'].includes(f.publico) && !f.alvo.length) return setErro('Escolha quem recebe')
        const x = { titulo: f.titulo, texto: f.texto, publico: f.publico, alvo: f.alvo, repete: f.repete, primeira_em: momento, confirma: f.confirma }
        f.id ? editar.rodar({ id: f.id, ...x }) : criar.rodar(x)
      }}>
        <Campo nome="Título"><input className="entrada" required autoFocus data-foco maxLength={100} value={f.titulo} onChange={(e) => por({ titulo: e.target.value })} /></Campo>
        <Campo nome="Texto"><textarea className="entrada" maxLength={1000} value={f.texto} onChange={(e) => por({ texto: e.target.value })} /></Campo>
        <div className="grade-campos">
          <Campo nome="Dia"><input className="entrada" type="date" required min={hoje()} value={f.dia} onChange={(e) => por({ dia: e.target.value })} /></Campo>
          <Campo nome="Hora"><input className="entrada" type="time" required value={f.h} onChange={(e) => por({ h: e.target.value })} /></Campo>
        </div>
        <div className="campo"><span>Repete</span><Opcoes larga rotulo="Repetição" valor={f.repete} aoMudar={(repete) => por({ repete })} opcoes={REPETICOES} /></div>
        {publica && (
          <div className="campo">
            <span>Quem recebe</span>
            <Opcoes larga rotulo="Quem recebe" valor={f.publico} aoMudar={(publico) => por({ publico, alvo: [] })} opcoes={PUBLICO} />
            {f.publico === 'pessoas' && <SelecaoPessoa valor="" vazio="Adicionar pessoa" sem={eu.id} aoMudar={(v) => v && !f.alvo.includes(Number(v)) && alternar(Number(v))} />}
            {marcaveis.length > 0 && <div className="ramos" style={{ marginTop: 4 }}>{marcaveis.map((m) => <button key={m.id} type="button" aria-pressed={f.alvo.includes(m.id)} onClick={() => alternar(m.id)}>{f.publico === 'equipe' ? `Equipe de ${m.nome}` : m.nome}</button>)}</div>}
            {erro && <p className="erro-campo" role="alert">{erro}</p>}
          </div>
        )}
        {f.publico !== 'eu' && <label className="marcar"><input type="checkbox" checked={f.confirma} onChange={(e) => por({ confirma: e.target.checked })} />Pedir confirmação de leitura</label>}
        <div className="campo"><span>Como vai chegar</span><article className="chegada parada" data-cheio="geral"><Icone nome="avisos" t={84} /><div><small>{f.publico === 'eu' ? 'Seu lembrete' : `Aviso de ${eu.nome}`}</small><strong>{f.titulo || 'Título do aviso'}</strong>{f.texto && <p>{f.texto}</p>}</div></article></div>
      </form>
    </Gaveta>
  )
}
