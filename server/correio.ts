/**
 * E-mail pelo Gmail de cada pessoa (google.ts), um por clique. Nada sai sozinho nem em lote.
 * Contato frio tem limite por dia, e quem pediu para parar não recebe mais, mesmo se for cadastrado de novo.
 */
import nodemailer from 'nodemailer'
import { agora, hoje, somarUteis } from '../shared/datas.ts'
import { ESPERA_MINUTOS, LIMITE_PADRAO, SAIDA } from '../shared/email.ts'
import { inserir, numero, rodar, transacao, um } from './bd.ts'
import { exigirVez } from './fora.ts'
import { Incerto, contaDe, desligar, enviarPeloGmail, googlePronto } from './google.ts'
import { registrar } from './jogo.ts'
import { abrir, emailSaiu } from './leads.ts'
import type { Ctx } from './sessao.ts'
import * as v from './validar.ts'
import { Falha, achar } from './validar.ts'
import { contar, desistir, soltar } from './vivo.ts'

const exemplo = () => numero('select exemplo from empresa') === 1
/** O limite é da conta de Gmail: duas pessoas com a mesma conta dividem. */
const limite = () => Number(um<{ valor: string }>("select valor from ajustes where chave = 'email_limite'")?.valor) || LIMITE_PADRAO
const friosHoje = (de: string) => numero('select count(*) from emails where frio = 1 and de = ? and em >= ?', de, hoje())
export const recusou = (email: string) => numero('select count(*) from email_nao where email = ?', email.trim().toLowerCase()) > 0
/** Frio é quem nunca respondeu, nunca pediu contato e não tem negócio. */
const ehFrio = (lead: number) => !numero("select (select count(*) from atividades where lead_id = ?1 and resultado in ('conversou','interessado')) + (select count(*) from chegadas where lead_id = ?1) + (select count(*) from negocios where lead_id = ?1)", lead)
const umaLinha = (t: string) => t.replace(/[\r\n"<>]+/g, ' ').trim()

const escritor = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'windows' })
async function mandar(ctx: Ctx, de: string, nome: string, para: string, assunto: string, texto: string) {
  const carta = await escritor.sendMail({ from: { name: umaLinha(nome), address: de }, to: { name: '', address: para }, subject: umaLinha(assunto), text: texto, list: { unsubscribe: { url: `mailto:${de}?subject=Parar`, comment: 'Parar' } }, disableFileAccess: true, disableUrlAccess: true })
  await enviarPeloGmail(ctx.eu.id, carta.message as Buffer)
}

