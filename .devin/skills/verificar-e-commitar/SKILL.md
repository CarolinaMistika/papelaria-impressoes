---
name: verificar-e-commitar
description: Rodar a verificação completa (lint, typecheck, build), testar a API com segurança e fazer o commit no padrão do projeto Papelaria Marwan
---

## 1. Verificação (antes de qualquer commit)
Na raiz `papelaria-sistema/`:
- `npx eslint <arquivos alterados>` (ou `npm run lint`)
- `npx tsc -b --force` — typecheck do frontend (frontend e `server/` entram no projeto; erros do backend também aparecem aqui)
- `npm run typecheck:server`
- `npm run build` (roda `tsc -b` antes). O aviso de tamanho de chunk é conhecido e pode ser ignorado.

Esses comandos podem passar de 10 s: se o shell for para segundo plano, use `get_output` com timeout longo.

## 2. Testar API
- O backend (`tsx watch`) reinicia sozinho; aguarde ~3 s depois de editar.
- Quase tudo exige login, e o banco real já tem o usuário verdadeiro da dona: **não apague nem crie usuários nele**. Teste numa instância isolada (`PAPELARIA_DB=<temp>.db PORTA_API=3002 PAPELARIA_BACKUP_DIR=<pasta temp> npx tsx server/src/index.ts`), crie o admin com `POST /api/auth/primeiro-usuario`, use o cookie retornado, confirme o autenticador (`/api/auth/autenticador/preparar` + `/confirmar`) antes de chamar rotas protegidas, e encerre o processo e apague os temporários ao final.
- Escreva scripts `.mjs` com `fetch`, rode com `node` e **apague o script depois**. Não use `curl` com JSON ou caminhos com `\` (o shell corrompe e produz `ERRO_INTERNO` falso). Para caminhos do Windows em JSON use `\\` dentro de `JSON.stringify`.
- 2FA: o TOTP pode ser calculado no script de teste a partir do segredo da URL `otpauth://` (HMAC-SHA1, janela de 30 s).
- Arquivos criados para teste em pastas reais (ex.: pasta de respostas do Google Drive, `server/data/recebidos`) devem ser removidos depois.

## 2b. Conferir o visual (mudanças de interface)
Lint e build não mostram problemas visuais (já escapou um `0` solto na tela de Usuários, vindo de `0 && <jsx>` com número do SQLite). Para telas, tire capturas reais:
1. Copie o banco real para uma pasta temporária (`better-sqlite3` `db.backup(destino)`), insira nessa **cópia** um usuário admin de teste com `totp_secreto` preenchido e uma sessão (`token_hash = sha256(token)`).
2. Suba a API isolada (`PAPELARIA_DB`, `PORTA_API=3002`, `PAPELARIA_BACKUP_DIR`) e o Vite com `PORTA_API=3002 npx vite --port 4321 --strictPort` (algumas portas, como 5174 e 5190, estão ocupadas/reservadas nesta máquina).
3. Numa pasta temporária fora do projeto: `npm i puppeteer-core`, abra o Chrome (`C:/Program Files/Google/Chrome/Application/chrome.exe`, `--ignore-certificate-errors`), defina o cookie `papelaria_sessao` e salve PNGs (desktop 1366x800 e celular 390x800); abra as imagens com a ferramenta de leitura.
4. Ao terminar, encerre as instâncias e **apague a pasta temporária** (ela tem uma cópia do banco real).
- No backend, converta colunas 0/1 do SQLite em booleanos antes de enviar ao frontend.

## 3. Commit
- Branch atual: `develop`. **Nunca fazer push** sem o usuário pedir.
- Mensagem em português, sem acentos na primeira linha (padrão do histórico), descrevendo o **porquê**; corpo curto com o que mudou e o que foi validado.
- Rodapé obrigatório:
```
Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
```
- Nunca commitar: `certs/` (chaves HTTPS), `server/data/`, `backups/`, `.env`. Avisos "LF will be replaced by CRLF" são normais no Windows.
- Se uma mudança tocar regra de negócio ou comportamento visível, atualize `docs/SDD.md` (lista de adições no topo) e, se for comando/operação, o `AGENTS.md`.
