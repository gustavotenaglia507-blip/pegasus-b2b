/** Um Google de mentira: responde no lugar do verdadeiro e guarda as cartas. Nada sai do computador. */
import { createHash } from 'node:crypto'
export const ENVIAR = 'https://www.googleapis.com/auth/gmail.send'
export function googleFalso() {
  const cartas: { para: string; cru: string }[] = []
  const soltos: string[] = []
  const pedidos: Record<string, string>[] = []
  const modo = { email: 'Ana@Gmail.test', escopo: `openid ${ENVIAR}`, caiu: false, envio: 200, mudo: false }
  const provas = new Map<string, string>()
  const json = (d: object, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } })
  const de = globalThis.fetch
  globalThis.fetch = (async (url: string, o: RequestInit = {}) => {
    const u = String(url)
    if (u === 'https://oauth2.googleapis.com/token') {
      const f = Object.fromEntries(new URLSearchParams(String(o.body)))
      pedidos.push(f)
      if (f.grant_type === 'refresh_token') return modo.caiu ? json({ error: 'invalid_grant' }, 400) : json({ access_token: 'acesso', expires_in: 3600 })
      const prova = provas.get(f.code)
      if (prova && createHash('sha256').update(f.code_verifier).digest('base64url') !== prova) return json({ error: 'invalid_grant' }, 400)
      return json({ access_token: 'acesso', refresh_token: 'renova-secreto', scope: modo.escopo, id_token: `x.${Buffer.from(JSON.stringify({ email: modo.email })).toString('base64url')}.x` })
    }
    if (u === 'https://oauth2.googleapis.com/revoke') return soltos.push(new URLSearchParams(String(o.body)).get('token')!), json({})
    if (u.startsWith('https://gmail.googleapis.com/')) {
      if (modo.mudo) throw new Error('caiu a rede')
      if (modo.envio !== 200) return json({ error: { status: 'ERRO', message: 'x' } }, modo.envio)
      const cru = Buffer.from((JSON.parse(String(o.body)) as { raw: string }).raw, 'base64url').toString()
      cartas.push({ para: cru.match(/^To: (.*)$/m)![1].trim(), cru })
      return json({ id: '1' })
    }
    if (/google/.test(u)) throw new Error(`Google falso não conhece ${u}`)
    return de(url, o)
  }) as typeof fetch
  return { cartas, soltos, pedidos, modo, provas }
}
