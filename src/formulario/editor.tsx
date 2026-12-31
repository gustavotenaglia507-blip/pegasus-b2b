import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ARRANJOS, CAMPOS_ESTILO, CANTOS, type CampoForm, DESENHOS, ENTRADAS, type Estilo, type Formulario, LADOS, LETRAS, RITMOS, TEMAS, TIPOS_CAMPO, type TipoCampo, apelido, campo, novoId, temOpcoes, tipoCampo } from '../../shared/formulario.ts'
import { quando } from '../../shared/datas.ts'
import { inteiro, plural } from '../../shared/numeros.ts'
import { type Resposta, useFazer, useVer } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { useEu } from '../kit/eu.tsx'
import { Abas, Abertura, Bloco, Caixa, Campo, Numero, Opcoes, Pronto, Vazio, useParam } from '../kit/pecas.tsx'
import { ICONES, Icone, type NomeIcone } from '../marca/icone.tsx'
import { Convite } from './convite.tsx'
import { Links } from './links.tsx'

type D = Resposta<'formulario'>
type Por = (x: Partial<Formulario>) => void
const ABAS = [{ id: 'perguntas', nome: 'Perguntas', icone: 'diagnostico' }, { id: 'visual', nome: 'Visual', icone: 'editar' }, { id: 'textos', nome: 'Textos', icone: 'nota' }, { id: 'fim', nome: 'Depois do envio', icone: 'confere' }, { id: 'divulgar', nome: 'Link e entrega', icone: 'site' }, { id: 'respostas', nome: 'Respostas', icone: 'leads' }] as const
type Aba = (typeof ABAS)[number]['id']

export default function Editor() {
  const { id } = useParams()
  const q = useVer('formulario', { id: Number(id) })
  return <Pronto q={q}>{(d) => (d.id === Number(id) ? <Editar key={d.id} d={d} /> : null)}</Pronto>
}

