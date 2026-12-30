import * as avisos from './avisos.ts'
import * as conta from './conta.ts'
import * as equipe from './equipe.ts'
import * as empresas from './fora.ts'
import * as leads from './leads.ts'
import * as painel from './painel.ts'
import * as vendas from './vendas.ts'

export const consultas = { ...conta.consultas, ...painel.consultas, ...leads.consultas, ...vendas.consultas, ...equipe.consultas, ...avisos.consultas }
export const acoes = { ...conta.acoes, ...leads.acoes, ...vendas.acoes, ...equipe.acoes, ...avisos.acoes, ...empresas.acoes }
export const fora = empresas.fora
export type Consultas = typeof consultas
export type Acoes = typeof acoes
export type Fora = typeof fora
