export type ItemProposta = { nome: string; qtd: number; preco: number }
/** Quantidade aceita fração (1,5 hora); o dinheiro continua em centavos inteiros. */
export const totalItem = (i: Pick<ItemProposta, 'qtd' | 'preco'>) => Math.round(i.qtd * i.preco)
export function somarProposta(itens: readonly ItemProposta[], desconto = 0) {
  const soma = itens.reduce((s, i) => s + totalItem(i), 0)
  return { soma, desconto: Math.min(desconto, soma), total: Math.max(0, soma - desconto) }
}
export const numeroProposta = (id: number) => String(id).padStart(4, '0')
/** Preto ou branco, o que se lê melhor em cima da cor escolhida. */
export function letraSobre(cor: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#131519' : '#ffffff'
}
