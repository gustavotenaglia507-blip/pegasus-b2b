import { semAcento } from './numeros.ts'

/** Os sete primeiros vão para o cadastro da empresa. Os outros ficam guardados junto com o pedido. */
export const TIPOS_CAMPO = [
  { id: 'nome', nome: 'Nome da pessoa', cadastro: true },
  { id: 'telefone', nome: 'Telefone', cadastro: true },
  { id: 'email', nome: 'E-mail', cadastro: true },
  { id: 'empresa', nome: 'Empresa', cadastro: true },
  { id: 'cidade', nome: 'Cidade', cadastro: true },
  { id: 'segmento', nome: 'Ramo', cadastro: true },
  { id: 'mensagem', nome: 'Mensagem', cadastro: true },
  { id: 'curto', nome: 'Texto curto', cadastro: false },
  { id: 'longo', nome: 'Texto longo', cadastro: false },
  { id: 'numero', nome: 'Número', cadastro: false },
  { id: 'data', nome: 'Data', cadastro: false },
  { id: 'escolha', nome: 'Escolher uma', cadastro: false },
  { id: 'varias', nome: 'Escolher várias', cadastro: false },
  { id: 'lista', nome: 'Lista que abre', cadastro: false },
  { id: 'nota', nome: 'Nota de 1 a 5', cadastro: false },
  { id: 'aceite', nome: 'Caixa de aceite', cadastro: false },
  { id: 'aviso', nome: 'Só um texto', cadastro: false },
] as const
export type TipoCampo = (typeof TIPOS_CAMPO)[number]['id']
export const tipoCampo = (id: TipoCampo) => TIPOS_CAMPO.find((t) => t.id === id)!
export const temOpcoes = (t: TipoCampo) => t === 'escolha' || t === 'varias' || t === 'lista'
export type CampoForm = {
  /** nos campos do cadastro é o próprio tipo; nos outros, c1, c2, c3 */
  id: string
  tipo: TipoCampo
  nome: string
  ajuda: string
  exemplo: string
  obrigatorio: boolean
  /** divide a linha com o campo ao lado */
  meia: boolean
  opcoes: string[]
}

