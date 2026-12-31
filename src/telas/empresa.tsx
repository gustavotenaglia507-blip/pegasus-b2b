import { type CSSProperties, useEffect, useState } from 'react'
import { quando } from '../../shared/datas.ts'
import { inteiro, lerPct, nomeCurto, pctTexto, plural } from '../../shared/numeros.ts'
import { useQuery } from '@tanstack/react-query'
import { comAno } from '../../shared/datas.ts'
import { PLANOS } from '../../shared/planos.ts'
import { buscarFora, cliente, pedir, useFazer, useVer } from '../kit/api.ts'
import { dizer } from '../kit/ditos.tsx'
import { useEu } from '../kit/eu.tsx'
import { Abertura, Bloco, Campo, Opcoes, Pronto } from '../kit/pecas.tsx'
import { Icone } from '../marca/icone.tsx'
import { ContaDeEmail } from './escrever.tsx'
import type { Marca as DadosDaMarca } from '../../server/ajustes.ts'

export default function Empresa() {
  const eu = useEu()
  const q = useVer('empresa')
  const [nome, setNome] = useState('')
  const salvar = useFazer('empresa.nome')
  const senha = useFazer('conta.senha')
  useEffect(() => { if (q.data) setNome(q.data.nome) }, [q.data?.nome])
  return (
    <>
      <Abertura titulo="Conta e empresa" icone="empresa" frase={`${eu.nome}, ${eu.cargo}. ${eu.email}`} />
      <Pronto q={q}>
        {(d) => (
          <div className="colunas duas">
            <div className="pilha">
              {!!eu.empresa.exemplo && (
                <Bloco cheio="geral" titulo="Usar com a sua empresa">
                  <p style={{ marginBottom: 18 }}>Saia do exemplo e escolha Sua empresa na entrada. Os dados fictícios saem, e uma cópia fica na pasta dados.</p>
                  <button type="button" className="botao principal" onClick={async () => { await pedir('sair', {}); cliente.clear(); location.assign('/') }}><Icone nome="sair" t={16} />Sair do exemplo</button>
                </Bloco>
              )}
              <Bloco titulo="Empresa">
                {d.muda ? <form className="lado-a-lado" onSubmit={(e) => { e.preventDefault(); salvar.rodar({ nome }) }}><Campo nome="Nome, usado nos textos de prospecção"><input className="entrada" required maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} /></Campo><button className="botao" disabled={salvar.indo || nome === d.nome}>Salvar</button></form> : <p>{d.nome}</p>}
                <ul className="valores" style={{ marginTop: 18 }}><li><Icone nome="equipe" t={22} /><span>Pessoas</span><strong>{inteiro(d.contagem.pessoas)}</strong></li><li><Icone nome="leads" t={22} /><span>Leads</span><strong>{inteiro(d.contagem.leads)}</strong></li><li><Icone nome="negocio" t={22} /><span>Negócios</span><strong>{inteiro(d.contagem.negocios)}</strong></li></ul>
              </Bloco>
              {d.muda && d.comissao && <Comissao geral={d.comissao.geral} />}
              {d.muda && <Marca m={d.marca} pro={d.pro} />}
              <PlanoEUso />
              <ContaDeEmail />
              {!eu.empresa.exemplo && (
                <Bloco titulo="Trocar senha" icone="cadeado">
                  <form className="pilha" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const x = Object.fromEntries(new FormData(f)) as { atual: string; nova: string }; senha.rodar(x, { onSuccess: () => f.reset() }) }}>
                    <Campo nome="Senha atual"><input className="entrada" name="atual" type="password" required autoComplete="current-password" /></Campo>
                    <Campo nome="Senha nova" dica="Pelo menos 8 caracteres. Os outros aparelhos saem da conta."><input className="entrada" name="nova" type="password" required minLength={8} autoComplete="new-password" /></Campo>
                    <div><button className="botao" disabled={senha.indo}>Trocar senha</button></div>
                  </form>
                </Bloco>
              )}
            </div>
            {d.historico.length > 0 && <Bloco titulo="Quem mudou o quê" icone="relogio"><ul className="linhas">{d.historico.map((h) => <li key={h.id}><div><strong>{h.texto}</strong><p className="q">{h.quem ? nomeCurto(h.quem) : 'Sistema'}</p></div><span className="q">{quando(h.em)}</span></li>)}</ul></Bloco>}
          </div>
        )}
      </Pronto>
    </>
  )
}

