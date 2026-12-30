const inteiroBR = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const reaisBR = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const umaCasa = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export const inteiro = (n: number) => inteiroBR.format(n)
/** Dinheiro sempre guardado em centavos. */
export const reais = (centavos: number) => reaisBR.format(centavos / 100).replace(/\u00a0/g, ' ')
export function reaisCurto(centavos: number): string {
  const v = centavos / 100
  const a = Math.abs(v)
  if (a >= 999_500_000_000) return `R$ ${umaCasa.format(v / 1_000_000_000_000)} tri`
  if (a >= 999_500_000) return `R$ ${umaCasa.format(v / 1_000_000_000)} bi`
  if (a >= 999_500) return `R$ ${umaCasa.format(v / 1_000_000)} mi`
  if (a >= 9_950) return `R$ ${inteiroBR.format(v / 1000)} mil`
  if (a >= 1000) return `R$ ${umaCasa.format(v / 1000)} mil`
  return `R$ ${inteiroBR.format(v)}`
}
export const porcento = (n: number) => `${inteiroBR.format(n * 100)}%`
/** Porcentagem em centésimos: "7,5" vira 750. */
export const pctTexto = (p: number) => String(p / 100).replace('.', ',')
export function lerPct(t: string): number | null {
  const n = Number(t.trim().replace('%', '').replace(',', '.'))
  return t.trim() && n >= 0 && n <= 100 ? Math.round(n * 100) : null
}
export const plural = (n: number, um: string, varios: string) => `${inteiro(n)} ${n === 1 ? um : varios}`
/** 'R$ 12.500,50', '12500' ou '12,5 mil' viram centavos. */
export function lerReais(t: string): number | null {
  const s = t.toLowerCase().replace(/r\$|\s/g, '')
  const mil = /mil$/.test(s) ? 1000 : /(mi|milhão|milhões)$/.test(s) ? 1_000_000 : 1
  const n = s.replace(/[a-zãõ]+$/, '')
  if (!/^\d[\d.]*(,\d+)?$/.test(n)) return null
  const limpo = n.includes(',') || /\.\d{3}(\.|$)/.test(n) ? n.replace(/\./g, '').replace(',', '.') : n
  const v = Number(limpo) * mil
  return Number.isFinite(v) ? Math.round(v * 100) : null
}

export const primeiroNome = (n: string) => n.trim().split(/\s+/)[0]
export const nomeCurto = (n: string) => {
  const p = n.trim().split(/\s+/)
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0]
}
export const iniciais = (n: string) => {
  const p = n.trim().split(/\s+/).filter((x) => x.length > 2 || /^[A-Z]/.test(x))
  return `${p[0]?.[0] ?? ''}${p.length > 1 ? p[p.length - 1][0] : ''}`.toUpperCase()
}
export const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export const digitos = (t: string) => t.replace(/\D/g, '')
/** Só os dígitos com DDD, sem o 55. Vazio quando não dá para ligar. */
export function lerFone(t: string): string {
  let n = digitos(t).replace(/^0+/, '')
  if (n.length > 11 && n.startsWith('55')) n = n.slice(2)
  // celular de antes de 2016, com 8 números: hoje só completa com o 9 na frente
  if (n.length === 10 && /[6-9]/.test(n[2])) n = `${n.slice(0, 2)}9${n.slice(2)}`
  return n.length === 10 || n.length === 11 ? n : ''
}
export const ehCelular = (t: string) => lerFone(t).length === 11 && lerFone(t)[2] === '9'
export function foneBonito(t: string): string {
  const n = lerFone(t)
  if (!n) return t.trim()
  return `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}`
}
export function lerCnpj(t: string): string | null {
  const c = digitos(t)
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return null
  const dv = (n: number) => {
    let s = 0
    for (let i = 0, p = n - 7; i < n; i++, p = p === 2 ? 9 : p - 1) s += Number(c[i]) * p
    const r = s % 11
    return r < 2 ? 0 : 11 - r
  }
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]) ? c : null
}
export const cnpjBonito = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
const MIUDAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para', 'com'])
export const nomeProprio = (t: string) =>
  t.toLowerCase().trim().split(/\s+/).map((p, i) => (i && MIUDAS.has(p) ? p : /^(ltda|me|epp|sa|s\/a|eireli)\.?$/.test(p) ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1))).join(' ')
