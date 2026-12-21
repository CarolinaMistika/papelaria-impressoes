# Papelaria Marwan — informações do projeto

Sistema de papelaria acessível para pessoas que não sabem ler. Todas as regras
de negócio estão no SDD: `docs/SDD.md` (versão validada 1.0). Não inventar
regras de negócio; perguntar ao usuário em caso de dúvida.

## Comandos

- `npm run dev:all` — sobe frontend (Vite, porta 5173) e backend (Express, porta 3001) juntos
- `npm run lint` — ESLint
- `npx tsc -b` — typecheck do frontend
- `npm run typecheck:server` — typecheck do backend
- `npm run build` — build de produção (roda tsc -b antes)
- `node montar-pacote.mjs` — gera o pacote de entrega do cliente em `distribuicao/` (zip autossuficiente: Node portátil + deps de produção + dist + scripts; não precisa de npm/internet na loja)
- `iniciar-papelaria.bat` — script de execução para a loja (duplo clique)

Verificação completa antes de commitar: lint + `npx tsc -b` + `npm run typecheck:server` + build.

## Arquitetura

- Frontend: React 19 + TypeScript + Vite + **Tailwind CSS v4** (decisão de design system: somente Tailwind, sem Bootstrap)
- Backend: Express + TypeScript em `server/`, SQLite via `better-sqlite3` **v11** (v13 causa segfault no Node v22.11.0 desta máquina — não atualizar sem testar)
- Migrações numeradas em `server/src/db.ts`; nunca editar migração já aplicada
- **Modo produção**: com `dist/index.html` presente, o Express serve o frontend (fallback SPA) e o HTTPS na mesma porta da API — é assim que o pacote do cliente roda, numa porta só
- Dinheiro sempre em centavos inteiros; arredondamento no backend
- Estoque sempre na menor unidade; caixas convertem automaticamente
- Vite faz proxy de `/api` para o backend; servidor escuta em `0.0.0.0` (rede local, nunca expor à internet)

## Acessibilidade (central no projeto)

- `src/services/fala.ts` — serviço central de fala; sempre cancela a fala anterior
- `src/services/anuncios.ts` + `RegiaoAnuncios` — mensagens dinâmicas aria-live
- Toda tela tem `BotaoOuvirTela` (ou equivalente falado, como "Ouvir recibo")
- Feedback de toda ação importante deve ser falado e em português

## Interface: menu e cores
- Telas internas ganham o menu lateral via `ProtecaoRotas` -> `LayoutSistema` (a tela inicial `/`, em `src/pages/Home.tsx`, não tem menu). Não há botão "Voltar ao início": o menu faz esse papel.
- Cabeçalho padrão das telas: `CabecalhoPagina`; cartões de navegação: `CartaoAcao`.
- Cor do botão indica a função (`Button`: primario, sucesso, aviso, perigo, secundario) — regras no comentário de `src/components/ui/Button.tsx` e na página `/aparencia`.
- O administrador troca as cores por função em `/aparencia`; ficam em `configuracoes.tema_cores` (JSON) e são aplicadas como variáveis CSS `--color-blue|green|yellow|red-*` (`src/services/tema.ts`). Valida contraste mínimo 4,5:1 com texto branco e cores distintas entre funções.

