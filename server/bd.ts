import { AsyncLocalStorage } from 'node:async_hooks'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
/** Na web, cada cadastro cria uma empresa com banco próprio. Fora dela, há uma empresa só, neste computador. */
export const WEB = process.env.PEGASUS_WEB === '1'
const ARQUIVO = WEB ? ':memory:' : (process.env.PEGASUS_DADOS ?? join(RAIZ, 'dados', 'pegasus-b2b.db'))
if (ARQUIVO !== ':memory:') mkdirSync(dirname(ARQUIVO), { recursive: true })
export const novoBanco = ARQUIVO === ':memory:' || !existsSync(ARQUIVO)
export type Banco = { nome: string; arquivo: string; bd: DatabaseSync; prontas: Map<string, StatementSync>; dentro: boolean }
export function abrirBanco(arquivo: string, nome = ''): Banco {
  const bd = new DatabaseSync(arquivo)
  bd.exec('pragma journal_mode = wal; pragma foreign_keys = on; pragma busy_timeout = 4000; pragma synchronous = normal')

// o Pégaso veio depois do primeiro esquema: em banco antigo, as tabelas dele nascem aqui
bd.exec(`create table if not exists peg_conversas (
  id integer primary key,
  pessoa_id integer not null references pessoas(id) on delete cascade,
  titulo text not null,
  criada_em text not null,
  mexida_em text not null
);
create index if not exists peg_conversas_pessoa on peg_conversas(pessoa_id, mexida_em);
create table if not exists peg_falas (
  id integer primary key,
  conversa_id integer not null references peg_conversas(id) on delete cascade,
  de text not null check (de in ('eu','peg')),
  texto text not null,
  -- a resposta com códigos no lugar dos nomes: é esta que volta para a IA
  cru text not null default '',
  em text not null
);
create index if not exists peg_falas_conversa on peg_falas(conversa_id);
create table if not exists assinatura (id integer primary key check (id = 1), plano text not null);
create table if not exists uso (mes text not null, tipo text not null, n integer not null default 0, primary key (mes, tipo));
-- extrato dos créditos do Pégaso. Fica mesmo quando a conversa é apagada
create table if not exists peg_gastos (
  id integer primary key,
  pessoa_id integer not null references pessoas(id) on delete cascade,
  conversa_id integer,
  n integer not null,
  em text not null
);
create index if not exists peg_gastos_em on peg_gastos(em);
create table if not exists ajustes (chave text primary key, valor text not null);
create table if not exists comissoes (negocio_id integer primary key references negocios(id) on delete cascade, pct integer not null);
create table if not exists reunioes (
  id integer primary key,
  lead_id integer not null references leads(id) on delete cascade,
  negocio_id integer references negocios(id) on delete set null,
  em text not null,
  duracao integer not null default 30,
  local text not null default '',
  pauta text not null default '',
  situacao text not null default 'marcada' check (situacao in ('marcada','feita','faltou','cancelada')),
  lembrada integer not null default 0,
  criada_em text not null
);
create index if not exists reunioes_em on reunioes(situacao, em);
create index if not exists reunioes_lead on reunioes(lead_id);
-- quando voltar a falar com quem já comprou
create table if not exists voltas (
  id integer primary key,
  lead_id integer not null references leads(id) on delete cascade,
  negocio_id integer not null references negocios(id) on delete cascade,
  motivo text not null,
  em text not null,
  nota text not null default '',
  feito_em text,
  criada_em text not null
);
create index if not exists voltas_em on voltas(feito_em, em);
create index if not exists voltas_lead on voltas(lead_id);
-- cada formulário público, inteiro em json: perguntas, visual e textos
create table if not exists formularios (id integer primary key, codigo text not null unique, dados text not null, criado_em text not null);
-- pedidos de contato pelos formulários
create table if not exists chegadas (
  id integer primary key,
  lead_id integer not null references leads(id) on delete cascade,
  dono_id integer references pessoas(id),
  canal text not null,
  nome text not null,
  telefone text not null,
  email text not null default '',
  mensagem text not null default '',
  respostas text not null default '[]',
  formulario_id integer,
  novo integer not null,
  em text not null
);
create index if not exists chegadas_lead on chegadas(lead_id, em);
create index if not exists chegadas_dono on chegadas(dono_id);
-- e-mails que saíram pelo sistema, e os endereços que pediram para parar
create table if not exists emails (
  id integer primary key,
  lead_id integer references leads(id) on delete set null,
  pessoa_id integer not null references pessoas(id),
  de text not null default '',
  para text not null,
  assunto text not null,
  frio integer not null,
  em text not null
);
create index if not exists emails_em on emails(em);
create table if not exists contas_email (pessoa_id integer primary key references pessoas(id) on delete cascade, email text not null, token text not null, em text not null);
create table if not exists email_nao (email text primary key, pessoa_id integer not null references pessoas(id), em text not null);
create table if not exists propostas (
  id integer primary key,
  negocio_id integer not null references negocios(id) on delete cascade,
  autor_id integer not null references pessoas(id),
  itens text not null,
  desconto integer not null default 0,
  validade text not null,
  condicoes text not null default '',
  observacoes text not null default '',
  situacao text not null default 'rascunho' check (situacao in ('rascunho','enviada')),
  enviada_em text,
  criada_em text not null
);
create index if not exists propostas_negocio on propostas(negocio_id)`)
  // a primeira versão das chegadas não tinha as perguntas livres
  const tem = (bd.prepare('pragma table_info(chegadas)').all() as { name: string }[]).map((c) => c.name)
  if (!tem.includes('respostas')) bd.exec("alter table chegadas add column respostas text not null default '[]'")
  if (!tem.includes('formulario_id')) bd.exec('alter table chegadas add column formulario_id integer')
  if (!(bd.prepare('pragma table_info(emails)').all() as { name: string }[]).some((c) => c.name === 'de')) bd.exec("alter table emails add column de text not null default ''")
  bd.exec('create index if not exists chegadas_formulario on chegadas(formulario_id, em)')
  return { nome, arquivo, bd, prontas: new Map(), dentro: false }
}
const local = new AsyncLocalStorage<Banco>()
// na web este fica vazio e sem tabelas: consulta feita fora de uma empresa falha, em vez de cair na empresa errada
const padrao = abrirBanco(ARQUIVO)
/** O banco da empresa deste pedido. */
export const banco = () => local.getStore() ?? padrao
export const noBanco = <T>(x: Banco, f: () => T): T => local.run(x, f)

