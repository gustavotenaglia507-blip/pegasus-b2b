/** Quanto cada plano libera por mês. Para mudar um limite, mude só aqui. */
export const PLANOS = [
  { id: 'gratis', nome: 'Grátis', empresas: 50, creditos: 300 },
  { id: 'pro', nome: 'Pro', empresas: 1000, creditos: 5000 },
  { id: 'equipe', nome: 'Equipe', empresas: 5000, creditos: 25_000 },
] as const
export type Plano = (typeof PLANOS)[number]['id']
/** empresas: achadas na Casa dos Dados. creditos: gastos pelo Pégaso com IA. O resto do sistema não tem limite. */
export type Gasto = 'empresas' | 'creditos'
/** Um crédito a cada mil tokens, lidos ou escritos pela IA. Tarefa curta gasta pouco, tarefa longa gasta mais. */
export const TOKENS_POR_CREDITO = 1000
export const emCreditos = (tokens: number) => Math.max(1, Math.ceil(tokens / TOKENS_POR_CREDITO))
