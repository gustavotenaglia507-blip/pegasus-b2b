import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Lead } from '../../server/leads.ts'
import { type Canal, type EtapaLead, UFS, nomeEtapaLead } from '../../shared/comercial.ts'
import { diaFalado, hoje, proximoUtil, quando, somar } from '../../shared/datas.ts'
import { cnpjBonito, ehCelular, inteiro, lerFone, nomeCurto, plural, reaisCurto } from '../../shared/numeros.ts'
import { type Resposta, buscarFora, pedir, useFazer, useVer } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { useEu } from '../kit/eu.tsx'
import { Abertura, Caixa, Campo, Dinheiro, EscolhaPessoa, Gaveta, Numero, Pronto, Rosto, SelecaoPessoa, Vazio, abrirLinha, useParam } from '../kit/pecas.tsx'
import { baixarCsv, colunas, lerArquivo, lerCsv } from '../kit/planilha.ts'
import { Icone, iconeDoRamo } from '../marca/icone.tsx'
import { type Saida, saiu } from '../kit/retorno.ts'
import { BotaoReuniao } from './agenda.tsx'
import { Bloqueio, Escrever, useCorreio } from './escrever.tsx'
import { Historia } from './historia.tsx'

export function Etapa({ etapa }: { etapa: EtapaLead }) {
  return (
    <span className="etapa" data-etapa={etapa}>
      <Icone nome={etapa} t={20} />
      {nomeEtapaLead[etapa]}
    </span>
  )
}

