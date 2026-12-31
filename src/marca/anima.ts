/**
 * Dá vida a um ícone quando o ponteiro ou o teclado chega na coisa que o contém.
 * É por aqui, e não por :hover, para o movimento sempre terminar, mesmo que o ponteiro só passe por cima.
 * O que cada desenho faz está em estilo/icones.css.
 */
const DONOS = 'a, button, label, summary, .abertura, .bloco > header, .vazio, [data-abre], .conquistas > li, .valores > li, .canais > li, .contato > header, .chegada, .hoje-limpo, .melhor-hora, .cadencia-dia'
const DURA = 1250
export function acordar(alvo: Element) {
  for (const i of alvo.querySelectorAll<SVGElement>('.icone')) {
    // o ícone de um botão dentro de um cartão espera o ponteiro chegar no botão
    if (i.closest(DONOS) !== alvo || i.dataset.vivo !== undefined) continue
    i.dataset.montou = ''
    i.dataset.vivo = ''
    setTimeout(() => delete i.dataset.vivo, DURA)
  }
}
export function animarIcones() {
  const chegou = (e: Event) => {
    const alvo = (e.target as Element | null)?.closest?.(DONOS)
    const de = (e as PointerEvent | FocusEvent).relatedTarget as Element | null
    if (alvo && de?.closest?.(DONOS) !== alvo) acordar(alvo)
  }
  document.addEventListener('pointerover', chegou, { passive: true })
  document.addEventListener('focusin', chegou)
}