export const ARRANJOS = [{ id: 'lado', nome: 'Capa à esquerda' }, { id: 'direita', nome: 'Capa à direita' }, { id: 'topo', nome: 'Capa em cima' }, { id: 'centro', nome: 'Cartão no meio' }] as const
export const RITMOS = [{ id: 'tudo', nome: 'Tudo na tela' }, { id: 'passo', nome: 'Uma pergunta por vez' }] as const
export const DESENHOS = [{ id: 'liso', nome: 'Liso' }, { id: 'penas', nome: 'Penas' }, { id: 'raios', nome: 'Raios' }, { id: 'pontos', nome: 'Pontos' }, { id: 'aneis', nome: 'Anéis' }] as const
export const LETRAS = [{ id: 'larga', nome: 'Larga' }, { id: 'fina', nome: 'Estreita' }, { id: 'leve', nome: 'Leve' }, { id: 'serifa', nome: 'Serifa' }, { id: 'maquina', nome: 'Máquina' }] as const
export const CANTOS = [{ id: 'pena', nome: 'Pena' }, { id: 'reto', nome: 'Reto' }, { id: 'redondo', nome: 'Redondo' }, { id: 'pilula', nome: 'Pílula' }] as const
export const CAMPOS_ESTILO = [{ id: 'cheio', nome: 'Preenchido' }, { id: 'contorno', nome: 'Contorno' }, { id: 'linha', nome: 'Só a linha' }] as const
export const ENTRADAS = [{ id: 'sobe', nome: 'Sobe' }, { id: 'letras', nome: 'Letra por letra' }, { id: 'penas', nome: 'Penas abrem' }, { id: 'nenhuma', nome: 'Nenhuma' }] as const
export const LADOS = [{ id: 'esquerda', nome: 'À esquerda' }, { id: 'centro', nome: 'No centro' }] as const
type Id<T extends readonly { id: string }[]> = T[number]['id']
export type Estilo = {
  arranjo: Id<typeof ARRANJOS>
  ritmo: Id<typeof RITMOS>
  fundo: string
  capa: string
  botao: string
  desenho: Id<typeof DESENHOS>
  /** o desenho da capa se mexe */
  vivo: boolean
  letra: Id<typeof LETRAS>
  /** tamanho do título, em porcentagem */
  tamanho: number
  maiusculas: boolean
  alinhar: Id<typeof LADOS>
  cantos: Id<typeof CANTOS>
  campo: Id<typeof CAMPOS_ESTILO>
  entrada: Id<typeof ENTRADAS>
  /** um desenho da casa em cima do título; vazio não mostra */
  icone: string
  imagem: string
  /** quanto a cor da capa cobre a imagem, de 0 a 95 */
  veu: number
  marca: boolean
}
export type Fim = { titulo: string; texto: string; acao: 'nada' | 'link' | 'whatsapp'; botao: string; link: string; fone: string; mensagem: string; festa: boolean }
export type Formulario = {
  /** o fim do link */
  codigo: string
  /** só a equipe vê */
  nome: string
  ativo: boolean
  /** último dia aberto; vazio não fecha */
  ate: string
  titulo: string
  texto: string
  botao: string
  rodape: string
  campos: CampoForm[]
  estilo: Estilo
  fim: Fim
  /** 'roda', 'sem' ou o número de uma pessoa */
  para: string
  canais: string[]
  /** a primeira mensagem sugerida para quem vai responder */
  resposta: string
}
export const RESPOSTA = 'Oi, {contato}. {eu}, da {empresa}. Recebi seu pedido de contato. Pode falar agora?'
const NOMES: Partial<Record<TipoCampo, string>> = { nome: 'Seu nome', telefone: 'Telefone ou WhatsApp, com DDD', escolha: 'Escolha uma opção', varias: 'Marque o que quiser', lista: 'Escolha na lista', nota: 'Que nota você dá?', aceite: 'Aceito receber contato', aviso: 'Escreva aqui um texto para o visitante', curto: 'Nova pergunta', longo: 'Conte mais', numero: 'Quantos?', data: 'Qual dia?' }
export function campo(tipo: TipoCampo, x: Partial<CampoForm> = {}): CampoForm {
  const t = tipoCampo(tipo)
  return { id: t.cadastro ? tipo : 'c1', tipo, nome: NOMES[tipo] ?? t.nome, ajuda: '', exemplo: '', obrigatorio: tipo === 'nome' || tipo === 'telefone' || tipo === 'aceite', meia: false, opcoes: temOpcoes(tipo) ? ['Primeira', 'Segunda', 'Terceira'] : [], ...x }
}
/** Um número livre para uma pergunta nova. */
export const novoId = (l: readonly CampoForm[]) => `c${Math.max(0, ...l.map((c) => Number(/^c(\d+)$/.exec(c.id)?.[1] ?? 0))) + 1}`

