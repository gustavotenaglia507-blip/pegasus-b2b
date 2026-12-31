/** Buscar empresas reais e ativas nos dados abertos do CNPJ, com filtros que respondem na hora. */
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { RAMOS_COMUNS, UFS } from '../../shared/comercial.ts'
import { comAno, hoje } from '../../shared/datas.ts'
import { CAPITAIS, COM_CONTATO, type Filtros, IDADES, type Molde, PORTES_BUSCA, SEM_FILTRO, TRACOS, parecenca, passa, quantosFiltros } from '../../shared/filtros.ts'
import { inteiro, plural, reaisCurto, semAcento } from '../../shared/numeros.ts'
import { buscarFora, cliente, useFazer, useVer } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { Bloco, Campo, Opcoes } from '../kit/pecas.tsx'
import { Icone, type NomeIcone, iconeDoRamo } from '../marca/icone.tsx'
import { Ficha } from './ficha.tsx'
import { ParaQuem } from './leads.tsx'

type Achada = Awaited<ReturnType<typeof buscarFora<'empresas.buscar'>>>['empresas'][number]
type Lugar = [number, string, string]
type Ramo = { id: string; nome: string; ids: number[] }
type Pedido = { ramos: Ramo[]; uf: string; cidades: Lugar[]; secundaria: boolean }
let listas: Promise<{ cidades: Lugar[]; ramos: [number, string][] }> | null = null
const carregarListas = () => (listas ??= Promise.all([import('../../shared/cidades.json'), import('../../shared/atividades.json')]).then(([c, a]) => ({ cidades: c.default as unknown as Lugar[], ramos: a.default as unknown as [number, string][] })))
/** Com filtro apertado, a busca gratuita segue lendo páginas até juntar isto ou parar no limite. */
const BASTAM = 30
const PAGINAS = 4
const ORDENS = { molde: 'Mais parecidas', fonte: 'Ordem da Receita', novas: 'Mais novas', antigas: 'Mais antigas', capital: 'Maior capital', nome: 'Nome' }

