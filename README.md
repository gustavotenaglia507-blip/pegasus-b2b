# Pegasus B2B

Sistema comercial da Pegasus enterprises: dashboard, banco de leads, prospecção, campo de vendas, equipe com gamificação, avisos agendados e hierarquia.

## Abrir

Dê dois cliques em `iniciar.cmd`. Ele instala o que falta, compila a interface e abre em http://localhost:5100. Precisa do Node.js 24 ou mais novo.

No terminal:

```
npm install
npm run build
npm start
```

Na primeira vez entra uma empresa de exemplo, a Boreal Sistemas, com 17 pessoas e dados fictícios. A tela de entrada deixa ver o sistema como cada cargo, sem senha. Esse acesso some quando a empresa de verdade começa.

## Usar com a sua empresa

Na entrada, escolha **Começar com a sua empresa**. O exemplo sai do sistema (uma cópia fica em `dados/`) e você entra como Direção. O dashboard mostra os primeiros passos.

Cada pessoa cadastrada recebe uma senha provisória, mostrada uma vez, e cria a própria no primeiro acesso.

## Quem vê o quê

| Cargo | Vê | Pode |
|---|---|---|
| Direção | A empresa inteira | Tudo |
| Gerência | A empresa inteira | Cuidar da equipe, distribuir leads, agendar avisos |
| Supervisão | A própria equipe | Cuidar da equipe, distribuir leads, agendar avisos |
| Consultoria | Os próprios dados | Prospectar, vender e criar lembretes para si |

São os cargos iniciais. Em **Hierarquia > Cargos e acessos** dá para criar outros e mudar o alcance. A regra vale no servidor, não só na tela.

## Na web

Com `PEGASUS_WEB=1`, quem abre o endereço vê a página da marca (`public/site`) e cria a própria empresa. Cada empresa tem um banco separado em `PEGASUS_PASTA`, que precisa ficar em um disco permanente. O `Dockerfile` já sobe nesse modo. `PEGASUS_MAX_EMPRESAS` limita os cadastros (5 se não disser outro número), porque cada um pode gastar o plano Grátis nas chaves do servidor. Nesse modo ninguém troca de plano. Use sempre com HTTPS e um só servidor por pasta.

## O que sai para a internet

- A busca de empresas usa os dados abertos do CNPJ, pela [Minha Receita](https://minhareceita.org). Saem só o ramo e o lugar, ou o CNPJ.
- A busca completa usa a [Casa dos Dados](https://casadosdados.com.br) se houver `CASADOSDADOS_API_KEY` no `.env`. Saem os filtros e os CNPJs que já estão no banco. Cada empresa devolvida gasta 1 do saldo da conta e 1 do plano. Os limites dos planos ficam em `shared/planos.ts`.
- A Peg gasta créditos do plano: 1 a cada mil tokens lidos ou escritos pela IA, no mínimo 1 por resposta. Pedido que falha não gasta. O extrato por pessoa fica em Conta e empresa.
- A Peg, assistente no canto da tela, só usa a internet se houver `DEEPSEEK_API_KEY` no arquivo `.env` da pasta do projeto (fora do Git, sem criptografia). Aí a pergunta digitada vai ao DeepSeek, na China, junto com ramo, cidade, etapa, datas, valores, pontos e motivos de perda. Nomes de empresa, de contato e da equipe e as anotações vão como códigos; telefone e e-mail não vão. As conversas ficam guardadas no banco, e cada pessoa só vê as suas. Sem ela, ela dá respostas prontas e nada sai.
- Nada mais. Os dados ficam em `dados/pegasus-b2b.db`, neste computador. Guarde uma cópia da pasta `dados`.

WhatsApp, e-mail e ligação abrem no aplicativo da pessoa, com o texto pronto. O sistema nunca envia nada sozinho.

## Outros computadores da rede

```
$env:HOST = '0.0.0.0'; npm start
```

Os outros abrem `http://IP-DESTE-COMPUTADOR:5100`. Use só em rede de confiança: fora do computador local o acesso é por HTTP, sem criptografia. Para publicar na internet, coloque atrás de um servidor com HTTPS.

Os avisos saem enquanto o servidor está ligado. O que venceu com ele desligado sai quando ele volta.

## Desenvolver

| Comando | Faz |
|---|---|
| `npm run dev` | Abre com atualização automática |
| `npm test` | Roda os testes |
| `npm run tipos` | Confere os tipos |
| `npm run video` | Regrava o vídeo da entrada com as telas atuais, em um exemplo temporário. Precisa do Edge ou do Chrome |
| `npm run demo` | Refaz a empresa de exemplo. Recusa se o banco já for de uma empresa de verdade |

`shared/` tem as regras puras (datas, pontos, hierarquia), `server/` o banco e as permissões, `src/` a interface.

O símbolo, o nome e as cores seguem o manual da Pegasus. A interface vai além dele de propósito: tudo tem a forma da pena, as telas usam cor chapada e a família de ícones é própria (`src/marca/icone.tsx`). Ícone novo entra na lista `D`, em grade de 24. Todo o movimento fica em `src/estilo/movimento.css`.

O vídeo da entrada abre sozinho uma vez para cada pessoa, por navegador, e depois fica no menu do nome. O texto e os tempos estão em `src/video/roteiro.ts`, e o desenho em `filme/`.
