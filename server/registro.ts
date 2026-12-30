import * as avisos from './avisos.ts'
import * as casa from './casa.ts'
import * as conta from './conta.ts'
import * as equipe from './equipe.ts'
import * as empresas from './fora.ts'
import * as leads from './leads.ts'
import * as painel from './painel.ts'
import * as peg from './peg.ts'
import * as planos from './planos.ts'
import * as vendas from './vendas.ts'

export const consultas = { ...conta.consultas, ...painel.consultas, ...leads.consultas, ...vendas.consultas, ...equipe.consultas, ...avisos.consultas, ...peg.consultas, ...planos.consultas }
export const acoes = { ...conta.acoes, ...leads.acoes, ...vendas.acoes, ...equipe.acoes, ...avisos.acoes, ...empresas.acoes, ...peg.acoes, ...planos.acoes }
export const fora = { ...empresas.fora, ...peg.fora, ...casa.fora }
export type Consultas = typeof consultas
export type Acoes = typeof acoes
export type Fora = typeof fora
