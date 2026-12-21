---
name: autoatendimento
description: Entender, alterar ou depurar o autoatendimento da Papelaria Marwan (recebimento de arquivos pelo Google Forms, prévia, pagamento, impressão silenciosa no servidor, modo quiosque)
---

O autoatendimento (`/autoatendimento`) é a única parte do sistema **sem login**: o cliente imprime e paga sozinho. Ele não pode dar acesso a produtos, estoque, relatórios ou preços de venda.

## Fluxo (src/pages/Autoatendimento.tsx)
`inicio` (documento PDF ou imagem) → `arquivo` → `opcoes` → `pagamento` → `imprimindo` → `finalizado` (volta ao início em 15 s).
- **Arquivos só entram pelo formulário do Google** (QR code). A opção de pendrive foi removida de propósito; não reintroduzir.
- Na etapa `arquivo` a tela mostra o QR do link configurado, lista os arquivos recebidos, tem o botão "Verificar arquivos novos" e consulta sozinha a cada 8 s.
- Na etapa `opcoes` o cliente **vê a prévia das páginas** (cinza se preto e branco) antes de pagar; cor e cópias; total = páginas × cópias × preço do serviço (`buscarPrecosImpressao`, `services/impressao.ts`).
- **Seleção de páginas** (`components/impressao/SelecaoPaginas.tsx`, compartilhada com a tela do operador): todas vêm marcadas por padrão; tocar na página alterna (apagada + X vermelho = não imprime). Só aparece quando há mais de 1 página. `totalPaginas` usa o número de selecionadas; `irParaPagamento` e o botão de imprimir bloqueiam com zero selecionadas. O array `selecionadas` é resetado em `recomecar` e a cada arquivo novo.

## Recebimento de arquivos (server/src/recebidosSync.ts)
- O Google Drive para computador sincroniza a pasta de respostas do Forms (ex.: `G:\Meu Drive\<nome do formulário> (File responses)\<nome do campo> (File responses)`); a rotina copia arquivos novos (pdf/jpg/png/webp/gif) para `server/data/recebidos` a cada 20 s.
- `server/data/recebidos-copiados.json` lembra o que já foi copiado, para um arquivo apagado não reaparecer.
- Link do formulário e pasta de origem ficam em `/configuracoes` (tabela `configuracoes`: `formulario_url`, `pasta_origem_recebidos`; a variável `PAPELARIA_PASTA_RECEBIDOS` tem prioridade). `obterPastaOrigem()` está em `rotas/autoatendimento.ts`.
- `DELETE /api/autoatendimento/recebidos/:nome` apaga o arquivo **nas duas pastas** (local e origem do Drive). O nome passa por `caminhoSeguro()` contra path traversal — manter.
- Regra: o arquivo só é apagado **depois da impressão confirmada**; assim a falha permite tentar de novo e o sucesso impede imprimir/cobrar duas vezes.

## Impressão (server/src/impressora.ts)
- O navegador **não** imprime. A tela prepara as páginas (`prepararPaginasParaImpressao`: JPEG, preto e branco real pixel a pixel, cópias repetidas) e envia `POST /api/autoatendimento/imprimir`.
- O servidor monta um PDF A4 com `pdf-lib` e manda para a **impressora padrão do Windows** via `server/tools/SumatraPDF-3.5.2-64.exe -print-to-default -silent`. Nesta máquina: EPSON L3250. Não há popup nenhum.
- Falha real da impressora volta como erro 502 `IMPRESSAO_FALHOU`; a tela mostra "Tentar imprimir de novo" sem nova cobrança e orienta chamar o atendente.
- Limites da rota: até 200 páginas, cada uma < 8 MB (JSON aceita até 80 MB em `index.ts`).
- **Não existe mais impressão pelo navegador em lugar nenhum do sistema** (`window.print` foi erradicado). As telas do operador usam a mesma impressão silenciosa: `POST /api/impressao/paginas` (com login, monta PDF A4 de JPEGs) para documentos/imagens e `POST /api/impressao/pdf` (com login, PDF pronto sem redimensionar) para recibo e fotos 3x4. O servidor só embute JPEG no PDF — `prepararPaginasParaImpressao` reencoda PNG/WebP/GIF para JPEG via canvas; manter isso ao mexer no fluxo.

## Pagamento (src/services/pagamentoMaquininha.ts)
**É apenas uma abstração/stub**: hoje o botão "Pagamento feito — imprimir" confirma manualmente. Caminho planejado: Mercado Pago Point Smart (API de ordens: cria cobrança → maquininha mostra o valor → sistema confirma pela internet; precisa do aparelho, conta e Access Token). Não afirmar ao usuário que o pagamento é real até isso ser implementado.

## Quiosque bloqueado
`iniciar-autoatendimento.bat` agora abre o quiosque **travado** via `quiosque-trava.ahk` (AutoHotkey v2, executável portátil em `server/tools/AutoHotkey64.exe`):
- Chrome `--kiosk` em `https://localhost:5173/autoatendimento` com **perfil separado** (`--user-data-dir=%LOCALAPPDATA%\PapelariaMarwanQuiosque`) — obrigatório: sem isso o `--kiosk` é ignorado quando o atendente já está com o Chrome comum aberto.
- O script AHK bloqueia no sistema inteiro: teclas Windows, Alt+Tab, Alt+F4, Ctrl+W/N/T, F11/F12, Ctrl+Shift+Esc, devtools, recarregar, zoom etc.
- Um vigilante reabre o Chrome em ~2 s se ele fechar por acidente/falha.
- **Saída só pelo atalho reservado do atendente**, que fecha o quiosque e libera as teclas. A combinação e a troca do atalho ficam na seção de saída de `quiosque-trava.ahk`.
- Limitações honestas: **Ctrl+Alt+Del é impossível de bloquear** (trava de hardware do Windows); a tela de segurança continua acessível para quem souber — mitigar com supervisão visual do balcão. Em Windows Home (esta máquina) não existe Assigned Access/Shell Launcher, então esta é a solução máxima disponível sem trocar a edição do Windows.
- Armadilha ao testar automação: hotkeys só disparam para input injetado com `SendLevel(1)+`; teclado físico sempre dispara.
- Ao depurar o script, NUNCA deixar o AHK rodando ao final (teclas da máquina ficam bloqueadas); o diálogo de erro/warning do AHK pausa o script — warning de "global variable never assigned" indica variável inexistente (ex.: `A_LocalAppData` não existe na v2; usar `EnvGet("LOCALAPPDATA")`).
- Teste de regressão: abrir o script, matar o chrome quiosque (filtrar processos por `PapelariaMarwanQuiosque` na linha de comando) e conferir reabertura; enviar o atalho de saída e conferir que AHK e chrome encerram. Nunca usar taskkill genérico em chrome.exe (o Chrome do atendente morreria junto).

## Para testar sem cliente real
Copie um PDF para a pasta de origem, aguarde ~20 s, confira em `server/data/recebidos`, chame o DELETE e confirme que sumiu das duas pastas. Limpe os arquivos de teste depois.
