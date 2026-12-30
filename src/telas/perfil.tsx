import { type CSSProperties, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ETAPAS_LEAD, type EtapaNegocio, etapaNegocio } from '../../shared/comercial.ts'
import { MESES_LONGOS, comAno, curta, diaFalado, haQuanto, mesLongo } from '../../shared/datas.ts'
import { FAIXAS } from '../../shared/jogo.ts'
import { inteiro, plural, porcento, primeiroNome, reais, reaisCurto } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { useEu } from '../kit/eu.tsx'
import { Barras } from '../kit/graficos.tsx'
import { Abas, Bloco, Caixa, Campo, Letras, Medida, Numero, Pronto, Rosto, useParam } from '../kit/pecas.tsx'
import { Icone, type NomeIcone } from '../marca/icone.tsx'
import { Historia } from './historia.tsx'
import { Missoes } from './missoes.tsx'
import { EditarPessoa, Entregue } from './pessoa.tsx'

type D = Resposta<'perfil'>
type Cheio = Extract<D, { completo: true }>
export default function Perfil() {
  const id = Number(useParams().id)
  const q = useVer('perfil', { id })
  const d = q.data?.pessoa.id === id ? q.data : undefined
  return <div className="perfil"><Pronto q={{ ...q, data: d }} altura={600}>{(d) => <Dentro d={d} key={d.pessoa.id} />}</Pronto></div>
}
function Dentro({ d }: { d: D }) {
  const eu = useEu()
  const [aba, setAba] = useParam('aba')
  const [editar, setEditar] = useState(false)
  const [elogio, setElogio] = useState(false)
  const [texto, setTexto] = useState('')
  const [senha, setSenha] = useState<{ nome: string; senha: string } | null>(null)
  const reconhecer = useFazer('pessoa.reconhecer', () => { setElogio(false); setTexto('') })
  const p = d.pessoa
  const j = d.jogo
  const meu = p.id === eu.id
  // quem lidera acompanha a equipe; pontos e nível são de quem está na ponta
  const joga = !d.completo || d.pessoa.alcance === 'proprio' || j.pontos > 0
  useEffect(() => { document.title = `${p.nome} · Pegasus enterprises` }, [p.nome])
  const ganhas = j.conquistas.filter((c) => c.ganhou).length
  return (
    <>
      <header className="perfil-topo" data-cheio={p.nivel === 1 ? 'geral' : 'rh'}>
        <div className="perfil-quem">
          <Letras className="cartaz">{p.nome}</Letras>
          <p className="frase">{p.cargo}{p.gestor && <>, responde a <Link className="elo" to={`/equipe/${p.gestor.id}`}>{p.gestor.nome}</Link></>}</p>
          <p className="q">{p.ativo ? `Na equipe desde ${comAno(p.entrou_em)}` : 'Fora da equipe'}</p>
        </div>
        <div className="acoes">
          {!meu && !!p.ativo && <button type="button" className="botao" onClick={() => setElogio(true)}><Icone nome="reconhecimento" t={18} />Reconhecer</button>}
          {d.gere && d.completo && !!p.ativo && <button type="button" className="botao" onClick={() => setEditar(true)}><Icone nome="editar" t={16} />Editar cadastro</button>}
        </div>
        {joga && <Altimetro j={j} />}
      </header>

      {d.completo && <Abas valor={aba || 'resumo'} aoMudar={(v) => setAba(v === 'resumo' ? null : v)} abas={[{ id: 'resumo', nome: 'Resumo', icone: 'painel' as NomeIcone }, ...(joga ? [{ id: 'conquistas', nome: 'Conquistas', icone: 'ganho' as NomeIcone, n: ganhas }] : []), { id: 'historico', nome: 'Histórico', icone: 'relogio' as NomeIcone }]} />}
      {!d.completo || aba === 'conquistas' ? <Conquistas j={j} /> : aba === 'historico' ? <Bloco titulo="Últimos 40 registros"><Historia l={d.atividades} mostrarPontos /></Bloco> : <Resumo d={d} joga={joga} />}

      {d.completo && d.gere && <EditarPessoa d={d} aberta={editar} aoFechar={() => setEditar(false)} aoSenha={setSenha} />}
      <Entregue x={senha} aoFechar={() => setSenha(null)} />
      <Caixa aberta={elogio} aoFechar={() => setElogio(false)} titulo={`Reconhecer ${primeiroNome(p.nome)}`} pe={<><button type="button" className="botao" onClick={() => setElogio(false)}>Cancelar</button><button type="button" className="botao principal" disabled={!texto.trim() || reconhecer.indo} onClick={() => reconhecer.rodar({ id: p.id, texto })}>Enviar</button></>}>
        <Campo nome="O que essa pessoa fez bem" dica="Fica no perfil e todos podem ler."><textarea className="entrada" autoFocus data-foco maxLength={240} value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
      </Caixa>
    </>
  )
}

