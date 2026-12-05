# TradeGuard AI — critérios da refatoração SaaS

## Navegação e design

- [ ] O app apresenta somente três áreas claras: Radar IA, Minha Banca e Guia & Dicas.
- [ ] A navegação é lateral no desktop e um menu inferior fixo no mobile.
- [ ] O visual usa Dark Navy `#0B0F19`, cartões `#111827`, bordas `#1F2937`, tipografia moderna e cores esmeralda, coral e âmbar para estados.
- [ ] A primeira tela é limpa e compreensível para iniciantes, sem exigir configuração de indicadores ou leitura de gráfico.
- [ ] O app mantém o aviso de uso em conta Demo/Paper Trading e não executa ordens reais.

## Radar IA

- [ ] O usuário escolhe 1 min, 2 min ou 5 min, com 5 min selecionado inicialmente.
- [ ] O CTA principal exibe exatamente “ANALISAR MELHOR ENTRADA AGORA”.
- [ ] Ao clicar, existe varredura visual de aproximadamente 2–3 segundos nos quatro ativos públicos: BTC/USDT, ETH/USDT, PAXG/USDT e EUR/USDT.
- [ ] A varredura cruza EMA 9/21, RSI 14, Bandas de Bollinger e volume nos bastidores e escolhe o ativo com melhor confluência.
- [ ] Confluência igual ou superior a 75% exibe ativo, nome, probabilidade técnica, direção COMPRA/VENDA, fechamento da vela, cronômetro, frase humana e gráfico simplificado opcional.
- [ ] Sem confluência suficiente, o app exibe “MERCADO INSTÁVEL — NÃO OPERAR AGORA”, explica o motivo, informa o próximo ciclo e oferece alerta sonoro.
- [ ] O horizonte de 2 minutos agrega candles públicos de 1 minuto para manter a unidade solicitada sem falsificar dados.

## Minha Banca

- [ ] O usuário informa a banca e escolhe BRL ou USD.
- [ ] O app mostra cartões grandes de entrada recomendada a 2%, stop loss diário a 4% e stop win a 6%.
- [ ] Gain/Loss atualiza P&L e uma barra de saúde diária.
- [ ] Ao atingir o stop loss diário, aparece bloqueio amigável recomendando descanso até amanhã.
- [ ] Ao atingir o stop win, o app recomenda encerrar e impede novos registros na sessão.

## Guia & Dicas

- [ ] FAQ expansível explica o uso em três etapas: abrir conta Demo, analisar aqui e executar somente no simulador no horário indicado.
- [ ] O guia contém cinco regras de ouro: risco, emoção, notícias, não dobrar para recuperar perdas e não fazer preço médio em perda.
- [ ] O rodapé inclui disclaimer profissional sobre apoio educacional, análise estatística e riscos do mercado.

## Operação

- [ ] O projeto continua estático, responsivo e pronto para publicação.
- [ ] `/manus-routes.json` responde na raiz.
- [ ] JavaScript, build `dist/`, preview HTTP e endpoint público da Binance são validados.
- [ ] A alteração é salva no repositório canônico em checkpoint.
