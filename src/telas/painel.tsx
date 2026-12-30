import { type CSSProperties, type PointerEvent, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { type EtapaNegocio } from '../../shared/comercial.ts'
import { PERIODOS, type Periodo, curta, mesLongo } from '../../shared/datas.ts'
import { inteiro, plural, porcento, reais, reaisCurto } from '../../shared/numeros.ts'
import { type Resposta, useVer } from '../kit/api.ts'
import { useEu } from '../kit/eu.tsx'
import { useLargura } from '../kit/graficos.tsx'
import { Bloco, EscolhaPessoa, Numero, Opcoes, Pena, Pronto, Rosto, useParam } from '../kit/pecas.tsx'
import { Icone, type NomeIcone } from '../marca/icone.tsx'
import { Missoes } from './missoes.tsx'

type D = Resposta<'painel'>
const NOMES: Record<Periodo, string> = { semana: 'Semana', mes: 'Mês', trimestre: 'Trimestre' }

export default function Painel() {
  const eu = useEu()
  const [pessoa, setPessoa] = useParam('pessoa')
  const [p, setP] = useParam('periodo')
  const periodo = (PERIODOS as readonly string[]).includes(p) ? (p as Periodo) : 'mes'
  const q = useVer('painel', { pessoa: pessoa ? Number(pessoa) : null, periodo })
  useEffect(() => { document.title = 'Dashboard · Pegasus enterprises' }, [])
  const controles = (
    <div className="acoes">
      <EscolhaPessoa valor={pessoa} aoMudar={setPessoa} />
      <Opcoes rotulo="Período" valor={periodo} aoMudar={(v) => setP(v === 'mes' ? null : v)} opcoes={PERIODOS.map((id) => ({ id, nome: NOMES[id] }))} />
    </div>
  )
  return (
    <>
      <h1 className="so-leitor">Dashboard</h1>
      {!!eu.empresa.exemplo && (
        <p className="exemplo">
          <Icone nome="empresa" t={18} />
          {eu.empresa.nome} é um exemplo, com dados fictícios. <Link className="elo" to="/empresa">Usar com a sua empresa</Link>
        </p>
      )}
      <Pronto q={q} altura={620}>
        {(d) => (
          <>
            {d.passos.length > 0 && !d.vendido ? <Passos d={d} /> : <Voo d={d}>{controles}</Voo>}
            <div className="painel">
              <Hoje d={d} />
              {d.funil[0].n > 0 && <Funil d={d} />}
              <Aberto d={d} />
              <div className="painel-par">
                {(d.funil[0].n > 0 || d.vendido > 0) && <Contra d={d} />}
                {eu.gere && d.equipe.length > 1 ? <Time d={d} /> : <SeuJogo />}
              </div>
            </div>
          </>
        )}
      </Pronto>
    </>
  )
}

const DESENHO_PASSO: NomeIcone[] = ['equipe', 'leads', 'prospeccao', 'avisos']
function Passos({ d }: { d: D }) {
  const vez = d.passos.findIndex((x) => !x.feito)
  return (
    <section className="comeco">
      <h2 className="cartaz">Primeiros passos</h2>
      <ol>
        {d.passos.map((x, i) => (
          <li key={x.titulo} data-cheio={i === vez ? 'geral' : undefined} data-feito={x.feito || undefined} style={{ '--i': i, '--recuo': `${i * 5 + i * i}%` } as CSSProperties}>
            <Icone nome={x.feito ? 'confere' : DESENHO_PASSO[i]} t={72} monta />
            <div><strong>{x.titulo}</strong><p>{x.texto}</p></div>
            {!x.feito && <Link className={`botao ${i === vez ? 'principal' : ''}`} to={x.rota}>{x.acao}<Icone nome="seta" t={16} /></Link>}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** O mês em um cartaz: o número por cima, as vendas somadas subindo de ponta a ponta. */
function Voo({ d, children }: { d: D; children: React.ReactNode }) {
  const [ref, w] = useLargura<HTMLDivElement>(1100)
  const [i, setI] = useState<number | null>(null)
  const h = w < 700 ? 330 : 400
  const n = Math.max(2, d.curva.length)
  const hoje = d.curva.findLastIndex((x) => x.total !== null)
  const agora = d.curva[hoje]?.total ?? 0
  const fecha = hoje >= n - 1 ? agora : d.ritmo.projecao
  const antes = d.curva.map((_, k) => d.antes[k]?.total ?? null)
  const teto = Math.max(1, agora, fecha, d.meta, ...antes.map((v) => v ?? 0)) * 1.08
  const x = (k: number) => (w * k) / (n - 1)
  const y = (v: number) => (h - 34) * (1 - v / teto)
  const linha = (l: (number | null)[]) => l.map((v, k) => (v === null ? '' : `${k && l[k - 1] !== null ? 'L' : 'M'}${x(k).toFixed(1)} ${y(v).toFixed(1)}`)).join('')
  const ler = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    setI(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))))
  }
  const onde = d.periodo.id === 'mes' ? `em ${mesLongo(d.hoje)}` : d.periodo.id === 'semana' ? 'nesta semana' : 'no trimestre'
  const acima = agora >= d.meta
  return (
    <section className="voo" data-cheio="geral">
      <div className="voo-texto">
        <p className="voo-frase">
          <strong>{reaisCurto(d.vendido)}</strong> vendidos {onde}.{' '}
          {!d.meta ? 'Ninguém tem meta definida.' : acima ? `Passou da meta de ${reaisCurto(d.meta)}.` : <>Faltam {reaisCurto(d.meta - d.vendido)} para a meta{d.faltam ? `, com ${plural(d.faltam, 'dia útil', 'dias úteis')} pela frente` : ' e hoje é o último dia útil'}.</>}{' '}
          {d.meta > 0 && !acima && d.ritmo.atras > 0 && <span className="ruim">{reaisCurto(d.ritmo.atras)} atrás do ritmo.</span>}
        </p>
        {children}
      </div>
      <p className="voo-numero cartaz" style={{ '--letras': (d.meta ? porcento(d.ritmo.parte) : reaisCurto(d.vendido).replace('R$ ', '')).length } as CSSProperties}>{d.meta ? <Numero v={d.ritmo.parte} como={porcento} /> : <Numero v={d.vendido} como={(n) => reaisCurto(n).replace('R$ ', '')} />}</p>
      <div
        ref={ref} className="voo-monte" style={{ height: h }} role="img" tabIndex={0}
        aria-label={`Vendas somadas dia a dia: ${reais(agora)} de uma meta de ${reais(d.meta)}. Neste ritmo o período fecha em ${reais(fecha)}`}
        onPointerMove={ler} onPointerDown={ler} onPointerLeave={() => setI(null)} onBlur={() => setI(null)}
        onKeyDown={(e) => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (m) e.preventDefault(), setI((a) => Math.max(0, Math.min(n - 1, (a ?? hoje) + m))) }}
      >
        <svg width={w} height={h} aria-hidden="true">
          <g className="sobe-monte">
            {hoje >= 0 && hoje < n - 1 && <path d={`M${x(hoje)} ${y(agora)}L${w} ${y(fecha)}V${h}H${x(hoje)}Z`} fill="color-mix(in oklab, var(--aco) 45%, var(--prata))" />}
            {hoje >= 0 && <path d={`${linha(d.curva.map((c) => c.total))}V${h}H0Z`} fill="var(--aco)" />}
          </g>
          <path className="surge" d={linha(antes)} fill="none" stroke="var(--tinta)" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="square" />
          {d.meta > 0 && <path d={`M0 ${y(d.meta / n)}L${w} ${y(d.meta)}`} className="traca" pathLength="1" stroke="var(--tinta)" strokeWidth="4" />}
          {hoje > 0 && hoje < n - 1 && i === null && <g className="agora" style={{ transformOrigin: `${x(hoje)}px ${y(agora)}px` }}><circle className="onda" cx={x(hoje)} cy={y(agora)} r="9" /><circle cx={x(hoje)} cy={y(agora)} r="9" /></g>}
          {i !== null && <path d={`M${x(i)} 0V${h}`} stroke="var(--tinta)" strokeWidth="2" />}
          {d.curva.map((c, k) => (k > 0 && k < n - 1 && k % Math.ceil(n / (w < 700 ? 3 : 7)) === 0) && <text key={c.dia} x={x(k)} y={h - 12} textAnchor="middle">{curta(c.dia)}</text>)}
        </svg>
        {i !== null && (
          <div className="dica" style={x(i) > w / 2 ? { right: w - x(i) + 12, bottom: 50 } : { left: x(i) + 12, bottom: 50 }}>
            <b>{curta(d.curva[i].dia)}</b>
            {d.curva[i].total !== null && <span>Vendido <em>{reaisCurto(d.curva[i].total!)}</em></span>}
            {d.meta > 0 && <span>Meta até aqui <em>{reaisCurto((d.meta * (i + 1)) / n)}</em></span>}
            {antes[i] !== null && <span>Período anterior <em>{reaisCurto(antes[i]!)}</em></span>}
          </div>
        )}
      </div>
      <ul className="voo-chave">
        <li><i style={{ height: 14, background: 'var(--aco)' }} />Vendido</li>
        {hoje < n - 1 && <li><i style={{ height: 14, background: 'color-mix(in oklab, var(--aco) 45%, var(--prata))' }} />Neste ritmo, {reaisCurto(fecha)}</li>}
        {d.meta > 0 && <li><i style={{ height: 4 }} />Meta</li>}
        <li><i className="pontilhado" />Período anterior</li>
      </ul>
    </section>
  )
}

const DESENHO_ATENCAO: Record<string, NomeIcone> = { fila: 'ligacao', fechar: 'fechamento', parados: 'relogio', vencidos: 'reuniao', semdono: 'leads', reunioes: 'reuniao', desfecho: 'reuniao', voltar: 'qualificado' }
function Hoje({ d }: { d: D }) {
  if (!d.atencao.length) return d.leads ? <p className="hoje-limpo"><Icone nome="confere" t={72} monta />Nada atrasado hoje.</p> : null
  return (
    <section aria-label="Para hoje">
      <ul className="hoje">
        {d.atencao.map((a, i) => (
          <li key={a.chave} style={{ '--i': i, '--recuo': `${[0, 4, 9, 15, 22][i] ?? 22}%` } as CSSProperties}>
            <Link to={a.rota} data-critico={a.critico || undefined}>
              <Icone nome={DESENHO_ATENCAO[a.chave] ?? 'avisos'} t={56} />
              <strong className="cartaz"><Numero v={a.n} /></strong>
              <span><b>{a.titulo.replace(/^[\d.]+ /, '')}</b>{a.texto}</span>
              <Icone nome="seta" t={26} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Cinco etapas, cinco penas. A parte acesa é quanto passou da etapa anterior. */
const DESENHO_FUNIL: NomeIcone[] = ['ligacao', 'conversou', 'qualificado', 'negocio', 'ganho']
function Funil({ d }: { d: D }) {
  return (
    <section className="funil" aria-labelledby="funil">
      <h2 id="funil" className="cartaz">Do contato à venda</h2>
      <ol>
        {d.funil.map((f, i) => {
          const a = i ? d.funil[i - 1].n : 0
          const passa = i === 0 ? (f.n ? 1 : 0) : a ? Math.min(1, f.n / a) : 0
          return (
            <li key={f.nome} data-fora={passa < 0.68 || undefined} style={{ '--recuo': `${[0, 5, 11, 18, 26][i]}%`, '--i': i, '--ombro': `${[74, 12, 0, 0, 0][i]}px` } as CSSProperties}>
              <Pena parte={passa}>
                <Icone nome={DESENHO_FUNIL[i]} t={52} />
                <strong className="cartaz"><Numero v={f.n} /></strong>
                <span>{f.nome}{i > 0 && <small>{porcento(passa)} da etapa anterior</small>}</span>
              </Pena>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export const DESENHO_ETAPA: Record<EtapaNegocio, NomeIcone> = { diagnostico: 'diagnostico', proposta: 'proposta', negociacao: 'negociacao', fechamento: 'fechamento' }
function Aberto({ d }: { d: D }) {
  const total = d.abertos.reduce((s, x) => s + x.total, 0)
  if (!total) return null
  return (
    <section className="aberto" aria-labelledby="aberto">
      <h2 id="aberto" className="cartaz"><Numero v={total} como={reaisCurto} /> em aberto</h2>
      <Link to="/vendas" className="aberto-campo" aria-label="Abrir o campo de vendas">
        {d.abertos.map((x, i) => (
          <span key={x.id} data-campo={i} style={{ '--i': i, flexGrow: Math.max(x.total / total, 0.06) } as CSSProperties}>
            <Icone nome={DESENHO_ETAPA[x.id]} t={52} />
            <strong><Numero v={x.total} como={reaisCurto} /></strong>
            {x.nome}, {x.n}
          </span>
        ))}
      </Link>
      <p className="frase">Pela chance de cada etapa, <strong>{reaisCurto(d.provavel)}</strong> devem virar venda.</p>
    </section>
  )
}

function Contra({ d }: { d: D }) {
  const n = d.numeros
  const l: { nome: string; icone: NomeIcone; v: [string, string]; dif: number; bom: number }[] = [
    { nome: 'Vendas', icone: 'ganho', v: [inteiro(n.vendas[0]), inteiro(n.vendas[1])], dif: n.vendas[0] - n.vendas[1], bom: 1 },
    { nome: 'Valor médio', icone: 'dinheiro', v: [reaisCurto(n.ticket[0]), reaisCurto(n.ticket[1])], dif: n.ticket[0] - n.ticket[1], bom: 1 },
    { nome: 'Conversas', icone: 'conversou', v: [inteiro(n.conversas[0]), inteiro(n.conversas[1])], dif: n.conversas[0] - n.conversas[1], bom: 1 },
    { nome: 'Negócios ganhos', icone: 'meta', v: [porcento(n.ganho[0]), porcento(n.ganho[1])], dif: n.ganho[0] - n.ganho[1], bom: 1 },
    { nome: 'Dias até fechar', icone: 'relogio', v: [inteiro(n.ciclo[0]), inteiro(n.ciclo[1])], dif: n.ciclo[0] - n.ciclo[1], bom: -1 },
  ]
  return (
    <section className="contra" data-cheio="vendas" aria-label="Contra o período anterior">
      <table>
        <thead><tr><th /><th>Agora</th><th>Antes</th></tr></thead>
        <tbody>
          {l.map((x) => {
            const igual = x.v[0] === x.v[1]
            return (
              <tr key={x.nome}>
                <th scope="row"><Icone nome={x.icone} t={22} />{x.nome}</th>
                <td><strong className="cartaz">{x.v[0]}</strong></td>
                <td data-pior={(!igual && x.dif * x.bom < 0) || undefined}>{!igual && <Icone nome={x.dif > 0 ? 'sobe' : 'desce'} t={15} />}{x.v[1]}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

/** Todas as penas na mesma régua: a linha clara é a meta de cada um. */
function Time({ d }: { d: D }) {
  const partes = d.equipe.map((p) => (p.meta ? p.vendido / p.meta : 0))
  const max = Math.max(1.15, ...partes)
  return (
    <section className="time" style={{ '--meta': `${100 / max}%` } as CSSProperties} aria-label="Cada pessoa contra a meta">
      <p className="time-meta"><span>Meta</span></p>
      <ul>
        {d.equipe.map((p, i) => (
          <li key={p.id} style={{ '--i': i } as CSSProperties}>
            <Link to={`/equipe/${p.id}`} title={`${reaisCurto(p.vendido)} de ${reaisCurto(p.meta)}`}>
              <span className="pessoa"><Rosto nome={p.nome} tamanho={36} /><span className="corta">{p.nome}</span></span>
              <span className="time-pena"><i data-ok={partes[i] >= 1 || undefined} style={{ width: `${(100 * partes[i]) / max}%` }} /></span>
              <strong>{porcento(partes[i])}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function SeuJogo() {
  const eu = useEu()
  const q = useVer('perfil', { id: eu.id })
  const d = q.data
  if (!d?.completo || !d.missoes.length) return null
  return (
    <Bloco titulo="Suas missões" icone="missao" setor="rh" lado={<Link className="elo" to={`/equipe/${eu.id}`}>Seu perfil</Link>}>
      <Missoes l={d.missoes} />
    </Bloco>
  )
}
