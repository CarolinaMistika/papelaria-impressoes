---
name: operacao-e-implantacao
description: Colocar o sistema da Papelaria Marwan no ar na loja - rede local, firewall, HTTPS com mkcert, PWA, login/usuários, backup, dados de teste e checklist de entrega
---

## Pacote de entrega para o cliente
- O cliente recebe um zip autossuficiente (Node portátil embutido, sem npm/internet na loja) gerado por `node montar-pacote.mjs`. **Procedimento completo, armadilhas e teste de regressão: skill `empacotar-cliente`.**
- **Modo produção** (server/src/index.ts): quando existe `dist/index.html`, o próprio Express serve o frontend com fallback SPA e HTTPS próprio — uma porta só para tudo (5173 no pacote; `PORTA` ou `PORTA_API` sobrescrevem). Em dev a pasta `dist/` existe mas não atrapalha: o Vite continua na 5173 e a API na 3001.
- Na loja: `instalar.bat` (uma vez, autoeleva) faz mkcert -install + certificado com o IP da loja + firewall + atalho na área de trabalho; `iniciar-papelaria.bat` liga o sistema; `LEIA-ME.txt` explica tudo ao cliente. O único trabalho dele é criar o primeiro usuário.

## Subir o sistema
- Dev/loja: `iniciar-papelaria.bat` (duplo clique) ou `npm run dev:all` — Vite na 5173 (HTTPS se `certs/` existir) e API na 3001 (HTTP, `0.0.0.0`). Nunca expor à internet.
- Reiniciar só o Vite: encerrar o PID que escuta a 5173 (`netstat -ano | grep :5173`, `taskkill //PID <pid> //F`) e rodar `npm run dev` em segundo plano.

## Rede local e firewall
- Confira o IP do Wi-Fi da máquina (pode mudar; ideal fixar no roteador). Acesso: `https://<IP-da-maquina>:5173`.
- Existem regras de entrada "Papelaria - Sistema Web (5173)" e "Papelaria - API (3001)". Criar regra exige elevação: `powershell Start-Process cmd -Verb RunAs ...` e o usuário deve aceitar o UAC.

## HTTPS local (mkcert)
- `server/tools/mkcert.exe -install` (uma vez por computador) e depois `server/tools/mkcert.exe -cert-file certs/papelaria.pem -key-file certs/papelaria-key.pem localhost 127.0.0.1 ::1 <IP> <nome-do-pc>`. **Se o IP mudar, gerar de novo.**
- `certs/` fica no `.gitignore`. A autoridade pública é servida em `/certificado-papelaria.crt` para instalar em celulares (Android: Instalar certificado de CA; iPhone: instalar perfil e ativar em Ajustes de confiança).
- Validar HTTPS pelo PowerShell (`Invoke-WebRequest`), que usa o repositório de confiança do Windows; o `curl` do Git Bash dá falso erro de certificado (use `-k` só para checar disponibilidade).

## PWA
`public/manifest.webmanifest`, `public/sw.js` (rede primeiro; **`/api` nunca vai para cache**), ícones "PM" em `public/icones/`, registro em `src/main.tsx`. Instalação completa exige HTTPS ou localhost.

## Usuários e segurança (server/src/autenticacao.ts, rotas/auth.ts)
- Senha: scrypt com sal; sessão: cookie httpOnly de 12 h (só o hash do token vai ao banco); 2FA: TOTP (Google Authenticator), offline; recuperação: código de emergência de uso único + admin pode redefinir senha/refazer autenticador.
- Primeiro acesso: com a tabela `usuarios` vazia, a tela de login cria o dono (admin), mostra o código de recuperação (uma vez) e abre uma sessão restrita que leva à tela `/configurar-autenticador`.
- **2FA só vale depois de confirmado**: o segredo fica em `totp_pendente` até a pessoa digitar um código correto (`/api/auth/autenticador/confirmar`). Enquanto `totp_secreto` for nulo a sessão é restrita (`autenticadorPendente`): `exigirLogin`/`exigirAdmin` respondem 403 `AUTENTICADOR_PENDENTE` e `ProtecaoRotas` redireciona para a tela de vínculo. Usuário criado pelo admin vincula o próprio celular no primeiro acesso.
- Recuperar senha com o código, ou "Refazer autenticador" pelo admin, **desliga o 2FA**; a pessoa vincula de novo no próximo login.
- **Limite de tentativas**: 3 erros seguidos (senha, código do autenticador, código de recuperação ou confirmação do autenticador) bloqueiam por 15 minutos (tabela `tentativas_login`, chaves `login:`, `recuperar:`, `totp:`). Admin desbloqueia em Usuários. Efeito colateral aceito: qualquer pessoa na rede pode bloquear um usuário errando de propósito.
- Para testar autenticação **nunca use o banco real** (tem o usuário verdadeiro): suba uma instância isolada com `PAPELARIA_DB=<arquivo temporário>`, `PORTA_API=3002` e `PAPELARIA_BACKUP_DIR=<pasta temporária>` (`npx tsx server/src/index.ts`) e apague tudo depois.

## Quiosque bloqueado (iniciar-autoatendimento.bat + quiosque-trava.ahk)
- O bat chama `server/tools/AutoHotkey64.exe` com `quiosque-trava.ahk`, que supervisiona o Chrome `--kiosk` e bloqueia as teclas de escape (Windows, Alt+Tab/F4, Ctrl+W/N/T, F11/F12 etc.). Saída: **atalho reservado do atendente**, definido no próprio script.
- Detalhes, limitações (Ctrl+Alt+Del imbloqueável) e teste de regressão: ver skill `autoatendimento`.
- No checklist de entrega: testar o atalho de saída no teclado físico e ensiná-lo ao dono.

## Backup
Automático ao abrir (`server/src/backup.ts`): 1 por dia, mantém 30, destino detectado (OneDrive nesta máquina) ou `PAPELARIA_BACKUP_DIR`.

## Dados de teste e catálogo
- Demo: `npx tsx server/scripts/catalogoDemo.ts` (API no ar, precisa de login válido se a API exigir) e fotos reais via `server/scripts/buscarFotos.ts`.
- **Checklist de entrega via pacote** (fluxo principal): gerar e validar o pacote (skill `empacotar-cliente`); na loja, após o instalar.bat: confirmar impressora padrão do Windows; instalar o Google Drive para computador com a pasta de respostas do Forms "Disponível offline"; configurar link do formulário e pasta em `/configuracoes`; cliente cria o usuário dono no primeiro acesso; validar voz em português no Chrome da loja, sincronização do backup (OneDrive/Drive da loja) e uma impressão real medindo a foto 3x4 com régua.
- **Se a máquina de dev virar a máquina da loja** (fluxo alternativo, sem pacote): parar o servidor; apagar `server/data/papelaria.db*` (migrações recriam serviços e dados da papelaria); limpar `server/data/recebidos`, `recebidos-copiados.json`, `server/data/impressao-temp`; e os mesmos passos do checklist acima.

## Pendências conhecidas
Integração real da maquininha (Mercado Pago Point Smart), validação na máquina da loja, Word não suportado na impressão de arquivos.
