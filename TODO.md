# TradeGuard AI — critérios da versão refinada

## Estética e organização

- [ ] O app mantém layout SaaS limpo, espaçado e responsivo, com fundo `#0D1117`, cartões `#161E2E` e bordas `#263043`.
- [ ] Ciano `#38BDF8` destaca tempo da corretora, cronômetros e indicadores ativos.
- [ ] Verde Esmeralda `#10B981` marca COMPRA e metas positivas.
- [ ] Vermelho Coral `#F43F5E` marca VENDA e limites de proteção.
- [ ] Âmbar `#FBBF24` marca “Aguardar” e mercado instável.
- [ ] A tela principal mostra apenas o essencial; detalhes ficam em expansões.
- [ ] A navegação mantém três abas: Analisar / Sinais, Banca & Limites e Dicas, lateral no desktop e inferior no mobile.

## Tempo da corretora

- [ ] O seletor principal mostra claramente 1 min, 2 min e 5 min como tempo a configurar na corretora.
- [ ] Um destaque “Tempo na Corretora” exibe o valor selecionado e uma explicação curta em uma linha.
- [ ] O cartão de oportunidade também mostra o tempo da corretora junto do gráfico/expiração.
- [ ] O aviso de “Não entrar agora” também exibe o tempo da corretora.
- [ ] Trocar o horizonte atualiza todos os textos e invalida a análise anterior.

## Janela de preparação de 1 a 5 minutos

- [ ] Ao encontrar oportunidade, o app projeta a entrada exatamente 1, 2 ou 5 minutos à frente, conforme o horizonte.
- [ ] Exibe “Janela de preparação: faltam MM:SS para o momento da entrada”.
- [ ] Exibe o horário exato da ação: “Executar COMPRA/VENDA às HH:MM:SS”.
- [ ] Mantém contagem regressiva ao vivo até o segundo.
- [ ] O status muda para “Janela de preparação”, “Prepare-se: menos de 1 min”, “Atenção: faltam menos de 30s” e “HORA DE ENTRAR: COMPRAR/VENDER AGORA”.
- [ ] Após a janela, mostra “Momento passou — nova análise”.
- [ ] Sem oportunidade confiável, exibe “NÃO ENTRAR AGORA”, motivo simples e contagem para voltar a analisar.

## Banca e dicas

- [ ] A aba Banca & Limites mantém cálculo de 2% por entrada, 4% de stop loss diário e 6% de stop win.
- [ ] Gain/Loss atualiza a saúde da banca e respeita os limites.
- [ ] A aba Dicas mantém FAQ expansível, cinco regras de ouro e disclaimer.

## Operação

- [ ] O projeto continua estático e pronto para publicação.
- [ ] JavaScript, IDs do HTML, build `dist/`, preview HTTP e manifesto de rotas são validados.
- [ ] A alteração é salva no repositório canônico em checkpoint.

## Cópia rápida e sincronização com a corretora

- [ ] O card de sinal exibe botões individuais “Copiar” junto da Entrada de referência, Stop Loss e Alvo 1:2, com feedback visual “Copiado!”.
- [ ] Cada botão envia para a área de transferência somente o número puro do preço, com ponto decimal padrão e sem moeda ou texto extra.
- [ ] O card exibe uma contagem regressiva visual de entrada configurável por padrão em 15 segundos e destaca “ENTRAR AGORA” ao chegar a zero.
- [ ] Durante a operação, o card exibe duração estimada, horário “Encerrar até” e uma contagem regressiva final de parada/saída de 15 segundos.
- [ ] Ao chegar ao limite de saída, exibe “PARAR OPERAÇÃO AGORA — feche no app de trading!”, tenta emitir alerta sonoro curto e vibração no celular.

## APK Android via GitHub Actions

- [ ] O projeto inclui configuração Capacitor, manifesto Android e permissões de internet e vibração.
- [ ] O workflow `.github/workflows/build-apk.yml` executa em push na `main` ou manualmente e publica `app-debug.apk` nos Artifacts.
