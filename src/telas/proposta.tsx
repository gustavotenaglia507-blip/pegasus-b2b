import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { comAno, hoje } from '../../shared/datas.ts'
import { cnpjBonito, reais } from '../../shared/numeros.ts'
import { type ItemProposta, letraSobre, somarProposta, totalItem } from '../../shared/proposta.ts'
import { type Resposta, cliente, pedir, useFazer, useVer } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { Bloco, Campo, Dinheiro, Pronto } from '../kit/pecas.tsx'
import { Icone } from '../marca/icone.tsx'

type P = Resposta<'proposta'>
type Linha = { k: number; nome: string; qtd: string; preco: number | null }
type Ficha = { itens: Linha[]; desconto: number | null; validade: string; condicoes: string; observacoes: string }
const lerQtd = (t: string) => Number(t.trim().replace(',', '.'))
let k = 0
export default function Proposta() {
  const id = Number(useParams().id)
  const q = useVer('proposta', { id })
  return <Pronto q={q} altura={700}>{(p) => (p.id === id ? <Aberta key={p.id} p={p} /> : <div className="espera" />)}</Pronto>
}
function Aberta({ p }: { p: P }) {
  const ir = useNavigate()
  const muda = p.situacao === 'rascunho' && p.aberto
  const [f, setF] = useState<Ficha>(() => ({ itens: p.itens.map((i) => ({ k: k++, nome: i.nome, qtd: String(i.qtd).replace('.', ','), preco: i.preco })), desconto: p.desconto || null, validade: p.validade, condicoes: p.condicoes, observacoes: p.observacoes }))
  const [salvo, setSalvo] = useState<'sim' | 'indo' | 'erro'>('sim')
  const itens: ItemProposta[] = f.itens.map((i) => ({ nome: i.nome.trim(), qtd: lerQtd(i.qtd) || 0, preco: i.preco ?? 0 }))
  const conta = somarProposta(itens, f.desconto ?? 0)
  const falta = !itens.length ? 'Coloque pelo menos um item' : itens.some((i) => !i.nome) ? 'Descreva todos os itens' : itens.some((i) => !(i.qtd > 0)) ? 'Confira as quantidades' : !conta.total ? 'Coloque o preço' : (f.desconto ?? 0) > conta.soma ? 'O desconto passou do total' : !f.validade ? 'Escolha a validade' : f.validade < hoje() && muda ? 'A validade já passou' : ''
  const enviada = useFazer('proposta.enviada')
  const copiar = useFazer('proposta.copiar', (r) => ir(`/proposta/${r.id}`))
  const apagar = useFazer('proposta.apagar', () => ir(`/vendas?negocio=${p.negocio_id}`))
  const guardar = async () => {
    setSalvo('indo')
    try {
      await pedir('fazer/proposta.salvar', { id: p.id, itens, desconto: f.desconto ?? 0, validade: f.validade, condicoes: f.condicoes, observacoes: f.observacoes })
      setSalvo('sim')
      void cliente.invalidateQueries({ queryKey: ['proposta'] })
      void cliente.invalidateQueries({ queryKey: ['negocio'] })
      return true
    } catch (e) {
      setSalvo('erro')
      dizer((e as Error).message, { mal: true })
      return false
    }
  }
  // salva sozinha pouco depois de parar de escrever, e também ao sair da tela
  const inicio = useRef(true)
  const pendente = useRef<(() => void) | null>(null)
  const podeGuardar = itens.every((i) => i.qtd > 0) && !!f.validade && (f.desconto ?? 0) <= conta.soma
  useEffect(() => {
    if (inicio.current) return void (inicio.current = false)
    pendente.current = null
    if (!muda || !podeGuardar) return
    setSalvo('indo')
    pendente.current = guardar
    const t = setTimeout(() => { pendente.current = null; void guardar() }, 700)
    return () => clearTimeout(t)
  }, [f])
  useEffect(() => () => pendente.current?.(), [])
  useEffect(() => {
    // o nome da aba vira o nome do arquivo
    document.title = `Proposta ${p.numero} - ${p.cliente.empresa}`
  }, [p.numero, p.cliente.empresa])
  const por = (m: Partial<Ficha>) => setF((x) => ({ ...x, ...m }))
  const item = (i: number, m: Partial<Linha>) => por({ itens: f.itens.map((x) => (x.k === i ? { ...x, ...m } : x)) })
  return (
    <div className="proposta" data-setor="vendas">
      <div className="proposta-lado">
        <header>
          <p><Link className="elo" to={`/vendas?negocio=${p.negocio_id}`}>Voltar ao negócio</Link></p>
          <h1>Proposta {p.numero}</h1>
          <p className="q">{p.situacao === 'enviada' ? `Enviada em ${comAno(p.enviada_em!)}` : !p.aberto ? 'O negócio já foi fechado' : falta || (salvo === 'indo' ? 'Salvando' : salvo === 'erro' ? 'Não salvou' : 'Salva')}</p>
        </header>
        <div className="acoes">
          <button type="button" className="botao principal" disabled={muda && !!falta} onClick={async () => { if (muda && !(await guardar())) return; print() }}><Icone nome="baixar" t={16} />Salvar em PDF</button>
          {muda && <button type="button" className="botao" disabled={!!falta || enviada.indo} onClick={async () => { if (await guardar()) enviada.rodar({ id: p.id }) }}><Icone nome="confere" t={16} />Já enviei</button>}
          {p.aberto && p.situacao === 'enviada' && <button type="button" className="botao" disabled={copiar.indo} onClick={() => copiar.rodar({ id: p.id })}><Icone nome="copiar" t={16} />Fazer nova versão</button>}
          {muda && <button type="button" className="botao limpo" disabled={apagar.indo} onClick={() => { pendente.current = null; apagar.rodar({ id: p.id }) }}>Apagar</button>}
        </div>
        <p className="q">Na janela que abrir, escolha Salvar como PDF. Depois mande o arquivo pelo WhatsApp ou e-mail{muda ? ' e toque em Já enviei: o negócio passa a valer o total daqui.' : '.'}</p>
        {muda && (
          <>
            <Bloco titulo="Itens">
              <ul className="proposta-itens">
                {f.itens.map((i, n) => (
                  <li key={i.k}>
                    <input className="entrada" aria-label={`Descrição do item ${n + 1}`} placeholder="O que está incluído" maxLength={300} value={i.nome} onChange={(e) => item(i.k, { nome: e.target.value })} />
                    <Campo nome="Quantidade"><input className="entrada" inputMode="decimal" value={i.qtd} onChange={(e) => item(i.k, { qtd: e.target.value })} /></Campo>
                    <Campo nome="Preço"><Dinheiro valor={i.preco} aoMudar={(preco) => item(i.k, { preco })} /></Campo>
                    <button type="button" className="botao limpo menor" aria-label={`Tirar item ${n + 1}`} title="Tirar" disabled={f.itens.length === 1} onClick={() => por({ itens: f.itens.filter((x) => x.k !== i.k) })}><Icone nome="fechar" t={12} /></button>
                  </li>
                ))}
              </ul>
              <button type="button" className="botao menor" disabled={f.itens.length >= 60} onClick={() => por({ itens: [...f.itens, { k: k++, nome: '', qtd: '1', preco: null }] })}><Icone nome="mais" t={14} />Novo item</button>
            </Bloco>
            <Bloco titulo="Condições">
              <div className="grade-campos">
                <Campo nome="Desconto"><Dinheiro valor={f.desconto} aoMudar={(desconto) => por({ desconto })} /></Campo>
                <Campo nome="Vale até"><input className="entrada" type="date" min={hoje()} value={f.validade} onChange={(e) => por({ validade: e.target.value })} /></Campo>
                <Campo nome="Pagamento e prazo" toda dica="Fica guardado para a sua próxima proposta."><textarea className="entrada" maxLength={2000} value={f.condicoes} onChange={(e) => por({ condicoes: e.target.value })} /></Campo>
                <Campo nome="Observações" toda><textarea className="entrada" maxLength={2000} value={f.observacoes} onChange={(e) => por({ observacoes: e.target.value })} /></Campo>
              </div>
            </Bloco>
          </>
        )}
        {p.direcao && <p className="q">{p.pro ? <><Link className="elo" to="/empresa">Mudar logo, cor e dados da empresa</Link></> : <>No plano Pro, a proposta sai com a sua logo e a sua cor. <Link className="elo" to="/empresa">Ver planos</Link></>}</p>}
      </div>
      <Folha p={p} itens={itens} conta={conta} f={f} />
    </div>
  )
}
function Folha({ p, itens, conta, f }: { p: P; itens: ItemProposta[]; conta: ReturnType<typeof somarProposta>; f: Ficha }) {
  const c = p.cliente
  return (
    <article className="folha" aria-label="Como a proposta vai ficar" style={{ '--marca': p.marca.cor, '--sobre': letraSobre(p.marca.cor) } as CSSProperties}>
      <header>
        <div>{p.marca.logo ? <img src={p.marca.logo} alt={p.marca.nome} /> : <strong>{p.marca.nome}</strong>}</div>
        <p>Proposta {p.numero}<br />{comAno(p.enviada_em ?? p.criada_em)}</p>
      </header>
      <section className="folha-quem">
        <div><small>Para</small><b>{c.empresa}</b>{[c.contato, c.cnpj && c.cnpj.length === 14 ? `CNPJ ${cnpjBonito(c.cnpj)}` : '', c.endereco, [c.cidade, c.uf].filter(Boolean).join(', ')].filter(Boolean).map((t) => <span key={t}>{t}</span>)}</div>
        <div><small>De</small><b>{p.marca.nome}</b><span style={{ whiteSpace: 'pre-line' }}>{p.marca.dados}</span></div>
      </section>
      <table>
        <thead><tr><th>Item</th><th>Qtd.</th><th>Preço</th><th>Total</th></tr></thead>
        <tbody>{itens.map((i, n) => <tr key={n}><td>{i.nome || 'Item sem descrição'}</td><td>{String(i.qtd).replace('.', ',')}</td><td>{reais(i.preco)}</td><td>{reais(totalItem(i))}</td></tr>)}</tbody>
      </table>
      <div className="folha-total">
        {conta.desconto > 0 && <><p><span>Soma</span>{reais(conta.soma)}</p><p><span>Desconto</span>{reais(-conta.desconto)}</p></>}
        <p><span>Total</span><strong>{reais(conta.total)}</strong></p>
      </div>
      {f.condicoes.trim() && <section><small>Pagamento e prazo</small><p>{f.condicoes}</p></section>}
      {f.observacoes.trim() && <section><small>Observações</small><p>{f.observacoes}</p></section>}
      <footer>
        <p>{f.validade && <>Válida até <b>{comAno(f.validade)}</b></>}</p>
        <p><b>{p.vendedor.nome}</b>{[p.vendedor.telefone, p.vendedor.email].filter(Boolean).map((t) => <span key={t}>{t}</span>)}</p>
      </footer>
      {!p.pro && <p className="folha-pegasus">Feita com o Pegasus enterprises</p>}
    </article>
  )
}
