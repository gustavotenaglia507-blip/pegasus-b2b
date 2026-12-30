/** Datas em texto local: 'AAAA-MM-DD' para dias e 'AAAA-MM-DDTHH:MM:SS' para momentos. */
export type Data = string
export type Momento = string

const d2 = (n: number) => String(n).padStart(2, '0')
export const paraData = (d: Date): Data => `${d.getFullYear()}-${d2(d.getMonth() + 1)}-${d2(d.getDate())}`
export const paraMomento = (d: Date): Momento => `${paraData(d)}T${d2(d.getHours())}:${d2(d.getMinutes())}:${d2(d.getSeconds())}`
export const hoje = () => paraData(new Date())
export const agora = () => paraMomento(new Date())
/** Meio-dia evita que horário de verão mude o dia. */
export const lerDia = (d: Data) => new Date(`${d.slice(0, 10)}T12:00:00`)
export const lerMomento = (m: Momento) => new Date(m.length === 10 ? `${m}T00:00:00` : m)

export function somar(d: Data, dias: number): Data {
  const x = lerDia(d)
  x.setDate(x.getDate() + dias)
  return paraData(x)
}
/** Soma meses sem pular o mês curto: 31 de janeiro mais um mês é o último dia de fevereiro. */
export function somarMeses(d: Data, meses: number, diaCerto = lerDia(d).getDate()): Data {
  const x = lerDia(d)
  const alvo = new Date(x.getFullYear(), x.getMonth() + meses, 1, 12)
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()
  alvo.setDate(Math.min(diaCerto, ultimo))
  return paraData(alvo)
}
export const diferenca = (de: Data, ate: Data) => Math.round((lerDia(ate).getTime() - lerDia(de).getTime()) / 86_400_000)
export const diaDaSemana = (d: Data) => lerDia(d).getDay()
const FIXOS = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'])
const santas = new Map<number, Data>()
/** Sexta-feira Santa, dois dias antes da Páscoa (algoritmo de Meeus). */
function sextaSanta(ano: number): Data {
  let x = santas.get(ano)
  if (!x) {
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
    const m = Math.floor((a + 11 * h + 22 * l) / 451)
    const n = h + l - 7 * m + 114
    santas.set(ano, (x = somar(`${ano}-${d2(Math.floor(n / 31))}-${d2((n % 31) + 1)}`, -2)))
  }
  return x
}
/** Feriados nacionais. Os estaduais e municipais não entram. */
export const feriado = (d: Data) => FIXOS.has(d.slice(5, 10)) || d.slice(0, 10) === sextaSanta(Number(d.slice(0, 4)))
export const diaUtil = (d: Data) => ![0, 6].includes(diaDaSemana(d)) && !feriado(d)
/** O enésimo dia útil depois de `d`. */
export function somarUteis(d: Data, n: number): Data {
  let x = d
  for (let i = 0; i < n; i++) x = proximoUtil(somar(x, 1))
  return x
}
export function proximoUtil(d: Data): Data {
  let x = d
  while (!diaUtil(x)) x = somar(x, 1)
  return x
}
export function listaDias(de: Data, ate: Data): Data[] {
  const l: Data[] = []
  for (let d = de; d <= ate; d = somar(d, 1)) l.push(d)
  return l
}
export const uteis = (de: Data, ate: Data) => listaDias(de, ate).filter(diaUtil).length
export const inicioDoMes = (d: Data): Data => `${d.slice(0, 7)}-01`
export const fimDoMes = (d: Data): Data => somar(somarMeses(inicioDoMes(d), 1), -1)
/** A semana começa na segunda. */
export const inicioDaSemana = (d: Data): Data => somar(d, -((diaDaSemana(d) + 6) % 7))
export const inicioDoTrimestre = (d: Data): Data => {
  const m = Number(d.slice(5, 7))
  return `${d.slice(0, 4)}-${d2(m - ((m - 1) % 3))}-01`
}

export const PERIODOS = ['semana', 'mes', 'trimestre'] as const
export type Periodo = (typeof PERIODOS)[number]
export function intervalo(p: Periodo, base: Data): { de: Data; ate: Data; antesDe: Data; antesAte: Data } {
  if (p === 'semana') {
    const de = inicioDaSemana(base)
    return { de, ate: somar(de, 6), antesDe: somar(de, -7), antesAte: somar(de, -1) }
  }
  const meses = p === 'mes' ? 1 : 3
  const de = p === 'mes' ? inicioDoMes(base) : inicioDoTrimestre(base)
  return { de, ate: somar(somarMeses(de, meses), -1), antesDe: somarMeses(de, -meses), antesAte: somar(de, -1) }
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
export const mesLongo = (d: Data) => MESES_LONGOS[Number(d.slice(5, 7)) - 1]
export const curta = (d: Data) => `${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1]}`
export const comAno = (d: Data) => `${curta(d)} ${d.slice(0, 4)}`
/** '9h' ou '9h30' */
export const hora = (m: Momento) => `${Number(m.slice(11, 13))}h${m.slice(14, 16) === '00' ? '' : m.slice(14, 16)}`

/** Um dia dito como gente diz: hoje, ontem, amanhã, sexta, 12 jan. */
export function diaFalado(d: Data, base = hoje()): string {
  const n = diferenca(base, d)
  if (n === 0) return 'hoje'
  if (n === 1) return 'amanhã'
  if (n === -1) return 'ontem'
  if (n > 1 && n < 7) return SEMANA[diaDaSemana(d)]
  return d.slice(0, 4) === base.slice(0, 4) || Math.abs(n) < 180 ? curta(d) : comAno(d)
}
export const quando = (m: Momento, base = hoje()) => `${diaFalado(m.slice(0, 10), base)}, ${hora(m)}`
export function haQuanto(m: Momento, ref = new Date()): string {
  const min = Math.round((ref.getTime() - lerMomento(m).getTime()) / 60_000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  if (min < 60 * 12) return `há ${Math.round(min / 60)} h`
  const n = diferenca(m.slice(0, 10), paraData(ref))
  if (n <= 0) return `há ${Math.round(min / 60)} h`
  return n === 1 ? 'ontem' : n < 45 ? `há ${n} dias` : curta(m)
}
