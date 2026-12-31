/**
 * O que acontece em cada cena do vídeo, no sistema de verdade com a empresa de exemplo.
 * `quem` é quem entra, `rota` onde começa. Tempos em milissegundos do vídeo.
 * `larg` é a largura da janela; a altura sai da proporção do quadro, e por isso o que cabe na janela cabe no vídeo.
 * Regra do enquadramento: a câmera mostra a janela inteira. Para chegar perto, use uma janela menor em vez de cortar.
 * `menu` deixa o menu lateral à vista. `x.salta` e `x.rola` param sempre no começo de um bloco.
 * `x.marca(nome)` diz ao som (filme/som.ts) o que acabou de acontecer. Clique, tecla e rolagem se marcam sozinhos.
 */
const PEDIDO = 'Me lembre amanhã às 9h de ligar para a Clínica Estrela'
export const CENAS = {
  acha: {
    quem: 1, rota: '/prospeccao?aba=empresas', larg: 1500, menu: true, rato: [1180, 700],
    async faz(x) {
      await x.espera(350)
      await x.clica('.ramos.grandes button:nth-child(13)', 700)
      await x.espera(350)
      await x.clica('.ramos.grandes button:nth-child(4)', 600)
      await x.espera(250)
      await x.rola('.garimpo-linha', 40, 800)
      await x.clica({ s: '.fichinhas button', t: 'Pequeno porte' }, 500)
      await x.clica({ s: '.fichinhas button', t: 'Com celular' }, 450)
      await x.espera(500)
      await x.clica('.lateral a[href="/leads"]', 800)
      x.marca('troca')
      x.marca('conta', 500)
      await x.espera(1100)
      await x.vai('.tabela tbody tr:nth-child(1)', 700)
      await x.vai('.tabela tbody tr:nth-child(3)', 450)
      await x.espera(500)
    },
  },
  fala: {
    quem: 7, rota: '/prospeccao', larg: 1180, rato: [1080, 520],
    async faz(x) {
      await x.salta('.fila', 74)
      await x.espera(1100)
      await x.rola('.resultados', 84, 800)
      await x.clica('.resultados button:nth-child(3)', 600)
      await x.espera(250)
      await x.rola('.resultados button:nth-child(3)', 20, 350)
      await x.clica({ s: '.contato button', t: 'Registrar' }, 550)
      // o sistema já oferece abrir o negócio; aqui ela deixa para depois e segue a fila
      await x.fecha()
      await x.salta('.fila', 74)
      x.marca('missao', 250)
      await x.espera(1500)
    },
  },
  vende: {
    quem: 7, rota: '/vendas', larg: 1400, rato: [880, 330],
    async faz(x) {
      await x.espera(350)
      await x.arrasta('.coluna:last-of-type .negocio', '.destinos [data-alvo]:first-child', 1000)
      await x.espera(450)
      await x.clica('dialog[open] .botao.principal', 550)
      x.marca('festa')
      await x.vaiA(1290, 600, 600)
      await x.espera(2700)
    },
  },
  // gravada antes do formulário: depois dele o aviso já estaria na tela
  chega: {
    quem: 7, rota: '/', larg: 1180, rato: [560, 470],
    async faz(x) {
      await x.espera(300)
      await x.pedido()
      x.marca('aviso')
      await x.espera(700)
      await x.vai('.chegada .botao', 700)
      await x.espera(1200)
    },
  },
  pede: {
    quem: 0, rota: '/f/orcamento-boreal', solto: true, larg: 1080, rato: [980, 470],
    async faz(x) {
      await x.espera(500)
      await x.clica('.pergunta:not([hidden]) label:nth-of-type(2)', 500)
      await x.clica('.convite-pe .principal', 400)
      await x.espera(250)
      await x.digita('Marina Duarte', 38)
      await x.clica('.convite-pe .principal', 300)
      await x.espera(250)
      await x.digita('11 97000-1234', 34)
      await x.clica('.convite-pe .principal', 300)
      x.marca('certo', 150)
      await x.espera(1400)
    },
  },
  pegaso: {
    quem: 7, rota: '/avisos', larg: 1180, rato: [820, 420],
    async faz(x) {
      await x.espera(150)
      await x.clica('.peg-botao', 550)
      x.marca('asas')
      await x.espera(500)
      await x.clica('.peg textarea', 350)
      await x.digita(PEDIDO, 30)
      await x.espera(150)
      await x.tecla('Enter')
      x.marca('resposta', 120)
      await x.espera(800)
      await x.clica('.peg-cartao .botao', 450)
      x.marca('certo')
      await x.espera(800)
      await x.clica('.peg textarea', 450)
      await x.digita('Abre o ranking', 40)
      await x.tecla('Enter')
      x.marca('troca', 100)
      x.marca('conta', 500)
      await x.espera(1600)
    },
  },
  pontua: {
    quem: 7, rota: '/ranking', de: '/avisos', larg: 1360, rato: [1230, 600],
    async faz(x) {
      x.marca('conta', 100)
      await x.espera(1900)
      await x.clica('.ceu [data-eu] a', 650)
      x.marca('troca')
      x.marca('conta', 450)
      await x.espera(1300)
      await x.clica({ s: '.abas button', t: 'Conquistas' }, 500)
      await x.rola('.conquistas', 0, 900)
      await x.vai('.conquistas > li:nth-child(6)', 500)
      await x.espera(500)
    },
  },
  lidera: {
    quem: 1, rota: '/hierarquia', larg: 1450, rato: [1310, 620],
    async faz(x) {
      await x.salta('.no', 78)
      await x.espera(500)
      await x.vai({ s: '.no', t: 'Marcos Vilela' }, 700)
      await x.espera(300)
      await x.clica({ s: '.no', t: 'Lívia Moura' }, 600)
      x.marca('troca')
      x.marca('conta', 450)
      await x.espera(2300)
    },
  },
  meta: {
    quem: 1, rota: '/', de: '/avisos', larg: 1240, rato: [300, 540],
    async faz(x) {
      x.marca('conta', 100)
      await x.espera(1400)
      await x.vaiA(1100, 430, 900)
      await x.espera(250)
      await x.rola('.hoje', 20, 1000)
      await x.vai({ s: '.hoje a', t: 'leads para falar' }, 500)
      await x.espera(900)
    },
  },
}