function Editar({ d }: { d: D }) {
  const guardado = JSON.stringify(d.form)
  const [f, setF] = useState<Formulario>(d.form)
  const [aba, setAba] = useParam('aba')
  const vendo = (ABAS.find((a) => a.id === aba)?.id ?? 'perguntas') as Aba
  const salvar = useFazer('formulario.salvar')
  const ir = useNavigate()
  const apagar = useFazer('formulario.apagar', () => void ir('/formularios'))
  const copiar = useFazer('formulario.salvar', (r) => void ir(`/formularios/${r.id}`))
  const [certeza, setCerteza] = useState(false)
  const [tela, setTela] = useState<'celular' | 'computador'>('celular')
  const mudou = JSON.stringify(f) !== guardado
  // o servidor arruma o que recebe: depois de salvar, a tela mostra o que ficou valendo
  useEffect(() => setF(JSON.parse(guardado)), [guardado])
  useEffect(() => {
    if (!mudou) return
    const avisa = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', avisa)
    return () => removeEventListener('beforeunload', avisa)
  }, [mudou])
  const por: Por = (x) => setF((a) => ({ ...a, ...x }))
  const estilo = (x: Partial<Estilo>) => setF((a) => ({ ...a, estilo: { ...a.estilo, ...x } }))
  return (
    <>
      <Abertura titulo={d.form.nome} icone="formulario" frase={f.ativo ? <><strong>Aberto</strong>{f.ate && ` até ${f.ate.split('-').reverse().join('/')}`}. {plural(d.chegadas.length, 'resposta', 'respostas')} até agora.</> : <><strong>Fechado</strong>. Ninguém consegue abrir a página ainda.</>}>
        {d.form.ativo && <a className="botao" href={`/f/${d.form.codigo}`} target="_blank" rel="noreferrer"><Icone nome="site" t={16} />Ver a página</a>}
        <button type="button" className="botao" disabled={copiar.indo} onClick={() => copiar.rodar({ form: { ...f, codigo: '', ativo: false, nome: `${f.nome}, cópia`.slice(0, 60) } })}><Icone nome="copiar" t={16} />Duplicar</button>
        <button type="button" className="botao" onClick={() => setCerteza(true)}><Icone nome="descartado" t={16} />Apagar</button>
        {!d.form.ativo && <button type="button" className="botao principal" disabled={salvar.indo} onClick={() => salvar.rodar({ id: d.id, form: { ...f, ativo: true } })}><Icone nome="cadeado" t={16} />Abrir formulário</button>}
      </Abertura>
      <Abas valor={vendo} aoMudar={(v) => setAba(v === 'perguntas' ? null : v)} abas={ABAS.map((a) => (a.id === 'respostas' ? { ...a, n: d.chegadas.length || undefined } : a))} />
      {vendo === 'respostas' ? <Respostas d={d} /> : (
        <div className="colunas formulario-tela" data-larga={tela === 'computador' || undefined}>
          <div className="pilha">
            {vendo === 'perguntas' && <Perguntas l={f.campos} mudar={(campos) => por({ campos })} />}
            {vendo === 'visual' && <Visual e={f.estilo} por={estilo} logo={!!d.marca.logo} />}
            {vendo === 'textos' && <Textos f={f} por={por} />}
            {vendo === 'fim' && <DepoisDoEnvio f={f} por={por} />}
            {vendo === 'divulgar' && <Divulgar f={f} por={por} salvo={d.form} />}
          </div>
          <div className="formulario-lado">
            <Opcoes rotulo="Tamanho da prévia" valor={tela} aoMudar={setTela} opcoes={[{ id: 'celular', nome: 'Celular' }, { id: 'computador', nome: 'Computador' }]} />
            <div className="formulario-previa" data-tela={tela} role="img" aria-label="Como a página fica"><div><Convite previa vista={vendo === 'fim' ? 'fim' : 'perguntas'} d={{ ...f, ...d.marca }} /></div></div>
          </div>
        </div>
      )}
      {mudou && (
        <div className="salvar-barra" role="region" aria-label="Mudanças não salvas">
          <strong>Mudanças não salvas</strong>
          <button type="button" className="botao limpo" onClick={() => setF(JSON.parse(guardado))}>Desfazer</button>
          <button type="button" className="botao principal" disabled={salvar.indo} onClick={() => salvar.rodar({ id: d.id, form: f })}><Icone nome="confere" t={16} />Salvar</button>
        </div>
      )}
      <Caixa aberta={certeza} aoFechar={() => setCerteza(false)} titulo={`Apagar ${d.form.nome}?`} pe={<><button type="button" className="botao" onClick={() => setCerteza(false)}>Cancelar</button><button type="button" className="botao perigo" disabled={apagar.indo} onClick={() => apagar.rodar({ id: d.id })}>Apagar</button></>}>
        <p>O link para de funcionar e a lista de respostas some. Os leads que vieram por ele continuam no banco.</p>
      </Caixa>
    </>
  )
}

