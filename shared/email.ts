/** Regras do envio de e-mail que a tela também mostra. */
export const SAIDA = 'Se preferir não receber mais e-mails meus, é só responder pedindo para parar.'
export const LIMITE_PADRAO = 20
/** Mesma empresa, mesmo canal: evita o segundo clique e a insistência no mesmo dia. */
export const ESPERA_MINUTOS = 10
export const assuntoPadrao = (empresa: string, pediu: boolean) => (pediu ? 'Recebi seu pedido de contato' : `${empresa}, uma ideia rápida`)
/** O que dizer quando a volta do Google não dá certo. O endereço leva só o nome do motivo, nunca o texto. */
export const MOTIVOS = {
  expirou: 'Essa conexão expirou. Clique em Conectar de novo',
  negou: 'Você não autorizou o envio. Nada foi conectado',
  permissao: 'Faltou marcar a permissão de enviar e-mails. Conecte de novo e deixe a caixa marcada',
  endereco: 'Para conectar o Gmail, abra o Pegasus no computador onde ele está instalado',
  pronto: 'A conexão com o Gmail ainda não está pronta neste Pegasus',
  exemplo: 'No exemplo, nada é enviado de verdade',
  falhou: 'O Google não concluiu a conexão. Tente de novo',
} as const
