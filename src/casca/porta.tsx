import { type CSSProperties, type FormEvent, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { cliente, pedir } from '../kit/api.ts'
import { Campo } from '../kit/pecas.tsx'
import { Assinatura } from '../marca/asa.tsx'
import { Icone, type NomeIcone } from '../marca/icone.tsx'

type Porta = { web?: boolean; empresa: string; exemplo: boolean; perfis: { id: number; nome: string; cargo: string; alcance: string }[] }
const ENXERGA: Record<string, string> = { empresa: 'vê a empresa inteira', equipe: 'vê a própria equipe', proprio: 'vê os próprios dados' }
const DESENHO: Record<string, NomeIcone> = { empresa: 'empresa', equipe: 'equipe', proprio: 'perfil' }
const COR = ['var(--prata)', 'oklch(0.86 0.008 262)', 'var(--cobre)', 'var(--aco)', 'var(--n2)']
/** O ombro da asa em altura de janela: empurra o texto das primeiras penas. */
const pena = (i: number) => {
  const y = 20 * i + 9
  return { '--i': i, '--cor': COR[i], '--recuo': `${[0, 4, 9.5, 16.5, 25][i]}%`, '--ombro': y >= 46 ? '0vh' : `${(46 - Math.sqrt(46 ** 2 - (46 - y) ** 2)).toFixed(1)}vh` } as CSSProperties
}

export function Porta() {
  const { data } = useQuery({ queryKey: ['porta'], queryFn: () => pedir<Porta>('porta') })
  const [novo, setNovo] = useState(() => new URLSearchParams(location.search).has('criar'))
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const mandar = async (caminho: string, corpo: object) => {
    setErro('')
    setIndo(true)
    try {
      await pedir(caminho, corpo)
      cliente.removeQueries({ queryKey: ['porta'] })
      await cliente.resetQueries({ queryKey: ['eu'] })
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setIndo(false)
    }
  }
  const enviar = (caminho: string) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void mandar(caminho, Object.fromEntries(new FormData(e.currentTarget)))
  }
  return (
    <main className="porta">
      <div className="porta-lado">
        <Assinatura altura={26} />
        {novo ? (
          <form onSubmit={enviar('comecar')} key="novo">
            <h1>Sua empresa</h1>
            <p className="frase">{data?.web ? 'Grátis e sem cartão. Você entra como Direção e convida a equipe depois.' : 'Você entra como Direção. O exemplo sai do sistema e fica uma cópia guardada.'}</p>
            <Campo nome="Nome da empresa">
              <input className="entrada" name="empresa" required autoFocus maxLength={80} />
            </Campo>
            <Campo nome="Seu nome">
              <input className="entrada" name="nome" required autoComplete="name" maxLength={80} />
            </Campo>
            <Campo nome="Seu e-mail">
              <input className="entrada" name="email" type="email" required autoComplete="username" />
            </Campo>
            <Campo nome="Crie uma senha" dica="Pelo menos 8 caracteres.">
              <input className="entrada" name="senha" type="password" required minLength={8} autoComplete="new-password" />
            </Campo>
            {erro && <p className="erro-campo" role="alert">{erro}</p>}
            <button className="botao principal alto" disabled={indo}>
              Começar
              <Icone nome="seta" t={20} />
            </button>
            <button type="button" className="botao limpo" onClick={() => setNovo(false)}>
              {data?.web ? 'Já tenho conta' : 'Voltar'}
            </button>
          </form>
        ) : (
          <form onSubmit={enviar('entrar')} key="entrar">
            <h1>Entrar</h1>
            <p className="frase">{data?.empresa && !data.exemplo ? data.empresa : 'Use o e-mail cadastrado pelo seu gestor.'}</p>
            <Campo nome="E-mail">
              <input className="entrada" name="email" type="email" required autoComplete="username" />
            </Campo>
            <Campo nome="Senha">
              <input className="entrada" name="senha" type="password" required autoComplete="current-password" />
            </Campo>
            {erro && <p className="erro-campo" role="alert">{erro}</p>}
            <button className="botao principal alto" disabled={indo}>
              Entrar
              <Icone nome="seta" t={20} />
            </button>
            {data?.web && <button type="button" className="botao limpo" onClick={() => setNovo(true)}>Criar conta grátis</button>}
          </form>
        )}
        <p className="q">{data?.exemplo ? 'Os dados de exemplo são fictícios.' : 'Esqueceu a senha? Seu gestor cria uma provisória em Hierarquia.'}</p>
      </div>
      <div className="parede">
        {data?.exemplo ? (
          <>
            {data.perfis.slice(0, 4).map((p, i) => (
              <button key={p.id} type="button" disabled={indo} style={pena(i)} onClick={() => mandar('exemplo', { id: p.id })}>
                <Icone nome={i === 1 && p.alcance === 'empresa' ? 'hierarquia' : DESENHO[p.alcance]} t={96} />
                <span>
                  <strong>{p.cargo}</strong>
                  {p.nome} {ENXERGA[p.alcance]}
                </span>
              </button>
            ))}
            <button type="button" style={pena(4)} onClick={() => setNovo(true)}>
              <Icone nome="mais" t={96} />
              <span>
                <strong>Sua empresa</strong>
                Começa vazia, com você na Direção
              </span>
            </button>
          </>
        ) : (
          data && COR.map((c, i) => <div key={c} style={pena(i)} />)
        )}
      </div>
    </main>
  )
}

export function SenhaNova() {
  const [erro, setErro] = useState('')
  return (
    <main className="porta" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
      <div className="porta-lado">
        <Assinatura altura={26} />
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const f = Object.fromEntries(new FormData(e.currentTarget))
            try {
              await pedir('fazer/conta.senha', f)
              await cliente.resetQueries()
            } catch (x) {
              setErro((x as Error).message)
            }
          }}
        >
          <h1>Crie sua senha</h1>
          <p className="frase">A senha provisória serve só para o primeiro acesso.</p>
          <Campo nome="Senha provisória">
            <input className="entrada" name="atual" type="password" required autoComplete="current-password" />
          </Campo>
          <Campo nome="Senha nova" dica="Pelo menos 8 caracteres.">
            <input className="entrada" name="nova" type="password" required minLength={8} autoComplete="new-password" />
          </Campo>
          {erro && <p className="erro-campo" role="alert">{erro}</p>}
          <button className="botao principal alto">Salvar e entrar</button>
        </form>
        <span />
      </div>
    </main>
  )
}
