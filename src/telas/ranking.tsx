import { type CSSProperties, useState } from 'react'
import { Link } from 'react-router'
import { PERIODOS, type Periodo, fimDoMes, hoje, inicioDaSemana, somar } from '../../shared/datas.ts'
import { METRICAS, PONTOS, PONTOS_CONVERSA } from '../../shared/jogo.ts'
import { inteiro, plural, primeiroNome, reaisCurto } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { useEu } from '../kit/eu.tsx'
import { Abertura, Bloco, Campo, Gaveta, Numero, Opcoes, Pena, Pronto, Vazio, useParam } from '../kit/pecas.tsx'
import { Icone, type NomeIcone } from '../marca/icone.tsx'
import { Ceu } from './ceu.tsx'
import { DESENHO_METRICA, prazo, unidade } from './missoes.tsx'

type D = Resposta<'ranking'>
export default function Ranking() {
  const eu = useEu()
  const [p, setP] = useParam('periodo')
  const [nova, setNova] = useState(false)
  const periodo = (PERIODOS as readonly string[]).includes(p) ? (p as Periodo) : 'semana'
  const q = useVer('ranking', { periodo })
  const d = q.data
  const eu_ = d?.pessoas.findIndex((x) => x.id === eu.id) ?? -1
  const [a, b] = d?.pessoas ?? []
  const nome = { semana: 'nesta semana', mes: 'neste mês', trimestre: 'neste trimestre' }[periodo]
  return (
    <>
      <Abertura
        titulo="Ranking"
        icone="ranking"
        frase={d && (eu_ > 0 ? <>Você está em <strong>{eu_ + 1}º</strong> {nome}. Faltam <strong>{inteiro(d.pessoas[eu_ - 1].pontos - d.pessoas[eu_].pontos + 1)} pontos</strong> para passar {primeiroNome(d.pessoas[eu_ - 1].nome)}.</> : eu_ === 0 && a.pontos ? <>Você lidera {nome}{b && <>, com <strong>{inteiro(a.pontos - b.pontos)} pontos</strong> à frente de {primeiroNome(b.nome)}</>}.</> : a?.pontos ? <><strong>{primeiroNome(a.nome)}</strong> lidera {nome}{b && <>, {inteiro(a.pontos - b.pontos)} pontos à frente de {primeiroNome(b.nome)}</>}.</> : `Ninguém pontuou ${nome} ainda.`)}
      >
        <Opcoes rotulo="Período" valor={periodo} aoMudar={(v) => setP(v === 'semana' ? null : v)} opcoes={[{ id: 'semana', nome: 'Semana' }, { id: 'mes', nome: 'Mês' }, { id: 'trimestre', nome: 'Trimestre' }]} />
        {d?.criaMissao && <button type="button" className="botao principal" onClick={() => setNova(true)}><Icone nome="mais" t={16} />Nova missão</button>}
      </Abertura>
      <Pronto q={q}>{(d) => <>{d.pessoas.length > 0 && <Ceu d={d} />}<Lista d={d} /><div className="ranking-pe"><MissoesTime d={d} /><Regras /></div></>}</Pronto>
      <NovaMissao aberta={nova} aoFechar={() => setNova(false)} />
    </>
  )
}
function Lista({ d }: { d: D }) {
  const eu = useEu()
  const max = Math.max(1, d.pessoas[0]?.pontos ?? 1)
  if (!d.pessoas.length) return <div className="bloco"><Vazio icone="ranking" titulo="Ninguém no ranking ainda">Cadastre a equipe em Hierarquia. Entram no ranking os cargos que veem só os próprios dados.</Vazio></div>
  return (
    <ol className="ranking">
      {d.pessoas.map((p, i) => {
        const mudou = p.antes === null ? 0 : p.antes - (i + 1)
        return (
          <li key={p.id} data-eu={p.id === eu.id || undefined} data-topo={i < 3 || undefined} style={{ '--i': i } as CSSProperties}>
            <Link to={`/equipe/${p.id}`}>
              <span className="ranking-lugar cartaz">{i + 1}</span>
              <Pena parte={p.pontos / max}>
              <span className="ranking-nome">
                <strong>{p.nome}</strong>
                <span>{mudou !== 0 && <><Icone nome={mudou > 0 ? 'sobe' : 'desce'} t={12} />{Math.abs(mudou)}, </>}nível {p.nivel}</span>
              </span>
              <strong className="cartaz"><Numero v={p.pontos} /></strong>
              </Pena>
              <span className="ranking-conta q">{p.conta && <>{plural(p.conta.conversas, 'conversa', 'conversas')}<br />{p.conta.vendas ? `${plural(p.conta.vendas, 'venda', 'vendas')}, ${reaisCurto(p.conta.vendido)}` : 'sem venda'}</>}</span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
function MissoesTime({ d }: { d: D }) {
  const encerrar = useFazer('missao.encerrar')
  return (
    <Bloco titulo="Missões abertas" icone="missao">
      {d.missoes.length ? (
        <ul className="missoes">
          {d.missoes.map((m) => (
            <li key={m.id}>
              <Icone nome={DESENHO_METRICA[m.metrica] ?? 'missao'} t={72} cheio={m.meu !== null ? m.meu / m.alvo : m.participa ? m.cumpriram.length / m.participa : 0} />
              <div>
                <strong>{m.titulo}</strong>
                <p>{inteiro(m.alvo)} {unidade(m.metrica, m.alvo)}. {m.meu !== null ? `Você fez ${m.meu}. ` : ''}{m.cumpriram.length} de {m.participa} cumpriram{m.equipe ? `, equipe de ${primeiroNome(m.equipe)}` : ''}.</p>
                <span className="q">{m.de > d.hoje ? 'Ainda não começou' : prazo(m.ate)}</span>{' '}
                {d.criaMissao && <button type="button" className="elo encerrar" disabled={encerrar.indo} onClick={() => encerrar.rodar({ id: m.id })}>Encerrar</button>}
              </div>
              <b className="premio">+{m.premio}</b>
            </li>
          ))}
        </ul>
      ) : <p className="apoio">Nenhuma missão aberta agora.</p>}
    </Bloco>
  )
}
function Regras() {
  return (
    <Bloco titulo="Quanto vale" icone="novo">
      <ul className="valores">
        {([['whatsapp', 'WhatsApp ou e-mail', PONTOS.whatsapp], ['ligacao', 'Ligação', PONTOS.ligacao], ['conversou', 'A pessoa respondeu', PONTOS_CONVERSA], ['qualificado', 'Lead qualificado', PONTOS.qualificado], ['proposta', 'Proposta', PONTOS.proposta], ['reuniao', 'Reunião', PONTOS.reuniao], ['ganho', 'Venda, conforme o valor', '100 a 300']] as [NomeIcone, string, string | number][]).map(([ic, n, v]) => <li key={n}><Icone nome={ic} t={22} /><span>{n}</span><strong>{v}</strong></li>)}
      </ul>
      <p className="q" style={{ marginTop: 12 }}>A mesma empresa no mesmo canal pontua uma vez por dia.</p>
    </Bloco>
  )
}
function NovaMissao({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const eu = useEu()
  const base = hoje()
  const [f, setF] = useState({ titulo: '', metrica: 'conversas', alvo: 10, premio: 60, de: base, ate: somar(inicioDaSemana(base), 4) < base ? fimDoMes(base) : somar(inicioDaSemana(base), 4), equipe_de: '' })
  const criar = useFazer('missao.criar', () => { aoFechar(); setF((x) => ({ ...x, titulo: '' })) })
  const lideres = eu.equipe.filter((p) => !p.ponta && p.id !== eu.id)
  return (
    <Gaveta aberta={aberta} aoFechar={aoFechar} setor="rh" titulo="Nova missão" frase="O sistema conta sozinho e entrega os pontos na hora." pe={<button form="nova-missao" className="botao principal" disabled={criar.indo}>Criar missão</button>}>
      <form id="nova-missao" className="grade-campos" onSubmit={(e) => { e.preventDefault(); criar.rodar({ ...f, equipe_de: f.equipe_de ? Number(f.equipe_de) : null }) }}>
        <Campo nome="Nome da missão" toda><input className="entrada" required autoFocus data-foco maxLength={80} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></Campo>
        <Campo nome="O que conta"><select className="entrada" value={f.metrica} onChange={(e) => setF({ ...f, metrica: e.target.value })}>{METRICAS.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></Campo>
        <Campo nome="Quantidade por pessoa"><input className="entrada" type="number" min={1} required value={f.alvo} onChange={(e) => setF({ ...f, alvo: Number(e.target.value) })} /></Campo>
        <Campo nome="Começa em"><input className="entrada" type="date" required value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} /></Campo>
        <Campo nome="Termina em"><input className="entrada" type="date" required min={f.de > base ? f.de : base} value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} /></Campo>
        <Campo nome="Vale quantos pontos" dica="Uma reunião vale 40."><input className="entrada" type="number" min={1} max={1000} required value={f.premio} onChange={(e) => setF({ ...f, premio: Number(e.target.value) })} /></Campo>
        <Campo nome="Para quem"><select className="entrada" value={f.equipe_de} onChange={(e) => setF({ ...f, equipe_de: e.target.value })}><option value="">{eu.alcance === 'empresa' ? 'Todos' : 'Sua equipe'}</option>{lideres.map((l) => <option key={l.id} value={l.id}>Equipe de {l.nome}</option>)}</select></Campo>
      </form>
    </Gaveta>
  )
}