/** A régua dos níveis: cada traço é um nível, cada nome é uma faixa. */
function Altimetro({ j }: { j: D['jogo'] }) {
  const ultimo = Math.max(30, j.nivel + 4)
  const x = (n: number) => ((n - 1) / (ultimo - 1)) * 100
  return (
    <div className="altimetro">
      <div className="altimetro-nivel">
        <p><span className="so-leitor">Nível</span><strong className="cartaz"><Numero v={j.nivel} /></strong></p>
        <div>
          <Icone nome="sobe" t={52} cheio={j.parte} />
          <b>{j.faixa}</b>
          <span>{inteiro(j.pontos)} pontos, faltam {inteiro(j.falta)} para o nível {j.nivel + 1}</span>
        </div>
        <div>
          <Icone nome="sequencia" t={52} cheio={j.sequencia.maior ? j.sequencia.atual / j.sequencia.maior : 0} />
          <b>{plural(j.sequencia.atual, 'dia seguido', 'dias seguidos')}</b>
          <span>com a meta do dia batida, o recorde é {j.sequencia.maior}</span>
        </div>
      </div>
      <div className="regua" aria-hidden="true">
        {Array.from({ length: ultimo }, (_, i) => i + 1).map((n) => <i key={n} style={{ left: `${x(n)}%` }} data-faixa={FAIXAS.some((f) => f.de === n) || undefined} data-ok={n <= j.nivel || undefined} data-aqui={n === j.nivel || undefined} />)}
        {FAIXAS.map((f) => <span key={f.nome} style={{ left: `${x(f.de)}%` }} data-ok={f.de <= j.nivel || undefined}>{f.nome}</span>)}
      </div>
    </div>
  )
}

