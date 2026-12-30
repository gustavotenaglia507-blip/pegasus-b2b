import { useQuery } from '@tanstack/react-query'
import { comAno } from '../../shared/datas.ts'
import { cnpjBonito, lerFone, plural, reais } from '../../shared/numeros.ts'
import { buscarFora } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { Gaveta } from '../kit/pecas.tsx'
import { Icone } from '../marca/icone.tsx'

/** Tudo o que a Receita publica sobre uma empresa achada na busca. */
export function Ficha({ empresa, marcada, aoMarcar, aoFechar }: { empresa: { cnpj: string; empresa: string; segmento: string; ja: boolean } | null; marcada: boolean; aoMarcar: () => void; aoFechar: () => void }) {
  const cnpj = empresa?.cnpj ?? ''
  const q = useQuery({ queryKey: ['empresas.ficha', cnpj], queryFn: () => buscarFora('empresas.ficha', { cnpj }), enabled: !!cnpj, staleTime: 3_600_000 })
  const d = q.data
  const procurar = empresa ? encodeURIComponent([empresa.empresa, d?.cidade, d?.uf].filter(Boolean).join(' ')) : ''
  return (
    <Gaveta
      aberta={!!empresa} aoFechar={aoFechar} larga setor="vendas" titulo={empresa?.empresa} frase={empresa?.segmento}
      pe={empresa && <button type="button" className="botao principal" disabled={empresa.ja} onClick={aoMarcar}><Icone nome={marcada ? 'confere' : 'leads'} t={16} />{empresa.ja ? 'Já está no banco' : marcada ? 'Desmarcar' : 'Marcar para guardar'}</button>}
    >
      {q.isError ? (
        <div className="pilha"><p>{q.error.message}</p><div><button type="button" className="botao" onClick={() => q.refetch()}>Tentar de novo</button></div></div>
      ) : !d ? <div className="espera" role="status" aria-label="Carregando" /> : (
        <>
          <section>
            <dl className="ficha">
              <div className="toda"><dt>Razão social</dt><dd>{d.razao}</dd></div>
              <div><dt>CNPJ</dt><dd><button type="button" className="elo" title="Copiar" onClick={() => navigator.clipboard.writeText(d.cnpj).then(() => dizer('CNPJ copiado'), () => dizer('Não consegui copiar', { mal: true }))}>{cnpjBonito(d.cnpj)}</button></dd></div>
              <div><dt>Unidade</dt><dd>{d.unidade}</dd></div>
              <div><dt>Situação</dt><dd>{d.situacao}{d.situacao_em && <small>desde {comAno(d.situacao_em)}</small>}</dd></div>
              <div><dt>Aberta em</dt><dd>{d.aberta_em ? comAno(d.aberta_em) : 'Não informado'}{d.anos !== null && <small>{d.anos ? plural(d.anos, 'ano', 'anos') : 'menos de um ano'}</small>}</dd></div>
              <div><dt>Porte</dt><dd>{d.porte || 'Não informado'}</dd></div>
              <div><dt>Capital social</dt><dd>{d.capital ? reais(d.capital) : 'Não informado'}</dd></div>
              <div><dt>Imposto</dt><dd>{d.imposto}</dd></div>
              <div><dt>Natureza jurídica</dt><dd>{d.natureza || 'Não informado'}</dd></div>
            </dl>
          </section>
          <section>
            <h3>Contato</h3>
            <ul className="linhas">
              {d.telefones.map((t) => <li key={t.numero}><strong>{t.numero}</strong><span className="acoes"><a className="botao menor" href={`tel:+55${lerFone(t.numero)}`}><Icone nome="ligacao" t={14} />Ligar</a>{t.celular && <a className="botao menor" target="_blank" rel="noreferrer" href={`https://wa.me/55${lerFone(t.numero)}`}><Icone nome="whatsapp" t={14} />WhatsApp</a>}</span></li>)}
              {d.email && <li><strong>{d.email}</strong><a className="botao menor" href={`mailto:${d.email}`}><Icone nome="email" t={14} />Escrever</a></li>}
              {!d.telefones.length && !d.email && <li className="q">Sem telefone nem e-mail na Receita</li>}
              <li><div>{d.endereco || 'Endereço não informado'}<p className="q">{[d.cidade, d.uf, d.cep].filter(Boolean).join(', ')}</p></div></li>
            </ul>
            <div className="acoes" style={{ marginTop: 14 }}>
              <a className="botao menor" target="_blank" rel="noreferrer" href={`https://www.google.com/search?q=${procurar}`}><Icone nome="busca" t={14} />Procurar no Google</a>
              <a className="botao menor" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([d.razao, d.endereco, d.cidade, d.uf].filter(Boolean).join(', '))}`}><Icone nome="lugar" t={14} />Ver no mapa</a>
            </div>
          </section>
          <section>
            <h3>{d.socios.length ? plural(d.socios.length, 'sócio ou administrador', 'sócios e administradores') : 'Sócios'}</h3>
            {d.socios.length ? <ul className="linhas">{d.socios.map((s, i) => <li key={i}><div><strong>{s.nome}</strong><p className="q">{[s.papel, s.idade].filter(Boolean).join(', ')}</p></div>{s.desde && <span className="q">desde {comAno(s.desde)}</span>}</li>)}</ul> : <p className="q">A Receita não lista sócios para esta empresa.</p>}
          </section>
          <section>
            <h3>O que ela faz</h3>
            <ul className="linhas">
              <li><div><strong>{d.atividade}</strong><p className="q">Atividade principal</p></div></li>
              {d.outras.map((a) => <li key={a}><div>{a}</div></li>)}
            </ul>
          </section>
          <p className="q" style={{ marginTop: 26 }}>Dados da Receita Federal, pela {d.fonte}. Podem estar desatualizados.</p>
        </>
      )}
    </Gaveta>
  )
}
