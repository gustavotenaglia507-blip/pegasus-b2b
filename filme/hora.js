/** Adianta o relógio do sistema e da página para o meio de um mês, em uma manhã de trabalho: o exemplo fica com fila, meta e negócios em andamento a qualquer hora que se grave. */
;(() => {
  const D = globalThis.Date
  const d = new D()
  const alvo = new D(d.getFullYear(), d.getMonth() + 1, 17, 10, 20)
  while (alvo.getDay() < 2 || alvo.getDay() > 4) alvo.setDate(alvo.getDate() + 1)
  const salto = alvo.getTime() - D.now()
  // arredonda para o minuto, porque servidor e página abrem em segundos diferentes
  const passo = Math.round(salto / 60000) * 60000
  globalThis.Date = class extends D {
    constructor(...a) {
      a.length ? super(...a) : super(D.now() + passo)
    }
    static now() {
      return D.now() + passo
    }
  }
})()
