import { type CSSProperties, type FormEvent, useRef, useState } from 'react'
import { type CampoForm, type FormularioPublico, type TipoCampo, temOpcoes } from '../../shared/formulario.ts'
import { hoje } from '../../shared/datas.ts'
import { letraSobre } from '../../shared/proposta.ts'
import { D, Icone, type NomeIcone } from '../marca/icone.tsx'

const TIPO: Partial<Record<TipoCampo, object>> = {
  nome: { autoComplete: 'name', maxLength: 80 },
  telefone: { type: 'tel', autoComplete: 'tel-national', minLength: 10, maxLength: 30 },
  empresa: { autoComplete: 'organization', maxLength: 120 },
  email: { type: 'email', autoComplete: 'email', maxLength: 120 },
  cidade: { autoComplete: 'address-level2', maxLength: 80 },
  segmento: { maxLength: 80 },
  curto: { maxLength: 120 },
  numero: { inputMode: 'decimal', pattern: '-?[0-9.,]+', title: 'Só números', maxLength: 20 },
  data: { type: 'date' },
}
const variaveis = (d: FormularioPublico) => {
  const e = d.estilo
  return { '--prata': e.fundo, '--tinta': letraSobre(e.fundo), '--marca': e.capa, '--letra': letraSobre(e.capa), '--botao': e.botao, '--letra-botao': letraSobre(e.botao), '--titulo': e.tamanho / 100, '--veu': `${e.veu}%`, colorScheme: letraSobre(e.fundo) === '#ffffff' ? 'dark' : 'light' } as CSSProperties
}
/** O nome da pergunta. O que não é obrigatório avisa. */
const Nome = ({ c }: { c: CampoForm }) => <span className="pergunta-nome">{c.nome}{!c.obrigatorio && <small> (opcional)</small>}</span>
function Pergunta({ c }: { c: CampoForm }) {
  const [marcou, setMarcou] = useState(0)
  const ajuda = c.ajuda && <small className="pergunta-ajuda">{c.ajuda}</small>
  if (c.tipo === 'aviso') return <p className="pergunta-aviso">{c.nome}</p>
  if (c.tipo === 'aceite') return <label className="pergunta-opcao aceite"><input type="checkbox" name={c.id} value="sim" required={c.obrigatorio} /><span>{c.nome}</span></label>
  if (c.tipo === 'escolha' || c.tipo === 'varias' || c.tipo === 'nota')
    return (
      <fieldset>
        <legend><Nome c={c} /></legend>
        {ajuda}
        <div className={c.tipo === 'nota' ? 'pergunta-notas' : 'pergunta-opcoes'}>
          {c.tipo === 'nota'
            ? [1, 2, 3, 4, 5].map((n) => <label key={n} data-acesa={n <= marcou || undefined} title={`${n} de 5`}><input type="radio" name={c.id} value={n} required={c.obrigatorio} onChange={() => setMarcou(n)} aria-label={`${n} de 5`} /><Icone nome="reconhecimento" t={44} /></label>)
            : c.opcoes.map((o) => <label key={o} className="pergunta-opcao"><input type={c.tipo === 'varias' ? 'checkbox' : 'radio'} name={c.id} value={o} required={c.tipo === 'varias' ? c.obrigatorio && !marcou : c.obrigatorio} onChange={(e) => c.tipo === 'varias' && setMarcou((n) => n + (e.target.checked ? 1 : -1))} /><span>{o}</span></label>)}
        </div>
      </fieldset>
    )
  return (
    <label>
      <Nome c={c} />
      {ajuda}
      {c.tipo === 'mensagem' || c.tipo === 'longo' ? <textarea className="entrada" name={c.id} required={c.obrigatorio} placeholder={c.exemplo} maxLength={1000} />
        : temOpcoes(c.tipo) ? <select className="entrada" name={c.id} required={c.obrigatorio} defaultValue=""><option value="">{c.exemplo || 'Escolha'}</option>{c.opcoes.map((o) => <option key={o}>{o}</option>)}</select>
        : <input className="entrada" name={c.id} required={c.obrigatorio} placeholder={c.exemplo} {...TIPO[c.tipo]} {...(c.tipo === 'data' && { min: hoje() })} />}
    </label>
  )
}
/** Respostas de várias opções chegam como lista; as outras, como texto. */
const ler = (f: HTMLFormElement, campos: readonly CampoForm[]) => {
  const d = new FormData(f)
  return { ...Object.fromEntries(campos.map((c) => [c.id, c.tipo === 'varias' ? d.getAll(c.id) : (d.get(c.id) ?? '')])), site: d.get('site') ?? '' }
}
const parte = (t: string) => { let i = 0; return t.split(' ').map((p, k) => <span key={k}>{k > 0 && ' '}<span className="palavra">{[...p].map((l) => <span key={i} className="letra" style={{ '--i': i++ } as CSSProperties}>{l}</span>)}</span></span>) }

