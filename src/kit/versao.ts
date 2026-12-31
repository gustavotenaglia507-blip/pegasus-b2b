/**
 * Uma aba aberta antes de uma atualização continua com o sistema antigo e procura arquivos que não existem mais.
 * Aqui ela descobre isso e se renova sozinha na próxima troca de tela, sem perder o que está sendo digitado agora.
 */
const minha = document.querySelector<HTMLScriptElement>('script[src*="/assets/index-"]')?.getAttribute('src') ?? ''
let velha = false
export const estaVelha = () => velha
export async function conferirVersao(): Promise<boolean> {
  if (!minha || velha) return velha
  try {
    const t = await (await fetch('/index.html', { cache: 'no-store' })).text()
    velha = t.includes('/assets/index-') && !t.includes(minha)
  } catch {}
  return velha
}
export function vigiarVersao() {
  addEventListener('visibilitychange', () => void (!document.hidden && conferirVersao()))
  setInterval(() => void (!document.hidden && conferirVersao()), 5 * 60_000)
  // um pedaço do sistema que sumiu: só recarrega se for mesmo versão nova, para nunca entrar em volta
  addEventListener('vite:preloadError', (e) => {
    e.preventDefault()
    void conferirVersao().then((sim) => sim && location.reload())
  })
}
