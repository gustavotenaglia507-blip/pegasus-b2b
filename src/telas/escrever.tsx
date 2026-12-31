/** Escrever e mandar um e-mail sem sair do sistema. Cada envio é um clique de quem escreveu. */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { MOTIVOS, SAIDA, assuntoPadrao } from '../../shared/email.ts'
import { plural, primeiroNome } from '../../shared/numeros.ts'
import { buscarFora, cliente, useFazer, useVer } from '../kit/api.ts'
import { dizer, festejar } from '../kit/ditos.tsx'
import { useEu } from '../kit/eu.tsx'
import { Bloco, Caixa, Campo, Pronto } from '../kit/pecas.tsx'
import { Icone } from '../marca/icone.tsx'

export const useCorreio = () => useVer('correio').data
export function useMandar(aoFim?: () => void) {
  const [indo, setIndo] = useState(false)
  const mandar = async (a: { lead: number; assunto: string; texto: string; volta?: number | null }) => {
    if (indo) return
    setIndo(true)
    try {
      const r = await buscarFora('email.enviar', a)
      const f = r.festa
      if (f && (f.missoes.length || f.conquistas.length || f.subiu)) festejar(f)
      dizer(r.aviso, { pontos: f?.pontos })
      void cliente.invalidateQueries()
      aoFim?.()
    } catch (e) {
      dizer((e as Error).message, { mal: true })
    } finally {
      setIndo(false)
    }
  }
  return { mandar, indo }
}
/** O que vai no pé da mensagem e quantos ainda cabem hoje. */
export function PeDoEmail() {
  const c = useCorreio()
  if (c?.pronto && !c.ligado && !c.exemplo) return <><p className="q">Para enviar sem sair daqui, conecte a sua conta.</p><ConectarGmail /></>
  if (!c?.ligado) return null
  const restam = Math.max(0, c.limite - c.frios)
  return <p className="q">Sai de {c.de}. No fim vai: "{SAIDA}" {restam ? `Hoje ainda cabem ${plural(restam, 'e-mail', 'e-mails')} para quem nunca falou com vocês.` : 'O limite de hoje para quem nunca falou com vocês acabou. Quem já conversou não entra na conta.'}</p>
}
/** Quem pediu para parar: o endereço fica bloqueado até alguém liberar. */
export function Bloqueio({ lead, bloqueado }: { lead: number; bloqueado: boolean }) {
  const parar = useFazer('email.parar')
  const liberar = useFazer('email.liberar')
  return bloqueado
    ? <p className="acoes"><strong>Pediu para não receber e-mails.</strong><button type="button" className="botao limpo menor" disabled={liberar.indo} onClick={() => liberar.rodar({ lead })}>Liberar</button></p>
    : <button type="button" className="botao limpo menor" disabled={parar.indo} onClick={() => parar.rodar({ lead })}>Não quer receber e-mails</button>
}
type Para = { id: number; empresa: string; contato: string; email: string }
export function Escrever({ para, texto: fala, volta, aoFechar }: { para: Para | null; texto?: string; volta?: number; aoFechar: () => void }) {
  const eu = useEu()
  const [assunto, setAssunto] = useState('')
  const [texto, setTexto] = useState('')
  const { mandar, indo } = useMandar(aoFechar)
  useEffect(() => {
    if (!para) return
    setAssunto(volta ? `${para.empresa}, tudo certo por aí?` : assuntoPadrao(para.empresa, false))
    setTexto(fala ?? `Oi${para.contato ? `, ${primeiroNome(para.contato)}` : ''}.\n\n\n\n${primeiroNome(eu.nome)}\n${eu.empresa.nome}`)
  }, [para?.id])
  return (
    <Caixa aberta={!!para} aoFechar={aoFechar} titulo={`E-mail para ${para?.empresa ?? ''}`} pe={<><button type="button" className="botao" onClick={aoFechar}>Cancelar</button><button type="button" className="botao principal" disabled={indo || !assunto.trim() || !texto.trim()} onClick={() => mandar({ lead: para!.id, assunto, texto, volta })}><Icone nome="email" t={18} />{indo ? 'Enviando' : 'Enviar'}</button></>}>
      <div className="pilha">
        <p className="q">Para {para?.email}</p>
        <Campo nome="Assunto"><input className="entrada" maxLength={150} value={assunto} onChange={(e) => setAssunto(e.target.value)} /></Campo>
        <Campo nome="Mensagem"><textarea className="entrada carta" maxLength={8000} data-foco value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
        <PeDoEmail />
      </div>
    </Caixa>
  )
}

