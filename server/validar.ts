import type { Data, Momento } from '../shared/datas.ts'

export class Falha extends Error {
  status: 400 | 401 | 403 | 404 | 409 | 502
  constructor(m: string, status: Falha['status'] = 400) {
    super(m)
    this.status = status
  }
}
export function achar<T>(x: T | null | undefined, nome: string): T {
  if (x === null || x === undefined) throw new Falha(`${nome}: não encontrei`, 404)
  return x
}
export function texto(x: unknown, nome: string, max = 160): string {
  const t = livre(x, max)
  if (!t) throw new Falha(`Falta preencher ${nome}`)
  return t
}
export function livre(x: unknown, max = 160): string {
  if (x === undefined || x === null) return ''
  if (typeof x !== 'string' && typeof x !== 'number') throw new Falha('Texto inválido')
  return String(x).replace(/\u0000/g, '').trim().slice(0, max)
}
export function id(x: unknown): number {
  const n = Number(x)
  if (!Number.isSafeInteger(n) || n < 1) throw new Falha('Registro inválido')
  return n
}
export const idOuNada = (x: unknown) => (x === null || x === undefined || x === '' ? null : id(x))
export function inteiro(x: unknown, nome: string, min: number, max: number): number {
  const n = Number(x)
  if (x === null || x === '' || !Number.isInteger(n) || n < min || n > max) throw new Falha(`Confira ${nome}`)
  return n
}
export function opcao<const T extends readonly string[]>(x: unknown, l: T, nome: string): T[number] {
  if (typeof x !== 'string' || !l.includes(x)) throw new Falha(`Escolha ${nome}`)
  return x as T[number]
}
const existe = (d: string) => {
  const x = new Date(`${d}T12:00:00Z`)
  return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === d
}
export function dia(x: unknown, nome = 'a data'): Data {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x) || !existe(x)) throw new Falha(`Confira ${nome}`)
  return x
}
export function momento(x: unknown, nome = 'a data e a hora'): Momento {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(x) || !existe(x.slice(0, 10))) throw new Falha(`Confira ${nome}`)
  return x.length === 16 ? `${x}:00` : x
}
export function ids(x: unknown, nome: string, max = 2000): number[] {
  if (!Array.isArray(x) || !x.length) throw new Falha(`Escolha ${nome}`)
  if (x.length > max) throw new Falha(`São no máximo ${max} por vez`)
  return [...new Set(x.map(id))]
}
export function email(x: unknown): string {
  const t = livre(x, 160).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) throw new Falha('Confira o e-mail')
  return t
}
