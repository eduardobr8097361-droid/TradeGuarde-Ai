# TradeGuard AI

App responsivo de análise educacional e proteção de banca para contas Demo/Paper Trading. O visual e o comportamento do app ficam nos três arquivos web da raiz: `index.html`, `styles.css` e `app.js`.

## Estrutura enxuta

- `index.html`, `styles.css`, `app.js`: aplicação web, sem framework.
- `manus-routes.json`: manifesto da rota raiz.
- `app.config.ts`: metadados do projeto Web.
- `package.json` e `package-lock.json`: build e versões do Capacitor.
- `capacitor.config.ts`: configuração do app Android.
- `android/`: somente o projeto nativo Android necessário para o Capacitor.
- `.github/workflows/build-apk.yml`: único workflow de compilação do APK.

A pasta `dist/` não é versionada: o workflow a cria automaticamente. `node_modules/`, Gradle e APKs gerados também não entram no Git.

## Publicar como site no GitHub Pages

Envie os arquivos da raiz para o repositório, mantendo a pasta `android/` e `.github/workflows/`. Em **Settings → Pages**, escolha **Deploy from a branch**, branch `main` e pasta `/ (root)`.

## Gerar e baixar o APK pelo celular

1. Abra o repositório no GitHub e toque em **Actions**.
2. Selecione **Gerar APK Android**.
3. Toque em **Run workflow**, confirme `main` e toque novamente em **Run workflow**.
4. Aguarde a execução ficar verde.
5. Abra a execução concluída e, em **Artifacts**, toque em `tradeguard-ai-apk-debug`.
6. Extraia o ZIP e instale `app-debug.apk` no Android.

Cada push em `main` também inicia o workflow. O APK é de debug e serve para testes.

## Build local

```bash
npm ci
npm run cap:sync
cd android && ./gradlew assembleDebug
```

> O TradeGuard AI não envia ordens reais. Use somente contas Demo/Paper Trading.
