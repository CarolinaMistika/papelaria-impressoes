# Papelaria Marwan

Sistema de caixa e gestão para a loja, feito para ser **acessível para pessoas
que não sabem ler**: toda tela tem o botão **Ouvir tela**, que lê o conteúdo em
voz alta, e toda ação importante tem resposta falada em português.

Roda na rede local da loja, sem depender de internet: o servidor Express entrega
o sistema inteiro (páginas + API) numa única porta, em HTTPS local.

## Telas

| Entrada | Início |
| --- | --- |
| ![Login](docs/telas/01-login.png) | ![Início](docs/telas/02-inicio.png) |

| Nova venda | Produtos |
| --- | --- |
| ![Nova venda](docs/telas/03-nova-venda.png) | ![Produtos](docs/telas/04-produtos.png) |

| Impressão de arquivos | Fotos 3x4 |
| --- | --- |
| ![Impressão de arquivos](docs/telas/06-impressao-arquivos.png) | ![Fotos 3x4](docs/telas/08-fotos-3x4.png) |

| Histórico de vendas | Recibo |
| --- | --- |
| ![Histórico de vendas](docs/telas/09-historico-vendas.png) | ![Recibo](docs/telas/10-recibo.png) |

| Relatórios | Autoatendimento (quiosque) |
| --- | --- |
| ![Relatórios](docs/telas/11-relatorios.png) | ![Autoatendimento](docs/telas/13-autoatendimento.png) |

## O que o sistema faz

- **Vendas** — carrinho global com produtos e serviços, desconto/acréscimo,
  pagamento dividido em até duas formas e recibo direto na impressora.
- **Produtos e estoque** — cadastro com foto, código de barras, categorias,
  fornecedores, preço por unidade e por caixa, alerta de estoque baixo.
- **Impressão** — arquivos PDF e imagens vão direto para a impressora do
  servidor, sem janela do navegador. O serviço entra no carrinho sozinho,
  só depois de a impressora aceitar o trabalho.
- **Fotos 3x4** — a foto sai com medida exata na folha, direto na impressora.
- **Autoatendimento** — quiosque travado para o cliente imprimir sozinho:
  envia os arquivos pelo Google Forms, vê a prévia, paga e imprime.
- **Relatórios** — vendas por período e lista de estoque baixo.
- **Segurança** — usuários com senha + autenticador (2FA offline), código de
  recuperação e bloqueio após tentativas erradas.
- **Backup** — cópia automática do banco todos os dias, direto para a pasta
  do OneDrive/Google Drive.
- **Cores do sistema** — o administrador personaliza as cores por função,
  com validação de contraste.

## Stack

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4
- **Backend:** Express + TypeScript em `server/`
- **Banco:** SQLite (`better-sqlite3`), migrações numeradas em `server/src/db.ts`

## Rodando em desenvolvimento

```bash
npm install
npm run dev:all   # frontend (5173) + backend (3001) juntos
```

Outros comandos:

```bash
npm run lint              # ESLint
npx tsc -b                # typecheck do frontend
npm run typecheck:server  # typecheck do backend
npm run build             # build de produção
```

Em modo produção (com `dist/` buildado), o próprio servidor Express serve o
frontend e a API na mesma porta — é assim que o sistema roda na loja.

## Entrega para a loja

```bash
node montar-pacote.mjs
```

Gera em `distribuicao/` um zip autossuficiente (Node portátil + dependências +
build + scripts): na loja basta descompactar e dar duplo clique em
`iniciar-papelaria.bat`. Não precisa de npm nem de internet.

## Documentação

As regras de negócio completas estão no SDD: [`docs/SDD.md`](docs/SDD.md).
