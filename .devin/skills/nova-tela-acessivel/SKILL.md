---
name: nova-tela-acessivel
description: Criar ou alterar uma tela (página React) da Papelaria Marwan seguindo os padrões de acessibilidade por voz e o design system
argument-hint: "<nome da tela e o que ela faz>"
---

O público do sistema inclui pessoas que **não sabem ler**. Toda tela nova precisa seguir estes padrões. Antes de escrever, leia uma tela parecida (ex.: `src/pages/Servicos.tsx`, `src/pages/Configuracoes.tsx`) e imite.

## Estrutura da página
- `src/pages/<Nome>.tsx` com `export default function <Nome>()`.
- Layout: `<main className="px-4 py-6 lg:px-8">` > `div.mx-auto.max-w-3xl.flex.flex-col.gap-6` (o fundo e o menu lateral vêm do layout).
- Cabeçalho: `<CabecalhoPagina titulo descricao icone resumo />` (`src/components/ui/`) — ícone Lucide, título, descrição curta e o botão "Ouvir tela" com o `resumo` falado. Não escreva `h1` nem `BotaoOuvirTela` à mão nas telas internas.
- **Não crie botão "Voltar ao início"**: o menu lateral já leva a qualquer tela. Só use "Voltar" para um passo anterior específico (ex.: voltar à lista de produtos).
- Cartões de seção: `rounded-2xl border border-gray-200 bg-white p-6 shadow-sm` (ou o componente `Card`). Cartões de navegação: `CartaoAcao` (usado na tela inicial e no menu de Impressão).
- **Tela densa de operação** (caixa, várias ações por minuto): use duas colunas em desktop — entrada de itens à esquerda, resumo/confirmação fixo à direita. Referência: `src/pages/NovaVenda.tsx` (`grid lg:grid-cols-[minmax(0,1fr)_400px]`, coluna direita `lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto`, contêiner `max-w-7xl`). Em celular empilha naturalmente. Total em destaque: barra `bg-blue-700` com texto branco grande. Seções opcionais/raras podem ficar em `<details className="group">` com `<summary>` + `ChevronDown` `group-open:rotate-180`.

## Componentes (nunca usar HTML cru no lugar deles)
- `Button` (`variante`: primario | secundario | perigo), `Input` (`rotulo`, fala o rótulo ao focar e tem botão de ouvir), `Select` (`rotulo`, `opcoes=[{valor, rotulo}]`), `Card` — todos em `src/components/ui/`.
- `BotaoOuvir texto="..." rotulo="..."` ao lado de textos/itens de lista importantes.
- **Cor do botão = função** (regras em `src/components/ui/Button.tsx`): `primario` azul (ação principal/navegação), `sucesso` verde (salvar, confirmar, finalizar, imprimir, ativar), `aviso` âmbar (atenção sem apagar: vender sem estoque, redefinir senha, desbloquear), `perigo` vermelho (desativar, remover, reduzir), `secundario` cinza (voltar, cancelar, editar, paginar). Não escolha cor por estética e não use cores cruas como `bg-blue-700` em botões novos — use `Button variante`.
- Alvos de toque grandes, foco visível (`focus-visible:ring-4`), contraste alto, **somente Tailwind**.

## Voz e feedback
- Toda fala passa por `falar()` de `src/services/fala.ts` (cancela a fala anterior e respeita o interruptor global de leitura). Nunca usar `speechSynthesis` direto.
- Dinheiro falado: `falarDinheiro(centavos)`; exibido: `formatarDinheiro(centavos)` (`services/formatacao.ts`).
- Toda ação importante (salvar, erro, mudança de etapa) deve ser **falada** e também anunciada com `anunciar()` (`services/anuncios.ts`, região aria-live).
- Mensagens sempre em português simples; erros da API vêm em `FalhaApi.erro.mensagem` (`services/api.ts`) e já estão prontos para falar.
- Botões de áudio extras devem sumir quando a leitura está desligada: `useLeituraVoz()` (`services/useLeituraVoz.ts`).

## Carrinho de compras global
- `useCarrinho()` (`src/services/carrinho.tsx`) é o carrinho da venda em andamento, compartilhado por todas as telas e persistente na aba. **Qualquer coisa vendável que a tela produza** (impressão, foto 3x4, digitalização encomendada etc.) entra com `adicionarServico(servico, quantidade)` — nunca deixe a cobrança só falada/manual.
- O painel de finalização (`src/components/carrinho/PainelCarrinho.tsx`) já existe: não recrie carrinho, pagamento nem botão de finalizar em tela nova. Ele aparece na coluna direita da Nova venda e no painel deslizante do menu lateral.
- Ao adicionar algo ao carrinho, fale e anuncie o que entrou e o total parcial, ex.: `"12 páginas de impressão preto e branco adicionadas ao carrinho, total X."`

## Dados e rotas
- Dados sempre via `api.get/post/put/patch/delete` de `src/services/api.ts` (já trata 401 → `/login`). O caminho precisa começar com `/api` (um `/servicos` sem o prefixo cai no Vite e falha em silêncio — já foi bug na tela de Fotos).
- Registrar a rota em `src/App.tsx`. Por padrão envolver em `<ProtecaoRotas>`; só o autoatendimento, login e recuperar-senha são livres.
- `ProtecaoRotas` já coloca o **menu lateral** (`src/components/LayoutSistema.tsx`) em toda tela interna, exceto `/` e `/configurar-autenticador`. Para a tela aparecer no menu, adicione um item em `GRUPOS` (use `somenteAdmin` quando couber). Não crie menu próprio nas páginas.
- Páginas internas não definem fundo próprio nem `min-h-screen` (o layout já cuida disso).
- **Tema**: as cores das funções são trocáveis pelo administrador em `/aparencia`, e isso funciona recolorindo as escalas `blue`/`green`/`yellow`/`red` do Tailwind (`src/services/tema.ts`). Por isso use essas escalas conforme a função (azul = principal, verde = sucesso, âmbar = atenção, vermelho = perigo) e não use essas cores para outro significado.
- Dinheiro em centavos inteiros; nunca calcular regra de negócio no navegador — o backend é a fonte da verdade.

## Antes de terminar
Rode a skill `verificar-e-commitar`.
