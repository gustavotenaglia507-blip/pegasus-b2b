import * as avisos from './avisos.ts'
import * as clientes from './clientes.ts'
import * as comissao from './comissao.ts'
import * as casa from './casa.ts'
import * as conta from './conta.ts'
import * as equipe from './equipe.ts'
import * as empresas from './fora.ts'
import * as correio from './correio.ts'
import * as gemeos from './gemeos.ts'
import * as formulario from './formulario.ts'
import * as leads from './leads.ts'
import * as painel from './painel.ts'
import * as peg from './peg.ts'
import * as planos from './planos.ts'
import * as propostas from './propostas.ts'
import * as reunioes from './reunioes.ts'
import * as vendas from './vendas.ts'

export const consultas = { ...conta.consultas, ...correio.consultas, ...gemeos.consultas, ...painel.consultas, ...leads.consultas, ...vendas.consultas, ...equipe.consultas, ...avisos.consultas, ...peg.consultas, ...planos.consultas, ...clientes.consultas, ...reunioes.consultas, ...propostas.consultas, ...formulario.consultas }
export const acoes = { ...conta.acoes, ...correio.acoes, ...leads.acoes, ...vendas.acoes, ...equipe.acoes, ...avisos.acoes, ...empresas.acoes, ...peg.acoes, ...planos.acoes, ...clientes.acoes, ...comissao.acoes, ...reunioes.acoes, ...propostas.acoes, ...formulario.acoes }
export const fora = { ...empresas.fora, ...peg.fora, ...casa.fora, ...gemeos.fora, ...correio.fora }
export type Consultas = typeof consultas
export type Acoes = typeof acoes
export type Fora = typeof fora
