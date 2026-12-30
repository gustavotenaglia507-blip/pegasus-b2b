import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { CANAIS, type Canal, type Passo, RESULTADOS, type Resultado, RAMOS_COMUNS, UFS, nomeCanal } from '../../shared/comercial.ts'
import { diaFalado, hoje, proximoUtil, somar, somarUteis } from '../../shared/datas.ts'
import { inteiro, lerFone, plural, porcento, semAcento } from '../../shared/numeros.ts'
import { type Resposta, buscarFora, cliente, useFazer, useVer } from '../kit/api.ts'
import { Link } from 'react-router'
import { dizer } from '../kit/ditos.tsx'
import { useEu } from '../kit/eu.tsx'
import { Barras } from '../kit/graficos.tsx'
import { Abas, Abertura, Bloco, Campo, EscolhaPessoa, Numero, Opcoes, Pena, Pronto, Rosto, Vazio, useParam } from '../kit/pecas.tsx'
import { Icone, type NomeIcone, iconeDoRamo } from '../marca/icone.tsx'
import { Ficha } from './ficha.tsx'
import { jaRegistrou, saiu } from '../kit/retorno.ts'
import { BotaoReuniao } from './agenda.tsx'
import { Historia } from './historia.tsx'
import { Etapa, NovoNegocio, ParaQuem } from './leads.tsx'