function Resumo({ d, joga }: { d: Cheio; joga: boolean }) {
  const { mes, pessoa: p } = d
  const lidera = d.time.length > 0
  const c = lidera ? mes.equipe : mes.conta
  const leads = ETAPAS_LEAD.map((e) => ({ ...e, n: d.leads.find((l) => l.etapa === e.id)?.n ?? 0 }))
  return (
    <div className="perfil-grade">
      <div className="pilha">
        <Bloco cheio="vendas" titulo={lidera ? 'A equipe neste mês' : `${mesLongo(d.calor.dias.at(-1)?.dia ?? d.calor.inicio).replace(/^./, (x) => x.toUpperCase())} até aqui`} setor="vendas">
          <div className="perfil-mes">
            <div>
              <p className="numerao cartaz"><Numero v={mes.equipe.vendido} como={reaisCurto} /></p>
              {mes.meta > 0 && <Medida parte={mes.ritmo.parte} marca={Math.min(0.995, mes.ritmo.esperado / mes.meta)} rotulo="Meta do mês" />}
              <p className={mes.ritmo.atras > 0 && mes.ritmo.parte < 1 ? 'ruim' : ''}>{mes.meta > 0 && `De ${reaisCurto(mes.meta)}. `}{!mes.meta ? 'Sem meta definida' : mes.ritmo.parte >= 1 ? 'Meta batida' : mes.ritmo.atras > 0 ? `${reaisCurto(mes.ritmo.atras)} atrás do ritmo` : 'Dentro do ritmo'}</p>
            </div>
            <dl>
              {([['ligacao', 'Contatos', c.atividades], ['conversou', 'Conversas', c.conversas], ['qualificado', 'Qualificados', c.qualificados], ['reuniao', 'Reuniões', c.reunioes], ['proposta', 'Propostas', c.propostas], ['ganho', 'Vendas', c.vendas]] as [NomeIcone, string, number][]).map(([ic, n, v]) => <div key={n}><dt><Icone nome={ic} t={18} />{n}</dt><dd><Numero v={v} /></dd></div>)}
            </dl>
          </div>
        </Bloco>
        {d.comissao && (
          <Bloco titulo={lidera ? 'Comissão da equipe neste mês' : 'Comissão neste mês'} icone="dinheiro" setor="vendas">
            <p className="numerao cartaz" style={{ fontSize: 'clamp(38px, 5vw, 76px)' }}><Numero v={d.comissao.mes} como={reais} /></p>
            <p className="apoio" style={{ marginTop: 10 }}>No mês passado, {reais(d.comissao.antes)}.{!lidera && d.comissao.pct > 0 && ` Hoje cada venda rende ${String(d.comissao.pct / 100).replace('.', ',')}%.`}</p>
          </Bloco>
        )}
        <Bloco titulo="Vendas por mês" setor="vendas">
          <Barras rotulo="Vendas dos últimos seis meses" altura={260} formatar={(v) => reaisCurto(v).replace('R$ ', '')} meta={{ valor: mes.meta, nome: 'Meta' }} dados={d.meses.map((m, i) => ({ nome: MESES_LONGOS[Number(m.mes.slice(5, 7)) - 1].slice(0, 3), valor: m.vendido, apagada: i < d.meses.length - 1, dica: <><b>{mesLongo(m.mes)} de {m.mes.slice(0, 4)}</b><span>Vendido <em>{reais(m.vendido)}</em></span>{mes.meta > 0 && <span>Da meta <em>{porcento(m.vendido / mes.meta)}</em></span>}</> }))} />
        </Bloco>
        {joga && <Bloco titulo="Contatos por dia, 26 semanas" setor="rh"><Calor d={d} /></Bloco>}
        {d.negocios.length > 0 && (
          <Bloco titulo="Maiores negócios abertos" setor="vendas">
            <ul className="linhas">{d.negocios.map((n) => <li key={n.id}><div><Link to={`/vendas?negocio=${n.id}`}><strong>{n.empresa}</strong></Link><p className="q">{etapaNegocio(n.etapa as EtapaNegocio).nome}, última conversa {haQuanto(n.mexido_em)}</p></div><strong>{reaisCurto(n.valor)}</strong></li>)}</ul>
          </Bloco>
        )}
      </div>
      <div className="pilha">
        {lidera && (
          <Bloco titulo="Responde a esta pessoa" icone="equipe">
            <ul className="linhas">{d.time.map((x) => <li key={x.id}><Link className="pessoa" to={`/equipe/${x.id}`}><Rosto nome={x.nome} tamanho={34} /><span>{x.nome}<small>{x.cargo}</small></span></Link></li>)}</ul>
          </Bloco>
        )}
        {joga && <Bloco titulo="Missões" icone="missao">{d.missoes.length ? <Missoes l={d.missoes} /> : <p className="apoio">Nenhuma missão aberta.</p>}</Bloco>}
        {p.alcance === 'proprio' && (
          <Bloco titulo="Carteira" icone="leads" setor="vendas" lado={<Link className="elo" to={`/leads?dono=${p.id}`}>Ver leads</Link>}>
            <ul className="valores">{leads.map((l) => <li key={l.id}><Icone nome={l.id} t={22} /><span>{l.nome}</span><strong>{inteiro(l.n)}</strong></li>)}</ul>
          </Bloco>
        )}
        <Elogios j={d.jogo} />
        <Bloco titulo="Contato" icone="ligacao"><dl className="fatos" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}><div><dt>E-mail</dt><dd>{p.email}</dd></div>{p.telefone && <div><dt>Telefone</dt><dd>{p.telefone}</dd></div>}{joga && <div><dt>Contatos por dia</dt><dd>{d.hojeFeitos} de {p.meta_dia} hoje</dd></div>}</dl></Bloco>
      </div>
    </div>
  )
}