export type Valor = SQLInputValue
const preparar = (sql: string) => {
  const { bd, prontas } = banco()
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
export function transacao<T>(f: () => T): T {
  const x = banco()
  if (x.dentro) return f()
  x.dentro = true
  x.bd.exec('begin immediate')
  try {
    const r = f()
    x.bd.exec('commit')
    return r
  } catch (e) {
    x.bd.exec('rollback')
    throw e
  } finally {
    x.dentro = false
  }
}
/** Ids já conferidos como inteiros, para usar em `in (...)`. */
export const lista = (ids: readonly number[]) => (ids.length ? ids.map((i) => Math.trunc(Number(i))).join(',') : '-1')

export const temEsquema = () => numero("select count(*) from sqlite_master where name = 'pessoas'") > 0
export function criarEsquema() {
  if (!temEsquema()) banco().bd.exec(readFileSync(join(RAIZ, 'server', 'esquema.sql'), 'utf8'))
}
/** Guarda uma cópia inteira do banco antes de uma troca grande. */
export function copiar(nome: string) {
  const { arquivo, bd } = banco()
  if (arquivo === ':memory:') return null
  const destino = join(dirname(arquivo), nome)
  bd.prepare('vacuum into ?').run(destino)
  return destino
}
export function esvaziar() {
  const { bd } = banco()
  bd.exec('pragma foreign_keys = off')
  for (const t of ['emails', 'contas_email', 'email_nao', 'ajustes', 'formularios', 'chegadas', 'comissoes', 'reunioes', 'voltas', 'propostas', 'peg_gastos', 'uso', 'peg_falas', 'peg_conversas', 'entregas', 'avisos', 'conquistas', 'missoes', 'atividades', 'negocios', 'leads', 'sessoes', 'historico', 'pessoas', 'cargos', 'empresa']) bd.exec(`delete from ${t}`)
  bd.exec('pragma foreign_keys = on')
}
