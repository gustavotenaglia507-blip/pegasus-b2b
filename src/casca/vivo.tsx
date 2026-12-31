import { useEffect, useState } from 'react'
import type { Recado } from '../../server/vivo.ts'
import { primeiroNome } from '../../shared/numeros.ts'
import { aba, cliente, useFazer } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { useEu } from '../kit/eu.tsx'
import { conferirVersao } from '../kit/versao.ts'
import { Icone } from '../marca/icone.tsx'

type Aviso = Extract<Recado, { tipo: 'aviso' }>
/** Escuta o servidor: atualiza a tela quando algo muda e mostra o aviso na hora marcada. */
export function Vivo() {
  const eu = useEu()
  const [chegou, setChegou] = useState<Aviso[]>([])
  const ler = useFazer('aviso.ler')
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined
    let dorme: ReturnType<typeof setTimeout> | undefined
    let caiu = false
    let f: EventSource | null = null
    let marca = ''
    const vistos = new Set<number>()
    const atualizar = () => {
      clearTimeout(espera)
      espera = setTimeout(() => void cliente.invalidateQueries(), 350)
    }
    // o navegador só deixa seis conexões por endereço: tela escondida solta a sua, e ao voltar busca o que perdeu
    const ligar = () => {
      clearTimeout(dorme)
      if (f) return
      f = new EventSource(`/api/vivo${marca && `?desde=${marca}`}`)
      f.onopen = () => {
        if (caiu) atualizar(), void conferirVersao()
        caiu = false
      }
      f.onerror = () => (caiu = true)
      f.addEventListener('marca', (e) => (marca = (e as MessageEvent<string>).data))
      f.onmessage = receber
    }
    const desligar = () => {
      clearTimeout(dorme)
      f?.close()
      f = null
      caiu = true
    }
    const olhar = () => {
      if (!document.hidden) return ligar()
      clearTimeout(dorme)
      dorme = setTimeout(desligar, 20_000)
    }
    const receber = (e: MessageEvent<string>) => {
      const r = JSON.parse(e.data) as Recado
      if (r.tipo === 'mudou' && r.aba !== aba) atualizar()
      if (r.tipo === 'venda') dizer(`${primeiroNome(r.quem)} fechou uma venda`)
      if (r.tipo === 'aviso' && !vistos.has(r.entrega)) {
        vistos.add(r.entrega)
        marca = String(Math.max(Number(marca), r.entrega))
        setChegou((l) => [r, ...l.filter((x) => x.entrega !== r.entrega)].slice(0, 3))
        atualizar()
      }
    }
    ligar()
    olhar()
    document.addEventListener('visibilitychange', olhar)
    addEventListener('pagehide', desligar)
    addEventListener('pageshow', olhar)
    return () => {
      document.removeEventListener('visibilitychange', olhar)
      removeEventListener('pagehide', desligar)
      removeEventListener('pageshow', olhar)
      clearTimeout(espera)
      desligar()
    }
  }, [eu.id])
  if (!chegou.length) return null
  const tirar = (id: number) => setChegou((l) => l.filter((x) => x.entrega !== id))
  return (
    <div className="chegadas" role="alert">
      {chegou.map((a) => (
        <article key={a.entrega} className="chegada" data-cheio="geral">
          <Icone nome="avisos" t={84} monta />
          <div>
          <small>{a.autor ? `Aviso de ${a.autor}` : 'Seu lembrete'}</small>
          <strong>{a.titulo}</strong>
          {a.texto && <p>{a.texto}</p>}
          <div className="acoes">
            <button
              type="button"
              className="botao principal menor"
              onClick={() => {
                ler.rodar({ id: a.entrega })
                tirar(a.entrega)
              }}
            >
              {a.confirma ? 'Confirmar leitura' : 'Entendi'}
            </button>
            <button type="button" className="botao limpo menor" onClick={() => tirar(a.entrega)}>
              Ver depois
            </button>
          </div>
          </div>
        </article>
      ))}
    </div>
  )
}
