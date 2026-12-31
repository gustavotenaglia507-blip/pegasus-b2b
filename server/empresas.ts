/** Só na web: uma pasta com um banco por empresa. O crachá de quem entra diz em qual delas está. */
import { randomBytes } from 'node:crypto'
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { type Banco, RAIZ, abrirBanco, criarEsquema, noBanco, numero, temEsquema } from './bd.ts'
import { comecar } from './semente.ts'
import { type Ctx, abrirSessao, confere, lerSessao, quemEntra } from './sessao.ts'
import * as v from './validar.ts'
import { Falha } from './validar.ts'

const PASTA = process.env.PEGASUS_PASTA ?? join(RAIZ, 'dados', 'empresas')
/** Cada empresa nova traz um plano Grátis com custo de verdade: este é o teto de cadastros. */
const MAXIMO = Number(process.env.PEGASUS_MAX_EMPRESAS ?? 5)
const abertas = new Map<string, Banco>()
const NOME = /^([a-f0-9]{16})\.db$/

export function abrirTodas() {
  mkdirSync(PASTA, { recursive: true })
  for (const f of readdirSync(PASTA)) {
    const nome = NOME.exec(f)?.[1]
    if (!nome || abertas.has(nome)) continue
    const b = abrirBanco(join(PASTA, f), nome)
    if (noBanco(b, temEsquema)) abertas.set(nome, b)
    else b.bd.close()
  }
}
export const emCada = (f: () => void) => {
  for (const b of abertas.values()) {
    try {
      noBanco(b, f)
    } catch (e) {
      console.error('Empresa', b.nome, e)
    }
  }
}
/** A empresa que responde sim, para endereços públicos que não têm crachá. */
export const procurar = (f: () => boolean) => [...abertas.values()].find((b) => noBanco(b, f)) ?? null
export function criar(a: Record<string, unknown>): string {
  if (abertas.size >= MAXIMO) throw new Falha('Os cadastros de teste acabaram. Fale com quem enviou o link', 403)
  const email = v.email(a.email)
  for (const b of abertas.values()) if (noBanco(b, () => numero('select count(*) from pessoas where email = ? and ativo = 1', email))) throw new Falha('Esse e-mail já tem conta. Entre com a sua senha', 409)
  const nome = randomBytes(8).toString('hex')
  const arquivo = join(PASTA, `${nome}.db`)
  const b = abrirBanco(arquivo, nome)
  try {
    const token = noBanco(b, () => {
      criarEsquema()
      return abrirSessao(comecar(a, () => null))
    })
    abertas.set(nome, b)
    return `${nome}.${token}`
  } catch (e) {
    b.bd.close()
    for (const x of ['', '-wal', '-shm']) rmSync(arquivo + x, { force: true })
    throw e
  }
}
/** O mesmo e-mail pode estar em mais de uma empresa: vale aquela em que a senha confere. */
export function entrarWeb(email: string, senha: string): string {
  let achou = false
  for (const b of abertas.values()) {
    const p = noBanco(b, () => quemEntra(email))
    if (!p) continue
    achou = true
    if (confere(senha, p.senha)) return `${b.nome}.${noBanco(b, () => abrirSessao(p.id))}`
  }
  // mesma demora para e-mail que não existe
  if (!achou) confere(senha, null)
  throw new Falha('E-mail ou senha não conferem', 401)
}
export function lerCracha(cracha: string | undefined): { banco: Banco; token: string; ctx: Ctx } | null {
  const [nome, token] = (cracha ?? '').split('.')
  const b = abertas.get(nome)
  const ctx = b && token ? noBanco(b, () => lerSessao(token)) : null
  return b && ctx ? { banco: b, token, ctx } : null
}
