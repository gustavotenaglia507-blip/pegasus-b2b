import { type FormEvent, useEffect, useState } from 'react'
import { lerPct, pctTexto, plural, primeiroNome } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { useEu } from '../kit/eu.tsx'
import { Caixa, Campo, Dinheiro, Gaveta, SelecaoPessoa } from '../kit/pecas.tsx'

type Ficha = { nome: string; email: string; telefone: string; cargo_id: number; gestor_id: number | null; meta: number; meta_dia: number }
function Campos({ f, mudar, id }: { f: Ficha; mudar: (f: Ficha) => void; id?: number }) {
  const eu = useEu()
  const { data } = useVer('hierarquia')
  const cargos = data?.cargos.filter((c) => eu.nivel === 1 || c.nivel > eu.nivel || c.id === f.cargo_id) ?? []
  const cargo = cargos.find((c) => c.id === f.cargo_id)
  return (
    <div className="grade-campos">
      <Campo nome="Nome" toda><input className="entrada" required value={f.nome} maxLength={80} autoFocus data-foco onChange={(e) => mudar({ ...f, nome: e.target.value })} /></Campo>
      <Campo nome="E-mail de acesso"><input className="entrada" type="email" required value={f.email} onChange={(e) => mudar({ ...f, email: e.target.value })} /></Campo>
      <Campo nome="Telefone"><input className="entrada" inputMode="tel" value={f.telefone} onChange={(e) => mudar({ ...f, telefone: e.target.value })} /></Campo>
      <Campo nome="Cargo" dica={cargo && { proprio: 'Vê só os próprios dados.', equipe: 'Vê os dados de quem está abaixo.', empresa: 'Vê os dados de todos os funcionários.' }[cargo.alcance]}>
        <select className="entrada" value={f.cargo_id} onChange={(e) => mudar({ ...f, cargo_id: Number(e.target.value) })}>{cargos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
      </Campo>
      <Campo nome="Responde a"><SelecaoPessoa valor={String(f.gestor_id ?? '')} vazio={eu.nivel === 1 ? 'Ninguém, é o topo' : undefined} sem={id} aoMudar={(v) => mudar({ ...f, gestor_id: v ? Number(v) : null })} /></Campo>
      <Campo nome="Meta de vendas por mês" dica="Deixe zerado para quem não vende. A meta de quem lidera é a soma da equipe."><Dinheiro valor={f.meta || null} aoMudar={(v) => mudar({ ...f, meta: v ?? 0 })} /></Campo>
      <Campo nome="Contatos por dia"><input className="entrada" type="number" min={1} max={300} value={f.meta_dia} onChange={(e) => mudar({ ...f, meta_dia: Number(e.target.value) })} /></Campo>
    </div>
  )
}
export function NovaPessoa({ aberta, aoFechar, aoCriar, gestor }: { aberta: boolean; aoFechar: () => void; aoCriar: (x: { nome: string; senha: string }) => void; gestor?: number }) {
  const eu = useEu()
  const { data } = useVer('hierarquia', undefined, aberta)
  const [f, setF] = useState<Ficha | null>(null)
  const criar = useFazer('pessoa.criar', (r) => aoCriar({ nome: f!.nome, senha: r.senha }))
  useEffect(() => {
    if (!aberta) return setF(null)
    if (data && !f) setF({ nome: '', email: '', telefone: '', cargo_id: data.cargos[data.cargos.length - 1].id, gestor_id: gestor ?? eu.id, meta: 0, meta_dia: 15 })
  }, [aberta, data])
  return (
    <Gaveta aberta={aberta} aoFechar={aoFechar} setor="rh" titulo="Cadastrar pessoa" frase="O sistema cria uma senha provisória para o primeiro acesso." pe={<button form="nova-pessoa" className="botao principal" disabled={criar.indo}>Cadastrar</button>}>
      {f && <form id="nova-pessoa" onSubmit={(e: FormEvent) => { e.preventDefault(); criar.rodar(f) }}><Campos f={f} mudar={setF} /></form>}
    </Gaveta>
  )
}
/** A senha aparece uma vez. Depois disso, só criando outra. */
export function Entregue({ x, aoFechar }: { x: { nome: string; senha: string } | null; aoFechar: () => void }) {
  return (
    <Caixa aberta={!!x} aoFechar={aoFechar} titulo={`Senha de ${primeiroNome(x?.nome ?? '')}`} pe={<><button type="button" className="botao" onClick={() => navigator.clipboard.writeText(x!.senha).then(() => dizer('Senha copiada'), () => dizer('O navegador não deixou copiar', { mal: true }))}>Copiar</button><button type="button" className="botao principal" onClick={aoFechar}>Pronto</button></>}>
      <p className="senha">{x?.senha}</p>
      <p>Entregue para a pessoa agora. A senha não aparece de novo, e o sistema pede uma nova no primeiro acesso.</p>
    </Caixa>
  )
}
function ComissaoDaPessoa({ id }: { id: number }) {
  const c = useVer('empresa').data?.comissao
  const mudar = useFazer('comissao.mudar')
  const propria = c?.pessoas[id]
  const [t, setT] = useState('')
  useEffect(() => setT(propria === undefined ? '' : pctTexto(propria)), [propria])
  if (!c) return null
  const pct = lerPct(t)
  return (
    <section>
      <h3>Comissão</h3>
      <form className="lado-a-lado" onSubmit={(e) => { e.preventDefault(); mudar.rodar({ pessoa: id, pct: t.trim() ? pct : null }) }}>
        <Campo nome="Por venda, em %" dica={`Em branco, vale a de todos: ${pctTexto(c.geral)}%.`}><input className="entrada" inputMode="decimal" placeholder={pctTexto(c.geral)} value={t} onChange={(e) => setT(e.target.value)} /></Campo>
        <button className="botao" disabled={mudar.indo || (!!t.trim() && pct === null)}>Salvar</button>
      </form>
    </section>
  )
}
type P = Extract<Resposta<'perfil'>, { completo: true }>
export function EditarPessoa({ d, aberta, aoFechar, aoSenha }: { d: P; aberta: boolean; aoFechar: () => void; aoSenha: (x: { nome: string; senha: string }) => void }) {
  const eu = useEu()
  const p = d.pessoa
  const [f, setF] = useState<Ficha>(p)
  const [sair, setSair] = useState(false)
  const [carteira, setCarteira] = useState('')
  const salvar = useFazer('pessoa.editar', aoFechar)
  const senha = useFazer('pessoa.senha', (r) => { aoFechar(); aoSenha({ nome: p.nome, senha: r.senha }) })
  const desligar = useFazer('pessoa.desligar', () => { setSair(false); aoFechar() })
  useEffect(() => { if (aberta) setF({ nome: p.nome, email: p.email, telefone: p.telefone, cargo_id: p.cargo_id, gestor_id: p.gestor_id, meta: p.meta, meta_dia: p.meta_dia }), setSair(false) }, [aberta])
  const abertos = d.negocios.length
  return (
    <Gaveta aberta={aberta} aoFechar={aoFechar} setor="rh" titulo={`Cadastro de ${primeiroNome(p.nome)}`} pe={<button form="editar-pessoa" className="botao principal" disabled={salvar.indo}>Salvar</button>}>
      <form id="editar-pessoa" onSubmit={(e) => { e.preventDefault(); salvar.rodar({ id: p.id, ...f }) }}><Campos f={f} mudar={setF} id={p.id} /></form>
      {eu.nivel === 1 && d.comissao && <ComissaoDaPessoa id={p.id} />}
      <section>
        <h3>Acesso</h3>
        <p className="apoio" style={{ marginBottom: 12 }}>A senha atual deixa de valer e a pessoa sai de todos os aparelhos.</p>
        <button type="button" className="botao" disabled={senha.indo} onClick={() => senha.rodar({ id: p.id })}>Criar senha provisória</button>
      </section>
      {p.id !== eu.id && (
        <section>
          <h3>Desligar</h3>
          <p className="apoio" style={{ marginBottom: 12 }}>O acesso termina na hora. O histórico continua na empresa.</p>
          {sair ? (
            <div className="pilha">
              <Campo nome={abertos ? `Quem fica com os leads e ${plural(abertos, 'negócio', 'negócios')}` : 'Quem fica com os leads'}><SelecaoPessoa valor={carteira} vazio={abertos ? 'Escolha a pessoa' : 'Ninguém ainda'} sem={p.id} aoMudar={setCarteira} /></Campo>
              <div className="acoes"><button type="button" className="botao perigo" disabled={desligar.indo || (!!abertos && !carteira)} onClick={() => desligar.rodar({ id: p.id, carteira: carteira ? Number(carteira) : null })}>Desligar {primeiroNome(p.nome)}</button><button type="button" className="botao" onClick={() => setSair(false)}>Cancelar</button></div>
            </div>
          ) : <button type="button" className="botao" onClick={() => setSair(true)}>Desligar da equipe</button>}
        </section>
      )}
    </Gaveta>
  )
}
