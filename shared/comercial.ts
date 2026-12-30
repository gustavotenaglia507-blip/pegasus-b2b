/** As etapas, canais e resultados do trabalho comercial. */
export const ETAPAS_LEAD = [
  { id: 'novo', nome: 'Novos' },
  { id: 'contato', nome: 'Em contato' },
  { id: 'qualificado', nome: 'Qualificados' },
  { id: 'negocio', nome: 'Viraram negócio' },
  { id: 'descartado', nome: 'Descartados' },
] as const
export type EtapaLead = (typeof ETAPAS_LEAD)[number]['id']
export const nomeEtapaLead: Record<EtapaLead, string> = { novo: 'Novo', contato: 'Em contato', qualificado: 'Qualificado', negocio: 'Virou negócio', descartado: 'Descartado' }

export const ETAPAS_NEGOCIO = [
  { id: 'diagnostico', nome: 'Diagnóstico', chance: 0.2 },
  { id: 'proposta', nome: 'Proposta', chance: 0.4 },
  { id: 'negociacao', nome: 'Negociação', chance: 0.65 },
  { id: 'fechamento', nome: 'Fechamento', chance: 0.85 },
] as const
export type EtapaNegocio = (typeof ETAPAS_NEGOCIO)[number]['id']
export const etapaNegocio = (id: EtapaNegocio) => ETAPAS_NEGOCIO.find((e) => e.id === id)!
/** Dias sem conversa até o negócio contar como parado. */
export const DIAS_PARADO = 7

export const CANAIS = [
  { id: 'ligacao', nome: 'Ligação', verbo: 'Ligar' },
  { id: 'whatsapp', nome: 'WhatsApp', verbo: 'Abrir WhatsApp' },
  { id: 'email', nome: 'E-mail', verbo: 'Abrir e-mail' },
] as const
export type Canal = (typeof CANAIS)[number]['id']
export const nomeCanal: Record<Canal, string> = { ligacao: 'Ligação', whatsapp: 'WhatsApp', email: 'E-mail' }

export const RESULTADOS = [
  { id: 'sem_resposta', nome: 'Não respondeu', depois: 'Volta na próxima etapa da cadência' },
  { id: 'conversou', nome: 'Conversou', depois: 'Você escolhe quando voltar' },
  { id: 'interessado', nome: 'Tem interesse', depois: 'Fica qualificado e pronto para virar negócio' },
  { id: 'sem_interesse', nome: 'Sem interesse', depois: 'Sai da fila' },
  { id: 'errado', nome: 'Contato errado', depois: 'Sai da fila até alguém corrigir' },
] as const
export type Resultado = (typeof RESULTADOS)[number]['id']

export const TIPOS = ['ligacao', 'whatsapp', 'email', 'reuniao', 'proposta', 'nota', 'etapa', 'qualificado', 'ganho', 'perdido', 'missao', 'reconhecimento'] as const
export type Tipo = (typeof TIPOS)[number]
export const nomeTipo: Record<Tipo, string> = { ligacao: 'Ligação', whatsapp: 'WhatsApp', email: 'E-mail', reuniao: 'Reunião', proposta: 'Proposta', nota: 'Anotação', etapa: 'Mudança de etapa', qualificado: 'Lead qualificado', ganho: 'Venda fechada', perdido: 'Negócio perdido', missao: 'Missão cumprida', reconhecimento: 'Reconhecimento' }

export const MOTIVOS_PERDA = ['Preço', 'Ficou com concorrente', 'Sem orçamento agora', 'Parou de responder', 'Não era o momento'] as const

export type Passo = { espera: number; canal: Canal; texto: string }
export const CADENCIA_PADRAO: Passo[] = [
  { espera: 0, canal: 'ligacao', texto: 'Oi, {contato}. Aqui é {eu}, da {empresa}. Vi que a {cliente} trabalha com {segmento} em {cidade}. Queria entender como vocês fazem o controle de vendas hoje. Você tem dois minutos?' },
  { espera: 2, canal: 'whatsapp', texto: 'Oi, {contato}. {eu}, da {empresa}. Tentei falar com você por telefone. Ajudamos empresas de {segmento} a fechar o caixa sem planilha. Posso te mostrar em 15 minutos esta semana?' },
  { espera: 3, canal: 'email', texto: 'Oi, {contato}.\n\nEscrevo porque a {cliente} se parece com empresas de {segmento} que já atendemos. Elas pararam de refazer planilha no fim do mês.\n\nFaz sentido uma conversa de 15 minutos? Me diga um horário e eu ligo.\n\n{eu}\n{empresa}' },
  { espera: 4, canal: 'ligacao', texto: 'Oi, {contato}. {eu}, da {empresa}. Mandei uma mensagem e um e-mail. Quero só confirmar se você é a pessoa certa para falar do controle de vendas da {cliente}.' },
  { espera: 7, canal: 'whatsapp', texto: 'Oi, {contato}. Não quero insistir. Se não for o momento, me diga e eu volto em alguns meses. Se fizer sentido, qual o melhor horário para falar?' },
]
/** Preenche a fala. O que não se sabe sai do texto sem deixar buraco. */
export function preencher(texto: string, v: Record<string, string>): string {
  return texto
    .replace(/Oi, \{contato\}\./g, v.contato ? `Oi, ${v.contato}.` : 'Oi, tudo bem?')
    .replace(/\{(\w+)\}/g, (_, k: string) => v[k] || { segmento: 'seu ramo', cidade: 'sua região', cliente: 'sua empresa', contato: 'tudo bem', empresa: 'nossa empresa', eu: '' }[k] || '')
}
export const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'] as const
/** Ramos mais procurados, com o nome que as pessoas usam e os códigos CNAE de cada um. */
export const RAMOS_COMUNS: [string, number[]][] = [['Supermercados', [4711302, 4712100]], ['Farmácias', [4771701]], ['Autopeças', [4530703]], ['Construção', [4744099, 4744005]], ['Restaurantes', [5611201]], ['Roupas', [4781400]], ['Pet shops', [4789004]], ['Atacado de alimentos', [4639701]], ['Clínicas', [8630503]], ['Dentistas', [8630504]], ['Academias', [9313100]], ['Contabilidade', [6920601]], ['Transportadoras', [4930202]], ['Software', [6201501, 6202300]], ['Padarias', [4721102, 1091102]], ['Salões de beleza', [9602501, 9602502]], ['Hotéis', [5510801]], ['Imobiliárias', [6821801, 6821802]]]
/** "Comércio a varejo de peças e acessórios novos" vira "Autopeças". Os outros ficam sem a explicação da Receita. */
export const nomeRamo = (cnae: number, descricao: string) => RAMOS_COMUNS.find(([, ids]) => ids.includes(cnae))?.[0] ?? descricao.split(/ - |, exceto|,? não especificad|, com /i)[0].replace(/^Comércio (varejista|a varejo) (especializado )?(de |d[ao]s? )?/i, '').replace(/^./, (c) => c.toUpperCase()).slice(0, 60).trim()
