import { type CSSProperties, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { MODELOS } from '../../shared/formulario.ts'
import { letraSobre } from '../../shared/proposta.ts'
import { plural } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { Abertura, Bloco, Caixa, Pronto, Vazio } from '../kit/pecas.tsx'
import { D, Icone, type NomeIcone } from '../marca/icone.tsx'
import { Links } from '../formulario/links.tsx'

type F = Resposta<'formularios'>['formularios'][number]
export default function Formularios() {
  const q = useVer('formularios')
  const d = q.data
  const [novo, setNovo] = useState(false)
  const [links, setLinks] = useState<F | null>(null)
  const abertos = d?.formularios.filter((f) => f.aberto).length ?? 0
  return (
    <>
      <Abertura titulo="Formulários" icone="formulario" frase={d && (d.formularios.length ? <><strong>{plural(abertos, 'aberto', 'abertos')}</strong>. Quem preenche entra no banco de leads e o responsável é avisado na hora.</> : 'Páginas para o seu site ou a bio do Instagram. Quem preenche já entra no banco de leads.')}>
        {d?.muda && d.formularios.length > 0 && <button type="button" className="botao principal" onClick={() => setNovo(true)}><Icone nome="mais" t={16} />Novo formulário</button>}
      </Abertura>
      <Pronto q={q}>
        {(d) => d.formularios.length ? (
          <ul className="formularios">{d.formularios.map((f) => <Cartao key={f.id} f={f} muda={d.muda} aoLinks={() => setLinks(f)} />)}</ul>
        ) : d.muda ? <Bloco titulo="Comece por um pronto" icone="novo"><Modelos /></Bloco> : <div className="bloco"><Vazio icone="cadeado" titulo="Nenhum formulário aberto">Quem cuida da empresa inteira pode abrir por aqui.</Vazio></div>}
      </Pronto>
      <Caixa aberta={novo} aoFechar={() => setNovo(false)} titulo="Que tipo de formulário?" pe={<button type="button" className="botao" onClick={() => setNovo(false)}>Cancelar</button>}><Modelos /></Caixa>
      <Caixa aberta={!!links} aoFechar={() => setLinks(null)} titulo={links ? `Links de ${links.nome}` : ''} pe={<button type="button" className="botao" onClick={() => setLinks(null)}>Fechar</button>}>{links && <Links codigo={links.codigo} canais={links.canais} titulo={links.titulo} />}</Caixa>
    </>
  )
}

function Cartao({ f, muda, aoLinks }: { f: F; muda: boolean; aoLinks: () => void }) {
  const icone = f.icone in D ? (f.icone as NomeIcone) : 'formulario'
  return (
    <li>
      <div className="formularios-capa" style={{ '--capa': f.cores[0], '--letra': letraSobre(f.cores[0]) } as CSSProperties}>
        <Icone nome={icone} t={64} />
        <strong className="cartaz">{f.titulo}</strong>
        <span className="formularios-cores" aria-hidden="true">{f.cores.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
      </div>
      <div className="formularios-dados">
        <h2>{f.nome}</h2>
        <p className="q">{[f.aberto ? 'Aberto' : f.venceu ? 'O prazo acabou' : 'Fechado', plural(f.perguntas, 'pergunta', 'perguntas'), f.chegaram !== null && `${plural(f.chegaram, 'resposta', 'respostas')} em 90 dias`].filter(Boolean).join(', ')}</p>
        <div className="acoes">
          {muda && <Link className="botao principal menor" to={`/formularios/${f.id}`}><Icone nome="editar" t={14} />Editar</Link>}
          {f.aberto && <><button type="button" className="botao menor" onClick={aoLinks}><Icone nome="copiar" t={14} />Links</button><a className="botao menor" href={`/f/${f.codigo}`} target="_blank" rel="noreferrer"><Icone nome="site" t={14} />Ver</a></>}
        </div>
      </div>
    </li>
  )
}

function Modelos() {
  const ir = useNavigate()
  const criar = useFazer('formulario.salvar', (r) => void ir(`/formularios/${r.id}`))
  return (
    <ul className="modelos">
      {MODELOS.map((m) => <li key={m.id}><button type="button" disabled={criar.indo} onClick={() => criar.rodar({ form: m.form })}><Icone nome={m.icone} t={44} /><strong>{m.nome}</strong><span>{m.texto}</span></button></li>)}
    </ul>
  )
}