/** Vai ao Google e volta para Conta e empresa. É link de verdade, porque sai do sistema. */
export const ConectarGmail = ({ principal }: { principal?: boolean }) => <a className={`botao${principal ? ' principal' : ''}`} href="/api/google/conectar"><Icone nome="email" t={18} />Conectar meu Gmail</a>

/** Em Conta e empresa: cada pessoa liga o próprio Gmail. */
export function ContaDeEmail() {
  const q = useVer('correio')
  const [indo, setIndo] = useState('')
  const [desligando, setDesligando] = useState(false)
  const [busca, setBusca] = useSearchParams()
  const volta = busca.get('gmail')
  useEffect(() => {
    if (!volta) return
    if (volta === 'ok') dizer('Gmail conectado')
    else dizer(MOTIVOS[volta as keyof typeof MOTIVOS] ?? MOTIVOS.falhou, { mal: true })
    setBusca({}, { replace: true })
  }, [volta])
  const pedir = async (nome: 'email.testar' | 'email.desligar') => {
    setIndo(nome)
    try {
      dizer((await buscarFora(nome, {})).aviso)
      setDesligando(false)
    } catch (e) {
      dizer((e as Error).message, { mal: true })
    } finally {
      setIndo('')
      void cliente.invalidateQueries({ queryKey: ['correio'] })
    }
  }
  return (
    <Bloco titulo="Seu e-mail" icone="email">
      <Pronto q={q}>
        {(c) => (
          <div className="pilha">
            {c.exemplo ? <p className="apoio">No exemplo, nada é enviado de verdade. O botão de e-mail abre o programa do seu computador.</p> : c.ligado ? (
              <>
                <p>Seus e-mails saem de <strong>{c.de}</strong>, e as respostas chegam na sua caixa do Gmail.</p>
                <div className="uso"><span>Hoje, para quem nunca falou com vocês</span><strong>{c.frios} de {c.limite}</strong><meter min={0} max={c.limite} high={c.limite * 0.85} value={c.frios} aria-label="E-mails de hoje" /></div>
                <div className="acoes">
                  <button type="button" className="botao" disabled={!!indo} onClick={() => pedir('email.testar')}><Icone nome="email" t={18} />{indo === 'email.testar' ? 'Enviando' : 'Mandar um teste para mim'}</button>
                  <button type="button" className="botao limpo" onClick={() => setDesligando(true)}>Desconectar</button>
                </div>
              </>
            ) : c.pronto ? (
              <>
                <p>Envie e-mails para os leads sem sair daqui. Você escolhe a conta no Google e autoriza só o envio. O Pegasus não lê a sua caixa e não vê a sua senha.</p>
                <div><ConectarGmail principal /></div>
              </>
            ) : <p className="apoio">O botão para conectar o Gmail aparece aqui quando o Pegasus for registrado no Google. Até lá, o botão de e-mail abre o programa do seu computador.</p>}
            {c.muda && c.pronto && !c.exemplo && <Limite atual={c.limite} />}
          </div>
        )}
      </Pronto>
      <Caixa aberta={desligando} aoFechar={() => setDesligando(false)} titulo="Desconectar o Gmail?" pe={<><button type="button" className="botao" onClick={() => setDesligando(false)}>Cancelar</button><button type="button" className="botao principal" disabled={!!indo} onClick={() => pedir('email.desligar')}>Desconectar</button></>}>
        <p>O Pegasus deixa de enviar por essa conta. O que já foi enviado continua no Gmail e na história dos leads.</p>
      </Caixa>
    </Bloco>
  )
}
function Limite({ atual }: { atual: number }) {
  const [t, setT] = useState(String(atual))
  const mudar = useFazer('email.limite')
  useEffect(() => setT(String(atual)), [atual])
  return (
    <form className="lado-a-lado" onSubmit={(e) => { e.preventDefault(); mudar.rodar({ limite: Number(t) }) }}>
      <Campo nome="Limite por dia em cada conta" dica="De 5 a 100, só para quem nunca falou com vocês. Limite baixo protege a conta de cair no spam."><input className="entrada" inputMode="numeric" value={t} onChange={(e) => setT(e.target.value.replace(/\D/g, '').slice(0, 3))} /></Campo>
      <button className="botao" disabled={mudar.indo || !t || Number(t) === atual}>Salvar</button>
    </form>
  )
}
