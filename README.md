# TradeGuard AI

App responsivo de análise educacional e proteção de banca para contas Demo/Paper Trading. O visual e o comportamento do app ficam nos três arquivos web da raiz: `index.html`, `styles.css` e `app.js`.

## Estrutura enxuta

- `index.html`, `styles.css`, `app.js`: aplicação web, sem framework.
- `manus-routes.json`: manifesto da rota raiz.
- `app.config.ts`: metadados do projeto Web.
- `package.json` e `package-lock.json`: build e versões do Capacitor.
- `capacitor.config.ts`: configuração do app Android.
- `android/`: somente o projeto nativo Android necessário para o Capacitor.
- `.github/workflows/build-apk.yml`: único workflow de compilação e publicação do APK.

A pasta `dist/` não é versionada: o workflow a cria automaticamente. `node_modules/`, Gradle e APKs gerados também não entram no Git.

## GitHub conectado pelo Manus

A integração oficial do GitHub está conectada à conta `eduardobr8097361-droid`, no repositório [TradeGuarde-Ai](https://github.com/eduardobr8097361-droid/TradeGuarde-Ai). No Manus, ela fica em **Configurações → Conectores → GitHub**. Pushes na branch `main` sincronizam o projeto e iniciam o workflow.

## APK e link direto

O workflow compila `app-debug.apk`, mantém uma cópia temporária em **Actions → Artifacts** e atualiza a release estável `latest`. O botão do site abre a página da Release para permitir o download manual do APK:

`https://github.com/eduardobr8097361-droid/TradeGuarde-Ai/releases/latest/`

Para gerar manualmente: abra **Actions → Gerar APK Android → Run workflow**, escolha `main` e aguarde a execução ficar verde. Depois, abra **Releases → latest** para baixar o APK diretamente ou use o botão **Baixar App (APK)** no site. Como é um APK de debug, o Android pode pedir autorização para instalar apps dessa fonte.

Para testar o botão no site, publique a branch `main` no GitHub Pages em **Settings → Pages → Deploy from a branch → main / (root)**, abra a URL do Pages e toque em **Baixar App (APK)**. O botão deve abrir o arquivo da release mais recente; se a release ainda não existir, execute o workflow uma vez.

## Build local

```bash
npm ci
npm run cap:sync
cd android && ./gradlew assembleDebug
```

> O TradeGuard AI não envia ordens reais. Use somente contas Demo/Paper Trading.

## Indicadores de acertos e erros

Após uma análise com oportunidade, o app captura o preço atual quando a entrada começa e consulta o ticker da Binance novamente quando a contagem de parada termina. Ele compara automaticamente COMPRA/VENDA, calcula a variação percentual e estima o PnL usando 2% da banca. Na aba **Banca**, o painel **Acertos vs. erros** mostra sucessos, perdas, neutros, taxa de acerto, PnL acumulado e as últimas operações com entrada/saída. Se a Binance estiver indisponível no encerramento, informe o preço no campo de fallback e toque em **Avaliar**. Os dados ficam no `localStorage` do navegador/app; **Zerar histórico** limpa os registros e o saldo acumulado.
