/** Que cenas entram em cada capítulo, na ordem de src/video/roteiro.ts. */
export const MONTAGEM = [['acha'], ['fala'], ['vende'], ['pede', 'chega'], ['pegaso'], ['pontua'], ['lidera'], ['meta']]
/** Altura da tela gravada dentro do quadro de 1080. O resto é a faixa com o título. */
export const PALCO = 936
/** A música tem 120 batidas por minuto. Todo capítulo dura segundos inteiros, para o título cair sempre no tempo. */
export const BATIDA = 0.5
export const ABRE = 4
export const FECHA = 5.5
/** Segundos de título antes de a cena aparecer. */
export const ENTRA = 2
const RITMO = 1.1
/** Quando cada capítulo começa e quanto cada um acelera a gravação para caber na conta. */
export function tempos(tamanho) {
  let t = ABRE
  const ritmos = []
  const inicios = MONTAGEM.map((l) => {
    const i = t
    const d = l.reduce((s, n) => s + tamanho(n), 0)
    const dura = Math.round(ENTRA + d / RITMO)
    ritmos.push(d / (dura - ENTRA))
    t += dura
    return i
  })
  return { inicios, ritmos, fim: t, dura: t + FECHA }
}