function Calor({ d }: { d: Cheio }) {
  const [i, setI] = useState<number | null>(null)
  const meta = d.pessoa.meta_dia
  const forca = (n: number) => (n === 0 ? 0 : n < meta * 0.6 ? 26 : n < meta ? 48 : n < meta * 1.25 ? 74 : 100)
  const semanas = Math.ceil(d.calor.dias.length / 5)
  const dia = i === null ? null : d.calor.dias[i]
  return (
    <div className="calor">
      <div className="calor-grade" style={{ gridTemplateColumns: `repeat(${semanas}, minmax(0, 1fr))` }} onPointerLeave={() => setI(null)} role="img" aria-label={`${d.calor.dias.filter((x) => x.n >= meta).length} dias com a meta batida em ${d.calor.dias.length}`}>
        {d.calor.dias.map((x, k) => <i key={x.dia} onPointerEnter={() => setI(k)} data-aqui={i === k || undefined} style={{ '--i': Math.floor(k / 5) + (k % 5), background: x.n ? `color-mix(in oklab, var(--pigmento) ${forca(x.n)}%, var(--n2))` : undefined } as CSSProperties} />)}
      </div>
      <div className="calor-pe">
        <span className="q">{dia ? <><b>{curta(dia.dia)}</b>, {plural(dia.n, 'contato', 'contatos')}</> : `${d.calor.dias.filter((x) => x.n >= meta).length} dias com ${meta} contatos ou mais`}</span>
        <span className="q calor-chave">Menos {[0, 26, 48, 74, 100].map((f) => <i key={f} style={{ background: f ? `color-mix(in oklab, var(--pigmento) ${f}%, var(--n2))` : undefined }} />)} Mais</span>
      </div>
    </div>
  )
}
function Elogios({ j }: { j: D['jogo'] }) {
  if (!j.reconhecimentos.length) return null
  return (
    <Bloco titulo="Reconhecimentos" icone="reconhecimento">
      <ul className="elogios">{j.reconhecimentos.map((r) => <li key={r.id}><p>{r.texto}</p><span className="q">{r.quem}, {diaFalado(r.em.slice(0, 10))}</span></li>)}</ul>
    </Bloco>
  )
}
const DESENHO_MEDIDA: Record<string, NomeIcone> = { ligacoes: 'ligacao', conversas: 'conversou', qualificados: 'qualificado', reunioes: 'reuniao', vendas: 'ganho', sequencia: 'sequencia', maior_venda: 'dinheiro', metas: 'meta' }
/** O próprio ícone é o medidor: acende de baixo para cima. */
function Conquistas({ j }: { j: D['jogo'] }) {
  const l = [...j.conquistas].sort((a, b) => Number(b.ganhou) - Number(a.ganhou) || b.parte - a.parte)
  return (
    <div className="pilha">
      <ul className="conquistas">
        {l.map((c) => (
          <li key={c.chave} data-cheio={c.ganhou ? 'rh' : undefined}>
            <Icone nome={DESENHO_MEDIDA[c.medida]} t={132} cheio={c.parte} />
            <h3>{c.nome}</h3>
            <p>{c.texto}</p>
            {c.ganhou ? <p className="conquista-quando">{c.em ? `Ganhou em ${comAno(c.em.slice(0, 10))}` : 'Conquistada'}</p> : <p className="conquista-quando">{c.medida === 'maior_venda' ? `Maior até agora, ${reaisCurto(c.valor)}` : `${inteiro(c.valor)} de ${inteiro(c.alvo)}`}</p>}
          </li>
        ))}
      </ul>
      <Elogios j={j} />
    </div>
  )
}
