# TradeGuard AI

App responsivo de análise educacional e proteção de banca para contas Demo/Paper Trading. O app lê dados públicos da Binance, não envia ordens reais e inclui alertas de entrada/saída, cópia rápida dos preços e controles de banca.

## Publicar como site no GitHub Pages

1. Crie um repositório novo no GitHub.
2. Extraia este ZIP e envie **todos os arquivos mantendo a estrutura**.
3. No repositório, abra **Settings → Pages**.
4. Em **Build and deployment**, escolha **Deploy from a branch**, branch `main` e pasta `/ (root)`.
5. Salve e aguarde o GitHub Pages gerar o endereço do site.

## Gerar e baixar o APK pelo GitHub no celular

O arquivo `.github/workflows/build-apk.yml` compila automaticamente um APK Android de debug a cada push na branch `main`. Também é possível iniciar a compilação manualmente.

1. Abra o repositório no GitHub e toque na aba **Actions**.
2. Na lista, toque em **Gerar APK Android**.
3. Toque em **Run workflow**, confirme a branch `main` e toque novamente em **Run workflow**.
4. Aguarde a execução ficar verde com o status **Success**.
5. Abra a execução concluída, desça até **Artifacts** e toque em **tradeguard-ai-apk-debug** para baixar o ZIP.
6. Extraia o ZIP no Android e toque no arquivo `app-debug.apk` para instalar. Se o aparelho pedir, permita a instalação pelo navegador ou pelo gerenciador de arquivos.

Cada push em `main` também inicia o workflow sozinho. O APK é de debug, sem assinatura de produção; ele serve para testes e instalação direta no Android.

## Desenvolvimento local

```bash
npm ci
npm run build
npm run cap:sync
```

> O TradeGuard AI é uma ferramenta educacional de análise estatística. O mercado financeiro envolve riscos. Use somente contas Demo/Paper Trading e nunca arrisque o que não pode perder.