export default function Leads() {
  const eu = useEu()
  const [busca, setBusca] = useParam('q')
  const [etapa, setEtapa] = useParam('etapa')
  const [dono, setDono] = useParam('dono')
  const [segmento, setSegmento] = useParam('segmento')
  const [uf, setUf] = useParam('uf')
  const [ordem, setOrdem] = useParam('ordem')
  const [aberto, setAberto] = useParam('lead')
  const [t, setT] = useState(busca)
  const [mostra, setMostra] = useState(60)
  const [sel, setSel] = useState<Set<number>>(new Set())
  const [novo, setNovo] = useState(false)
  const [planilha, setPlanilha] = useState(false)
  const [apagar, setApagar] = useState(false)
  useEffect(() => {
    if (t === busca) return
    const x = setTimeout(() => setBusca(t), 220)
    return () => clearTimeout(x)
  }, [t])
  useEffect(() => {
    setMostra(60)
    setSel(new Set())
  }, [busca, etapa, dono, segmento, uf, ordem])
  const filtros = { busca, etapa, dono: dono || null, segmento, uf, ordem }
  const q = useVer('leads', { ...filtros, mostra })
  const distribuir = useFazer('leads.distribuir', () => setSel(new Set()))
  const tirar = useFazer('leads.apagar', () => {
    setSel(new Set())
    setApagar(false)
  })
  const d = q.data
  const filtrado = !!(busca || etapa || segmento || uf || dono)
  const total = d?.etapas.reduce((s, e) => s + e.n, 0) ?? 0
  const baixar = async () => {
    const r = await pedir<Resposta<'leads'>>('ver/leads', { ...filtros, mostra: 5000 })
    baixarCsv(`leads-${hoje()}.csv`, ['Empresa', 'CNPJ', 'Segmento', 'Porte', 'Cidade', 'UF', 'Telefone', 'E-mail', 'Contato', 'Cargo', 'Etapa', 'Responsável', 'Próximo contato', 'Origem'], r.leads.map((l) => [l.empresa, l.cnpj ? cnpjBonito(l.cnpj) : '', l.segmento, l.porte, l.cidade, l.uf, l.telefone, l.email, l.contato, l.contato_cargo, nomeEtapaLead[l.etapa], l.dono ?? '', l.proximo_em ?? '', l.origem]))
  }
  return (
    <>
      <Abertura
        titulo="Banco de leads"
        icone="leads"
        frase={d && (
          <>
            {d.paraHoje ? <><strong>{plural(d.paraHoje, 'lead', 'leads')}</strong> para falar hoje.</> : 'Nenhum lead para falar hoje.'}{' '}
            {d.semDono > 0 && <>{plural(d.semDono, 'ainda está', 'ainda estão')} sem dono.</>}
          </>
        )}
      >
        <EscolhaPessoa valor={dono} aoMudar={setDono} extra={eu.distribui ? [{ id: 'sem', nome: 'Sem dono' }] : undefined} />
        <button type="button" className="botao" onClick={() => setPlanilha(true)}><Icone nome="subir" t={16} />Importar planilha</button>
        <button type="button" className="botao" onClick={() => setNovo(true)}><Icone nome="mais" t={15} />Novo lead</button>
        <Link className="botao principal" to="/prospeccao?aba=empresas"><Icone nome="busca" t={16} />Buscar empresas</Link>
      </Abertura>

      <div className="etapas" role="group" aria-label="Etapa">
        <button type="button" aria-pressed={!etapa} onClick={() => setEtapa(null)}>
          <Icone nome="todos" t={56} />
          <strong className="cartaz"><Numero v={total} /></strong>
          Todos
        </button>
        {d?.etapas.map((e) => (
          <button key={e.id} type="button" aria-pressed={etapa === e.id} onClick={() => setEtapa(etapa === e.id ? null : e.id)}>
            <Icone nome={e.id} t={56} />
            <strong className="cartaz"><Numero v={e.n} /></strong>
            {e.nome}
          </button>
        ))}
      </div>

      <div className="filtros">
        <input className="entrada" type="search" placeholder="Empresa, contato, telefone, cidade ou CNPJ" aria-label="Buscar no banco" value={t} onChange={(e) => setT(e.target.value)} />
        <select className="entrada" aria-label="Segmento" value={segmento} onChange={(e) => setSegmento(e.target.value)}>
          <option value="">Todos os segmentos</option>
          {d?.segmentos.map((s) => <option key={s.nome} value={s.nome}>{s.nome} ({s.n})</option>)}
        </select>
        <select className="entrada" aria-label="Estado" value={uf} onChange={(e) => setUf(e.target.value)}>
          <option value="">Todos os estados</option>
          {d?.ufs.map((s) => <option key={s.nome} value={s.nome}>{s.nome} ({s.n})</option>)}
        </select>
        <select className="entrada" aria-label="Ordem" value={ordem} onChange={(e) => setOrdem(e.target.value)}>
          <option value="">Mais novos</option>
          <option value="proximo">Próximo contato</option>
          <option value="mexido">Última conversa</option>
          <option value="nome">Nome</option>
        </select>
        <button type="button" className="botao limpo" onClick={baixar}><Icone nome="baixar" t={16} />Baixar planilha</button>
      </div>

      <Pronto q={q}>
        {(d) =>
          d.leads.length === 0 ? (
            <div className="bloco">
              <Vazio
                icone={filtrado ? 'busca' : 'leads'}
                titulo={filtrado ? 'Nenhum lead com esses filtros' : 'O banco ainda está vazio'}
                acao={filtrado ? <button type="button" className="botao" onClick={() => { setT(''); for (const f of [setEtapa, setDono, setSegmento, setUf]) f(null); setBusca(null) }}>Limpar filtros</button> : <Link className="botao principal" to="/prospeccao?aba=empresas">Buscar empresas</Link>}
              >
                {filtrado ? 'Tire um dos filtros para ver mais empresas.' : 'Busque empresas por ramo e cidade, importe uma planilha ou cadastre uma por uma.'}
              </Vazio>
            </div>
          ) : (
            <div>
              <div className="rola">
                <table className="tabela tabela-leads">
                  <thead>
                    <tr>
                      {eu.distribui && (
                        <th style={{ width: 34 }}>
                          <input type="checkbox" className="caixa" aria-label="Marcar todos desta lista" checked={sel.size > 0 && sel.size === d.leads.length} ref={(x) => void (x && (x.indeterminate = sel.size > 0 && sel.size < d.leads.length))} onChange={(e) => setSel(e.target.checked ? new Set(d.leads.map((l) => l.id)) : new Set())} />
                        </th>
                      )}
                      <th>Empresa</th>
                      <th className="so-largo">Contato</th>
                      <th className="so-largo">Lugar</th>
                      <th>Etapa</th>
                      <th className="so-largo">Próximo contato</th>
                      {eu.gere && <th className="so-largo">Responsável</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {d.leads.map((l) => {
                      const atrasado = !!l.proximo_em && l.proximo_em < d.hoje
                      return (
                        <tr key={l.id} {...abrirLinha(() => setAberto(l.id))} data-marcada={sel.has(l.id) || undefined}>
                          {eu.distribui && (
                            <td>
                              <input type="checkbox" className="caixa" aria-label={`Marcar ${l.empresa}`} checked={sel.has(l.id)} onChange={(e) => setSel((s) => { const x = new Set(s); e.target.checked ? x.add(l.id) : x.delete(l.id); return x })} />
                            </td>
                          )}
                          <td><span className="empresa-linha"><Icone nome={iconeDoRamo(l.segmento)} t={36} /><span><span className="nome-linha">{l.empresa}</span><small>{l.segmento || 'Sem segmento'}</small></span></span></td>
                          <td className="so-largo">{l.telefone || l.email || 'Sem contato'}<small>{[l.contato, l.contato_cargo].filter(Boolean).join(', ') || 'Contato não informado'}</small></td>
                          <td className="so-largo">{l.cidade ? `${l.cidade}${l.uf ? `, ${l.uf}` : ''}` : l.uf || ''}<small>{l.porte}</small></td>
                          <td><Etapa etapa={l.etapa} />{l.motivo && <small>{l.motivo}</small>}</td>
                          <td className={`so-largo ${atrasado ? 'ruim' : ''}`}>{l.proximo_em ? <span className="maiuscula">{diaFalado(l.proximo_em, d.hoje)}</span> : <span className="apoio">{l.etapa === 'negocio' ? 'Em Vendas' : l.dono_id ? 'Fora da fila' : 'Sem dono'}</span>}</td>
                          {eu.gere && <td className="so-largo" style={{ whiteSpace: 'nowrap' }}>{l.dono ? <span className="pessoa"><Rosto nome={l.dono} tamanho={32} />{nomeCurto(l.dono)}</span> : <span className="apoio">Sem dono</span>}</td>}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {d.achados > d.leads.length && (
                <button type="button" className="botao mais" onClick={() => setMostra(mostra + 120)}>
                  Mostrar mais, {inteiro(d.leads.length)} de {inteiro(d.achados)}
                </button>
              )}
            </div>
          )
        }
      </Pronto>

      {sel.size > 0 && (
        <div className="bandeja" data-cheio="geral">
          <strong>{plural(sel.size, 'lead marcado', 'leads marcados')}</strong>
          <select className="entrada curta" aria-label="Passar para" value="" disabled={distribuir.indo} onChange={(e) => e.target.value && distribuir.rodar({ ids: [...sel], para: e.target.value })}>
            <option value="">Passar para</option>
            <option value="roda">Dividir entre a equipe</option>
            {eu.equipe.filter((p) => p.ponta).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            <option value="sem">Deixar sem dono</option>
          </select>
          <button type="button" className="botao perigo" onClick={() => setApagar(true)}><Icone nome="descartado" t={16} />Apagar</button>
          <button type="button" className="botao limpo" onClick={() => setSel(new Set())}>Desmarcar</button>
        </div>
      )}
      {dono === 'sem' && !sel.size && !!d?.leads.length && (
        <div className="bandeja" data-cheio="geral">
          <strong>{plural(d.semDono, 'lead sem dono', 'leads sem dono')}</strong>
          <button type="button" className="botao principal" disabled={distribuir.indo} onClick={() => distribuir.rodar({ semDono: true, para: 'roda' })}>Dividir entre a equipe</button>
        </div>
      )}
      <Caixa aberta={apagar} aoFechar={() => setApagar(false)} titulo={`Apagar ${plural(sel.size, 'lead', 'leads')}?`} pe={<><button type="button" className="botao" onClick={() => setApagar(false)}>Manter</button><button type="button" className="botao perigo" disabled={tirar.indo} onClick={() => tirar.rodar({ ids: [...sel] })}>Apagar de vez</button></>}>
        <p>O cadastro e a ligação com o histórico somem. Isso não volta atrás.</p>
      </Caixa>
      <LeadAberto id={aberto ? Number(aberto) : null} aoFechar={() => setAberto(null)} />
      <NovoLead aberto={novo} aoFechar={() => setNovo(false)} aoCriar={(id) => { setNovo(false); setAberto(id) }} />
      <Importar aberto={planilha} aoFechar={() => setPlanilha(false)} />
    </>
  )
}

const CAMPOS = [['empresa', 'Empresa'], ['cnpj', 'CNPJ'], ['contato', 'Contato'], ['contato_cargo', 'Cargo do contato'], ['telefone', 'Telefone'], ['email', 'E-mail'], ['segmento', 'Segmento'], ['cidade', 'Cidade'], ['uf', 'Estado'], ['site', 'Site']] as const
type Ficha = Partial<Record<(typeof CAMPOS)[number][0] | 'nota' | 'endereco' | 'porte' | 'telefone2', string | null>>
function CamposLead({ f, mudar }: { f: Ficha; mudar: (f: Ficha) => void }) {
  return (
    <div className="grade-campos">
      {CAMPOS.map(([k, nome]) => (
        <Campo key={k} nome={nome} toda={k === 'empresa'}>
          {k === 'uf' ? (
            <select className="entrada" value={f.uf ?? ''} onChange={(e) => mudar({ ...f, uf: e.target.value })}>
              <option value="">Não informado</option>
              {UFS.map((u) => <option key={u}>{u}</option>)}
            </select>
          ) : (
            <input className="entrada" required={k === 'empresa'} autoFocus={k === 'empresa'} data-foco={k === 'empresa' || undefined} inputMode={k === 'telefone' || k === 'cnpj' ? 'tel' : undefined} value={(k === 'cnpj' ? f.cnpj && (f.cnpj.length === 14 ? cnpjBonito(f.cnpj) : f.cnpj) : f[k]) ?? ''} onChange={(e) => mudar({ ...f, [k]: e.target.value })} />
          )}
        </Campo>
      ))}
      <Campo nome="Anotação" toda>
        <textarea className="entrada" value={f.nota ?? ''} onChange={(e) => mudar({ ...f, nota: e.target.value })} />
      </Campo>
    </div>
  )
}
export function ParaQuem({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  const eu = useEu()
  if (!eu.distribui) return null
  return (
    <Campo nome="Quem vai procurar" toda>
      <select className="entrada" value={valor} onChange={(e) => aoMudar(e.target.value)}>
        <option value="roda">Dividir entre a equipe</option>
        {eu.equipe.filter((p) => p.ponta).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        <option value="sem">Ninguém ainda</option>
      </select>
    </Campo>
  )
}
function NovoLead({ aberto, aoFechar, aoCriar }: { aberto: boolean; aoFechar: () => void; aoCriar: (id: number) => void }) {
  const [f, setF] = useState<Ficha>({})
  const [para, setPara] = useState('roda')
  const [vendo, setVendo] = useState(false)
  const criar = useFazer('lead.criar', (r) => aoCriar(r.id))
  useEffect(() => { if (aberto) setF({}) }, [aberto])
  const completar = async () => {
    setVendo(true)
    try {
      const e = await buscarFora('cnpj', { cnpj: f.cnpj ?? '' })
      setF((x) => ({ ...x, empresa: x.empresa || e.empresa, segmento: e.segmento, porte: e.porte, cidade: e.cidade, uf: e.uf, endereco: e.endereco, telefone: x.telefone || e.telefone, telefone2: e.telefone2, email: x.email || e.email, contato: x.contato || e.contato, cnpj: e.cnpj }))
    } catch (e) {
      dizer((e as Error).message, { mal: true })
    }
    setVendo(false)
  }
  return (
    <Gaveta aberta={aberto} aoFechar={aoFechar} setor="vendas" titulo="Novo lead" frase="Com o CNPJ, o sistema preenche o resto." pe={<><button form="novo-lead" className="botao principal" disabled={criar.indo}>Guardar lead</button><button type="button" className="botao" disabled={vendo || (f.cnpj ?? '').replace(/\D/g, '').length !== 14} onClick={completar}>{vendo ? 'Consultando' : 'Preencher pelo CNPJ'}</button></>}>
      <form id="novo-lead" onSubmit={(e: FormEvent) => { e.preventDefault(); criar.rodar({ lead: f, para }) }}>
        <CamposLead f={f} mudar={setF} />
        <div style={{ marginTop: 16 }}><ParaQuem valor={para} aoMudar={setPara} /></div>
      </form>
    </Gaveta>
  )
}

export function LeadAberto({ id, aoFechar }: { id: number | null; aoFechar: () => void }) {
  const eu = useEu()
  const ir = useNavigate()
  const q = useVer('lead', { id: id ?? 0 }, id !== null)
  const [editando, setEditando] = useState<Ficha | null>(null)
  const [negocio, setNegocio] = useState(false)
  const editar = useFazer('lead.editar', () => setEditando(null))
  const retomar = useFazer('lead.retomar')
  const passar = useFazer('leads.distribuir')
  useEffect(() => { setEditando(null); setNegocio(false) }, [id])
  const l = q.data?.id === id ? q.data : undefined
  return (
    <Gaveta
      aberta={id !== null}
      aoFechar={aoFechar}
      setor="vendas"
      titulo={l?.empresa ?? 'Lead'}
      frase={l && [l.segmento, l.cidade && `${l.cidade}${l.uf ? `, ${l.uf}` : ''}`].filter(Boolean).join(', ')}
      pe={l && (editando ? (
        <><button type="button" className="botao principal" disabled={editar.indo} onClick={() => editar.rodar({ id: l.id, lead: editando })}>Salvar</button><button type="button" className="botao" onClick={() => setEditando(null)}>Cancelar</button></>
      ) : l.etapa === 'descartado' ? (
        <><button type="button" className="botao principal" disabled={retomar.indo} onClick={() => retomar.rodar({ id: l.id })}>Voltar para a fila</button><button type="button" className="botao" onClick={() => setEditando(l)}><Icone nome="editar" t={15} />Editar</button></>
      ) : (
        <>
          {l.etapa === 'negocio' && l.negocios[0] ? <button type="button" className="botao principal" onClick={() => ir(`/vendas?negocio=${l.negocios[0].id}`)}>Abrir negócio</button> : <button type="button" className="botao principal" onClick={() => setNegocio(true)}><Icone nome="negocio" t={18} />Virar negócio</button>}
          <button type="button" className="botao" onClick={() => setEditando(l)}><Icone nome="editar" t={15} />Editar</button>
        </>
      ))}
    >
      {q.error && !l ? <Vazio titulo="Não deu para abrir">{q.error.message}</Vazio> : !l ? <div className="espera" /> : editando ? (
        <CamposLead f={editando} mudar={setEditando} />
      ) : (
        <>
          <section>
            <div className="acoes" style={{ marginBottom: 18 }}><Etapa etapa={l.etapa} />{l.motivo && <span className="apoio">{l.motivo}</span>}</div>
            <Contatos l={l} carta={{ id: l.id, empresa: l.empresa, contato: l.contato, email: l.email, bloqueado: l.sem_email, fora: l.etapa === 'descartado' }} de={l.etapa === 'negocio' ? (() => { const n = l.negocios.find((x) => x.situacao === 'aberto'); return n && { tipo: 'negocio' as const, id: n.id, lead: l.id, empresa: l.empresa } })() : l.etapa === 'descartado' ? undefined : { tipo: 'lead', id: l.id, lead: l.id, empresa: l.empresa }} />
            {l.etapa !== 'descartado' && <div style={{ marginTop: 14 }}><BotaoReuniao lead={l} proxima={l.reuniao} /></div>}
            <dl className="fatos" style={{ marginTop: 18 }}>
              <div><dt>Contato</dt><dd>{[l.contato, l.contato_cargo].filter(Boolean).join(', ') || 'Não informado'}</dd></div>
              <div><dt>Próximo contato</dt><dd className={l.proximo_em && l.proximo_em < hoje() ? 'ruim' : ''}>{l.proximo_em ? <span className="maiuscula">{diaFalado(l.proximo_em)}</span> : 'Nenhum marcado'}</dd></div>
              <div><dt>Porte</dt><dd>{l.porte || 'Não informado'}</dd></div>
              <div><dt>CNPJ</dt><dd>{l.cnpj ? cnpjBonito(l.cnpj) : 'Não informado'}</dd></div>
              <div><dt>Origem</dt><dd>{l.origem}</dd></div>
              <div><dt>Responsável</dt><dd>{l.dono ?? 'Sem dono'}</dd></div>
              {l.endereco && <div style={{ gridColumn: '1 / -1' }}><dt>Endereço</dt><dd>{l.endereco}</dd></div>}
              {l.nota && <div style={{ gridColumn: '1 / -1' }}><dt>Anotação</dt><dd style={{ whiteSpace: 'pre-line' }}>{l.nota}</dd></div>}
            </dl>
          </section>
          {eu.distribui && (
            <section>
              <Campo nome="Passar para outra pessoa">
                <SelecaoPessoa valor={String(l.dono_id ?? '')} vazio="Sem dono" soPonta aoMudar={(v) => passar.rodar({ ids: [l.id], para: v || 'sem' })} />
              </Campo>
            </section>
          )}
          {l.chegadas.length > 0 && (
            <section>
              <h3>Pedidos de contato</h3>
              <ul className="linhas">{l.chegadas.map((c) => <li key={c.id}><div><strong>{c.canal}, {quando(c.em)}</strong><p className="q">{[c.nome, c.telefone, c.email].filter(Boolean).join(', ')}</p>{c.respostas.map((r, i) => <p key={i}><b>{r.p}</b> {r.r}</p>)}{c.mensagem && <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{c.mensagem}</p>}</div></li>)}</ul>
            </section>
          )}
          {l.negocios.length > 0 && (
            <section>
              <h3>Negócios</h3>
              <ul className="linhas">
                {l.negocios.map((n) => <li key={n.id}><div><strong>{n.titulo || 'Negócio'}</strong><p className="q">{n.situacao === 'aberto' ? 'Em andamento' : n.situacao === 'ganho' ? 'Ganho' : 'Perdido'}</p></div><Link className="elo" to={`/vendas?negocio=${n.id}`}>{reaisCurto(n.valor)}</Link></li>)}
              </ul>
            </section>
          )}
          <section><h3>Conversas</h3><Historia l={l.historia} /></section>
          <NovoNegocio aberto={negocio} lead={l} aoFechar={() => setNegocio(false)} aoCriar={(n) => ir(`/vendas?negocio=${n}`)} />
        </>
      )}
    </Gaveta>
  )
}
/** Os caminhos para falar com a empresa. Nada é enviado sozinho. */
export function Contatos({ l, de, carta }: { l: Pick<Lead, 'telefone' | 'email' | 'site'>; de?: Omit<Saida, 'em' | 'canal'>; carta?: { id: number; empresa: string; contato: string; email: string; bloqueado: boolean; fora: boolean } }) {
  const correio = useCorreio()
  const [escrevendo, setEscrevendo] = useState(false)
  const sair = (canal: Canal) => () => { if (de) saiu({ ...de, canal }) }
  const f = lerFone(l.telefone)
  const site = l.site && (/^https?:\/\//.test(l.site) ? l.site : `https://${l.site}`)
  if (!f && !l.email && !site) return <p className="apoio">Sem telefone nem e-mail. Edite para completar.</p>
  return (
    <>
    <div className="acoes">
      {f && <a className="botao" href={`tel:+55${f}`} onClick={sair('ligacao')}><Icone nome="ligacao" t={18} />{l.telefone}</a>}
      {f && ehCelular(f) && <a className="botao" href={`https://wa.me/55${f}`} target="_blank" rel="noreferrer" onClick={sair('whatsapp')}><Icone nome="whatsapp" t={18} />WhatsApp</a>}
      {l.email && !carta?.bloqueado && (carta && correio?.ligado && !carta.fora ? <button type="button" className="botao" onClick={() => setEscrevendo(true)}><Icone nome="email" t={18} />E-mail</button> : <a className="botao" href={`mailto:${l.email}`} onClick={sair('email')}><Icone nome="email" t={18} />E-mail</a>)}
      {site && <a className="botao" href={site} target="_blank" rel="noreferrer"><Icone nome="site" t={18} />Site</a>}
    </div>
    {carta && !!l.email && <div style={{ marginTop: 8 }}><Bloqueio lead={carta.id} bloqueado={carta.bloqueado} /></div>}
    {carta && <Escrever para={escrevendo ? carta : null} aoFechar={() => setEscrevendo(false)} />}
    </>
  )
}
export function NovoNegocio({ aberto, lead, aoFechar, aoCriar }: { aberto: boolean; lead: { id: number; empresa: string }; aoFechar: () => void; aoCriar?: (id: number) => void }) {
  const [valor, setValor] = useState<number | null>(null)
  const [titulo, setTitulo] = useState('')
  const [previsao, setPrevisao] = useState(proximoUtil(somar(hoje(), 21)))
  const criar = useFazer('negocio.criar', (r) => { aoFechar(); aoCriar?.(r.id) })
  return (
    <Caixa aberta={aberto} aoFechar={aoFechar} titulo={`Negócio com ${lead.empresa}`} pe={<><button type="button" className="botao" onClick={aoFechar}>Cancelar</button><button type="button" className="botao principal" disabled={criar.indo || valor === null} onClick={() => criar.rodar({ lead: lead.id, titulo, valor: valor!, previsao })}>Abrir negócio</button></>}>
      <div className="grade-campos">
        <Campo nome="O que vai vender" toda><input className="entrada" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} /></Campo>
        <Campo nome="Valor esperado"><Dinheiro valor={valor} aoMudar={setValor} autoFocus data-foco /></Campo>
        <Campo nome="Deve fechar em"><input className="entrada" type="date" min={hoje()} value={previsao} onChange={(e) => setPrevisao(e.target.value)} /></Campo>
      </div>
    </Caixa>
  )
}

function Importar({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const [linhas, setLinhas] = useState<string[][]>([])
  const [nome, setNome] = useState('')
  const [para, setPara] = useState('roda')
  const mandar = useFazer('lead.importar', aoFechar)
  useEffect(() => { if (aberto) setLinhas([]), setNome('') }, [aberto])
  const mapa = useMemo(() => colunas(linhas[0] ?? []), [linhas])
  const achou = CAMPOS.filter(([k]) => mapa[k] >= 0)
  const leads = useMemo(() => linhas.slice(1).map((l) => Object.fromEntries(Object.entries(mapa).filter(([, i]) => i >= 0).map(([k, i]) => [k, l[i] ?? '']))), [linhas, mapa])
  return (
    <Gaveta aberta={aberto} aoFechar={aoFechar} setor="vendas" titulo="Importar planilha" frase="Arquivo CSV do Excel ou do Google Planilhas, com os títulos na primeira linha." pe={<button type="button" className="botao principal" disabled={mandar.indo || !leads.length || mapa.empresa < 0} onClick={() => mandar.rodar({ leads, para })}>{leads.length ? `Guardar ${plural(leads.length, 'empresa', 'empresas')}` : 'Guardar'}</button>}>
      <label className="soltar" onDragOver={(e) => e.preventDefault()} onDrop={async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) setNome(f.name), setLinhas(lerCsv(await lerArquivo(f))) }}>
        <input type="file" accept=".csv,.txt,text/csv" className="so-leitor" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setNome(f.name), setLinhas(lerCsv(await lerArquivo(f))) }} />
        <Icone nome="subir" t={84} />
        <strong>{nome || 'Escolha ou solte o arquivo aqui'}</strong>
        <span className="q">{linhas.length ? `${plural(leads.length, 'linha', 'linhas')} de dados` : 'No Excel, salve como CSV UTF-8'}</span>
      </label>
      {linhas.length > 0 && (
        <section>
          {mapa.empresa < 0 ? <p className="ruim">Não achei a coluna com o nome da empresa. Chame-a de Empresa na primeira linha.</p> : (
            <>
              <h3>Colunas encontradas</h3>
              <ul className="linhas">
                {achou.map(([k, n]) => <li key={k}><div><strong>{n}</strong></div><span className="q corta">{leads.slice(0, 3).map((l) => l[k]).filter(Boolean).join(', ') || 'Vazia'}</span></li>)}
              </ul>
              <p className="q" style={{ margin: '14px 0 18px' }}>Quem já está no banco não entra de novo.</p>
              <ParaQuem valor={para} aoMudar={setPara} />
            </>
          )}
        </section>
      )}
    </Gaveta>
  )
}