export const ESTILO: Estilo = { arranjo: 'lado', ritmo: 'tudo', fundo: '#f2f3f5', capa: '#87b8d9', botao: '#87b8d9', desenho: 'liso', vivo: true, letra: 'larga', tamanho: 100, maiusculas: false, alinhar: 'esquerda', cantos: 'pena', campo: 'cheio', entrada: 'sobe', icone: '', imagem: '', veu: 60, marca: true }
export const TEMAS: { nome: string; estilo: Partial<Estilo> }[] = [
  { nome: 'Pégaso', estilo: { fundo: '#f2f3f5', capa: '#87b8d9', botao: '#87b8d9', desenho: 'liso', letra: 'larga', cantos: 'pena', campo: 'cheio' } },
  { nome: 'Noite', estilo: { fundo: '#131519', capa: '#d9c07a', botao: '#d9c07a', desenho: 'penas', letra: 'larga', cantos: 'pena', campo: 'cheio' } },
  { nome: 'Brasa', estilo: { fundo: '#1b0f0c', capa: '#ff5a2b', botao: '#ff5a2b', desenho: 'raios', letra: 'fina', cantos: 'reto', campo: 'linha' } },
  { nome: 'Mata', estilo: { fundo: '#eef3ea', capa: '#1f5b3e', botao: '#1f5b3e', desenho: 'aneis', letra: 'serifa', cantos: 'redondo', campo: 'contorno' } },
  { nome: 'Limão', estilo: { fundo: '#ffffff', capa: '#d6ff3d', botao: '#131519', desenho: 'pontos', letra: 'larga', cantos: 'pilula', campo: 'contorno' } },
  { nome: 'Vinho', estilo: { fundo: '#fbf2f1', capa: '#6d1230', botao: '#6d1230', desenho: 'liso', letra: 'serifa', cantos: 'reto', campo: 'linha' } },
  { nome: 'Terminal', estilo: { fundo: '#0b0f0d', capa: '#10241a', botao: '#58f29a', desenho: 'pontos', letra: 'maquina', cantos: 'reto', campo: 'contorno' } },
  { nome: 'Papel', estilo: { fundo: '#ffffff', capa: '#ffffff', botao: '#131519', desenho: 'liso', letra: 'leve', cantos: 'redondo', campo: 'linha' } },
]
const BASE: Formulario = {
  codigo: '', nome: 'Contato', ativo: false, ate: '',
  titulo: 'Fale com a gente',
  texto: 'Deixe seu contato e conte o que você precisa.',
  botao: 'Enviar', rodape: '',
  campos: [campo('nome'), campo('telefone'), campo('empresa', { obrigatorio: true }), campo('email'), campo('cidade'), campo('mensagem')],
  estilo: ESTILO,
  fim: { titulo: 'Enviado', texto: 'Recebemos seu contato. Logo alguém da equipe fala com você.', acao: 'nada', botao: 'Continuar', link: '', fone: '', mensagem: '', festa: true },
  para: 'roda',
  canais: ['Site', 'Instagram'],
  resposta: RESPOSTA,
}
/** Pontos de partida. Cada um já vem com as perguntas e a resposta certas. */
export const MODELOS: { id: string; icone: 'contato' | 'proposta' | 'reuniao' | 'reconhecimento' | 'novo'; nome: string; texto: string; form: Formulario }[] = [
  { id: 'contato', icone: 'contato', nome: 'Contato', texto: 'O básico, para o site ou a bio', form: BASE },
  { id: 'orcamento', icone: 'proposta', nome: 'Orçamento', texto: 'Pergunta o que, quanto e para quando', form: { ...BASE, nome: 'Orçamento', titulo: 'Peça seu orçamento', texto: 'Leva um minuto, e a gente volta com o valor.', botao: 'Pedir orçamento', campos: [campo('escolha', { nome: 'O que você precisa?', opcoes: ['Começar do zero', 'Trocar o que já uso', 'Só tirar dúvidas'], obrigatorio: true }), campo('lista', { id: 'c2', nome: 'Quanto pretende investir?', opcoes: ['Até R$ 1.000', 'De R$ 1.000 a R$ 5.000', 'Mais de R$ 5.000', 'Ainda não sei'] }), campo('data', { id: 'c3', nome: 'Para quando?' }), campo('mensagem', { nome: 'Conte mais' }), campo('nome'), campo('telefone'), campo('empresa')], estilo: { ...ESTILO, ritmo: 'passo' }, fim: { ...BASE.fim, titulo: 'Pedido feito', texto: 'Vamos montar o seu orçamento e chamar você.' }, resposta: 'Oi, {contato}. {eu}, da {empresa}. Recebi seu pedido de orçamento. Posso fazer duas perguntas para fechar o valor?' } },
  { id: 'visita', icone: 'reuniao', nome: 'Conversa marcada', texto: 'A pessoa diz o dia e o horário melhores', form: { ...BASE, nome: 'Conversa marcada', titulo: 'Escolha um horário', texto: 'Diga quando fica bom e a gente confirma.', botao: 'Quero marcar', campos: [campo('nome'), campo('telefone'), campo('empresa'), campo('data', { nome: 'Melhor dia', obrigatorio: true, meia: true }), campo('lista', { id: 'c2', nome: 'Melhor horário', opcoes: ['Manhã', 'Tarde', 'Fim do dia'], obrigatorio: true, meia: true }), campo('mensagem', { nome: 'Sobre o que vamos falar?' })], fim: { ...BASE.fim, titulo: 'Anotado', texto: 'Vamos confirmar o horário com você.' }, resposta: 'Oi, {contato}. {eu}, da {empresa}. Vi que você quer marcar uma conversa. Confirmo o horário que você escolheu?' } },
  { id: 'opiniao', icone: 'reconhecimento', nome: 'Opinião de cliente', texto: 'Nota, elogio e o que melhorar', form: { ...BASE, nome: 'Opinião', titulo: 'Como foi com a gente?', texto: 'Leva menos de um minuto.', campos: [campo('nota', { nome: 'Que nota você dá?', obrigatorio: true }), campo('varias', { id: 'c2', nome: 'O que foi bom?', opcoes: ['Atendimento', 'Prazo', 'Qualidade', 'Preço'] }), campo('longo', { id: 'c3', nome: 'O que podemos melhorar?' }), campo('nome'), campo('telefone')], estilo: { ...ESTILO, ritmo: 'passo', icone: 'reconhecimento' }, fim: { ...BASE.fim, titulo: 'Obrigado', texto: 'Sua opinião já chegou na equipe.' }, resposta: 'Oi, {contato}. {eu}, da {empresa}. Obrigado pela sua opinião. Posso saber mais sobre como foi?' } },
  { id: 'lista', icone: 'novo', nome: 'Lista de espera', texto: 'Só nome e telefone, para lançamento', form: { ...BASE, nome: 'Lista de espera', titulo: 'Seja avisado primeiro', texto: 'Entre na lista e receba o aviso no dia.', botao: 'Entrar na lista', campos: [campo('nome'), campo('telefone')], estilo: { ...ESTILO, arranjo: 'centro', alinhar: 'centro', desenho: 'raios' }, fim: { ...BASE.fim, titulo: 'Você está na lista', texto: 'Avisamos assim que abrir.' }, resposta: 'Oi, {contato}. {eu}, da {empresa}. Você entrou na nossa lista de espera. Posso contar o que vem por aí?' } },
]
export const FORMULARIO = BASE
/** Completa o que faltar, para um formulário antigo ganhar as opções novas sem quebrar. */
export const completar = (x: Partial<Formulario>): Formulario => ({ ...BASE, ...x, estilo: { ...ESTILO, ...x.estilo }, fim: { ...BASE.fim, ...x.fim } })
/** A primeira versão tinha um formulário só, com cinco perguntas fixas. */
export function deAntes(x: { codigo: string; ativo: boolean; titulo: string; texto: string; obrigado: string; perguntas: Record<string, string>; para: string; canais: string[] }, cor?: string): Formulario {
  const pedidas = (['empresa', 'email', 'cidade', 'segmento', 'mensagem'] as const).filter((p) => x.perguntas[p] !== 'nao').map((p) => campo(p, { obrigatorio: x.perguntas[p] === 'sim' }))
  return completar({ codigo: x.codigo, ativo: x.ativo, titulo: x.titulo, texto: x.texto, para: x.para, canais: x.canais, campos: [campo('nome'), campo('telefone'), ...pedidas], fim: { ...BASE.fim, texto: x.obrigado }, estilo: { ...ESTILO, ...(cor && { capa: cor, botao: cor }) } })
}

/** O que qualquer visitante pode ver. */
export type FormularioPublico = Pick<Formulario, 'titulo' | 'texto' | 'botao' | 'rodape' | 'campos' | 'estilo' | 'fim'> & { empresa: string; logo: string }
export const apelido = (canal: string) => semAcento(canal).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** "Campinas, SP", "Campinas - SP" e "Campinas/SP" viram cidade e estado. */
export function lerCidade(t: string): { cidade: string; uf: string } {
  const m = /^(.*?)\s*[,/-]\s*([a-z]{2})$/i.exec(t.trim())
  return m ? { cidade: m[1], uf: m[2].toUpperCase() } : { cidade: t.trim(), uf: '' }
}
