import type { NomeIcone } from '../marca/icone.tsx'
import tempos from './tempos.json' with { type: 'json' }

/** Os capítulos do vídeo. O filme desenha a partir daqui, e o card da entrada usa os mesmos textos e tempos. */
export const CAPITULOS = [
  { titulo: 'Ache empresas', frase: 'Escolha o ramo e a cidade. As que servirem vão para o seu banco de leads.', icone: 'busca' },
  { titulo: 'Fale com elas', frase: 'A fila diz quem procurar hoje. Ligue ou escreva, e marque o que aconteceu.', icone: 'ligacao' },
  { titulo: 'Feche vendas', frase: 'Arraste o negócio até "Vendeu" e a equipe inteira fica sabendo.', icone: 'ganho' },
  { titulo: 'Receba pedidos', frase: 'Um formulário com a sua cara. Quem preenche aparece na tela do vendedor.', icone: 'formulario' },
  { titulo: 'Peça ao Pégaso', frase: 'Escreva o que precisa. Ele prepara e você confirma.', icone: 'pegaso' },
  { titulo: 'Ganhe pontos', frase: 'Cada conversa e cada venda valem pontos, nível e conquistas.', icone: 'ranking' },
  { titulo: 'Cuide da equipe', frase: 'O gestor vê os dados de todos e abre o perfil de cada um.', icone: 'hierarquia' },
  { titulo: 'Siga a meta', frase: 'Quanto falta, em que ritmo e o que fazer hoje.', icone: 'meta' },
] as const satisfies readonly { titulo: string; frase: string; icone: NomeIcone | 'pegaso' }[]
/** Em que segundo cada capítulo começa. Quem escreve é `npm run video`, a partir das cenas gravadas. */
export const INICIOS: readonly number[] = tempos.inicios
export const FIM_CAPITULOS = tempos.fim
export const DURA = tempos.dura
export const fimDe = (i: number) => INICIOS[i + 1] ?? FIM_CAPITULOS
/** O capítulo que está passando. Fora deles devolve -1 na abertura e o último no fecho. */
export const capituloEm = (t: number) => INICIOS.findLastIndex((x) => t >= x)
