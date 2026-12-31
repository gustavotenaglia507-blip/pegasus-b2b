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

## Formulários

Em **Formulários**, quem distribui leads na empresa inteira cria páginas públicas (`/f/link`) para o site ou a bio. Cada uma tem as próprias perguntas (17 tipos), cores, letra, capa, movimento, textos, link, prazo e responsável. Quem preenche entra no banco de leads com a data de hoje, o responsável recebe um aviso e o pedido passa na frente da fila. Telefone ou e-mail que já está no banco não vira lead repetido. São aceitos até 10 envios por endereço a cada 10 minutos e 300 por dia. Os clientes só conseguem abrir a página com o app no ar.

A lista de opções fica em `shared/formulario.ts`, a página em `src/formulario/convite.tsx` e o editor em `src/formulario/editor.tsx`.

## O Pégaso

Ele abre telas e deixa ações prontas para confirmar. As ações ficam em `server/peg-acoes.ts`. Com `DEEPSEEK_API_KEY` no `.env`, quem entende o pedido é a IA; sem a chave, `server/peg-comandos.ts` entende pedidos diretos. Em "Fazer sem pedir confirmação", só roda sozinho o que é leve: venda, perda, avisos para todos e o que o público vê sempre pedem confirmação.

## Ícones

Os desenhos ficam em `src/marca/icone.tsx` e o movimento de cada um em `src/estilo/icones.css`.

## Na web

Com `PEGASUS_WEB=1`, quem abre o endereço vê a página da marca (`public/site`) e cria a própria empresa. Cada empresa tem um banco separado em `PEGASUS_PASTA`, que precisa ficar em um disco permanente. O `Dockerfile` já sobe nesse modo. `PEGASUS_MAX_EMPRESAS` limita os cadastros (5 se não disser outro número), porque cada um pode gastar o plano Grátis nas chaves do servidor. Nesse modo ninguém troca de plano. Use sempre com HTTPS e um só servidor por pasta.

## O que sai para a internet

- A busca de empresas usa os dados abertos do CNPJ, pela [Minha Receita](https://minhareceita.org). Saem só o ramo e o lugar, ou o CNPJ.
- Em **Prospecção**, a busca tem filtros de porte, idade, capital, contato, unidade, imposto, bairro, nome e DDD (`shared/filtros.ts`). **Clientes gêmeos** compara vendas ganhas e perdidas, mostra os ramos que mais rendem e procura empresas iguais (`server/gemeos.ts`). Com a chave da Casa dos Dados, a busca completa é a padrão, e escolher uma cidade nos gêmeos já gasta saldo.
- A busca completa usa a [Casa dos Dados](https://casadosdados.com.br) se houver `CASADOSDADOS_API_KEY` no `.env`. Saem os filtros e os CNPJs que já estão no banco. Cada empresa devolvida gasta 1 do saldo da conta e 1 do plano. Os limites dos planos ficam em `shared/planos.ts`.
- O Pégaso gasta créditos do plano: 1 a cada mil tokens lidos ou escritos pela IA, no mínimo 1 por resposta. Pedido que falha não gasta. O extrato por pessoa fica em Conta e empresa.
- O Pégaso, assistente no canto da tela, só usa a internet se houver `DEEPSEEK_API_KEY` no arquivo `.env` da pasta do projeto (fora do Git, sem criptografia). Aí a pergunta digitada vai ao DeepSeek, na China, junto com ramo, cidade, etapa, datas, valores, pontos, contatos e vendas de cada pessoa e motivos de perda. Nomes de empresa, de contato e da equipe e as anotações vão como códigos; telefone e e-mail não vão. As conversas ficam guardadas no banco, e cada pessoa só vê as suas. Sem a chave, ele entende pedidos diretos e nada sai.
- Nada mais. Os dados ficam em `dados/pegasus-b2b.db`, neste computador. Guarde uma cópia da pasta `dados`.

WhatsApp e ligação abrem no aplicativo da pessoa, com o texto pronto. O sistema nunca envia nada sozinho.

O e-mail também, até a pessoa clicar em **Conectar meu Gmail**, em Conta e empresa. Aí ele sai de dentro do sistema, um por clique, pela conta de cada um, com uma linha no fim dizendo como parar de receber. A permissão pedida ao Google é só a de enviar. Quem nunca respondeu conta em um limite diário, e endereço que pediu para parar fica bloqueado. No exemplo, nada é enviado (`server/google.ts` e `server/correio.ts`).

Para o botão aparecer, quem instala registra o Pegasus uma vez no Google Cloud (Gmail API ligada, cliente OAuth do tipo Aplicativo da Web, retorno `http://localhost:5100/api/google/volta` ou o endereço da hospedagem) e põe `GOOGLE_CLIENTE_ID` e `GOOGLE_CLIENTE_SEGREDO` no `.env`. A autorização de cada pessoa fica cifrada no banco; a chave é `PEGASUS_SEGREDO` ou o arquivo `dados/chave-email`. Na hospedagem, defina também `PEGASUS_ENDERECO` (`https://...`).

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
| `npm run video` | Usa o sistema sozinho em um exemplo temporário e regrava o vídeo da entrada, em uns 10 minutos. Precisa do Edge ou do Chrome |
| `npm run demo` | Refaz a empresa de exemplo. Recusa se o banco já for de uma empresa de verdade |

`shared/` tem as regras puras (datas, pontos, hierarquia), `server/` o banco e as permissões, `src/` a interface.

O símbolo, o nome e as cores seguem o manual da Pegasus. A interface vai além dele de propósito: tudo tem a forma da pena, as telas usam cor chapada e a família de ícones é própria (`src/marca/icone.tsx`). Ícone novo entra na lista `D`, em grade de 24. Todo o movimento fica em `src/estilo/movimento.css`.

O vídeo da entrada abre sozinho uma vez para cada pessoa, por navegador, e depois fica no menu do nome. Os textos estão em `src/video/roteiro.ts`, o que acontece em cada cena em `filme/cenas.mjs`, a montagem em `filme/filme.ts` e o som em `filme/som.ts`. A música e os efeitos são criados pelo próprio código, sem gravações de terceiros.
