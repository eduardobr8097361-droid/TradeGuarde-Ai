# TradeGuard AI — plano de refatoração SaaS

## Direção aprovada

Refatorar completamente o painel técnico em um Web App SaaS premium, minimalista e comercializável para iniciantes. A complexidade matemática permanece no JavaScript, mas não aparece na primeira camada da experiência. O produto passa a ter somente três áreas: **Radar IA**, **Minha Banca** e **Guia & Dicas**.

## Fluxo do produto

Ao abrir, o usuário vê o Radar IA. Escolhe o horizonte de operação (1 min, 2 min ou 5 min; padrão 5 min) e toca em “ANALISAR MELHOR ENTRADA AGORA”. O app faz uma varredura mínima de 2 segundos nos quatro ativos públicos da Binance — BTC/USDT, ETH/USDT, PAXG/USDT e EUR/USDT — usando EMA 9/21, RSI 14, Bandas de Bollinger e volume nos bastidores. A melhor leitura que alcançar confluência técnica de 75% ou mais gera um veredito simples com ativo, direção, probabilidade técnica, frase humana, fechamento da vela e cronômetro. Sem confluência, o produto mostra “MERCADO INSTÁVEL — NÃO OPERAR AGORA” e informa quando reanalisar.

### Tempo da corretora e janela de preparação

O tempo escolhido no seletor é o mesmo exibido como “Tempo na corretora”, com uma linha prática explicando que o gráfico e a expiração devem ser configurados nesse valor. A troca de horizonte limpa o veredito anterior e pede uma nova análise, evitando sinais desatualizados.

Quando há oportunidade, o alvo de execução é projetado exatamente 1, 2 ou 5 minutos à frente, conforme o horizonte. O painel de preparação mostra o tempo da corretora, a janela de antecedência, o horário exato e a contagem regressiva. Os estados visuais progridem de “Janela de preparação” (ciano) para “Prepare-se: menos de 1 min” e “Atenção: faltam menos de 30s” (âmbar), chegando a “HORA DE ENTRAR: COMPRAR/VENDER AGORA” (esmeralda ou coral) e, após um minuto, “Momento passou — nova análise”. O som de alerta é opcional.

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

A linguagem visual é Fintech SaaS Premium: fundo Dark Navy `#0D1117`, cartões `#161E2E`, bordas `#263043`, tipografia Manrope e mono apenas em números. Ciano `#38BDF8` marca tempo da corretora, cronômetros e indicadores ativos; Verde Esmeralda `#10B981` representa compra e metas positivas; Vermelho Coral `#F43F5E` representa venda e limites de proteção; Âmbar `#FBBF24` representa espera/mercado instável. A navegação é lateral no desktop e inferior fixa no mobile, com as abas Analisar / Sinais, Banca & Limites e Dicas. O CTA principal é o único elemento visual de alta energia; a hierarquia reduz ruído e usa linguagem humana.

## Entrega

Reescrever `index.html`, `styles.css` e `app.js`; atualizar `TODO.md`; reconstruir `dist/`; validar JavaScript, HTTP, manifesto e endpoint público da Binance; e salvar a refatoração no checkpoint canônico.
