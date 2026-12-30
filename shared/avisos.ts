import { type Data, type Momento, SEMANA, curta, diaDaSemana, diaUtil, hora, somar, somarMeses } from './datas.ts'

export const REPETICOES = [
  { id: 'nunca', nome: 'Uma vez' },
  { id: 'uteis', nome: 'Todo dia útil' },
  { id: 'semanal', nome: 'Toda semana' },
  { id: 'mensal', nome: 'Todo mês' },
] as const
export type Repeticao = (typeof REPETICOES)[number]['id']
export const PUBLICOS = ['todos', 'equipe', 'cargo', 'pessoas', 'eu'] as const
export type Publico = (typeof PUBLICOS)[number]

/** A próxima saída depois de `depois`. `primeira` guarda a hora e o dia do mês combinados. */
export function proximaSaida(primeira: Momento, repete: Repeticao, depois: Momento): Momento | null {
  if (primeira > depois) return repete === 'uteis' && !diaUtil(primeira) ? proximaSaida(primeira, repete, primeira) : primeira
  if (repete === 'nunca') return null
  const h = primeira.slice(10)
  let dia: Data = depois.slice(0, 10)
  if (repete === 'mensal') {
    const diaCerto = Number(primeira.slice(8, 10))
    for (let i = 0; ; i++) {
      const x = somarMeses(`${dia.slice(0, 7)}-01`, i, diaCerto) + h
      if (x > depois) return x
    }
  }
  for (;;) {
    if (dia + h > depois && (repete === 'uteis' ? diaUtil(dia) : diaDaSemana(dia) === diaDaSemana(primeira))) return dia + h
    dia = somar(dia, 1)
  }
}
/** Todas as saídas entre dois momentos, para desenhar a agenda. */
export function saidasEntre(primeira: Momento, repete: Repeticao, de: Momento, ate: Momento, max = 60): Momento[] {
  const l: Momento[] = []
  let x = proximaSaida(primeira, repete, de)
  while (x && x <= ate && l.length < max) {
    l.push(x)
    x = proximaSaida(primeira, repete, x)
  }
  return l
}
export function dizerRepeticao(primeira: Momento, repete: Repeticao): string {
  const h = hora(primeira)
  if (repete === 'uteis') return `Todo dia útil às ${h}`
  if (repete === 'semanal') return `${[0, 6].includes(diaDaSemana(primeira)) ? 'Todo' : 'Toda'} ${SEMANA[diaDaSemana(primeira)]} às ${h}`
  if (repete === 'mensal') return `Todo dia ${Number(primeira.slice(8, 10))} às ${h}`
  return `${curta(primeira)} às ${h}`
}
