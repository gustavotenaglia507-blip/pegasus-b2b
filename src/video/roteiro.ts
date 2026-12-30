import type { NomeIcone } from '../marca/icone.tsx'

/** Os capítulos do vídeo. O filme desenha a partir daqui e o card da entrada usa os mesmos tempos. */
export const ABRE = 3.6
export const CAP = 5.6
export const FECHA = 4
export const CAPITULOS = [
  { titulo: 'Ache empresas', frase: 'Escolha o ramo e a cidade. As que servirem vão para o seu banco de leads.', icone: 'busca' },
  { titulo: 'Fale com elas', frase: 'A fila diz quem procurar hoje. Ligue ou escreva, e marque o que aconteceu.', icone: 'ligacao' },
  { titulo: 'Feche vendas', frase: 'Arraste o negócio de uma etapa para a outra, até ganhar.', icone: 'ganho' },
  { titulo: 'Ganhe pontos', frase: 'Cada conversa e cada venda valem pontos. Suba de nível e no ranking.', icone: 'ranking' },
  { titulo: 'Não esqueça nada', frase: 'Aviso com dia e hora. Quando chega a hora, ele aparece na tela.', icone: 'avisos' },
  { titulo: 'Cuide da equipe', frase: 'O gestor vê os dados de todos e abre o perfil de cada um.', icone: 'hierarquia' },
  { titulo: 'Siga a meta', frase: 'O dashboard mostra quanto falta e o que fazer hoje.', icone: 'meta' },
] as const satisfies readonly { titulo: string; frase: string; icone: NomeIcone }[]
export const DURA = ABRE + CAPITULOS.length * CAP + FECHA