export type Vista = 'perguntas' | 'fim'
/** A página que o cliente vê. Tudo aqui vem do que a empresa escolheu no editor. */
export function Convite({ d, aoEnviar, previa, vista = 'perguntas' }: { d: FormularioPublico; aoEnviar?: (x: Record<string, unknown>) => Promise<void>; previa?: boolean; vista?: Vista }) {
  const e = d.estilo
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const [foi, setFoi] = useState(false)
  const [passo, setPasso] = useState(0)
  const form = useRef<HTMLFormElement>(null)
  const aos = e.ritmo === 'passo'
  // um texto solto acompanha a pergunta que vem depois dele
  const passos: CampoForm[][] = []
  let soltos: CampoForm[] = []
  for (const c of d.campos) {
    soltos.push(c)
    if (c.tipo !== 'aviso') { passos.push(soltos); soltos = [] }
  }
  if (soltos.length) passos.length ? passos.at(-1)!.push(...soltos) : passos.push(soltos)
  const atual = Math.min(passo, passos.length - 1)
  const ultimo = !aos || atual === passos.length - 1
  const andar = (n: number) => {
    setErro('')
    setPasso(n)
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('.pergunta:not([hidden]) :is(input, textarea, select)')?.focus({ preventScroll: true }))
  }
  const enviar = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = ev.currentTarget
    if (!aoEnviar || indo) return
    for (const x of f.querySelectorAll<HTMLInputElement>('.pergunta:not([hidden]) :is(input, textarea, select)')) if (!x.reportValidity()) return
    if (!ultimo) return andar(atual + 1)
    setErro('')
    setIndo(true)
    try {
      await aoEnviar(ler(f, d.campos))
      setFoi(true)
    } catch (x) {
      setErro((x as Error).message)
    }
    setIndo(false)
  }
  const Titulo = previa ? 'p' : 'h1'
  const acabou = foi || vista === 'fim'
  const mostraIcone = e.icone in D ? (e.icone as NomeIcone) : null
  const href = d.fim.acao === 'link' ? d.fim.link : d.fim.acao === 'whatsapp' ? `https://wa.me/55${d.fim.fone.replace(/\D/g, '')}${d.fim.mensagem ? `?text=${encodeURIComponent(d.fim.mensagem)}` : ''}` : ''
  return (
    <div className="convite-caixa" inert={previa}>
      <div key={e.entrada} className="convite" data-cheio="geral" data-arranjo={e.arranjo} data-letra={e.letra} data-cantos={e.cantos} data-jeito={e.campo} data-entrada={e.entrada} data-alinhar={e.alinhar} data-maiusculas={e.maiusculas || undefined} data-vivo={e.vivo || undefined} style={variaveis(d)}>
        <div className="convite-lado">
          {e.imagem && <div className="convite-imagem" style={{ backgroundImage: `url(${e.imagem})` }} />}
          {e.desenho !== 'liso' && <div className="convite-desenho" data-desenho={e.desenho} aria-hidden="true">{e.desenho === 'penas' && [0, 1, 2, 3, 4].map((i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div>}
          {e.marca && (d.logo ? <img src={d.logo} alt={d.empresa} /> : <strong>{d.empresa}</strong>)}
          <div className="convite-dizer">
            {mostraIcone && <Icone key={mostraIcone} nome={mostraIcone} t={120} monta />}
            <Titulo className="cartaz convite-titulo" aria-label={d.titulo}>{e.entrada === 'letras' ? <span key={d.titulo} aria-hidden="true">{parte(d.titulo)}</span> : d.titulo}</Titulo>
            {d.texto && <p>{d.texto}</p>}
          </div>
        </div>
        {acabou ? (
          <div className="convite-foi" role="status">
            {d.fim.festa && <div className="convite-festa" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ '--i': i, '--x': `${(i * 37) % 100}%`, '--g': `${(i * 83) % 360}deg` } as CSSProperties} />)}</div>}
            <Icone nome="confere" t={130} monta />
            <h2 className="cartaz">{d.fim.titulo}</h2>
            {d.fim.texto && <p>{d.fim.texto}</p>}
            {href && <a className="botao principal alto" href={href} target="_top" rel="noreferrer">{d.fim.acao === 'whatsapp' && <Icone nome="whatsapp" t={20} />}{d.fim.botao}{d.fim.acao === 'link' && <Icone nome="seta" t={20} />}</a>}
          </div>
        ) : (
          <form ref={form} className="convite-form" noValidate onSubmit={enviar}>
            {aos && passos.length > 1 && <div className="convite-passos" role="progressbar" aria-valuemin={1} aria-valuemax={passos.length} aria-valuenow={atual + 1} aria-label="Andamento">{passos.map((_, i) => <i key={i} data-ok={i <= atual || undefined} />)}</div>}
            <div className="convite-perguntas">
              {(aos ? passos : d.campos.map((c) => [c])).map((l, i) => (
                <div key={l.at(-1)!.id} className="pergunta" hidden={aos && i !== atual} data-meia={(!aos && l[0].meia) || undefined} style={{ '--i': aos ? 0 : i } as CSSProperties}>{l.map((c) => <Pergunta key={c.id} c={c} />)}</div>
              ))}
            </div>
            <label className="convite-isca" aria-hidden="true">Não preencha<input name="site" tabIndex={-1} autoComplete="off" /></label>
            {erro && <p className="erro-campo" role="alert">{erro}</p>}
            <div className="convite-pe">
              <button className="botao principal alto" disabled={indo}>{indo ? 'Enviando' : ultimo ? d.botao : 'Continuar'}<Icone nome="seta" t={20} /></button>
              {aos && atual > 0 && <button type="button" className="botao limpo" onClick={() => andar(atual - 1)}>Voltar</button>}
            </div>
            <p className="convite-aviso">{d.rodape || `Seus dados vão só para ${d.empresa}, para entrar em contato com você.`}</p>
          </form>
        )}
        {e.entrada === 'penas' && <div className="convite-cortina" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div>}
      </div>
    </div>
  )
}
