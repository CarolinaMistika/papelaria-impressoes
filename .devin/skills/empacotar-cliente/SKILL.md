---
name: empacotar-cliente
description: Gerar, validar e entregar o pacote autossuficiente do sistema para a loja (zip com Node portátil, sem npm/internet na loja) — usar quando o sistema mudou e o cliente precisa de versão nova
---

O cliente não tem ambiente de desenvolvimento: recebe um zip autossuficiente, extrai e roda. Toda vez que o sistema mudar de forma relevante, o pacote precisa ser regerado e reenviado.

## Gerar o pacote

`node montar-pacote.mjs` na raiz — gera `distribuicao/papelaria-marwan/` e `distribuicao/papelaria-marwan.zip` (~82 MB). O script faz tudo: build do frontend, `npm ci --omit=dev` com as versões exatas do lock, poda dos pacotes só-frontend, cópia do tsx+esbuild, montagem da estrutura e zip.

**Pré-requisito**: `pacote-cache/node.exe` (Node v22.11.0 portátil). Se sumir, baixar de `https://nodejs.org/dist/v22.11.0/node-v22.11.0-win-x64.zip` e extrair só o `node.exe`. **A versão precisa ser v22.x** — o `better-sqlite3` nativo é compatível por ABI dentro do v22, e a v22.11.0 é a exata testada na máquina de dev (inclusive com o segfault conhecido do better-sqlite3 v13 — ver AGENTS.md).

## Armadilhas já conhecidas — não reintroduzir

- **`dist/certificado-papelaria.crt` do pacote é um placeholder de propósito**: o certificado da autoridade é único por máquina; o da máquina de dev não valeria na loja. O `instalar.bat` do cliente gera a autoridade local e sobrescreve o arquivo. Não copiar o certificado real de dev para o pacote.
- **`certs/` e `server/data/` nunca vão no pacote**: o banco nasce limpo na loja (migrações recriam os 4 serviços seed) e os certificados são gerados pelo instalar.bat.
- **tsx e esbuild são copiados da máquina de dev** (não do npm), porque tsx é devDependency e o esbuild tem binário nativo por plataforma (`@esbuild/win32-x64`). O pacote só serve em Windows 64 bits.
- **Poda de dependências**: react, react-dom, react-router-dom, lucide-react, jspdf, pdfjs-dist e qrcode são exclusivos do frontend (o build já os embute no dist). O servidor usa apenas express, better-sqlite3, pdf-lib e zod — confirmar com `grep -rhoP "from '(?!\.)[a-z0-9@][^']*'" server/src/ | sort -u` se novas deps aparecerem.
- **A porta do pacote é 5173** (fixa no `iniciar-papelaria.bat` via `set PORTA=5173`), porque o `quiosque-trava.ahk` aponta o Chrome para `https://localhost:5173/autoatendimento`. Se mudar a porta, mudar o script do quiosque junto.

## Teste de regressão (sempre que regerar)

Extrair o zip numa pasta limpa e validar a cadeia inteira, **sem tocar no sistema real**:

1. `powershell Expand-Archive` do zip para `%TEMP%/teste-pacote`
2. Gerar certificados de teste: `server/tools/mkcert.exe -cert-file certs/papelaria.pem -key-file certs/papelaria-key.pem localhost 127.0.0.1 ::1 TESTE-PC` (a autoridade já está instalada na máquina de dev)
3. Subir com porta livre: `PORTA=5199 runtime/node.exe node_modules/tsx/dist/cli.mjs server/src/index.ts` — exatamente a mesma invocação do iniciar-papelaria.bat
4. Conferir: `/api/saude` responde ok; a raiz serve o index.html; SPA fallback em `/impressao/arquivos` dá 200; `/api/servicos` devolve os 4 serviços seed (banco nasceu limpo); `GET /api/auth/precisa-primeiro-usuario` → `{"precisa":true}`; `POST /api/auth/primeiro-usuario` (campos `nome`, `nomeUsuario`, `senha`) cria o admin com código de recuperação; rotas protegidas dão 403 na sessão restrita
5. Ideal: abrir no navegador automatizado (puppeteer-core + Chrome da máquina, `--ignore-certificate-errors`) e confirmar que a tela de login renderiza e o service worker registra
6. **Limpar tudo**: matar o processo pela porta e apagar a pasta de teste

O que o teste NÃO cobre (avisar o usuário): o `instalar.bat` não pode ser testado sem mexer no firewall/certificados da máquina real — cada passo dele foi validado isoladamente, mas a primeira execução real acontece na loja.

## Entrega

O zip não vai para o git (`distribuicao/` e `pacote-cache/` estão no `.gitignore`). Vai por pendrive, Google Drive, WeTransfer etc. Antes de reenviar versão nova, avisar o usuário que a loja precisa: parar o sistema, substituir os arquivos (o banco `server/data/` da loja **precisa ser preservado** — instruir a não apagar essa pasta na troca!) e rodar de novo. Em versões com migração nova, o banco se atualiza sozinho no primeiro boot.

## Estrutura do pacote (para referência)

```
papelaria-marwan/
  instalar.bat / iniciar-papelaria.bat / iniciar-autoatendimento.bat / LEIA-ME.txt / quiosque-trava.ahk
  runtime/node.exe          Node v22 portátil
  node_modules/             produção exata do lock + tsx/esbuild
  server/src/ server/tools/ server/tsconfig.json
  dist/                     frontend buildado (+ placeholder do certificado)
  versao.json               data e commit de origem
```

Scripts-fonte editáveis ficam em `pacote/` no repositório (instalar.bat, iniciar-papelaria.bat, LEIA-ME.txt) — editar lá, nunca na pasta montada. O `iniciar-autoatendimento.bat` e o `quiosque-trava.ahk` são copiados da raiz (mesmos do dev).