// ---------- perguntas ----------
function Perguntas({ l, mudar }: { l: CampoForm[]; mudar: (l: CampoForm[]) => void }) {
  const [aberta, setAberta] = useState<string | null>(null)
  const [pondo, setPondo] = useState(false)
  const trocar = (i: number, x: Partial<CampoForm>) => mudar(l.map((c, k) => (k === i ? { ...c, ...x } : c)))
  const mover = (i: number, d: number) => {
    const n = [...l]
    n.splice(i + d, 0, ...n.splice(i, 1))
    mudar(n)
  }
  const somar = (t: TipoCampo) => {
    const c = campo(t, tipoCampo(t).cadastro ? {} : { id: novoId(l) })
    mudar([...l, c])
    setAberta(c.id)
    setPondo(false)
  }
  const falam = l.filter((c) => c.tipo === 'telefone' || c.tipo === 'email').length
  return (
    <Bloco titulo="Perguntas" icone="diagnostico">
      <p className="apoio">Clique em uma pergunta para mudar tudo nela. Quanto menos perguntas, mais gente termina.</p>
      <ol className="perguntas">
        {l.map((c, i) => {
          const preso = c.tipo === 'nome' || (falam === 1 && (c.tipo === 'telefone' || c.tipo === 'email'))
          return (
            <li key={c.id} data-aberta={aberta === c.id || undefined}>
              <div className="perguntas-linha">
                <button type="button" aria-expanded={aberta === c.id} onClick={() => setAberta(aberta === c.id ? null : c.id)}><strong>{c.nome}</strong><small>{[tipoCampo(c.tipo).nome, c.tipo !== 'aviso' && (c.obrigatorio ? 'obrigatória' : 'opcional'), c.meia && 'meia linha'].filter(Boolean).join(', ')}</small></button>
                <button type="button" className="botao limpo menor" disabled={i === 0} aria-label={`Subir ${c.nome}`} title="Subir" onClick={() => mover(i, -1)}><Icone nome="sobe" t={15} /></button>
                <button type="button" className="botao limpo menor" disabled={i === l.length - 1} aria-label={`Descer ${c.nome}`} title="Descer" onClick={() => mover(i, 1)}><Icone nome="desce" t={15} /></button>
                <button type="button" className="botao limpo menor" disabled={preso} aria-label={`Tirar ${c.nome}`} title={preso ? 'Esta precisa ficar, para dar para responder' : 'Tirar'} onClick={() => mudar(l.filter((_, k) => k !== i))}><Icone nome="descartado" t={15} /></button>
              </div>
              {aberta === c.id && (
                <div className="perguntas-corpo">
                  <Campo nome={c.tipo === 'aviso' ? 'Texto' : 'Pergunta'}>{c.tipo === 'aviso' || c.tipo === 'aceite' ? <textarea className="entrada" maxLength={400} value={c.nome} onChange={(e) => trocar(i, { nome: e.target.value })} /> : <input className="entrada" maxLength={120} value={c.nome} onChange={(e) => trocar(i, { nome: e.target.value })} />}</Campo>
                  {temOpcoes(c.tipo) && <Campo nome="Opções, uma por linha"><textarea className="entrada" rows={4} value={c.opcoes.join('\n')} onChange={(e) => trocar(i, { opcoes: e.target.value.split('\n').slice(0, 30) })} /></Campo>}
                  {!['aviso', 'aceite'].includes(c.tipo) && <Campo nome="Explicação embaixo da pergunta"><input className="entrada" maxLength={200} value={c.ajuda} onChange={(e) => trocar(i, { ajuda: e.target.value })} /></Campo>}
                  {!['aviso', 'aceite', 'escolha', 'varias', 'nota', 'data'].includes(c.tipo) && <Campo nome="Exemplo dentro do campo"><input className="entrada" maxLength={80} value={c.exemplo} onChange={(e) => trocar(i, { exemplo: e.target.value })} /></Campo>}
                  <div className="acoes">
                    {c.tipo !== 'aviso' && <Liga nome="Obrigatória" sim={c.obrigatorio} fixo={preso} mudar={(obrigatorio) => trocar(i, { obrigatorio })} />}
                    <Liga nome="Meia linha" sim={c.meia} mudar={(meia) => trocar(i, { meia })} />
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {pondo ? (
        <div className="tipos">
          {[true, false].map((cad) => {
            const tipos = TIPOS_CAMPO.filter((t) => t.cadastro === cad && !(cad && l.some((c) => c.tipo === t.id)))
            return tipos.length > 0 && <div key={String(cad)} className="campo"><span>{cad ? 'Vão para o cadastro do lead' : 'Perguntas suas'}</span><div className="acoes">{tipos.map((t) => <button key={t.id} type="button" className="botao menor" onClick={() => somar(t.id)}>{t.nome}</button>)}</div></div>
          })}
          <div><button type="button" className="botao limpo" onClick={() => setPondo(false)}>Cancelar</button></div>
        </div>
      ) : <button type="button" className="botao" disabled={l.length >= 30} onClick={() => setPondo(true)}><Icone nome="mais" t={16} />Nova pergunta</button>}
    </Bloco>
  )
}
const Liga = ({ nome, sim, mudar, fixo }: { nome: string; sim: boolean; mudar: (v: boolean) => void; fixo?: boolean }) => <button type="button" className="botao menor liga" aria-pressed={sim} disabled={fixo} onClick={() => mudar(!sim)}><Icone nome={sim ? 'confere' : 'fechar'} t={13} />{nome}</button>

// ---------- visual ----------
const Escolha = ({ nome, children }: { nome: string; children: ReactNode }) => <div className="campo"><span>{nome}</span>{children}</div>
function Cor({ nome, valor, mudar }: { nome: string; valor: string; mudar: (v: string) => void }) {
  const [t, setT] = useState(valor)
  useEffect(() => setT(valor), [valor])
  return <label className="cor"><input type="color" value={valor} onChange={(e) => mudar(e.target.value)} /><span>{nome}</span><input className="entrada" aria-label={`${nome}, código da cor`} maxLength={7} value={t} onChange={(e) => { setT(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) mudar(e.target.value.toLowerCase()) }} onBlur={() => setT(valor)} /></label>
}
/** Diminui até caber no limite do servidor. */
async function lerImagem(f: File): Promise<string> {
  const b = await createImageBitmap(f)
  for (const [lado, q] of [[1800, 0.82], [1400, 0.74], [1000, 0.66], [700, 0.6]]) {
    const e = Math.min(1, lado / Math.max(b.width, b.height))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(b.width * e))
    c.height = Math.max(1, Math.round(b.height * e))
    const x = c.getContext('2d')!
    x.fillStyle = '#fff'
    x.fillRect(0, 0, c.width, c.height)
    x.drawImage(b, 0, 0, c.width, c.height)
    const u = c.toDataURL('image/jpeg', q)
    if (u.length <= 900_000) return u
  }
  throw new Error('grande')
}
function Visual({ e, por, logo }: { e: Estilo; por: (x: Partial<Estilo>) => void; logo: boolean }) {
  const escolher = async (f?: File) => {
    if (!f) return
    try {
      por({ imagem: await lerImagem(f) })
    } catch {
      dizer('Não consegui abrir essa imagem. Use PNG ou JPG', { mal: true })
    }
  }
  return (
    <>
      <Bloco titulo="Temas prontos" icone="novo">
        <ul className="temas">{TEMAS.map((t) => <li key={t.nome}><button type="button" aria-pressed={Object.entries(t.estilo).every(([k, v]) => e[k as keyof Estilo] === v)} onClick={() => por(t.estilo)} style={{ '--a': t.estilo.capa, '--b': t.estilo.fundo, '--c': t.estilo.botao } as CSSProperties}><i aria-hidden="true" /><strong>{t.nome}</strong></button></li>)}</ul>
      </Bloco>
      <Bloco titulo="Cores e capa" icone="editar">
        <div className="pilha">
          <div className="cores"><Cor nome="Capa" valor={e.capa} mudar={(capa) => por({ capa })} /><Cor nome="Fundo" valor={e.fundo} mudar={(fundo) => por({ fundo })} /><Cor nome="Botão" valor={e.botao} mudar={(botao) => por({ botao })} /></div>
          <p className="q">A cor das letras se ajusta sozinha para dar leitura.</p>
          <Escolha nome="Onde fica a capa"><Opcoes rotulo="Onde fica a capa" valor={e.arranjo} aoMudar={(arranjo) => por({ arranjo })} opcoes={ARRANJOS} /></Escolha>
          <Escolha nome="Desenho da capa"><Opcoes rotulo="Desenho da capa" valor={e.desenho} aoMudar={(desenho) => por({ desenho })} opcoes={DESENHOS} />{e.desenho !== 'liso' && <div><Liga nome="Desenho em movimento" sim={e.vivo} mudar={(vivo) => por({ vivo })} /></div>}</Escolha>
          <Escolha nome="Foto na capa">
            <div className="acoes">
              <label className="botao"><input type="file" className="so-leitor" accept="image/png,image/jpeg,image/webp" onChange={(x) => { void escolher(x.target.files?.[0]); x.target.value = '' }} /><Icone nome="subir" t={16} />{e.imagem ? 'Trocar foto' : 'Escolher foto'}</label>
              {e.imagem && <button type="button" className="botao limpo" onClick={() => por({ imagem: '' })}>Tirar</button>}
            </div>
          </Escolha>
          {e.imagem && <Campo nome={`Cor da capa por cima da foto: ${e.veu}%`}><input type="range" min={0} max={95} step={5} value={e.veu} onChange={(x) => por({ veu: Number(x.target.value) })} /></Campo>}
          <div><Liga nome={logo ? 'Mostrar a sua logo' : 'Mostrar o nome da empresa'} sim={e.marca} mudar={(marca) => por({ marca })} /></div>
        </div>
      </Bloco>
      <Bloco titulo="Letras e formas" icone="proposta">
        <div className="pilha">
          <Escolha nome="Letra"><Opcoes rotulo="Letra" valor={e.letra} aoMudar={(letra) => por({ letra })} opcoes={LETRAS} /></Escolha>
          <Campo nome={`Tamanho do título: ${e.tamanho}%`}><input type="range" min={50} max={150} step={5} value={e.tamanho} onChange={(x) => por({ tamanho: Number(x.target.value) })} /></Campo>
          <Escolha nome="Alinhamento"><Opcoes rotulo="Alinhamento" valor={e.alinhar} aoMudar={(alinhar) => por({ alinhar })} opcoes={LADOS} /><div><Liga nome="Título em maiúsculas" sim={e.maiusculas} mudar={(maiusculas) => por({ maiusculas })} /></div></Escolha>
          <Escolha nome="Cantos"><Opcoes rotulo="Cantos" valor={e.cantos} aoMudar={(cantos) => por({ cantos })} opcoes={CANTOS} /></Escolha>
          <Escolha nome="Campos"><Opcoes rotulo="Campos" valor={e.campo} aoMudar={(x) => por({ campo: x })} opcoes={CAMPOS_ESTILO} /></Escolha>
        </div>
      </Bloco>
      <Bloco titulo="Movimento e ritmo" icone="repetir">
        <div className="pilha">
          <Escolha nome="Como a página entra"><Opcoes rotulo="Como a página entra" valor={e.entrada} aoMudar={(entrada) => por({ entrada })} opcoes={ENTRADAS} /></Escolha>
          <Escolha nome="Perguntas"><Opcoes rotulo="Ritmo das perguntas" valor={e.ritmo} aoMudar={(ritmo) => por({ ritmo })} opcoes={RITMOS} /></Escolha>
        </div>
      </Bloco>
      <Bloco titulo="Ícone da capa" icone="reconhecimento">
        <div className="icones-escolha" role="group" aria-label="Ícone da capa">
          <button type="button" aria-pressed={!e.icone} onClick={() => por({ icone: '' })}>Nenhum</button>
          {ICONES.filter((n) => !['mais', 'fechar', 'copiar', 'tocar', 'contato'].includes(n)).map((n: NomeIcone) => <button key={n} type="button" aria-pressed={e.icone === n} aria-label={n.replace(/_/g, ' ')} onClick={() => por({ icone: n })}><Icone nome={n} t={30} /></button>)}
        </div>
      </Bloco>
    </>
  )
}

// ---------- textos ----------
function Textos({ f, por }: { f: Formulario; por: Por }) {
  return (
    <Bloco titulo="Textos da página" icone="nota">
      <div className="pilha">
        <Campo nome="Título"><input className="entrada" maxLength={80} value={f.titulo} onChange={(e) => por({ titulo: e.target.value })} /></Campo>
        <Campo nome="Texto embaixo do título"><textarea className="entrada" maxLength={400} value={f.texto} onChange={(e) => por({ texto: e.target.value })} /></Campo>
        <Campo nome="Botão de enviar"><input className="entrada" maxLength={40} value={f.botao} onChange={(e) => por({ botao: e.target.value })} /></Campo>
        <Campo nome="Aviso no fim" dica="Em branco, aparece que os dados vão só para a sua empresa."><textarea className="entrada" maxLength={300} value={f.rodape} onChange={(e) => por({ rodape: e.target.value })} /></Campo>
      </div>
    </Bloco>
  )
}
function DepoisDoEnvio({ f, por }: { f: Formulario; por: Por }) {
  const x = f.fim
  const fim = (y: Partial<Formulario['fim']>) => por({ fim: { ...x, ...y } })
  return (
    <Bloco titulo="Depois do envio" icone="confere">
      <div className="pilha">
        <Campo nome="Título"><input className="entrada" maxLength={60} value={x.titulo} onChange={(e) => fim({ titulo: e.target.value })} /></Campo>
        <Campo nome="Texto"><textarea className="entrada" maxLength={400} value={x.texto} onChange={(e) => fim({ texto: e.target.value })} /></Campo>
        <Escolha nome="Mostrar um botão"><Opcoes rotulo="Mostrar um botão" valor={x.acao} aoMudar={(acao) => fim({ acao, ...(acao === 'whatsapp' && x.botao === 'Continuar' && { botao: 'Falar agora' }) })} opcoes={[{ id: 'nada', nome: 'Nenhum' }, { id: 'whatsapp', nome: 'Abrir o WhatsApp', icone: 'whatsapp' }, { id: 'link', nome: 'Abrir um site', icone: 'site' }]} /></Escolha>
        {x.acao !== 'nada' && <Campo nome="Texto do botão"><input className="entrada" maxLength={40} value={x.botao} onChange={(e) => fim({ botao: e.target.value })} /></Campo>}
        {x.acao === 'link' && <Campo nome="Endereço do site"><input className="entrada" type="url" maxLength={300} placeholder="https://" value={x.link} onChange={(e) => fim({ link: e.target.value })} /></Campo>}
        {x.acao === 'whatsapp' && <><Campo nome="WhatsApp da empresa, com DDD"><input className="entrada" type="tel" maxLength={30} value={x.fone} onChange={(e) => fim({ fone: e.target.value })} /></Campo><Campo nome="Mensagem que já vai escrita"><textarea className="entrada" maxLength={300} value={x.mensagem} onChange={(e) => fim({ mensagem: e.target.value })} /></Campo></>}
        <div><Liga nome="Penas caindo para comemorar" sim={x.festa} mudar={(festa) => fim({ festa })} /></div>
      </div>
    </Bloco>
  )
}

// ---------- link e entrega ----------
function Divulgar({ f, por, salvo }: { f: Formulario; por: Por; salvo: Formulario }) {
  const eu = useEu()
  const [canal, setCanal] = useState('')
  const somar = () => {
    const nome = canal.trim()
    if (!apelido(nome)) return
    if (f.canais.some((c) => apelido(c) === apelido(nome))) return dizer('Esse lugar já está na lista', { mal: true })
    por({ canais: [...f.canais, nome] })
    setCanal('')
  }
  return (
    <>
      {salvo.ativo && <Bloco titulo="Seus links" icone="copiar" cheio="vendas"><Links codigo={salvo.codigo} canais={salvo.canais} titulo={salvo.titulo} /></Bloco>}
      <Bloco titulo="Link e prazo" icone="cadeado">
        <div className="pilha">
          <Opcoes rotulo="Situação" valor={f.ativo ? 'sim' : 'nao'} aoMudar={(v) => por({ ativo: v === 'sim' })} opcoes={[{ id: 'sim', nome: 'Aberto', icone: 'confere' }, { id: 'nao', nome: 'Fechado', icone: 'cadeado' }]} />
          <Campo nome="Nome do formulário" dica="Só a equipe vê."><input className="entrada" maxLength={60} value={f.nome} onChange={(e) => por({ nome: e.target.value })} /></Campo>
          <Campo nome="Fim do link" dica={`${location.origin}/f/${apelido(f.codigo) || '...'}${apelido(f.codigo) !== salvo.codigo ? '. O link antigo para de funcionar quando você salvar.' : ''}`}><input className="entrada" maxLength={40} value={f.codigo} onChange={(e) => por({ codigo: e.target.value })} /></Campo>
          <Campo nome="Fechar sozinho depois de" dica="Em branco, fica aberto até você fechar."><input className="entrada" type="date" value={f.ate} onChange={(e) => por({ ate: e.target.value })} /></Campo>
        </div>
      </Bloco>
      <Bloco titulo="Quem recebe" icone="equipe">
        <div className="pilha">
          <Campo nome="Responsável" dica="Quem já está no banco volta para o responsável atual.">
            <select className="entrada" value={f.para} onChange={(e) => por({ para: e.target.value })}>
              <option value="roda">Um de cada vez, em rodízio</option>
              {eu.equipe.filter((p) => p.ponta || p.id === eu.id || String(p.id) === f.para).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              <option value="sem">Ninguém ainda, eu distribuo</option>
            </select>
          </Campo>
          <Campo nome="Primeira mensagem para o cliente" dica="Fica pronta na Prospecção. {contato}, {eu} e {empresa} viram os nomes."><textarea className="entrada" maxLength={600} value={f.resposta} onChange={(e) => por({ resposta: e.target.value })} /></Campo>
        </div>
      </Bloco>
      <Bloco titulo="Onde você vai divulgar" icone="lugar">
        <p className="apoio">Cada lugar ganha um link próprio, e você vê qual traz mais gente.</p>
        <div className="acoes" style={{ margin: '14px 0' }}>{f.canais.map((c) => <button key={c} type="button" className="botao menor" aria-label={`Tirar ${c}`} onClick={() => por({ canais: f.canais.filter((x) => x !== c) })}>{c}<Icone nome="fechar" t={12} /></button>)}</div>
        {f.canais.length < 12 && <form className="lado-a-lado" onSubmit={(e) => { e.preventDefault(); somar() }}><input className="entrada" aria-label="Novo lugar" placeholder="Cartão de visita, por exemplo" maxLength={30} value={canal} onChange={(e) => setCanal(e.target.value)} /><button className="botao" disabled={!apelido(canal)}>Pôr na lista</button></form>}
      </Bloco>
    </>
  )
}

// ---------- respostas ----------
function Respostas({ d }: { d: D }) {
  const ir = useNavigate()
  const total = d.canais.reduce((s, x) => s + x.n, 0)
  if (!d.chegadas.length) return <div className="bloco"><Vazio icone="leads" titulo="Ninguém preencheu ainda">As respostas aparecem aqui, uma por uma.</Vazio></div>
  return (
    <div className="colunas formulario-respostas">
      <Bloco titulo="Respostas" icone="leads">
        <ul className="respostas">
          {d.chegadas.map((c) => (
            <li key={c.id}>
              <header><button type="button" onClick={() => void ir(`/leads?lead=${c.lead_id}`)}>{c.empresa}</button><small>{quando(c.em)}, {c.canal}</small></header>
              <dl className="fatos">
                {([['Nome', c.nome], ['Contato', [c.telefone, c.email].filter(Boolean).join(', ')], ['Responsável', c.dono ?? 'Sem dono'], ...c.respostas.map((r) => [r.p, r.r]), ['Mensagem', c.mensagem]] as [string, string][]).filter(([, r]) => r).map(([p, r], i) => <div key={i}><dt>{p}</dt><dd>{r}</dd></div>)}
              </dl>
            </li>
          ))}
        </ul>
      </Bloco>
      <Bloco titulo="De onde vieram, em 90 dias" icone="lugar">
        <p className="numerao cartaz"><Numero v={total} /></p>
        <ul className="linhas">{d.canais.map((x) => <li key={x.canal}><div><strong>{x.canal}</strong><p className="q">{x.negocios ? `${plural(x.negocios, 'virou negócio', 'viraram negócio')}${x.ganhos ? `, ${plural(x.ganhos, 'ganho', 'ganhos')}` : ''}` : 'Nenhum virou negócio ainda'}</p></div><strong>{inteiro(x.n)}</strong></li>)}</ul>
      </Bloco>
    </div>
  )
}