## Carrinho de compras global
- `src/services/carrinho.tsx` — contexto `CarrinhoProvider`/`useCarrinho` com os itens, desconto/acréscimo e totais da venda em andamento. Persiste na aba (`sessionStorage`, chave `papelaria_carrinho`); limpa ao finalizar a venda e ao sair do sistema.
- `src/components/carrinho/PainelCarrinho.tsx` — painel de finalização (itens, desconto, total, pagamentos, botão finalizar, confirmação de estoque insuficiente). Usado na coluna direita da Nova venda e no painel deslizante do menu lateral das demais telas internas — é o mesmo carrinho nos dois lugares.
- **Toda impressão é pelo servidor, sem janela do navegador** — não existe mais `window.print` no sistema. Documentos/imagens: a tela prepara as páginas (`prepararPaginasParaImpressao` — JPEG, preto e branco real, cópias repetidas) e envia `POST /api/impressao/paginas` (com login; a do autoatendimento, sem login, é `/api/autoatendimento/imprimir`). Recibo e fotos 3x4: o PDF pronto vai para `POST /api/impressao/pdf` sem redimensionar (medidas exatas). Falha → erro 502, nada cobrado, botão de tentar de novo.
- **Impressão entra no carrinho sozinha, só depois de confirmada**: ao imprimir em `ImpressaoArquivos`/`ImpressaoImagens` ou fotos 3x4 em `Fotos`, o serviço correspondente é adicionado com a quantidade certa (páginas × cópias; folhas nas fotos 3x4) somente quando a impressora aceita o trabalho. Se o serviço não for encontrado no cadastro, o fluxo de aviso falado é o fallback.
- **Fotos 3x4 imprimem direto na impressora** (sem download nem janela): a tela envia o PDF pronto para `POST /api/impressao/pdf` e o servidor imprime com `imprimirPdfPronto` (`server/src/impressora.ts`) — sem redimensionar, para as fotos saírem com exatos 3×4 cm. Diferente de `imprimirPaginas` (autoatendimento), que monta um PDF novo a partir de imagens JPEG. O item só entra no carrinho quando a impressora aceita; falha → nada cobrado + botão de tentar de novo.
- Regra para novas funcionalidades: qualquer coisa vendável deve entrar no carrinho via `adicionarServico`/`adicionarItem`, nunca cobrar por fora.

## Backup

- Automático ao abrir o sistema (`server/src/backup.ts`), uma cópia por dia, mantém 30
- Destino: detecta OneDrive/Google Drive automaticamente; pode forçar com a variável de ambiente `PAPELARIA_BACKUP_DIR`
- Destino típico: `Backups Papelaria Marwan` dentro do OneDrive/Google Drive do computador

## Dados de teste

O banco `server/data/papelaria.db` contém um catálogo de demonstração gerado por
`server/scripts/catalogoDemo.ts` (53 produtos realistas; para rodar de novo:
`npx tsx server/scripts/catalogoDemo.ts` com a API no ar — produtos existentes
são pulados). Há também vendas antigas de teste manual. Esses dados de teste
**nunca chegam à loja**: o pacote de entrega (`node montar-pacote.mjs`) não
inclui `server/data/` — o banco nasce limpo na loja, com as migrações
recriando a carga inicial (4 serviços e configurações). Se um dia esta máquina
de dev virar a máquina da loja, aí sim apagar `server/data/papelaria.db*` com
o servidor parado.

## Quiosque bloqueado (autoatendimento)
- `iniciar-autoatendimento.bat` abre o autoatendimento travado: `quiosque-trava.ahk` (AutoHotkey v2, binário portátil em `server/tools/AutoHotkey64.exe`) bloqueia teclas de escape no sistema inteiro, supervisiona o Chrome `--kiosk` (perfil separado `PapelariaMarwanQuiosque`) e reabre se fechar.
- **Saída: atalho reservado do atendente** — definido na seção de saída de `quiosque-trava.ahk`. Ctrl+Alt+Del é imbloqueável por design do Windows; mitigar com supervisão visual.
- Ao mexer no script: nunca deixar o AHK rodando após testes (teclado da máquina fica preso); para matar só o chrome do quiosque, filtrar processos por `PapelariaMarwanQuiosque` na linha de comando.

## HTTPS local
- O Vite serve em HTTPS se existirem `certs/papelaria.pem` e `certs/papelaria-key.pem` (ignorados pelo git); senão cai para HTTP.
- Gerar/renovar: `server/tools/mkcert.exe -install` (uma vez por computador) e `server/tools/mkcert.exe -cert-file certs/papelaria.pem -key-file certs/papelaria-key.pem localhost 127.0.0.1 ::1 <IP-da-rede> <nome-do-pc>`.
- Se o IP do computador mudar, gere o certificado de novo incluindo o IP novo.
- Celulares/outros PCs precisam instalar a autoridade (`rootCA.pem`, servida em `/certificado-papelaria.crt`) para não ver aviso.
- A API (porta 3001) continua em HTTP; o navegador só fala com ela pelo proxy `/api` do Vite.
