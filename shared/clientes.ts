/** O que se faz com quem já comprou. Cada venda agenda os três primeiros sozinha. */
export const MOTIVOS_VOLTA = [
  { id: 'acompanhar', nome: 'Ver se deu tudo certo', dias: 7, fala: 'Oi, {contato}. Aqui é {eu}, da {empresa}. Faz uma semana que fechamos. Está tudo funcionando como você esperava?' },
  { id: 'indicacao', nome: 'Pedir indicação', dias: 30, fala: 'Oi, {contato}. {eu}, da {empresa}. Que bom ter vocês como clientes. Você conhece outra empresa que passa pelo mesmo que vocês passavam?' },
  { id: 'vender', nome: 'Vender de novo', dias: 90, fala: 'Oi, {contato}. {eu}, da {empresa}. Passaram três meses desde a compra. O que mudou aí? Posso te mostrar o que faria sentido agora.' },
  { id: 'renovar', nome: 'Renovar contrato', dias: 0, fala: 'Oi, {contato}. {eu}, da {empresa}. O contrato da {cliente} vence no mês que vem. Quero combinar a renovação com calma. Qual o melhor horário?' },
] as const
export type MotivoVolta = (typeof MOTIVOS_VOLTA)[number]['id']
export const motivoVolta = (id: string) => MOTIVOS_VOLTA.find((m) => m.id === id) ?? MOTIVOS_VOLTA[0]
/** A renovação aparece um mês antes de vencer. */
export const ANTES_DE_VENCER = 30
