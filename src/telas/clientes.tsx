import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { MOTIVOS_VOLTA, type MotivoVolta, motivoVolta } from '../../shared/clientes.ts'
import { comAno, diaFalado, hoje, mesLongo, proximoUtil, somar } from '../../shared/datas.ts'
import { ehCelular, inteiro, lerFone, nomeCurto, plural, reais, reaisCurto } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { useEu } from '../kit/eu.tsx'
import { Abertura, Bloco, Caixa, Campo, EscolhaPessoa, Pronto, Rosto, Vazio, abrirLinha, useParam } from '../kit/pecas.tsx'
import { saiu } from '../kit/retorno.ts'
import { Icone, type NomeIcone, iconeDoRamo } from '../marca/icone.tsx'
import { Escrever, useCorreio } from './escrever.tsx'
import { LeadAberto } from './leads.tsx'

const DESENHO: Record<MotivoVolta, NomeIcone> = { acompanhar: 'conversou', indicacao: 'reconhecimento', vender: 'negocio', renovar: 'repetir' }
type D = Resposta<'clientes'>
type V = D['fazer'][number]
export default function Clientes() {
  const eu = useEu()
  const [pessoa, setPessoa] = useParam('pessoa')
  const [aberto, setAberto] = useParam('lead')
  const [t, setT] = useState('')
  const [carta, setCarta] = useState<V | null>(null)
  const [lembrar, setLembrar] = useState<{ id: number; empresa: string } | null>(null)
  const q = useVer('clientes', { pessoa: pessoa ? Number(pessoa) : null, busca: t })
  const d = q.data
  return (
    <>
      <Abertura titulo="Clientes" icone="qualificado" frase={d && (d.total.n || t ? <>{d.paraFazer ? <><strong>{plural(d.paraFazer, 'cliente', 'clientes')}</strong> para procurar hoje. </> : 'Ninguém para procurar hoje. '}{plural(d.total.n, 'empresa já comprou', 'empresas já compraram')}, {reaisCurto(d.total.vendido)} no total.</> : 'Quem compra aparece aqui.')}>
        <EscolhaPessoa valor={pessoa} aoMudar={setPessoa} />
        {!!d?.total.n && <Link className="botao" to="/prospeccao?aba=gemeos"><Icone nome="gemeos" t={18} />Achar parecidos</Link>}
      </Abertura>
      <Pronto q={q}>
        {(d) => !d.total.n && !t ? (
          <div className="bloco"><Vazio icone="qualificado" titulo="Nenhum cliente ainda">Depois da primeira venda, o sistema lembra de ver se deu certo, pedir indicação e vender de novo.</Vazio></div>
        ) : (
          <>
            {d.fazer.length > 0 && <ul className="voltas" data-setor="vendas">{d.fazer.slice(0, 12).map((v) => <Volta key={v.id} v={v} gere={eu.gere} base={d.hoje} abrir={setAberto} escrever={() => setCarta(v)} />)}</ul>}
            {d.fazer.length > 12 && <p className="q" style={{ margin: '-18px 0 34px' }}>Mais {d.paraFazer - 12} depois destes.</p>}
            <div className="colunas duas">
              <div>
                <input className="entrada" type="search" placeholder="Buscar cliente" aria-label="Buscar cliente" value={t} onChange={(e) => setT(e.target.value)} style={{ marginBottom: 18 }} />
                <div className="rola">
                  <table className="tabela tabela-clientes">
                    <thead><tr><th>Cliente</th><th className="num">Comprou</th><th className="so-largo">Última compra</th><th>Próximo contato</th></tr></thead>
                    <tbody>
                      {d.clientes.map((c) => (
                        <tr key={c.id} {...abrirLinha(() => setAberto(c.id))}>
                          <td><span className="empresa-linha"><Icone nome={iconeDoRamo(c.segmento)} t={36} /><span><span className="nome-linha">{c.empresa}</span><small>{[c.cidade, eu.gere && c.dono && nomeCurto(c.dono)].filter(Boolean).join(', ')}</small></span></span></td>
                          <td className="num"><strong>{reaisCurto(c.total)}</strong>{c.compras > 1 && <small>{c.compras} vezes</small>}</td>
                          <td className="so-largo">{comAno(c.ultima)}</td>
                          <td>{c.volta ? <button type="button" className="elo maiuscula" onClick={() => setLembrar(c)}>{diaFalado(c.volta, d.hoje)}</button> : <button type="button" className="botao menor" onClick={() => setLembrar(c)}>Lembrar</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!d.clientes.length && <p className="apoio">Nenhum cliente com esse nome.</p>}
              </div>
              <Bloco titulo="O que vem pela frente" setor="vendas">
                {d.proximas.length ? <ul className="valores">{d.proximas.map((p) => <li key={p.mes + p.motivo}><Icone nome={DESENHO[p.motivo]} t={22} /><span>{motivoVolta(p.motivo).nome}, {mesLongo(`${p.mes}-01`)}</span><strong>{inteiro(p.n)}</strong></li>)}</ul> : <p className="apoio">Nada marcado.</p>}
              </Bloco>
            </div>
          </>
        )}
      </Pronto>
      <LeadAberto id={aberto ? Number(aberto) : null} aoFechar={() => setAberto(null)} />
      <Escrever para={carta && { id: carta.lead_id, empresa: carta.empresa, contato: carta.contato, email: carta.email }} texto={carta?.fala} volta={carta?.id} aoFechar={() => setCarta(null)} />
      <Lembrar c={lembrar} aoFechar={() => setLembrar(null)} />
    </>
  )
}
function Volta({ v, gere, base, abrir, escrever }: { v: V; gere: boolean; base: string; abrir: (id: number) => void; escrever: () => void }) {
  const correio = useCorreio()
  const feito = useFazer('cliente.feito')
  const adiar = useFazer('cliente.adiar')
  const tirar = useFazer('cliente.tirar')
  const f = lerFone(v.telefone)
  const indo = feito.indo || adiar.indo || tirar.indo
  const sair = (canal: 'ligacao' | 'whatsapp' | 'email') => saiu({ tipo: 'cliente', id: v.id, lead: v.lead_id, empresa: v.empresa, canal })
  return (
    <li>
      <header><Icone nome={DESENHO[v.motivo]} t={44} /><div><small>{motivoVolta(v.motivo).nome}</small><button type="button" onClick={() => abrir(v.lead_id)}><strong>{v.empresa}</strong></button></div>{gere && <Rosto nome={v.dono} tamanho={34} />}</header>
      <p className="q">{[v.contato, `comprou ${reais(v.valor)} em ${comAno(v.fechado_em)}`, v.em < base && `esperando desde ${diaFalado(v.em, base)}`, v.nota].filter(Boolean).join(', ')}</p>
      <p>{v.fala}</p>
      <div className="acoes">
        {f && ehCelular(f) && <a className="botao principal menor" target="_blank" rel="noreferrer" href={`https://wa.me/55${f}?text=${encodeURIComponent(v.fala)}`} onClick={() => sair('whatsapp')}><Icone nome="whatsapp" t={15} />WhatsApp</a>}
        {f && <a className="botao menor" href={`tel:+55${f}`} onClick={() => sair('ligacao')}><Icone nome="ligacao" t={15} />Ligar</a>}
        {v.email && correio?.ligado && <button type="button" className="botao menor" onClick={escrever}><Icone nome="email" t={15} />E-mail</button>}
        {!f && v.email && !correio?.ligado && <a className="botao menor" href={`mailto:${v.email}?body=${encodeURIComponent(v.fala)}`} onClick={() => sair('email')}><Icone nome="email" t={15} />E-mail</a>}
        <button type="button" className="botao menor" disabled={indo} onClick={() => feito.rodar({ id: v.id, resultado: 'conversou' })}>Já falei</button>
        <button type="button" className="botao limpo menor" disabled={indo} onClick={() => adiar.rodar({ id: v.id, em: proximoUtil(somar(hoje(), 7)) })}>Adiar 7 dias</button>
        <button type="button" className="botao limpo menor" disabled={indo} aria-label={`Tirar ${v.empresa} da lista`} title="Tirar da lista" onClick={() => tirar.rodar({ id: v.id })}><Icone nome="descartado" t={14} /></button>
      </div>
    </li>
  )
}
function Lembrar({ c, aoFechar }: { c: { id: number; empresa: string } | null; aoFechar: () => void }) {
  const [motivo, setMotivo] = useState<MotivoVolta>('vender')
  const [em, setEm] = useState('')
  const [nota, setNota] = useState('')
  const marcar = useFazer('cliente.lembrar', aoFechar)
  useEffect(() => { if (c) setMotivo('vender'), setEm(proximoUtil(somar(hoje(), 7))), setNota('') }, [c])
  return (
    <Caixa aberta={!!c} aoFechar={aoFechar} titulo={`Voltar a falar com ${c?.empresa ?? ''}`} pe={<><button type="button" className="botao" onClick={aoFechar}>Cancelar</button><button type="button" className="botao principal" disabled={!em || marcar.indo} onClick={() => marcar.rodar({ lead: c!.id, motivo, em, nota })}>Lembrar</button></>}>
      <div className="pilha">
        <div className="ramos">{MOTIVOS_VOLTA.map((m) => <button key={m.id} type="button" aria-pressed={motivo === m.id} onClick={() => setMotivo(m.id)}><Icone nome={DESENHO[m.id]} t={18} />{m.nome}</button>)}</div>
        <Campo nome="Dia"><input className="entrada" type="date" min={hoje()} value={em} onChange={(e) => setEm(e.target.value)} /></Campo>
        <Campo nome="Anotação, se quiser"><input className="entrada" maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} /></Campo>
      </div>
    </Caixa>
  )
}