export function Garimpo({ molde, largar }: { molde: Molde | null; largar: () => void }) {
  const base = hoje()
  const [ls, setLs] = useState<Awaited<ReturnType<typeof carregarListas>> | null>(null)
  const [ramos, setRamos] = useState<Ramo[]>([])
  const [t, setT] = useState('')
  const [uf, setUf] = useState('SP')
  const [cidades, setCidades] = useState<Lugar[]>([])
  const [cidade, setCidade] = useState('')
  const [f, setF] = useState<Filtros>(SEM_FILTRO)
  const [soNovas, setSoNovas] = useState(true)
  const [ordem, setOrdem] = useState<keyof typeof ORDENS>(molde ? 'molde' : 'fonte')
  const [l, setL] = useState<Achada[] | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [lidas, setLidas] = useState(0)
  const [falta, setFalta] = useState<number | null>(null)
  const [indo, setIndo] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [para, setPara] = useState('roda')
  const plano = useVer('plano').data
  // com a chave, a completa é a padrão: traz muito mais telefone. Sem saldo no plano, volta para a gratuita
  const [escolhida, setFonte] = useState<'aberta' | 'casa' | null>(null)
  const fonte = escolhida ?? (plano?.casa && plano.empresas > plano.gasto.empresas ? 'casa' : 'aberta')
  const [quantas, setQuantas] = useState(25)
  const [continua, setContinua] = useState<string | null>(null)
  const [resta, setResta] = useState(0)
  const [ficha, setFicha] = useState<Achada | null>(null)
  /** O que foi pedido de verdade: mudar ramo ou lugar depois pede outra busca; mudar filtro, não. */
  const [pedido, setPedido] = useState<{ chave: string; filtros: Filtros } | null>(null)
  const vez = useRef(0)
  const lista = useRef<HTMLDivElement>(null)
  const filtroAgora = useRef(f)
  filtroAgora.current = f
  const chaveDe = (p: Pedido) => JSON.stringify([p.ramos.map((r) => r.id), p.uf, p.cidades.map((c) => c[0]), p.secundaria])
  const agora: Pedido = { ramos, uf, cidades, secundaria: f.secundaria }

  const guardar = useFazer('empresas.guardar', () => {
    setL((x) => x && x.map((e) => (sel.has(e.cnpj) ? { ...e, ja: true } : e)))
    setSel(new Set())
  })
  const buscar = async (mais: boolean, p: Pedido = agora, filtros: Filtros = f) => {
    const minha = ++vez.current
    const parou = () => vez.current !== minha
    const pede = { ramos: [...new Set(p.ramos.flatMap((x) => x.ids))].slice(0, 20), uf: p.uf, cidades: p.cidades.map((c) => c[0]) }
    setIndo(true)
    setPedido({ chave: chaveDe(p), filtros })
    if (!mais) setL(null), setSel(new Set()), setLidas(0), setContinua(null), setCursor(null)
    try {
      if (fonte === 'casa') {
        setFonte('casa')
        const r = await buscarFora('empresas.completas', { ...pede, filtros, quantas, continua: mais && continua ? continua : undefined })
        void cliente.invalidateQueries({ queryKey: ['plano'] })
        if (parou()) return
        setL((x) => [...(mais ? (x ?? []) : []), ...r.empresas])
        setLidas((x) => x + r.empresas.length)
        setContinua(r.continua)
        setResta(r.resta)
        return
      }
      const tem = new Set(mais ? l?.map((e) => e.cnpj) : [])
      let onde = mais ? cursor : null
      let boas = 0
      for (let pagina = 0; pagina < PAGINAS; pagina++) {
        let r = await buscarFora('empresas.buscar', { ...pede, secundaria: p.secundaria, cursor: onde })
        for (let n = 0; r.espera && n < 12; n++) {
          for (let s = r.espera.segundos; s > 0; s--) {
            setFalta(s)
            await new Promise((ok) => setTimeout(ok, 1000))
            if (parou()) return
          }
          setFalta(0)
          r = await buscarFora('empresas.buscar', { pedido: r.espera.pedido })
        }
        if (parou()) return
        if (r.espera) throw new Error('A lista pública está demorando demais. Tente um lugar menor')
        const novas = r.empresas.filter((e) => !tem.has(e.cnpj) && tem.add(e.cnpj))
        boas += novas.filter((e) => !e.ja && passa(e, filtroAgora.current, base)).length
        setL((x) => [...(x ?? []), ...novas])
        setLidas((x) => x + r.lidas)
        setCursor((onde = r.cursor))
        setFalta(null)
        if (!onde || boas >= BASTAM) break
      }
    } catch (e) {
      if (!parou()) dizer((e as Error).message, { mal: true })
    } finally {
      if (!parou()) setIndo(false), setFalta(null)
    }
  }
  useEffect(() => {
    let vivo = true
    void carregarListas().then((x) => {
      if (vivo) setLs(x)
    })
    return () => { vivo = false; vez.current++ }
  }, [])
  const jaPartiu = useRef(false)
  const jaPediuContato = useRef(false)
  useEffect(() => {
    if (!plano || jaPediuContato.current) return
    jaPediuContato.current = true
    if (fonte === 'casa' && !molde) setF(COM_CONTATO)
  }, [plano])
  useEffect(() => {
    const x = ls
      if (!x || !plano || !molde || jaPartiu.current) return
      jaPartiu.current = true
      const comum = RAMOS_COMUNS.find(([, ids]) => molde.cnaes.every((c) => ids.includes(c)))
      const p: Pedido = {
        ramos: [comum ? { id: comum[0], nome: comum[0], ids: comum[1] } : { id: molde.ramo, nome: molde.ramo, ids: molde.cnaes }],
        uf: (UFS as readonly string[]).includes(molde.uf) ? molde.uf : 'SP',
        cidades: x.cidades.filter((c) => c[2] === molde.uf && molde.cidades.some((m) => semAcento(m) === semAcento(c[1]))),
        secundaria: false,
      }
      // a paga já traz parecidas: mesmo porte, e só a matriz se o modelo não for filial, para não vir uma rede inteira
      const filtros: Filtros = fonte === 'casa' ? { ...COM_CONTATO, portes: molde.porte ? [molde.porte] : [], unidade: molde.filial ? 'filial' : 'matriz' } : f
      setRamos(p.ramos), setUf(p.uf), setCidades(p.cidades), setF(filtros)
      void buscar(false, p, filtros)
  }, [ls, plano])

  const achados = useMemo(() => {
    const s = semAcento(t.trim())
    return s.length < 3 || !ls ? [] : ls.ramos.filter(([, n]) => semAcento(n).includes(s)).slice(0, 8)
  }, [t, ls])
  const cidadesAchadas = useMemo(() => {
    const s = semAcento(cidade.trim())
    if (s.length < 2 || !ls) return []
    const tem = ls.cidades.filter((c) => c[2] === uf && !cidades.some((x) => x[0] === c[0]) && semAcento(c[1]).includes(s))
    return tem.sort((a, b) => Number(semAcento(b[1]).startsWith(s)) - Number(semAcento(a[1]).startsWith(s))).slice(0, 8)
  }, [cidade, cidades, ls, uf])
  const alternar = (r: Ramo) => setRamos((x) => (x.some((y) => y.id === r.id) ? x.filter((y) => y.id !== r.id) : [...x, r]))
  const porCidade = (c: Lugar) => { setCidades((x) => (x.length < 10 ? [...x, c] : x)); setCidade('') }
  // a gratuita não tem e-mail: um filtro de e-mail ligado esconderia tudo
  const mudarFonte = (x: 'aberta' | 'casa') => { setF(x === 'casa' ? { ...f, fone: 'celular', comEmail: true, semContador: true, comSocio: false } : { ...f, comEmail: false, semContador: false }); vez.current++; setFonte(x); setL(null); setSel(new Set()); setIndo(false); setFalta(null); setCursor(null); setContinua(null); setPedido(null) }

  // na completa, a própria fonte já filtrou; aqui só aperta o que mudou depois
  const filtra = fonte === 'aberta' || pedido?.filtros !== f
  const temEmail = fonte === 'casa' || !!l?.some((e) => e.email)
  const { vistas, semelhanca } = useMemo(() => {
    const v = (l ?? []).filter((e) => (!soNovas || !e.ja) && (!filtra || passa(e, f, base)))
    // dentro de uma cidade só, ser da mesma cidade não diz nada; em cidade escolhida à parte, também não
    const daCidade = molde && cidades.length !== 1 && (!cidades.length || cidades.some((c) => molde.cidades.some((m) => semAcento(m) === semAcento(c[1]))))
    const m = molde && { ...molde, cidades: daCidade ? molde.cidades : [], bairro: cidades.some((c) => molde.cidades.some((x) => semAcento(x) === semAcento(c[1]))) ? molde.bairro : null }
    const s = new Map(m ? v.map((e) => [e.cnpj, parecenca(m, e, base)]) : [])
    const n = (e: Achada) => s.get(e.cnpj)?.iguais.length ?? 0
    const por: Record<keyof typeof ORDENS, ((a: Achada, b: Achada) => number) | null> = {
      fonte: null,
      molde: (a, b) => n(b) - n(a),
      novas: (a, b) => (b.aberta_em ?? '').localeCompare(a.aberta_em ?? ''),
      antigas: (a, b) => (a.aberta_em ?? '9').localeCompare(b.aberta_em ?? '9'),
      capital: (a, b) => (b.capital ?? -1) - (a.capital ?? -1),
      nome: (a, b) => a.empresa.localeCompare(b.empresa),
    }
    return { vistas: por[ordem] ? v.sort(por[ordem]!) : v, semelhanca: s }
  }, [l, f, soNovas, ordem, molde, cidades, filtra, base])
  const livres = vistas.filter((e) => !e.ja)
  const marcar = (cnpj: string) => setSel((s) => { const n = new Set(s); n.has(cnpj) ? n.delete(cnpj) : n.add(cnpj); return n })
  const sobram = plano ? Math.max(0, plano.empresas - plano.gasto.empresas) : 0
  useEffect(() => { if (indo && !l) lista.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }) }, [indo])
  const outra = !!l && pedido?.chave !== chaveDe(agora)
  const comparaAlgo = [...semelhanca.values()].some((s) => s.de > 0)

  return (
    <div className="pilha">
      {molde && (
        <div className="molde" data-cheio="vendas">
          <Icone nome={iconeDoRamo(molde.ramo)} t={76} />
          <div><small>{molde.nome === molde.ramo ? 'Procurando mais' : 'Procurando iguais a'}</small><strong>{molde.nome}</strong><p>{[molde.nome !== molde.ramo && molde.ramo, molde.porte && PORTES_BUSCA.find((p) => p.id === molde.porte)?.nome, molde.aberta_em && `desde ${molde.aberta_em.slice(0, 4)}`, molde.capital && `capital de ${reaisCurto(molde.capital * 100)}`, molde.bairro, molde.cidades.join(', ')].filter(Boolean).join(', ')}</p></div>
          <button type="button" className="botao" onClick={largar}>Buscar sem modelo</button>
        </div>
      )}
      <Bloco className="garimpo">
        {plano?.casa && (
          <div className="campo">
            <span>Onde buscar</span>
            <Opcoes rotulo="Onde buscar" valor={fonte} aoMudar={mudarFonte} opcoes={[{ id: 'casa', nome: 'Completa, com e-mail e celular' }, { id: 'aberta', nome: 'Gratuita, com poucos telefones' }]} />
          </div>
        )}
        <div className="campo">
          <span>Ramo</span>
          <div className="ramos grandes">
            {RAMOS_COMUNS.map(([n, ids]) => <button key={n} type="button" aria-pressed={ramos.some((r) => r.id === n)} onClick={() => alternar({ id: n, nome: n, ids })}><Icone nome={iconeDoRamo(n)} t={34} />{n}</button>)}
            {ramos.filter((r) => !RAMOS_COMUNS.some(([n]) => n === r.id)).map((r) => <button key={r.id} type="button" aria-pressed onClick={() => alternar(r)}><Icone nome={iconeDoRamo(r.nome)} t={34} />{r.nome}</button>)}
          </div>
        </div>
        <div className="garimpo-linha">
          <Sugere nome="Outro ramo" dica="Padaria, gráfica, laboratório" valor={t} aoMudar={setT} minimo={3} pronto={!!ls} vazio="Nenhum ramo com esse nome" itens={achados.map(([id, n]) => ({ id, nome: n, escolher: () => { alternar({ id: String(id), nome: n, ids: [id] }); setT('') } }))} />
          <Campo nome="Estado"><select className="entrada" value={uf} onChange={(e) => { setUf(e.target.value); setCidades([]); setCidade('') }}>{UFS.map((u) => <option key={u}>{u}</option>)}</select></Campo>
          <Sugere nome="Cidades" dica={cidades.length ? 'Somar outra cidade' : 'Estado inteiro'} valor={cidade} aoMudar={setCidade} minimo={2} pronto={!!ls} vazio={`Nenhuma cidade com esse nome em ${uf}`} itens={cidadesAchadas.map((c) => ({ id: c[0], nome: c[1], escolher: () => porCidade(c) }))} />
          <button type="button" className="botao principal" disabled={!ramos.length || indo} onClick={() => (cidade.trim() ? dizer('Escolha a cidade na lista ou apague o campo', { mal: true }) : buscar(false))}><Icone nome="busca" t={18} />{indo && !l ? 'Buscando' : 'Buscar empresas'}</button>
        </div>
        {cidades.length > 0 && <div className="ramos escolhidas">{cidades.map((c) => <button key={c[0]} type="button" aria-pressed aria-label={`Tirar ${c[1]}`} onClick={() => setCidades(cidades.filter((x) => x !== c))}>{c[1]}<Icone nome="perdido" t={11} /></button>)}</div>}

        <Peneira f={f} setF={(x) => { setF(x); setContinua(null) }} l={fonte === 'aberta' ? l : null} soNovas={soNovas} setSoNovas={setSoNovas} casa={fonte === 'casa'} temEmail={temEmail} base={base} />

        {fonte === 'casa' ? (
          <p className="q">Trazer até <select className="entrada curta" aria-label="Quantas empresas trazer" value={quantas} onChange={(e) => setQuantas(Number(e.target.value))}>{[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}</select> por vez. Cada empresa trazida gasta 1 do plano. {sobram ? `Restam ${inteiro(sobram)} neste mês.` : 'As deste mês acabaram.'} Quem já está no seu banco não entra de novo. Dados da Casa dos Dados.</p>
        ) : <p className="q">Dados abertos da Receita Federal, pela Minha Receita. Saem daqui só o ramo e o lugar; os filtros rodam no seu sistema.</p>}
      </Bloco>
      <div ref={lista} className="pilha garimpo-alvo">
      {indo && (
        <div className="bloco esperando" data-cheio="geral" role="status">
          <Icone nome="busca" t={96} monta />
          <strong className="cartaz">Procurando</strong>
          <p>{fonte === 'casa' ? 'Consultando a Casa dos Dados.' : `${l?.length ? `${plural(vistas.length, 'empresa passou', 'empresas passaram')} nos filtros até agora. ` : ''}${falta === null ? 'Enviando a busca.' : falta ? `Buscas grandes entram em uma fila pública. Confiro de novo em ${falta} s.` : 'Conferindo se ficou pronto.'}`}</p>
        </div>
      )}
      {l && (
        <Bloco
          titulo={plural(vistas.length, 'empresa para procurar', 'empresas para procurar')}
          lado={<span className="acoes"><span className="q">{fonte === 'casa' ? `${plural(lidas, 'empresa trazida', 'empresas trazidas')}${resta ? `, há mais ${inteiro(resta)}` : ''}` : `${inteiro(lidas)} registros lidos, só ativas com contato`}</span><select className="entrada curta" aria-label="Ordem" value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)}>{Object.entries(ORDENS).filter(([k]) => molde || k !== 'molde').map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></span>}
        >
          {outra && <p className="mudou">Você mudou o ramo ou o lugar. <button type="button" className="elo" disabled={!ramos.length || indo} onClick={() => buscar(false)}>Buscar de novo</button></p>}
          {vistas.length ? (
            <div className="rola">
              <table className="tabela">
                <thead><tr><th style={{ width: 34 }}><input type="checkbox" className="caixa" aria-label="Marcar todas" checked={livres.length > 0 && livres.every((e) => sel.has(e.cnpj))} onChange={(e) => setSel(e.target.checked ? new Set(livres.slice(0, 500).map((x) => x.cnpj)) : new Set())} /></th><th>Empresa</th>{comparaAlgo && <th>Igual em</th>}<th>Contato</th><th>Lugar</th><th>Porte</th><th>Aberta em</th><th aria-label="Ficha" /></tr></thead>
                <tbody>
                  {vistas.slice(0, 300).map((e) => {
                    const s = semelhanca.get(e.cnpj)
                    return (
                      <tr key={e.cnpj} data-abre data-marcada={sel.has(e.cnpj) || undefined} onClick={(x) => { if (!(x.target as HTMLElement).closest('input') && !getSelection()?.toString()) setFicha(e) }}>
                        <td><input type="checkbox" className="caixa" aria-label={`Marcar ${e.empresa}`} disabled={e.ja} checked={sel.has(e.cnpj)} onChange={() => marcar(e.cnpj)} /></td>
                        <td><span className="empresa-linha"><Icone nome={iconeDoRamo(e.segmento)} t={34} /><span><span className="nome-linha">{e.empresa}</span><small>{e.segmento}</small></span></span></td>
                        {comparaAlgo && s && <td className="igual"><span className="igual-penas" aria-label={`${s.iguais.length} de ${s.de}`}>{Array.from({ length: s.de }, (_, i) => <i key={i} data-ok={i < s.iguais.length || undefined} />)}</span><small>{s.iguais.map((x) => TRACOS[x]).join(', ') || 'só no ramo'}</small></td>}
                        <td>{e.telefone || 'Sem telefone'}<small>{e.email || e.contato}</small></td>
                        <td>{e.cidade}, {e.uf}<small>{e.bairro}</small></td>
                        <td>{e.porte || 'Não informado'}{e.capital !== null && <small>capital {reaisCurto(e.capital * 100)}</small>}</td>
                        <td>{e.aberta_em ? comAno(e.aberta_em) : ''}<small>{[e.filial && 'Filial', e.ja && 'Já no banco'].filter(Boolean).join(', ')}</small></td>
                        <td><button type="button" className="botao menor" aria-label={`Ver a ficha de ${e.empresa}`} onClick={(x) => { x.stopPropagation(); setFicha(e) }}>Ver ficha</button></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : !indo && <p className="apoio">{l.length ? 'Nenhuma empresa passou nos filtros. Tire um deles ou busque mais.' : 'Nenhuma empresa ativa com esses filtros nesse ramo e lugar.'}</p>}
          {vistas.length > 300 && <p className="q">Mostrando as 300 primeiras. Use os filtros para diminuir a lista.</p>}
          {(cursor || continua) && !outra && <button type="button" className="botao mais" disabled={indo} onClick={() => buscar(true)}>{continua ? `Trazer mais ${Math.min(quantas, resta)}` : 'Buscar mais'}</button>}
        </Bloco>
      )}
      </div>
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

function Sugere({ nome, dica, valor, aoMudar, minimo, pronto, vazio, itens }: { nome: string; dica: string; valor: string; aoMudar: (v: string) => void; minimo: number; pronto: boolean; vazio: string; itens: { id: number; nome: string; escolher: () => void }[] }) {
  return (
    <div className="campo ramo-busca">
      <span aria-hidden="true">{nome}</span>
      <input className="entrada" aria-label={nome} placeholder={dica} value={valor} onChange={(e) => aoMudar(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && itens[0]) e.preventDefault(), itens[0].escolher(); if (e.key === 'Escape') aoMudar('') }} />
      {valor.trim().length >= minimo && pronto && (
        <ul className="sugestoes">
          {itens.map((i) => <li key={i.id}><button type="button" onClick={i.escolher}>{i.nome}</button></li>)}
          {!itens.length && <li className="q">{vazio}</li>}
        </ul>
      )}
    </div>
  )
}

/** Os filtros. Depois da busca, cada opção mostra quantas das empresas lidas sobrariam com ela. */
function Peneira({ f, setF, l, soNovas, setSoNovas, casa, temEmail, base }: { f: Filtros; setF: (f: Filtros) => void; l: Achada[] | null; soNovas: boolean; setSoNovas: (v: boolean) => void; casa: boolean; temEmail: boolean; base: string }) {
  const n = quantosFiltros(f)
  const contar = useMemo(() => {
    const lista = l?.filter((e) => !soNovas || !e.ja)
    return (m: Partial<Filtros>) => (lista ? lista.filter((e) => passa(e, { ...f, ...m }, base)).length : null)
  }, [l, f, soNovas, base])
  const opcao = (chave: string, nome: string, ligada: boolean, seLigar: Partial<Filtros>, aoClicar: () => void) => {
    const q = ligada ? null : contar(seLigar)
    return <button key={chave} type="button" aria-pressed={ligada} data-zero={q === 0 || undefined} onClick={aoClicar}>{nome}{q !== null && <small>{inteiro(q)}</small>}</button>
  }
  const uma = <K extends 'idade' | 'capital' | 'unidade' | 'imposto' | 'fone'>(k: K, ops: readonly { id: Filtros[K]; nome: string }[]) => ops.map((o) => opcao(String(o.id), o.nome, f[k] === o.id, { [k]: o.id }, () => setF({ ...f, [k]: f[k] === o.id ? '' : o.id })))
  const liga = (k: 'comEmail' | 'semContador' | 'comSocio' | 'secundaria', nome: string) => (k === 'secundaria' ? <button key={k} type="button" aria-pressed={f[k]} onClick={() => setF({ ...f, [k]: !f[k] })}>{nome}</button> : opcao(k, nome, f[k], { [k]: true }, () => setF({ ...f, [k]: !f[k] })))
  return (
    <section className="peneira" aria-label="Filtros">
      <header><h3><Icone nome="filtro" t={26} />Filtros{n > 0 && <b>{n}</b>}</h3>{n > 0 && <button type="button" className="botao limpo menor" onClick={() => setF(SEM_FILTRO)}>Limpar filtros</button>}</header>
      <div className="peneira-grade">
        <Grupo nome="Porte" icone="empresa">{PORTES_BUSCA.map((p) => opcao(p.id, p.nome, f.portes.includes(p.id), { portes: [p.id] }, () => setF({ ...f, portes: f.portes.includes(p.id) ? f.portes.filter((x) => x !== p.id) : [...f.portes, p.id] })))}</Grupo>
        <Grupo nome="Tempo de empresa" icone="relogio">{uma('idade', IDADES)}</Grupo>
        <Grupo nome="Capital" icone="negocio">{uma('capital', CAPITAIS)}</Grupo>
        <Grupo nome="Contato" icone="ligacao">
          {uma('fone', [{ id: 'celular', nome: 'Com celular' }, { id: 'fixo', nome: 'Com fixo' }])}
          {temEmail && liga('comEmail', 'Com e-mail')}
          {temEmail && liga('semContador', 'Sem e-mail de contador')}
          {!casa && liga('comSocio', 'Com nome do dono')}
        </Grupo>
        <Grupo nome="Empresa" icone="lugar">
          {uma('unidade', [{ id: 'matriz', nome: 'Matriz' }, { id: 'filial', nome: 'Filial' }])}
          {uma('imposto', [{ id: 'simples', nome: 'No Simples' }, { id: 'fora', nome: 'Fora do Simples' }])}
        </Grupo>
        <Grupo nome="Alcance da busca" icone="busca">
          {liga('secundaria', 'Incluir quem tem o ramo como segunda atividade')}
          {!casa && <button type="button" aria-pressed={soNovas} onClick={() => setSoNovas(!soNovas)}>Esconder quem já está no banco</button>}
        </Grupo>
      </div>
      <div className="peneira-texto">
        <Campo nome="Bairro"><input className="entrada" placeholder="Centro, Boa Viagem" maxLength={80} value={f.bairro} onChange={(e) => setF({ ...f, bairro: e.target.value })} /></Campo>
        <Campo nome="Nome contém"><input className="entrada" placeholder="Distribuidora, Irmãos" maxLength={80} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Campo>
        <Campo nome="DDD"><input className="entrada" inputMode="numeric" placeholder="11" maxLength={2} value={f.ddd} onChange={(e) => setF({ ...f, ddd: e.target.value.replace(/\D/g, '') })} /></Campo>
      </div>
    </section>
  )
}
const Grupo = ({ nome, icone, children }: { nome: string; icone: NomeIcone; children: ReactNode }) => (
  <div className="peneira-grupo" role="group" aria-label={nome}><span><Icone nome={icone} t={18} />{nome}</span><div className="fichinhas">{children}</div></div>
)
