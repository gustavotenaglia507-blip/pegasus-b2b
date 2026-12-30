import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ALCANCES, NOME_ALCANCE, podeResponderA } from '../../shared/hierarquia.ts'
import { plural, porcento } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { useArraste } from '../kit/arraste.ts'
import { Abas, Abertura, Campo, Gaveta, Medida, Pronto, Rosto, useParam } from '../kit/pecas.tsx'
import { Icone } from '../marca/icone.tsx'
import { Entregue, NovaPessoa } from './pessoa.tsx'

type D = Resposta<'hierarquia'>
type P = D['pessoas'][number]
type C = D['cargos'][number]
export default function Hierarquia() {
  const [aba, setAba] = useParam('aba')
  const [novo, setNovo] = useState(false)
  const [entregue, setEntregue] = useState<{ nome: string; senha: string } | null>(null)
  const q = useVer('hierarquia')
  const d = q.data
  const niveis = new Set(d?.pessoas.map((p) => p.nivel)).size
  return (
    <>
      <Abertura titulo="Hierarquia" icone="hierarquia" frase={d && <><strong>{plural(d.pessoas.length, 'pessoa', 'pessoas')}</strong> em {plural(niveis, 'nível', 'níveis')}. {d.gere && 'Arraste uma pessoa até outra para mudar o gestor.'}</>}>
        {d?.gere && <button type="button" className="botao principal" onClick={() => setNovo(true)}><Icone nome="mais" t={16} />Cadastrar pessoa</button>}
      </Abertura>
      <Abas valor={aba || 'arvore'} aoMudar={(v) => setAba(v === 'arvore' ? null : v)} abas={[{ id: 'arvore', nome: 'Organograma', icone: 'hierarquia' }, { id: 'cargos', nome: 'Cargos e acessos', icone: 'cadeado' }]} />
      <Pronto q={q}>{(d) => (aba === 'cargos' ? <Cargos d={d} /> : <Arvore d={d} />)}</Pronto>
      <NovaPessoa aberta={novo} aoFechar={() => setNovo(false)} aoCriar={(x) => { setNovo(false); setEntregue(x) }} />
      <Entregue x={entregue} aoFechar={() => setEntregue(null)} />
    </>
  )
}
/** Em tela estreita o organograma rola para os lados: começa por quem está no topo. */
const meio = (x: HTMLElement | null) => void (x && (x.scrollLeft = (x.scrollWidth - x.clientWidth) / 2))
function Arvore({ d }: { d: D }) {
  const mudar = useFazer('pessoa.editar')
  const religar = useFazer('pessoa.religar')
  const filhos = useMemo(() => {
    const m = new Map<number | null, P[]>()
    const ids = new Set(d.pessoas.map((p) => p.id))
    for (const p of d.pessoas) {
      const g = p.gestor_id && ids.has(p.gestor_id) ? p.gestor_id : null
      m.set(g, [...(m.get(g) ?? []), p])
    }
    return m
  }, [d])
  const cabe = (quem: number, alvo: number) => quem !== alvo && podeResponderA(d.pessoas, quem, alvo) && d.pessoas.find((p) => p.id === quem)?.gestor_id !== alvo
  const { levando, sobre, pegar } = useArraste({ pode: (quem, alvo) => cabe(quem, Number(alvo)), aoSoltar: (quem, alvo) => mudar.rodar({ id: quem, gestor_id: Number(alvo) }) })
  const no = (p: P) => {
    const f = filhos.get(p.id) ?? []
    const folhas = f.length > 0 && f.every((x) => !filhos.has(x.id))
    return (
      <li key={p.id}>
        <Link
          to={`/equipe/${p.id}`}
          className="no"
          data-cheio={p.nivel === 1 ? 'geral' : p.nivel === 2 ? 'rh' : undefined}
          data-nivel={p.nivel}
          {...(p.gere ? pegar(p.id) : { draggable: false })}
          data-solto={p.gere || undefined}
          data-alvo={p.id}
          data-levando={levando === p.id || undefined}
          data-pode={(levando !== null && cabe(levando, p.id)) || undefined}
          data-sobre={sobre === String(p.id) || undefined}
        >
          <span className="pessoa"><Rosto nome={p.nome} tamanho={40} neutro={p.nivel === 1} /><span><span className="nome-linha">{p.nome}</span><small>{p.cargo}</small></span></span>
          {p.parte !== null && <span className="no-meta"><Medida fina parte={p.parte} rotulo={`Meta de ${p.nome}`} /><strong className={p.atras ? 'ruim' : ''}>{porcento(p.parte)}</strong></span>}
        </Link>
        {f.length > 0 && <ul className={folhas ? 'folhas' : ''}>{f.map(no)}</ul>}
      </li>
    )
  }
  return (
    <>
      <div className="arvore" data-rola ref={meio}><ul>{(filhos.get(null) ?? []).map(no)}</ul></div>
      <p className="q" style={{ marginTop: 14 }}>Porcentagem da meta do mês.</p>
      {d.inativos.length > 0 && (
        <section className="bloco" style={{ marginTop: 16 }}>
          <header><h2>Fora da equipe</h2></header>
          <ul className="linhas">{d.inativos.map((p) => <li key={p.id}><span className="pessoa"><Rosto nome={p.nome} tamanho={32} neutro /><span>{p.nome}<small>{p.cargo}</small></span></span><button type="button" className="botao menor" disabled={religar.indo} onClick={() => religar.rodar({ id: p.id })}>Trazer de volta</button></li>)}</ul>
        </section>
      )}
    </>
  )
}

