import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const ARQUIVO = process.env.PEGASUS_DADOS ?? join(RAIZ, 'dados', 'pegasus-b2b.db')
if (ARQUIVO !== ':memory:') mkdirSync(dirname(ARQUIVO), { recursive: true })
export const novoBanco = ARQUIVO === ':memory:' || !existsSync(ARQUIVO)
const bd = new DatabaseSync(ARQUIVO)
bd.exec('pragma journal_mode = wal; pragma foreign_keys = on; pragma busy_timeout = 4000; pragma synchronous = normal')

export type Valor = SQLInputValue
const prontas = new Map<string, StatementSync>()
const preparar = (sql: string) => {
  let s = prontas.get(sql)
  if (!s) {
    // consultas montadas com listas mudam muito: não deixa o cache crescer sem fim
    if (prontas.size > 600) prontas.clear()
    prontas.set(sql, (s = bd.prepare(sql)))
  }
  return s
}
export const todos = <T>(sql: string, ...p: Valor[]) => preparar(sql).all(...p) as T[]
export const um = <T>(sql: string, ...p: Valor[]) => preparar(sql).get(...p) as T | undefined
export const numero = (sql: string, ...p: Valor[]) => Number(Object.values(um<Record<string, number>>(sql, ...p) ?? { n: 0 })[0] ?? 0)
export const rodar = (sql: string, ...p: Valor[]) => preparar(sql).run(...p)
export function inserir(tabela: string, v: Record<string, Valor>): number {
  const k = Object.keys(v)
  return Number(rodar(`insert into ${tabela} (${k.join(', ')}) values (${k.map(() => '?').join(', ')})`, ...Object.values(v)).lastInsertRowid)
}
export function atualizar(tabela: string, id: number, v: Record<string, Valor>) {
  const k = Object.keys(v)
  if (k.length) rodar(`update ${tabela} set ${k.map((x) => `${x} = ?`).join(', ')} where id = ?`, ...Object.values(v), id)
}
let dentro = false
export function transacao<T>(f: () => T): T {
  if (dentro) return f()
  dentro = true
  bd.exec('begin immediate')
  try {
    const r = f()
    bd.exec('commit')
    return r
  } catch (e) {
    bd.exec('rollback')
    throw e
  } finally {
    dentro = false
  }
}
/** Ids já conferidos como inteiros, para usar em `in (...)`. */
export const lista = (ids: readonly number[]) => (ids.length ? ids.map((i) => Math.trunc(Number(i))).join(',') : '-1')

export const temEsquema = () => numero("select count(*) from sqlite_master where name = 'pessoas'") > 0
export function criarEsquema() {
  if (!temEsquema()) bd.exec(readFileSync(join(RAIZ, 'server', 'esquema.sql'), 'utf8'))
}
/** Guarda uma cópia inteira do banco antes de uma troca grande. */
export function copiar(nome: string) {
  if (ARQUIVO === ':memory:') return null
  const destino = join(dirname(ARQUIVO), nome)
  bd.prepare('vacuum into ?').run(destino)
  return destino
}
export function esvaziar() {
  bd.exec('pragma foreign_keys = off')
  for (const t of ['entregas', 'avisos', 'conquistas', 'missoes', 'atividades', 'negocios', 'leads', 'sessoes', 'historico', 'pessoas', 'cargos', 'empresa']) bd.exec(`delete from ${t}`)
  bd.exec('pragma foreign_keys = on')
}
