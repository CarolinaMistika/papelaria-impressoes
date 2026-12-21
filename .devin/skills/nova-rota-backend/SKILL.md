---
name: nova-rota-backend
description: Adicionar rota de API, migração de banco ou regra de negócio no backend Express + SQLite da Papelaria Marwan
argument-hint: "<o que a rota/migração deve fazer>"
---

Backend: Express + TypeScript em `server/src/`, SQLite com `better-sqlite3` **v11** (não atualizar: v13 dá segfault no Node 22.11). Regras de negócio estão em `docs/SDD.md` — **não invente regras**; pergunte ao usuário.

## Rota nova
1. Criar `server/src/rotas/<nome>.ts` exportando um `Router` (modelo: `servicos.ts`, `vendas.ts`).
2. Validar a entrada com **zod** (`schema.parse(req.body)`); erros do zod e `ErroNegocio` viram resposta padronizada em `server/src/erros.ts` (`{codigo, mensagem, detalhes?}`). Mensagens em português simples, porque o frontend as fala em voz alta. Helpers: `naoEncontrado()`, `validacaoFalhou()`, `new ErroNegocio(status, codigo, mensagem)`.
3. Registrar em `server/src/index.ts` com `app.use('/api/<nome>', rotas)`.
4. **Login é exigido por padrão em tudo sob `/api`.** Só abra exceção em `caminhoLivre()` (index.ts) se o cliente do autoatendimento realmente precisar (hoje: `/api/saude`, `/api/auth/*`, `/api/autoatendimento*`, `/api/fotos/*`, `GET /api/servicos`, `GET /api/configuracoes/autoatendimento`, `GET /api/configuracoes/tema`). Para exigir admin use `exigirAdmin` (`server/src/autenticacao.ts`). O usuário logado fica em `req.usuario`.
5. Operações com várias escritas: `db.transaction(() => {...})()`.

## Migração de banco
- Adicionar um **novo** item ao array `migracoes` em `server/src/db.ts` (próxima `versao`). **Nunca editar migração já aplicada.**
- Datas no padrão `datetime('now', 'localtime')`; textos de busca com `COLLATE NOCASE`; produtos/categorias/fornecedores/usuários nunca são excluídos, só `ativo = 0`.

## Regras fixas do domínio
- Dinheiro sempre em **centavos inteiros**; arredondamento de percentuais é feito no backend.
- Estoque sempre na **menor unidade**; caixas convertem automaticamente (`unidades_por_embalagem`). Venda sem estoque exige `confirmarSemEstoque`.
- Preço e dados do item vêm **do banco**, nunca do navegador.
- Venda finalizada não pode ser alterada nem cancelada; pagamento deve fechar exatamente o total (dinheiro usa `valorRecebido`/troco).
- Listagens grandes são paginadas (`GET /api/produtos` → `{produtos,total,pagina,limite}`, 12 por página; busca por código de barras devolve array simples).

## Testar a rota
Siga `verificar-e-commitar` (seção "Testar API"). Resumo: o servidor roda com `tsx watch` (espere ~3 s após editar), a API exige cookie de sessão, e testes devem usar um arquivo `.mjs` com `fetch` — nunca `curl` com JSON/barra invertida no shell (o escape corrompe o corpo e gera falso erro 500).
