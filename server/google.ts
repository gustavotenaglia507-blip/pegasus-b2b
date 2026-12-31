/**
 * Login do Google para enviar e-mail pela conta de cada pessoa. Pede só a permissão de enviar: o sistema não lê a caixa.
 * GOOGLE_CLIENTE_ID e GOOGLE_CLIENTE_SEGREDO identificam o Pegasus no Google. São de quem instala, uma vez só; quem usa só clica.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { agora } from '../shared/datas.ts'
import { MOTIVOS } from '../shared/email.ts'
import { RAIZ, WEB, banco, rodar, um } from './bd.ts'
import type { Ctx } from './sessao.ts'
import { Falha } from './validar.ts'

const ENVIAR = 'https://www.googleapis.com/auth/gmail.send'
const TOKEN = 'https://oauth2.googleapis.com/token'
export const VOLTA = '/api/google/volta'
const cliente = () => {
  const [id, segredo] = [process.env.GOOGLE_CLIENTE_ID?.trim(), process.env.GOOGLE_CLIENTE_SEGREDO?.trim()]
  return id && segredo ? { id, segredo } : null
}
export const googlePronto = () => !!cliente()

// ---------- a autorização fica cifrada: uma cópia do banco sozinha não serve para enviar ----------
let chave: Buffer | null = null
function minhaChave(): Buffer {
  if (chave) return chave
  if (process.env.PEGASUS_SEGREDO) return (chave = createHash('sha256').update(process.env.PEGASUS_SEGREDO).digest())
  if (process.env.PEGASUS_DADOS === ':memory:') return (chave = randomBytes(32))
  const arquivo = join(WEB ? (process.env.PEGASUS_PASTA ?? join(RAIZ, 'dados')) : process.env.PEGASUS_DADOS ? dirname(process.env.PEGASUS_DADOS) : join(RAIZ, 'dados'), 'chave-email')
  if (!existsSync(arquivo)) {
    mkdirSync(dirname(arquivo), { recursive: true })
    writeFileSync(arquivo, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' })
  }
  return (chave = Buffer.from(readFileSync(arquivo, 'utf8').trim(), 'hex'))
}
function cifrar(t: string) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', minhaChave(), iv)
  return Buffer.concat([iv, c.update(t, 'utf8'), c.final(), c.getAuthTag()]).toString('base64')
}
function decifrar(t: string): string | null {
  try {
    const b = Buffer.from(t, 'base64')
    const d = createDecipheriv('aes-256-gcm', minhaChave(), b.subarray(0, 12))
    d.setAuthTag(b.subarray(-16))
    return d.update(b.subarray(12, -16), undefined, 'utf8') + d.final('utf8')
  } catch {
    return null
  }
}

// ---------- ligar e desligar ----------
type Pedido = { pessoa: number; banco: string; prova: string; volta: string; ate: number }
const pedidos = new Map<string, Pedido>()
export const contaDe = (pessoa: number) => um<{ email: string; token: string }>('select email, token from contas_email where pessoa_id = ?', pessoa)

export function comecar(ctx: Ctx, origem: string): string {
  const c = cliente()
  if (!c) throw new Falha(MOTIVOS.pronto, 409)
  const o = new URL(origem)
  // o Google só devolve a pessoa para um endereço seguro ou para o próprio computador
  if (o.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(o.hostname)) throw new Falha(MOTIVOS.endereco, 409)
  for (const [k, p] of pedidos) if (p.ate < Date.now()) pedidos.delete(k)
  const estado = randomBytes(24).toString('base64url')
  const prova = randomBytes(48).toString('base64url')
  const volta = o.origin + VOLTA
  pedidos.set(estado, { pessoa: ctx.eu.id, banco: banco().nome, prova, volta, ate: Date.now() + 600_000 })
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: c.id, redirect_uri: volta, response_type: 'code', scope: `openid email ${ENVIAR}`, access_type: 'offline', prompt: 'consent select_account', state: estado, code_challenge: createHash('sha256').update(prova).digest('base64url'), code_challenge_method: 'S256' })}`
}
async function trocar(corpo: Record<string, string>) {
  const c = cliente()!
  const r = await fetch(TOKEN, { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: c.id, client_secret: c.segredo, ...corpo }).toString() }).catch(() => null)
  if (!r) throw new Falha('O Google não respondeu. Confira a internet e tente de novo', 502)
  return { ok: r.ok, d: (await r.json().catch(() => ({}))) as Record<string, string> }
}
export async function terminar(ctx: Ctx, a: { code?: string; state?: string; error?: string }): Promise<string> {
  const p = pedidos.get(String(a.state ?? ''))
  pedidos.delete(String(a.state ?? ''))
  // quem volta precisa ser quem saiu, na mesma empresa e há pouco tempo
  if (!p || p.pessoa !== ctx.eu.id || p.banco !== banco().nome || p.ate < Date.now()) throw new Falha(MOTIVOS.expirou, 409)
  if (a.error || !a.code) throw new Falha(MOTIVOS.negou, 409)
  const { ok, d } = await trocar({ grant_type: 'authorization_code', code: String(a.code), redirect_uri: p.volta, code_verifier: p.prova })
  if (!ok || !d.refresh_token) {
    console.error('Google não conectou:', d.error ?? 'sem autorização permanente')
    throw new Falha(MOTIVOS.falhou, 502)
  }
  if (!String(d.scope ?? '').split(' ').includes(ENVIAR)) {
    void soltarNoGoogle(d.refresh_token)
    throw new Falha(MOTIVOS.permissao, 409)
  }
  // veio direto do Google por conexão segura, então dá para ler sem conferir a assinatura
  const email = String((JSON.parse(Buffer.from(String(d.id_token ?? '').split('.')[1] ?? '', 'base64url').toString() || '{}') as { email?: string }).email ?? '').toLowerCase()
  if (!email) throw new Falha('O Google não informou o endereço da conta. Tente de novo', 502)
  acessos.delete(`${banco().nome}:${ctx.eu.id}`)
  rodar('insert into contas_email (pessoa_id, email, token, em) values (?, ?, ?, ?) on conflict (pessoa_id) do update set email = excluded.email, token = excluded.token, em = excluded.em', ctx.eu.id, email, cifrar(d.refresh_token), agora())
  return email
}
const soltarNoGoogle = (token: string) => fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }).toString() }).catch(() => null)
function esquecer(pessoa: number) {
  acessos.delete(`${banco().nome}:${pessoa}`)
  rodar('delete from contas_email where pessoa_id = ?', pessoa)
}
export async function desligar(ctx: Ctx) {
  const c = contaDe(ctx.eu.id)
  esquecer(ctx.eu.id)
  const token = c && decifrar(c.token)
  if (token) await soltarNoGoogle(token)
}

// ---------- enviar ----------
const acessos = new Map<string, { token: string; ate: number }>()
async function acesso(pessoa: number): Promise<string> {
  const k = `${banco().nome}:${pessoa}`
  const ja = acessos.get(k)
  if (ja && ja.ate > Date.now()) return ja.token
  const c = contaDe(pessoa)
  const guardado = c && decifrar(c.token)
  const r = guardado ? await trocar({ grant_type: 'refresh_token', refresh_token: guardado }) : null
  if (!r || (!r.ok && r.d.error === 'invalid_grant')) {
    esquecer(pessoa)
    throw new Falha('A conexão com o Gmail caiu. Conecte de novo em Conta e empresa', 409)
  }
  if (!r.ok || !r.d.access_token) throw new Falha('O Google não conseguiu responder agora. Tente de novo', 502)
  acessos.set(k, { token: r.d.access_token, ate: Date.now() + (Number(r.d.expires_in) || 3600) * 1000 - 120_000 })
  return r.d.access_token
}
/** O pedido saiu daqui e a resposta não voltou: o e-mail pode ter ido. */
export class Incerto extends Falha {}
export async function enviarPeloGmail(pessoa: number, carta: Buffer) {
  const token = await acesso(pessoa)
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', signal: AbortSignal.timeout(30_000), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ raw: carta.toString('base64url') }) }).catch(() => null)
  if (!r || r.status >= 500) throw new Incerto('Não sei se o e-mail saiu. Veja em Enviados no Gmail antes de repetir', 502)
  if (r.ok) return
  const erro = ((await r.json().catch(() => ({}))) as { error?: { message?: string; status?: string } }).error
  console.error('Gmail recusou:', r.status, erro?.status ?? '')
  acessos.delete(`${banco().nome}:${pessoa}`)
  if (r.status === 429 || /limit|quota/i.test(erro?.message ?? '')) throw new Falha('O Gmail pediu uma pausa: a conta chegou ao limite de envios. Tente mais tarde', 409)
  if (r.status === 400) throw new Falha('O Gmail recusou esse endereço. Confira se está certo', 409)
  throw new Falha('O Gmail não aceitou o envio. Conecte de novo em Conta e empresa', 502)
}
