# TradeGuard AI — plano de implementação

## Escopo aprovado

Construir um Web App estático, mobile-first e responsivo para análise gráfica e gerenciamento de risco em day trade. O app usa dados públicos da Binance quando disponíveis, calcula indicadores de forma real no navegador e funciona como painel analítico/educativo para contas Demo/Paper Trading. Ele não envia ordens, não se conecta a contas privadas e não promete rentabilidade.

## Abordagem técnica

- **Frontend:** HTML sem framework, CSS modular em um único stylesheet e JavaScript ES modules para manter o deploy estático simples, transparente e fácil de hospedar.
- **Gráfico:** Lightweight Charts carregado via CDN, com candles, EMA 9, EMA 21 e Bandas de Bollinger; a tabela de indicadores fica sincronizada com o candle mais recente.
- **Dados:** REST público de klines da Binance para carga inicial e WebSocket público de kline para atualizações. Timeframes 5m, 15m e 1h. O código trata falha de rede, símbolo indisponível e reconexão; quando necessário usa dados demonstrativos determinísticos claramente rotulados.
- **Motor técnico:** EMA 9/21, RSI 14, Bollinger 20 com desvio 2, ATR 14, volume relativo e máximas/mínimas das últimas 20 velas. A regra de decisão prioriza AGUARDAR quando houver conflito.
- **Sinal:** Compra e venda só são exibidas quando o conjunto mínimo de condições é satisfeito. Entrada, stop, alvo 1:2 e explicação são recalculados a cada atualização. O stop usa estrutura recente combinada ao ATR.
- **Gestão de risco:** Banca, risco percentual, limite de perda diário, stop win, resultado Win/Loss, saldo do dia e trava visual. O checklist é obrigatório para liberar a ação de “validar análise”. Tudo fica salvo em localStorage para a sessão do navegador.
- **Serviço de preview:** servidor estático local em `0.0.0.0:3000`, sem backend e sem banco.
- **Deploy:** configuração estática com comando de build nulo e saída na raiz do projeto.

## Estrutura do projeto

- `index.html`: shell semântico, navegação, dashboard, gestão de risco e manual.
- `styles.css`: tokens visuais, layout desktop/mobile, estados de sinal, tabelas e acessibilidade.
- `app.js`: estado da aplicação, integração Binance, motor técnico, gráfico, risco, checklist, persistência e interações.
- `public/manus-routes.json`: rota `/` exigida pelo runtime.
- `app.config.ts`: metadata de logo do projeto.
- `plan.md`: decisões de produto e design.
- `TODO.md`: critérios de aceitação preservados do pedido.

## Direção de design

### Opções consideradas

1. **Terminal editorial “Signal Desk”** (probabilidade 0,07): dashboard denso, tipografia monoespaçada e camadas de telemetria.
2. **Fintech nocturna “Guardrail”** (probabilidade 0,06): dark navy, cards com bordas suaves, acentos neon discretos e foco em estados de proteção. **Escolhida.**
3. **Glass trading lounge** (probabilidade 0,08): painéis translúcidos, gradientes fortes e foco em visualização atmosférica.

### Movimento de design

Fintech operacional nocturna, inspirada em painéis de risco profissionais e instrumentos de aviação: informação prioritária em primeiro plano, brilho apenas para estados importantes e muito espaço para respirar em torno dos números.

### Princípios

1. **Proteção antes da ação:** bloqueios, risco e contexto ficam sempre visíveis antes do sinal.
2. **Densidade legível:** dados compactos, mas com hierarquia clara e unidades explícitas.
3. **Sinal sem espetáculo:** verde e vermelho neon aparecem como confirmações, não como decoração agressiva.
4. **Educação no fluxo:** cada decisão técnica vem com explicação em português simples.

### Filosofia de cor

Azul-marinho quase preto cria estabilidade e reduz fadiga; superfícies azul-petróleo separam módulos sem parecerem caixas genéricas. Verde limão controlado representa permissão e saúde; vermelho coral representa bloqueio e perda. O azul elétrico é a assinatura da marca e conecta navegação, gráfico e chamadas técnicas.

### Paradigma de layout

Um trilho de navegação compacto à esquerda no desktop vira barra superior no mobile. O conteúdo usa uma composição assimétrica: um radar de decisão largo domina o topo, o gráfico ocupa o centro e os módulos de proteção formam uma coluna lateral. Abaixo, sessões narrativas de educação e checklist conduzem o usuário de análise para ação simulada.

### Elementos de assinatura

- Marca circular com “TG” e um pequeno escudo, usada no rail e no topo.
- Chip “DEMO / PAPER ONLY” sempre presente junto do título do ativo.
- Linha vertical de risco no card do radar e micro-barras de confiança nos indicadores.

### Interação e animação

Atualizações de preço devem usar transições de 180–240 ms e pequenos pulsos apenas em mudança de valor. O sinal troca de estado com fade curto; alertas críticos entram com uma borda pulsante moderada, sem tremor. Botões têm feedback de pressão e foco visível. Não usar loops decorativos que distraiam do gráfico.

### Tipografia

Usar `Manrope` para títulos e interface e `IBM Plex Mono` para preços, percentuais, timestamps e indicadores, com fallback local. Títulos têm peso 700; labels usam 11–12px em caixa alta; números-chave usam peso 600 e tracking levemente negativo.

### Essência e voz

**Posicionamento:** um copiloto de análise que protege sua banca antes de procurar a próxima entrada. Personalidade: atento, didático, disciplinado.

A voz é objetiva e tranquilizadora: “Sinal bom também sabe esperar.” e “Defina o risco antes de olhar o alvo.” CTAs usam verbos operacionais como “Atualizar leitura”, “Registrar resultado” e “Validar checklist”.

### Wordmark e cor proprietária

O logotipo combina um escudo geométrico aberto com uma linha de gráfico ascendente atravessando o monograma TG. A cor proprietária é **Guard Blue** `#6EA8FF`, usada com parcimônia sobre o navy.

## Fluxo de build e entrega

1. Criar o shell semântico e o manifesto de rotas.
2. Implementar tokens e composição visual responsiva.
3. Implementar estado, dados Binance, indicadores, decisão e gestão de risco.
4. Declarar o processo de preview em `runtime/dev-commands`.
5. Verificar diagnósticos, HTTP, manifesto e comportamento por inspeção de código.
6. Ajustar problemas encontrados, executar build estático e salvar checkpoint em `origin/main`.
