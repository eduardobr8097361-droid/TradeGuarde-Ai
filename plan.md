# TradeGuard AI — plano de refatoração SaaS

## Direção aprovada

Refatorar completamente o painel técnico em um Web App SaaS premium, minimalista e comercializável para iniciantes. A complexidade matemática permanece no JavaScript, mas não aparece na primeira camada da experiência. O produto passa a ter somente três áreas: **Radar IA**, **Minha Banca** e **Guia & Dicas**.

## Fluxo do produto

Ao abrir, o usuário vê o Radar IA. Escolhe o horizonte de operação (1 min, 2 min ou 5 min; padrão 5 min) e toca em “ANALISAR MELHOR ENTRADA AGORA”. O app faz uma varredura mínima de 2 segundos nos quatro ativos públicos da Binance — BTC/USDT, ETH/USDT, PAXG/USDT e EUR/USDT — usando EMA 9/21, RSI 14, Bandas de Bollinger e volume nos bastidores. A melhor leitura que alcançar confluência técnica de 75% ou mais gera um veredito simples com ativo, direção, probabilidade técnica, frase humana, fechamento da vela e cronômetro. Sem confluência, o produto mostra “MERCADO INSTÁVEL — NÃO OPERAR AGORA” e informa quando reanalisar.

O horizonte de 2 minutos é formado agregando candles públicos de 1 minuto. Assim o usuário recebe exatamente os três horizontes pedidos sem inventar uma unidade inexistente na API spot da Binance.

Minha Banca usa cartões grandes, valores em BRL/USD, defaults de 2% por entrada, 4% de stop loss diário e 6% de stop win. Gain/Loss atualiza P&L e saúde da banca; os limites bloqueiam novos registros e exibem uma tela de descanso quando atingidos. Guia & Dicas usa FAQ expansível com passo a passo de conta demo, cinco regras de ouro e disclaimer.

## Tecnologia e estrutura

- HTML sem framework, CSS responsivo e JavaScript modular em arquivo único para deploy estático.
- Binance REST público para klines; fallback determinístico demonstrativo quando a rede ou um par não estiver disponível, sempre sinalizado na interface.
- Motor oculto com EMA, RSI, Bollinger, ATR, volume e estrutura recente. O score final é convertido em probabilidade técnica para o usuário.
- Canvas opcional para o gráfico simplificado, aberto somente quando solicitado.
- Lucide Icons via CDN para iconografia consistente.
- Estado de banca salvo em localStorage; nenhuma conta privada, chave secreta ou ordem real é usada.
- Preview em `0.0.0.0:3000`, rota `/` e build estático para `dist/`.

## Design

A linguagem visual é Fintech SaaS Premium: fundo Dark Navy `#0B0F19`, cartões `#111827`, bordas `#1F2937`, tipografia Manrope e mono apenas em números. Verde Esmeralda `#10B981` representa oportunidade de compra, Vermelho Coral `#EF4444` representa venda e Âmbar `#F59E0B` representa espera/mercado instável. A navegação é lateral no desktop e inferior fixa no mobile. O CTA principal é o único elemento visual de alta energia; a hierarquia reduz ruído e usa linguagem humana.

## Entrega

Reescrever `index.html`, `styles.css` e `app.js`; atualizar `TODO.md`; reconstruir `dist/`; validar JavaScript, HTTP, manifesto e endpoint público da Binance; e salvar a refatoração no checkpoint canônico.
