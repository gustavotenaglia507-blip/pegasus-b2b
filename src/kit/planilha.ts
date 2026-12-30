/** Lê e escreve CSV sem biblioteca: separador, aspas e acento do Excel brasileiro. */
import { semAcento } from '../../shared/numeros.ts'

export function lerCsv(t: string): string[][] {
  const s = t.replace(/^\uFEFF/, '')
  const linha = s.slice(0, s.search(/\r?\n|$/))
  const sep = [';', '\t', ','].sort((a, b) => linha.split(b).length - linha.split(a).length)[0]
  const l: string[][] = [['']]
  let aspas = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    const u = l[l.length - 1]
    if (aspas) {
      if (c !== '"') u[u.length - 1] += c
      else if (s[i + 1] === '"') (u[u.length - 1] += '"'), i++
      else aspas = false
    } else if (c === '"') aspas = true
    else if (c === sep) u.push('')
    else if (c === '\n') l.push([''])
    else if (c !== '\r') u[u.length - 1] += c
  }
  return l.filter((x) => x.some((c) => c.trim()))
}
export async function lerArquivo(f: File): Promise<string> {
  const b = await f.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch {
    return new TextDecoder('windows-1252').decode(b)
  }
}
const NOMES: Record<string, string[]> = {
  empresa: ['empresa', 'nome', 'nome fantasia', 'fantasia', 'cliente', 'razao social', 'razao'],
  cnpj: ['cnpj'],
  segmento: ['segmento', 'ramo', 'atividade', 'setor'],
  porte: ['porte'],
  cidade: ['cidade', 'municipio'],
  uf: ['uf', 'estado'],
  endereco: ['endereco', 'logradouro'],
  telefone: ['telefone', 'celular', 'whatsapp', 'fone', 'telefone 1'],
  telefone2: ['telefone 2', 'telefone2', 'outro telefone'],
  email: ['email', 'e-mail'],
  site: ['site', 'website'],
  contato: ['contato', 'responsavel', 'nome do contato', 'socio'],
  contato_cargo: ['cargo', 'funcao'],
  nota: ['nota', 'observacao', 'observacoes', 'obs'],
}
/** Adivinha o que é cada coluna pelo título dela. */
export const colunas = (titulos: string[]) => {
  const usadas = new Set<number>()
  return Object.fromEntries(
    Object.entries(NOMES).map(([campo, nomes]) => {
      const i = nomes.map((n) => titulos.findIndex((t, k) => !usadas.has(k) && semAcento(t).trim() === n)).find((k) => k >= 0) ?? -1
      if (i >= 0) usadas.add(i)
      return [campo, i]
    }),
  ) as Record<string, number>
}
/** Célula que começa com = + - @ vira texto, para a planilha não rodar fórmula de fora. */
const celula = (v: unknown) => {
  const t = String(v ?? '')
  return `"${(/^[=+\-@\t]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`
}
export function baixarCsv(nome: string, titulos: string[], linhas: unknown[][]) {
  const t = '\uFEFF' + [titulos, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' }))
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