type D = Resposta<'fila'>
type L = D['fila'][number]
export default function Prospeccao() {
  const eu = useEu()
  const [aba, setAba] = useParam('aba')
  const [pessoa, setPessoa] = useParam('pessoa')
  const q = useVer('fila', { pessoa: pessoa ? Number(pessoa) : null })
  const d = q.data
  return (
    <>
      <Abertura
        titulo="Prospecção"
        icone="prospeccao"
        frase={d && (d.total ? <><strong>{plural(d.total, 'empresa', 'empresas')}</strong> na fila de hoje. {d.feitosHoje ? `${plural(d.feitosHoje, 'contato feito', 'contatos feitos')} até agora.` : 'Nenhum contato feito ainda.'}</> : 'A fila de hoje terminou.')}
      >
        {(!aba || aba === 'numeros') && <EscolhaPessoa valor={pessoa} aoMudar={setPessoa} />}
      </Abertura>
      <Abas valor={aba || 'fila'} aoMudar={(v) => setAba(v === 'fila' ? null : v)} abas={[{ id: 'fila', nome: 'Fila de hoje', icone: 'ligacao', n: d?.total }, { id: 'empresas', nome: 'Buscar empresas', icone: 'busca' }, { id: 'cadencia', nome: 'Cadência', icone: 'repetir' }, { id: 'numeros', nome: 'Resultados', icone: 'ranking' }]} />
      {aba === 'empresas' ? <Empresas /> : aba === 'cadencia' ? <Pronto q={q}>{(d) => <Cadencia passos={d.passos} muda={eu.distribui} />}</Pronto> : aba === 'numeros' ? <Pronto q={q}>{(d) => <Resultados d={d} />}</Pronto> : <Pronto q={q} altura={520}>{(d) => <Fila d={d} varios={eu.gere} />}</Pronto>}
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
                  <small className={l.atraso > 0 ? 'ruim' : ''}>{l.atraso > 0 ? `${plural(l.atraso, 'dia', 'dias')} de atraso` : l.combinado ? 'Combinado' : nomeCanal[l.canal]}</small>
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
  const rota = canal === 'ligacao' ? (fone ? `tel:+55${fone}` : '') : canal === 'whatsapp' ? (fone ? `https://wa.me/55${fone}?text=${encodeURIComponent(fala)}` : '') : l.email ? `mailto:${l.email}?subject=${encodeURIComponent(`${l.empresa}, uma ideia rápida`)}&body=${encodeURIComponent(fala)}` : ''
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
          <span>{l.combinado ? 'Conversa combinada' : `Passo ${passo + 1} de ${passos.length}`}</span>
        </div>
      </header>
      <Opcoes larga rotulo="Canal" valor={canal} aoMudar={setCanal} opcoes={CANAIS_ICONE} />
      <textarea className="entrada fala" aria-label="O que dizer" value={fala} onChange={(e) => setFala(e.target.value)} />
      <div className="acoes">
        {rota ? <a className="botao principal alto" href={rota} onClick={() => saiu({ tipo: 'lead', id: l.id, lead: l.id, empresa: l.empresa, canal })} target={canal === 'whatsapp' ? '_blank' : undefined} rel="noreferrer"><Icone nome={CANAL_ICONE[canal]} t={24} />{CANAIS.find((c) => c.id === canal)!.verbo}</a> : <button type="button" className="botao alto" disabled>{canal === 'email' ? 'Sem e-mail' : 'Sem telefone'}</button>}
        <button type="button" className="botao alto" onClick={() => navigator.clipboard.writeText(fala).then(() => dizer('Texto copiado'), () => dizer('O navegador não deixou copiar', { mal: true }))}><Icone nome="copiar" t={20} />Copiar texto</button>
      </div>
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

type Achadas = Awaited<ReturnType<typeof buscarFora<'empresas.buscar'>>>
type Lista = [number, string, string][]
let listas: Promise<{ cidades: Lista; ramos: [number, string][] }> | null = null
const carregarListas = () => (listas ??= Promise.all([import('../../shared/cidades.json'), import('../../shared/atividades.json')]).then(([c, a]) => ({ cidades: c.default as unknown as Lista, ramos: a.default as unknown as [number, string][] })))

/** Empresas reais e ativas dos dados abertos do CNPJ, por ramo e lugar. */
function Empresas() {
  const [ls, setLs] = useState<{ cidades: Lista; ramos: [number, string][] } | null>(null)
  const [ramos, setRamos] = useState<{ id: string; nome: string; ids: number[] }[]>([])
  const [t, setT] = useState('')
  const [uf, setUf] = useState('SP')
  const [cidade, setCidade] = useState('')
  const [so, setSo] = useState({ celular: false, email: false, semMei: false, novas: true })
  const [l, setL] = useState<Achadas['empresas'] | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [lidas, setLidas] = useState(0)
  const [falta, setFalta] = useState<number | null>(null)
  const [indo, setIndo] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [para, setPara] = useState('roda')
  const plano = useVer('plano').data
  const [fonte, setFonte] = useState<'aberta' | 'casa'>('aberta')
  const [quer, setQuer] = useState({ comEmail: true, celular: true, semMei: false, semContador: true, novas: false })
  const [quantas, setQuantas] = useState(25)
  const [continua, setContinua] = useState<string | null>(null)
  const [resta, setResta] = useState(0)
  const [ficha, setFicha] = useState<Achadas['empresas'][number] | null>(null)
  const vez = useRef(0)
  useEffect(() => {
    void carregarListas().then(setLs)
    return () => void vez.current++
  }, [])
  const guardar = useFazer('empresas.guardar', () => {
    setL((x) => x && x.map((e) => (sel.has(e.cnpj) ? { ...e, ja: true } : e)))
    setSel(new Set())
  })
  const achados = useMemo(() => {
    const s = semAcento(t.trim())
    return s.length < 3 || !ls ? [] : ls.ramos.filter(([, n]) => semAcento(n).includes(s)).slice(0, 8)
  }, [t, ls])
  const cidades = useMemo(() => ls?.cidades.filter((c) => c[2] === uf) ?? [], [ls, uf])
  const buscar = async (mais: boolean) => {
    const minha = ++vez.current
    const idCidade = cidade ? cidades.find((c) => semAcento(c[1]) === semAcento(cidade.trim()))?.[0] : null
    if (cidade && !idCidade) return dizer(`Não achei ${cidade} em ${uf}`, { mal: true })
    setIndo(true)
    if (!mais) setL(null), setSel(new Set()), setLidas(0), setContinua(null), setCursor(null)
    try {
      if (fonte === 'casa') {
        const r = await buscarFora('empresas.completas', { ramos: [...new Set(ramos.flatMap((x) => x.ids))].slice(0, 20), uf, cidade: idCidade, ...quer, quantas, continua: mais && continua ? continua : undefined })
        void cliente.invalidateQueries({ queryKey: ['plano'] })
        if (vez.current !== minha) return
        setL((x) => [...(mais ? (x ?? []) : []), ...r.empresas])
        setLidas((x) => x + r.empresas.length)
        setContinua(r.continua)
        setResta(r.resta)
        return
      }
      let r = await buscarFora('empresas.buscar', { ramos: [...new Set(ramos.flatMap((x) => x.ids))].slice(0, 20), uf, cidade: idCidade, cursor: mais ? cursor : null })
      for (let n = 0; r.espera && n < 12; n++) {
        for (let s = r.espera.segundos; s > 0; s--) {
          setFalta(s)
          await new Promise((f) => setTimeout(f, 1000))
          if (vez.current !== minha) return
        }
        setFalta(0)
        r = await buscarFora('empresas.buscar', { pedido: r.espera.pedido })
      }
      if (vez.current !== minha) return
      if (r.espera) throw new Error('A lista pública está demorando demais. Tente um lugar menor')
      setL((x) => {
        const tem = new Set(mais ? x?.map((e) => e.cnpj) : [])
        return [...(mais ? (x ?? []) : []), ...r.empresas.filter((e) => !tem.has(e.cnpj))]
      })
      setLidas((x) => x + r.lidas)
      setCursor(r.cursor)
    } catch (e) {
      if (vez.current === minha) dizer((e as Error).message, { mal: true })
    } finally {
      if (vez.current === minha) setIndo(false), setFalta(null)
    }
  }
  const alternar = (id: string, nome: string, ids: number[]) => setRamos((r) => (r.some((x) => x.id === id) ? r.filter((x) => x.id !== id) : [...r, { id, nome, ids }]))
  const temEmail = !!l?.some((e) => e.email)
  const sobram = plano ? Math.max(0, plano.empresas - plano.gasto.empresas) : 0
  const mudarFonte = (f: 'aberta' | 'casa') => { vez.current++; setFonte(f); setL(null); setSel(new Set()); setIndo(false); setFalta(null); setCursor(null); setContinua(null) }
  const vistas = l?.filter((e) => (!so.celular || e.celular) && (!so.email || !temEmail || e.email) && (!so.semMei || !e.mei) && (!so.novas || !e.ja)) ?? []
  const livres = vistas.filter((e) => !e.ja)
  const marcar = (cnpj: string) => setSel((s) => { const n = new Set(s); n.has(cnpj) ? n.delete(cnpj) : n.add(cnpj); return n })
  return (
    <div className="pilha">
      <Bloco className="garimpo">
        {plano?.casa && (
          <div className="campo">
            <span>Onde buscar</span>
            <Opcoes rotulo="Onde buscar" valor={fonte} aoMudar={mudarFonte} opcoes={[{ id: 'aberta', nome: 'Gratuita, sem e-mail' }, { id: 'casa', nome: 'Completa, com e-mail e celular' }]} />
          </div>
        )}
        <div className="campo">
          <span>Ramo</span>
          <div className="ramos grandes">
            {RAMOS_COMUNS.map(([n, ids]) => <button key={n} type="button" aria-pressed={ramos.some((r) => r.id === n)} onClick={() => alternar(n, n, ids)}><Icone nome={iconeDoRamo(n)} t={34} />{n}</button>)}
            {ramos.filter((r) => !RAMOS_COMUNS.some(([n]) => n === r.id)).map((r) => <button key={r.id} type="button" aria-pressed onClick={() => alternar(r.id, r.nome, r.ids)}><Icone nome={iconeDoRamo(r.nome)} t={34} />{r.nome}</button>)}
          </div>
        </div>
        <div className="garimpo-linha">
          <div className="campo ramo-busca">
            <span id="outro-ramo">Outro ramo</span>
            <input className="entrada" aria-labelledby="outro-ramo" placeholder="Padaria, gráfica, laboratório" value={t} onChange={(e) => setT(e.target.value)} />
            {t.trim().length >= 3 && ls && (
              <ul className="sugestoes">
                {achados.map(([id, n]) => <li key={id}><button type="button" onClick={() => { alternar(String(id), n, [id]); setT('') }}>{n}</button></li>)}
                {!achados.length && <li className="q">Nenhum ramo com esse nome</li>}
              </ul>
            )}
          </div>
          <Campo nome="Estado"><select className="entrada" value={uf} onChange={(e) => { setUf(e.target.value); setCidade('') }}>{UFS.map((u) => <option key={u}>{u}</option>)}</select></Campo>
          <Campo nome="Cidade"><input className="entrada" list="cidades" placeholder="Estado inteiro" value={cidade} onChange={(e) => setCidade(e.target.value)} /></Campo>
          <datalist id="cidades">{cidades.map((c) => <option key={c[0]} value={c[1]} />)}</datalist>
          <button type="button" className="botao principal" disabled={!ramos.length || indo} onClick={() => buscar(false)}><Icone nome="busca" t={18} />{indo && !l ? 'Buscando' : 'Buscar empresas'}</button>
        </div>
        {fonte === 'casa' ? (
          <>
            <div className="acoes" style={{ gap: '10px 22px' }}>
              {([['comEmail', 'Só com e-mail'], ['celular', 'Só com celular'], ['semContador', 'Sem e-mail de contador'], ['semMei', 'Sem MEI'], ['novas', 'Abertas há menos de 90 dias']] as const).map(([k, n]) => <label key={k} className="marcar"><input type="checkbox" checked={quer[k]} onChange={(e) => { setQuer({ ...quer, [k]: e.target.checked }); setContinua(null) }} />{n}</label>)}
              <label className="marcar">Trazer até <select className="entrada curta" value={quantas} onChange={(e) => setQuantas(Number(e.target.value))}>{[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}</select></label>
            </div>
            <p className="q">Cada empresa trazida gasta 1 do plano. {sobram ? `Restam ${inteiro(sobram)} neste mês.` : 'As deste mês acabaram.'} Quem já está no seu banco não entra de novo. Dados da Casa dos Dados.</p>
          </>
        ) : <p className="q">Dados abertos da Receita Federal, pela Minha Receita. Saem daqui só o ramo e o lugar.</p>}
      </Bloco>
      {indo && (
        <div className="bloco esperando" data-cheio="geral" role="status">
          <Icone nome="busca" t={96} monta />
          <strong className="cartaz">Procurando</strong>
          <p>{fonte === 'casa' ? 'Consultando a Casa dos Dados.' : falta === null ? 'Enviando a busca.' : falta ? `Buscas grandes entram em uma fila pública. Confiro de novo em ${falta} s.` : 'Conferindo se ficou pronto.'}</p>
        </div>
      )}
      {l && (
        <Bloco titulo={plural(vistas.length, 'empresa para procurar', 'empresas para procurar')} lado={<span className="q">{fonte === 'casa' ? `${plural(lidas, 'empresa trazida', 'empresas trazidas')}${resta ? `, há mais ${inteiro(resta)}` : ''}` : `${inteiro(lidas)} registros lidos, só ativas com contato`}</span>}>
          <div className="acoes" style={{ gap: '10px 22px', marginBottom: 14 }}>
            {([['celular', 'Com celular'], ['email', 'Com e-mail'], ['semMei', 'Sem MEI'], ['novas', 'Esconder quem já está no banco']] as const).filter(([k]) => k !== 'email' || temEmail).map(([k, n]) => <label key={k} className="marcar"><input type="checkbox" checked={so[k]} onChange={(e) => setSo({ ...so, [k]: e.target.checked })} />{n}</label>)}
          </div>
          {vistas.length ? (
            <div className="rola">
              <table className="tabela">
                <thead><tr><th style={{ width: 34 }}><input type="checkbox" className="caixa" aria-label="Marcar todas" checked={livres.length > 0 && livres.every((e) => sel.has(e.cnpj))} onChange={(e) => setSel(e.target.checked ? new Set(livres.slice(0, 500).map((x) => x.cnpj)) : new Set())} /></th><th>Empresa</th><th>Contato</th><th>Lugar</th><th>Porte</th><th>Aberta em</th><th aria-label="Ficha" /></tr></thead>
                <tbody>
                  {vistas.slice(0, 300).map((e) => (
                    <tr key={e.cnpj} data-abre data-marcada={sel.has(e.cnpj) || undefined} onClick={(x) => { if (!(x.target as HTMLElement).closest('input') && !getSelection()?.toString()) setFicha(e) }}>
                      <td><input type="checkbox" className="caixa" aria-label={`Marcar ${e.empresa}`} disabled={e.ja} checked={sel.has(e.cnpj)} onChange={() => marcar(e.cnpj)} /></td>
                      <td><span className="empresa-linha"><Icone nome={iconeDoRamo(e.segmento)} t={34} /><span><span className="nome-linha">{e.empresa}</span><small>{e.segmento}</small></span></span></td>
                      <td>{e.telefone || 'Sem telefone'}<small>{e.email || e.contato}</small></td>
                      <td>{e.cidade}, {e.uf}<small>{e.endereco}</small></td>
                      <td>{e.porte}</td>
                      <td>{e.ja ? 'Já no banco' : e.aberta_em?.slice(0, 4) ?? ''}</td>
                      <td><button type="button" className="botao menor" aria-label={`Ver a ficha de ${e.empresa}`} onClick={(x) => { x.stopPropagation(); setFicha(e) }}>Ver ficha</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="apoio">Nenhuma empresa passou nos filtros. Desmarque um deles ou busque mais.</p>}
          {(cursor || continua) && <button type="button" className="botao mais" disabled={indo} onClick={() => buscar(true)}>{continua ? `Trazer mais ${Math.min(quantas, resta)}` : 'Buscar mais'}</button>}
        </Bloco>
      )}
      <Ficha empresa={ficha} marcada={!!ficha && sel.has(ficha.cnpj)} aoMarcar={() => ficha && marcar(ficha.cnpj)} aoFechar={() => setFicha(null)} />
      {sel.size > 0 && (
        <div className="bandeja" data-cheio="geral">
          <strong>{plural(sel.size, 'empresa marcada', 'empresas marcadas')}</strong>
          <div className="bandeja-quem"><ParaQuem valor={para} aoMudar={setPara} /></div>
          <button type="button" className="botao principal" disabled={guardar.indo} onClick={() => guardar.rodar({ cnpjs: [...sel], para })}><Icone nome="leads" t={18} />Guardar no banco</button>
        </div>
      )}
    </div>
  )
}
