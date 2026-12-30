import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { hoje, somar, agora } from '../shared/datas.ts'
import { type Alcance, type No, abaixoDe, alcancadas } from '../shared/hierarquia.ts'
import { inserir, rodar, todos, um } from './bd.ts'
import { Falha } from './validar.ts'

export const COOKIE = 'pegasus_b2b'
export const DIAS_SESSAO = 14
const resumo = (t: string) => createHash('sha256').update(t).digest('hex')

export function guardarSenha(senha: string): string {
  if (typeof senha !== 'string' || senha.length < 8) throw new Falha('A senha precisa de pelo menos 8 caracteres')
  if (senha.length > 200) throw new Falha('Senha longa demais')
  const sal = randomBytes(16)
  return `${sal.toString('hex')}:${scryptSync(senha, sal, 32).toString('hex')}`
}
const FALSA = `${'0'.repeat(32)}:${'0'.repeat(64)}`
export function confere(senha: string, guardada: string | null): boolean {
  // sem senha guardada, faz a mesma conta para não revelar quem existe
  const [sal, h] = (guardada ?? FALSA).split(':')
  const ok = timingSafeEqual(scryptSync(String(senha).slice(0, 200), Buffer.from(sal, 'hex'), 32), Buffer.from(h, 'hex'))
  return ok && !!guardada
}
/** Sem letras e números que se confundem, para ditar por telefone. */
export const senhaProvisoria = () => Array.from(randomBytes(10), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('')

export type Pessoa = {
  id: number
  nome: string
  email: string
  cargo_id: number
  gestor_id: number | null
  telefone: string
  meta: number
  meta_dia: number
  ativo: number
  provisoria: number
  entrou_em: string
  cargo: string
  nivel: number
  alcance: Alcance
  gere_pessoas: number
  publica_avisos: number
  distribui_leads: number
}
export const SQL_PESSOA = 'select p.id, p.nome, p.email, p.cargo_id, p.gestor_id, p.telefone, p.meta, p.meta_dia, p.ativo, p.provisoria, p.entrou_em, c.nome as cargo, c.nivel, c.alcance, c.gere_pessoas, c.publica_avisos, c.distribui_leads from pessoas p join cargos c on c.id = p.cargo_id'

export type Ctx = {
  eu: Pessoa
  token: string
  /** todas as pessoas ativas, para montar a árvore */
  gente: No[]
  /** ids que esta pessoa enxerga, ela mesma incluída */
  vejo: number[]
  gere: boolean
  ve(id: number | null): boolean
  exigirVer(id: number | null): void
  /** quem entra na conta: tudo que enxergo, ou só a pessoa escolhida e quem está abaixo dela */
  foco(pessoa: unknown): number[]
  registrar(texto: string): void
}

export function montar(id: number, token = ''): Ctx | null {
  const eu = um<Pessoa>(`${SQL_PESSOA} where p.id = ? and p.ativo = 1`, id)
  if (!eu) return null
  const gente = todos<No>('select id, gestor_id from pessoas where ativo = 1 order by nome')
  const vejo = alcancadas(gente, eu.id, eu.alcance)
  const conjunto = new Set(vejo)
  // o histórico de quem saiu continua com quem enxerga a empresa inteira
  const inativos = eu.alcance === 'empresa' ? todos<{ id: number }>('select id from pessoas where ativo = 0').map((p) => p.id) : []
  for (const i of inativos) conjunto.add(i)
  const ctx: Ctx = {
    eu,
    token,
    gente,
    vejo: [...conjunto],
    gere: eu.alcance !== 'proprio',
    ve: (x) => (x === null ? !!eu.distribui_leads : conjunto.has(x)),
    exigirVer(x) {
      if (!ctx.ve(x)) throw new Falha('Isso está com alguém fora da sua equipe', 403)
    },
    foco(pessoa) {
      if (pessoa === null || pessoa === undefined || pessoa === '') return [...conjunto]
      const p = Number(pessoa)
      ctx.exigirVer(p)
      return abaixoDe(gente, p).filter((x) => conjunto.has(x))
    },
    registrar(texto) {
      inserir('historico', { em: agora(), pessoa_id: eu.id, texto })
    },
  }
  return ctx
}

export function abrirSessao(pessoa: number): string {
  const token = randomBytes(32).toString('base64url')
  rodar('delete from sessoes where expira_em < ?', hoje())
  inserir('sessoes', { token: resumo(token), pessoa_id: pessoa, expira_em: somar(hoje(), DIAS_SESSAO) })
  return token
}
export const quemEntra = (email: string) => um<{ id: number; senha: string | null }>('select id, senha from pessoas where email = ? and ativo = 1', String(email ?? '').trim())
export function entrar(email: string, senha: string): string {
  const p = quemEntra(email)
  if (!confere(String(senha ?? ''), p?.senha ?? null) || !p) throw new Falha('E-mail ou senha não conferem', 401)
  return abrirSessao(p.id)
}
export function lerSessao(token: string | undefined): Ctx | null {
  if (!token) return null
  const s = um<{ pessoa_id: number }>('select pessoa_id from sessoes where token = ? and expira_em >= ?', resumo(token), hoje())
  return s ? montar(s.pessoa_id, resumo(token)) : null
}
export const sair = (token: string) => rodar('delete from sessoes where token = ?', resumo(token))