function Comissao({ geral }: { geral: number }) {
  const [t, setT] = useState(pctTexto(geral))
  const mudar = useFazer('comissao.mudar')
  const pct = lerPct(t)
  useEffect(() => setT(pctTexto(geral)), [geral])
  return (
    <Bloco titulo="Comissão" icone="reconhecimento">
      <form className="lado-a-lado" onSubmit={(e) => { e.preventDefault(); mudar.rodar({ pct }) }}>
        <Campo nome="Por venda, em %" dica="Cada pessoa vê a sua no perfil. Para dar uma diferente a alguém, use Editar cadastro. Com zero, a comissão não aparece."><input className="entrada" inputMode="decimal" value={t} onChange={(e) => setT(e.target.value)} /></Campo>
        <button className="botao" disabled={mudar.indo || pct === null || pct === geral}>Salvar</button>
      </form>
    </Bloco>
  )
}
/** Diminui a imagem antes de guardar: na proposta ela sai pequena. */
async function lerLogo(f: File): Promise<string> {
  const b = await createImageBitmap(f)
  const e = Math.min(1, 640 / b.width, 240 / b.height)
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(b.width * e))
  c.height = Math.max(1, Math.round(b.height * e))
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}
function Marca({ m, pro }: { m: DadosDaMarca; pro: boolean }) {
  const [cor, setCor] = useState(m.cor)
  const [dados, setDados] = useState(m.dados)
  const salvar = useFazer('empresa.marca')
  useEffect(() => { setCor(m.cor); setDados(m.dados) }, [m.cor, m.dados])
  const escolher = async (f?: File) => {
    if (!f) return
    try {
      salvar.rodar({ logo: await lerLogo(f) })
    } catch {
      dizer('Não consegui abrir essa imagem. Use PNG ou JPG', { mal: true })
    }
  }
  return (
    <Bloco titulo="Sua marca nas propostas" icone="proposta">
      <div className="pilha">
        <div className="campo"><span>Logo e cor</span>
          <div className="marca-logo" style={{ '--marca': cor } as CSSProperties}>
            {m.logo && <img src={m.logo} alt="Logo atual" />}
            <label className="botao" aria-disabled={!pro || undefined}><input type="file" className="so-leitor" accept="image/png,image/jpeg,image/webp" disabled={!pro || salvar.indo} onChange={(e) => { void escolher(e.target.files?.[0]); e.target.value = '' }} /><Icone nome="subir" t={16} />{m.logo ? 'Trocar' : 'Escolher logo'}</label>
            {m.logo && <button type="button" className="botao limpo" onClick={() => salvar.rodar({ logo: '' })}>Tirar</button>}
            <input type="color" aria-label="Cor da faixa" disabled={!pro} value={cor} onChange={(e) => setCor(e.target.value)} onBlur={() => cor !== m.cor && salvar.rodar({ cor })} />
          </div>
          {!pro && <small>Logo e cor entram nos planos Pro e Equipe. No grátis, a proposta sai com o nome da empresa.</small>}
        </div>
        <form className="pilha" onSubmit={(e) => { e.preventDefault(); salvar.rodar({ dados }) }}>
          <Campo nome="Dados que aparecem na proposta" dica="CNPJ, endereço e telefone, por exemplo."><textarea className="entrada" maxLength={400} value={dados} onChange={(e) => setDados(e.target.value)} /></Campo>
          <div><button className="botao" disabled={salvar.indo || dados === m.dados}>Salvar dados</button></div>
        </form>
      </div>
    </Bloco>
  )
}

function PlanoEUso() {
  const q = useVer('plano')
  const trocar = useFazer('plano.trocar')
  const d = q.data
  const saldo = useQuery({ queryKey: ['empresas.saldo'], queryFn: () => buscarFora('empresas.saldo', {}), enabled: !!d?.muda && !!d.casa, staleTime: 300_000 })
  return (
    <Bloco titulo="Plano e uso" icone="dinheiro">
      <Pronto q={q}>
        {(p) => (
          <div className="pilha">
            {p.muda ? <Opcoes rotulo="Plano" valor={p.id} aoMudar={(plano) => plano !== p.id && !trocar.indo && trocar.rodar({ plano })} opcoes={PLANOS} /> : <p>Plano {p.nome}</p>}
            {([['empresas', 'Empresas com e-mail', p.casa], ['creditos', 'Créditos do Pégaso', p.ia]] as const).map(([k, nome, ligado]) => (
              <div key={k} className="uso">
                <span>{nome}</span><strong>{ligado ? `${inteiro(p.gasto[k])} de ${inteiro(p[k])}` : 'Sem chave no servidor'}</strong>
                <meter min={0} max={p[k]} high={p[k] * 0.85} value={p.gasto[k]} aria-label={nome} />
              </div>
            ))}
            {p.pessoas.length > 0 && <ul className="linhas">{p.pessoas.map((x) => <li key={x.id}><strong>{nomeCurto(x.nome)}</strong><span className="q">{plural(x.n, 'crédito', 'créditos')}</span></li>)}</ul>}
            {p.ia && <p className="q">O Pégaso gasta 1 crédito a cada mil tokens que a IA lê ou escreve. Pedido curto gasta pouco. O resumo do dia não gasta.</p>}
            {saldo.data && <p className="q">Saldo na Casa dos Dados: {inteiro(saldo.data.total)}{saldo.data.vence ? `, vence em ${comAno(saldo.data.vence)}` : ''}.</p>}
            <p className="q">A conta zera todo dia 1º.{p.muda ? ' Ainda não há cobrança: trocar de plano só muda os limites.' : ''}</p>
          </div>
        )}
      </Pronto>
    </Bloco>
  )
}
