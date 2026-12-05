# TradeGuard AI — entregas e critérios

## Dashboard de análise em tempo real

- [ ] O aplicativo é moderno, responsivo e mobile-first, com estilo fintech dark mode em azul-marinho e acentos verde/vermelho neon discretos.
- [ ] O aplicativo deixa claro que não executa ordens financeiras reais diretamente e deve ser usado com contas Demo/Simuladores, como Binance Mock Trading ou TradingView Paper Trading.
- [ ] A integração usa a API pública gratuita da Binance via REST/WebSocket para dados de candles e preços em tempo real.
- [ ] O usuário pode analisar BTC/USDT, ETH/USDT, PAXG/USDT e EUR/USDT.
- [ ] O usuário pode alternar os timeframes 5m, 15m e 1h.
- [ ] O app exibe gráfico de velas interativo com EMA 9, EMA 21 e Bandas de Bollinger.

## Motor de análise gráfica

- [ ] O app calcula EMA 9 e EMA 21 para direção de tendência.
- [ ] O app calcula RSI de 14 períodos para sobrecompra acima de 70 e sobrevenda abaixo de 30.
- [ ] O app calcula Bandas de Bollinger de 20 períodos com desvio 2.
- [ ] O app analisa volume e suporte/resistência pelas máximas e mínimas das últimas 20 velas.
- [ ] O Radar de Decisão IA cruza as quatro estratégias e exibe COMPRA, VENDA ou AGUARDAR.
- [ ] COMPRA considera EMA 9 acima da EMA 21, RSI entre 40 e 65, preço tocando/saindo da banda média/inferior e volume crescente.
- [ ] VENDA considera EMA 9 abaixo da EMA 21, RSI entre 35 e 60 e rejeição da banda média/superior.
- [ ] AGUARDAR é priorizado quando o mercado está lateralizado ou os indicadores estão conflitantes, incluindo tendência de alta com RSI acima de 75.
- [ ] Para COMPRA/VENDA, o app calcula preço de entrada, Stop Loss baseado em estrutura/ATR, Take Profit com relação risco/retorno mínima de 1:2 e explicação didática em português.

## Blindagem de banca

- [ ] O usuário insere banca em BRL ou USD e o app calcula risco permitido de 1% a 2% por operação.
- [ ] A interface explica que a faixa de risco foi escolhida para tolerar até 10 perdas consecutivas sem quebrar a banca.
- [ ] O stop loss diário é configurado entre 3% e 4% da banca.
- [ ] O usuário pode registrar resultado do trade como Win/Loss e o saldo do dia é atualizado.
- [ ] Ao atingir o limite diário, o app exibe alerta vermelho de bloqueio pedindo para fechar a corretora.
- [ ] O app sugere stop win entre +4% e +6% para evitar devolver lucro.
- [ ] O checklist tem as três caixas obrigatórias: conta Demo/limite, aceitação do stop e estado emocional sem pressa de recuperar perdas.
- [ ] O sinal só é liberado após o checklist estar completo e dentro dos limites da banca.

## Manual de sobrevivência

- [ ] Existe uma seção educativa “Manual de Sobrevivência no Day Trade”.
- [ ] O manual ensina a testar gratuitamente em Binance Mock Trading/TradingView antes de usar dinheiro real.
- [ ] O manual lista as cinco regras de ouro: não fazer preço médio em operação perdedora, não operar sem Stop Loss, respeitar o gerenciamento de risco, evitar notícias econômicas de alto impacto e manter diário de trades.

## Operação e entrega

- [ ] O projeto é composto por HTML/CSS/JS estático, estruturado e pronto para hospedagem.
- [ ] O preview roda na porta declarada pelo projeto.
- [ ] O manifesto `/manus-routes.json` lista a rota `/`.
- [ ] Diagnósticos de JavaScript, HTML, CSS e JSON estão configurados e sem erros acionáveis.
- [ ] A versão final é salva no repositório canônico como checkpoint.