const PODERES = [['gere_pessoas', 'Cuida da equipe', 'Cadastra, muda metas, cargo e gestor de quem está abaixo, e cria missões.'], ['distribui_leads', 'Distribui leads', 'Passa leads entre pessoas, vê os sem dono e muda a cadência.'], ['publica_avisos', 'Agenda avisos', 'Manda avisos com hora marcada para quem enxerga.']] as const
const VAZIO: Omit<C, 'id' | 'n'> & { id?: number } = { nome: '', nivel: 4, alcance: 'proprio', gere_pessoas: 0, publica_avisos: 0, distribui_leads: 0 }
function Cargos({ d }: { d: D }) {
  const [f, setF] = useState<typeof VAZIO | null>(null)
  const salvar = useFazer('cargo.salvar', () => setF(null))
  const apagar = useFazer('cargo.apagar', () => setF(null))
  useEffect(() => setF(null), [d.mudaCargos])
  const usado = d.cargos.find((c) => c.id === f?.id)?.n ?? 0
  return (
    <>
      <div className="bloco">
        <div className="rola">
          <table className="tabela cargos">
            <thead><tr><th>Cargo</th><th>Enxerga</th>{PODERES.map(([k, n]) => <th key={k}>{n}</th>)}<th className="num">Pessoas</th>{d.mudaCargos && <th />}</tr></thead>
            <tbody>
              {d.cargos.map((c) => (
                <tr key={c.id}>
                  <td><span className="nome-linha">{c.nome}</span><small>Nível {c.nivel}</small></td>
                  <td>{NOME_ALCANCE[c.alcance]}</td>
                  {PODERES.map(([k]) => <td key={k}>{c[k] ? 'Sim' : <span className="apoio">Não</span>}</td>)}
                  <td className="num">{c.n}</td>
                  {d.mudaCargos && <td className="num"><button type="button" className="botao menor" onClick={() => setF(c)}>Mudar</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {d.mudaCargos && <button type="button" className="botao mais" onClick={() => setF(VAZIO)}>Novo cargo</button>}
      </div>
      <Gaveta aberta={!!f} aoFechar={() => setF(null)} setor="rh" titulo={f?.id ? `Cargo ${f.nome}` : 'Novo cargo'} frase="Vale na hora para todos que têm este cargo." pe={<><button form="cargo" className="botao principal" disabled={salvar.indo}>Salvar cargo</button>{f?.id && !usado && <button type="button" className="botao" onClick={() => apagar.rodar({ id: f.id! })}>Apagar</button>}</>}>
        {f && (
          <form id="cargo" className="pilha" onSubmit={(e) => { e.preventDefault(); salvar.rodar(f) }}>
            <Campo nome="Nome"><input className="entrada" required autoFocus data-foco maxLength={40} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Campo>
            <Campo nome="Nível" dica="1 é a direção. Quem tem número menor cuida de quem tem número maior."><input className="entrada" type="number" min={1} max={9} value={f.nivel} onChange={(e) => setF({ ...f, nivel: Number(e.target.value) })} /></Campo>
            <fieldset className="escolhas"><legend className="rotulo">O que enxerga</legend>{ALCANCES.map((a) => <label key={a} data-sim={f.alcance === a || undefined}><input type="radio" name="alcance" className="so-leitor" checked={f.alcance === a} onChange={() => setF({ ...f, alcance: a })} /><strong>{NOME_ALCANCE[a]}</strong><span className="q">{{ proprio: 'Leads, negócios e números dela mesma.', equipe: 'Os dela e os de todos abaixo, em qualquer nível.', empresa: 'Todos os dados, de todos os funcionários.' }[a]}</span></label>)}</fieldset>
            <fieldset className="escolhas"><legend className="rotulo">O que pode fazer</legend>{PODERES.map(([k, n, t]) => <label key={k} className="marcar"><input type="checkbox" checked={!!f[k]} onChange={(e) => setF({ ...f, [k]: Number(e.target.checked) })} /><span><strong>{n}</strong><span className="q">{t}</span></span></label>)}</fieldset>
          </form>
        )}
      </Gaveta>
    </>
  )
}
