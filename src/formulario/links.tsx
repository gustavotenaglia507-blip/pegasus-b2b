import { apelido } from '../../shared/formulario.ts'
import { dizer } from '../kit/ditos.tsx'
import { Icone } from '../marca/icone.tsx'

const copiar = (t: string, aviso: string) => navigator.clipboard.writeText(t).then(() => dizer(aviso), () => dizer('O navegador não deixou copiar', { mal: true }))
/** Um link para cada lugar, e o código para pôr a página dentro de um site. */
export function Links({ codigo, canais, titulo }: { codigo: string; canais: string[]; titulo: string }) {
  const base = `${location.origin}/f/${codigo}`
  const aqui = /^(localhost|127\.|\[::1\])/.test(location.hostname)
  const janela = `<iframe src="${base}${canais.some((c) => apelido(c) === 'site') ? '?de=site' : ''}" title="${titulo.replace(/[&"<>]/g, '')}" style="width:100%;height:900px;border:0"></iframe>`
  return (
    <>
      {aqui && <p className="formulario-nota">Por enquanto estes links só abrem neste computador. Para os clientes abrirem, o app precisa estar no ar.</p>}
      <ul className="linhas">
        {[...canais.map((c) => ({ nome: c, url: `${base}?de=${apelido(c)}` })), { nome: 'Link direto', url: base }].map((x) => (
          <li key={x.url}><div><strong>{x.nome}</strong><p className="q formulario-url">{x.url}</p></div><button type="button" className="botao menor" aria-label={`Copiar o link de ${x.nome}`} onClick={() => copiar(x.url, `Link de ${x.nome} copiado`)}><Icone nome="copiar" t={15} />Copiar</button></li>
        ))}
        <li><div><strong>Dentro do seu site</strong><p className="q">Um código que mostra o formulário na sua página</p></div><button type="button" className="botao menor" onClick={() => copiar(janela, 'Código copiado')}><Icone nome="copiar" t={15} />Copiar código</button></li>
      </ul>
    </>
  )
}