export const consultas = {
  correio: (ctx: Ctx) => {
    const de = contaDe(ctx.eu.id)?.email ?? ''
    return { ligado: !!de && googlePronto() && !exemplo(), pronto: googlePronto(), de, exemplo: exemplo(), limite: limite(), frios: friosHoje(de), hoje: numero('select count(*) from emails where de = ? and em >= ?', de, hoje()), muda: ctx.eu.nivel === 1 }
  },
}
export const fora = {
  'email.enviar': async (ctx: Ctx, a: { lead: number; assunto: string; texto: string; volta?: number | null }) => {
    const l = abrir(ctx, a.lead)
    const de = contaDe(ctx.eu.id)?.email
    if (exemplo()) throw new Falha('No exemplo, nada é enviado de verdade', 409)
    if (!de) throw new Falha('Conecte o seu Gmail em Conta e empresa para enviar daqui', 409)
    if (l.etapa === 'descartado') throw new Falha('Esse lead saiu da fila. Volte com ele para a fila antes de escrever', 409)
    const para = v.email(l.email)
    const assunto = v.texto(a.assunto, 'o assunto', 150)
    const texto = v.texto(a.texto, 'o texto do e-mail', 8000)
    if (/\{\w+\}/.test(assunto + texto)) throw new Falha('Sobrou um campo entre chaves no texto. Troque antes de enviar')
    if (recusou(para)) throw new Falha(`${l.empresa} pediu para não receber e-mails`, 409)
    const volta = a.volta ? achar(um<{ id: number }>('select id from voltas where id = ? and lead_id = ? and feito_em is null', v.id(a.volta), l.id), 'Lembrete do cliente') : null
    const corte = new Date(Date.now() - ESPERA_MINUTOS * 60_000).toLocaleString('sv').replace(' ', 'T')
    if (numero('select count(*) from emails where para = ? and em > ?', para, corte)) throw new Falha(`Acabou de sair um e-mail para ${l.empresa}. Espere alguns minutos`, 409)
    const frio = ehFrio(l.id)
    if (frio && friosHoje(de) >= limite()) throw new Falha(`Já saíram ${limite()} e-mails hoje para quem nunca falou com vocês. Continue amanhã, para a conta não cair no spam`, 409)
    exigirVez(`${ctx.eu.id}:email`, 10)
    // reserva o lugar antes de mandar: dois cliques juntos não passam do limite nem repetem
    const id = inserir('emails', { lead_id: l.id, pessoa_id: ctx.eu.id, de, para, assunto, frio: frio ? 1 : 0, em: agora() })
    const empresa = um<{ nome: string }>('select nome from empresa')?.nome ?? ''
    try {
      await mandar(ctx, de, empresa ? `${ctx.eu.nome}, ${empresa}` : ctx.eu.nome, para, assunto, `${texto}\n\n--\n${SAIDA}`)
    } catch (e) {
      // se pode ter saído, o lugar fica reservado para não repetir
      if (!(e instanceof Incerto)) rodar('delete from emails where id = ?', id)
      throw e
    }
    // daqui para baixo o e-mail já saiu: só falta anotar
    try {
      const r = transacao(() => {
        const negocio = l.etapa === 'negocio' ? (um<{ id: number }>("select id from negocios where lead_id = ? order by situacao = 'aberto' desc, id desc limit 1", l.id)?.id ?? null) : null
        const festa = registrar({ pessoa: ctx.eu.id, tipo: 'email', lead: l.id, negocio, texto: `Assunto: ${assunto}\n${texto}`.slice(0, 1000) })
        if (volta) rodar('update voltas set em = ? where id = ?', somarUteis(hoje(), 3), volta.id)
        return { aviso: ['E-mail enviado', volta ? 'Volta em 3 dias úteis' : emailSaiu(ctx, l.id)].filter(Boolean).join('. '), festa }
      })
      soltar()
      contar({ tipo: 'mudou' })
      return r
    } catch (e) {
      desistir()
      console.error('E-mail saiu, mas não ficou anotado:', e)
      return { aviso: 'O e-mail saiu, mas não consegui anotar. Registre o contato à mão', festa: undefined }
    }
  },
  /** Manda um e-mail da conta para ela mesma. */
  'email.testar': async (ctx: Ctx) => {
    const de = contaDe(ctx.eu.id)?.email
    if (exemplo()) throw new Falha('No exemplo, nada é enviado de verdade', 409)
    if (!de) throw new Falha('Conecte o seu Gmail primeiro', 409)
    exigirVez(`${ctx.eu.id}:email.teste`, 3)
    await mandar(ctx, de, 'Pegasus B2B', de, 'Teste do Pegasus B2B', 'Se você recebeu esta mensagem, o envio de e-mails está funcionando.')
    return { aviso: `Teste enviado para ${de}` }
  },
  'email.desligar': async (ctx: Ctx) => {
    await desligar(ctx)
    return { aviso: 'Gmail desconectado' }
  },
}
export const acoes = {
  'email.limite': (ctx: Ctx, a: { limite: number }) => {
    if (ctx.eu.nivel !== 1) throw new Falha('Só a direção muda o limite', 403)
    const n = v.inteiro(a.limite, 'o limite', 5, 100)
    rodar("insert into ajustes (chave, valor) values ('email_limite', ?) on conflict (chave) do update set valor = excluded.valor", String(n))
    ctx.registrar(`Mudou o limite de e-mails frios para ${n} por dia`)
    return { aviso: `Até ${n} por dia em cada conta` }
  },
  /** Vale para o endereço, não só para este cadastro. */
  'email.parar': (ctx: Ctx, a: { lead: number }) => {
    const l = abrir(ctx, a.lead)
    rodar('insert or ignore into email_nao (email, pessoa_id, em) values (?, ?, ?)', v.email(l.email), ctx.eu.id, agora())
    ctx.registrar(`Parou os e-mails para ${l.empresa}`)
    return { aviso: `${l.empresa} não recebe mais e-mails` }
  },
  'email.liberar': (ctx: Ctx, a: { lead: number }) => {
    const l = abrir(ctx, a.lead)
    rodar('delete from email_nao where email = ?', v.email(l.email))
    ctx.registrar(`Liberou os e-mails para ${l.empresa}`)
    return { aviso: `${l.empresa} pode receber e-mails de novo` }
  },
}
