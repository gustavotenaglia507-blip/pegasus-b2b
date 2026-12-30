import { type CSSProperties, useState } from 'react'
import { useNavigate } from 'react-router'
import { PERIODOS, type Periodo, haQuanto } from '../../shared/datas.ts'
import { inteiro, plural, porcento, reaisCurto } from '../../shared/numeros.ts'
import { type Resposta, useVer } from '../kit/api.ts'
import { useEu } from '../kit/eu.tsx'
import { Tracos } from '../kit/graficos.tsx'
import { Abertura, Medida, Numero, Opcoes, Pronto, Rosto, abrirLinha, useParam } from '../kit/pecas.tsx'
import { Icone } from '../marca/icone.tsx'
import { Entregue, NovaPessoa } from './pessoa.tsx'

type P = Resposta<'equipe'>['pessoas'][number]
const COLUNAS: { id: string; nome: string; v: (p: P) => number }[] = [
  { id: 'meta', nome: 'Meta do mês', v: (p) => p.ritmo.parte },
  { id: 'hoje', nome: 'Últimos 15 dias', v: (p) => p.dias.reduce((s, n) => s + n, 0) },
  { id: 'conversas', nome: 'Conversas', v: (p) => p.conta.conversas },
  { id: 'negocios', nome: 'Negócios', v: (p) => p.negocios },
  { id: 'leads', nome: 'Leads', v: (p) => p.leads },
  { id: 'nivel', nome: 'Nível', v: (p) => p.pontos },
]
export default function Equipe() {
  const eu = useEu()
  const ir = useNavigate()
  const [p, setP] = useParam('periodo')
  const [ordem, setOrdem] = useParam('ordem')
  const [novo, setNovo] = useState(false)
  const [entregue, setEntregue] = useState<{ nome: string; senha: string } | null>(null)
  const periodo = (PERIODOS as readonly string[]).includes(p) ? (p as Periodo) : 'mes'
  const q = useVer('equipe', { periodo })
  const ponta = q.data?.pessoas.filter((x) => x.metaMes > 0 && x.equipe === 0) ?? []
  const atras = ponta.filter((x) => x.ritmo.atras > 0 && x.ritmo.parte < 1).length
  const mudos = ponta.filter((x) => x.hoje === 0).length
  return (
    <>
      <Abertura titulo="Equipe" icone="equipe" frase={q.data && <>{ponta.length ? <><strong>{ponta.length - atras} de {ponta.length}</strong> no ritmo da meta.</> : 'Ninguém tem meta ainda. Ela fica no cadastro de cada pessoa.'} {mudos > 0 && `${plural(mudos, 'pessoa ainda não registrou', 'pessoas ainda não registraram')} contato hoje.`}</>}>
        <Opcoes rotulo="Período" valor={periodo} aoMudar={(v) => setP(v === 'mes' ? null : v)} opcoes={[{ id: 'semana', nome: 'Semana' }, { id: 'mes', nome: 'Mês' }, { id: 'trimestre', nome: 'Trimestre' }]} />
        {eu.pessoas && <button type="button" className="botao principal" onClick={() => setNovo(true)}><Icone nome="mais" t={16} />Cadastrar pessoa</button>}
      </Abertura>
      <Pronto q={q}>
        {(d) => {
          const col = COLUNAS.find((c) => c.id === ordem)
          const time = d.pessoas.filter((x) => x.equipe === 0)
          const lideres = d.pessoas.filter((x) => x.equipe > 0)
          const l = col ? [...time].sort((a, b) => col.v(b) - col.v(a)) : [...time].sort((a, b) => b.ritmo.parte - a.ritmo.parte)
          return (
            <div className="equipe">
              {lideres.length > 0 && (
                <ul className="lideres">
                  {lideres.map((x) => (
                    <li key={x.id}>
                      <button type="button" data-cheio={x.ritmo.atras > 0 && x.ritmo.parte < 1 ? undefined : 'rh'} onClick={() => ir(`/equipe/${x.id}`)}>
                        <span className="pessoa"><Rosto nome={x.nome} tamanho={48} neutro={x.nivel === 1} /><span>{x.nome}<small>{x.cargo}, {plural(x.equipe, 'pessoa', 'pessoas')}</small></span></span>
                        <strong className="cartaz" style={{ '--letras': porcento(x.ritmo.parte).length } as CSSProperties}><Numero v={x.ritmo.parte} como={porcento} /></strong>
                        <span className="lideres-meta">{reaisCurto(x.vendidoMes)} de {reaisCurto(x.metaMes)}{x.ritmo.atras > 0 && x.ritmo.parte < 1 && <b className="ruim">{reaisCurto(x.ritmo.atras)} atrás</b>}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {l.length > 0 && (
                <div>
                  <div className="rola">
                    <table className="tabela tabela-equipe">
                      <thead>
                        <tr>
                          <th>Pessoa</th>
                          {COLUNAS.map((c) => <th key={c.id} className={['meta', 'hoje'].includes(c.id) ? '' : 'num'} aria-sort={(ordem || 'meta') === c.id ? 'descending' : undefined}><button type="button" onClick={() => setOrdem(c.id === 'meta' ? null : c.id)}>{c.nome}</button></th>)}
                          <th>Última atividade</th>
                        </tr>
                      </thead>
                      <tbody>
                        {l.map((x) => (
                          <tr key={x.id} {...abrirLinha(() => ir(`/equipe/${x.id}`))}>
                            <td><span className="pessoa"><Rosto nome={x.nome} tamanho={42} /><span><span className="nome-linha">{x.nome}</span><small>{x.cargo}</small></span></span></td>
                            <td style={{ minWidth: 190 }}>
                              {x.metaMes ? <><span className="meta-linha"><strong>{porcento(x.ritmo.parte)}</strong><span className="q">{reaisCurto(x.vendidoMes)}</span></span><Medida parte={x.ritmo.parte} marca={Math.min(0.995, x.ritmo.esperado / x.metaMes)} rotulo={`Meta de ${x.nome}`} /></> : <span className="apoio">Sem meta</span>}
                            </td>
                            <td><Tracos dias={x.dias} meta={x.meta_dia} /></td>
                            <td className="num">{inteiro(x.conta.conversas)}</td>
                            <td className="num">{x.negocios}</td>
                            <td className="num">{inteiro(x.leads)}</td>
                            <td className="num">{x.nivelJogo}</td>
                            <td className={x.hoje === 0 ? 'apoio' : ''}>{x.ultima ? haQuanto(x.ultima) : 'Nenhuma'}<small>{x.hoje ? `${plural(x.hoje, 'contato', 'contatos')} hoje` : 'Sem contato hoje'}</small></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )
        }}
      </Pronto>
      <NovaPessoa aberta={novo} aoFechar={() => setNovo(false)} aoCriar={(x) => { setNovo(false); setEntregue(x) }} />
      <Entregue x={entregue} aoFechar={() => setEntregue(null)} />
    </>
  )
}
