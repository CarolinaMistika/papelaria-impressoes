import { Router, json as expressJson } from 'express';
import { z } from 'zod';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from '../db.js';
import { ErroNegocio, naoEncontrado } from '../erros.js';

const diretorioServidor = path.dirname(fileURLToPath(import.meta.url));
const expressJsonFotos = expressJson({ limit: '10mb' });

export const rotasProdutos = Router();

const esquemaEmbalagem = z.object({
  tipo: z.enum(['unidade', 'caixa']),
  quantidadeUnidades: z.number().int().min(1).optional(),
  precoCentavos: z.number().int().min(0, 'O preço não pode ser negativo.'),
  codigoBarras: z.string().trim().min(1).optional(),
});

const esquemaProduto = z.object({
  nome: z.string().trim().min(1, 'Informe o nome do produto.'),
  descricao: z.string().trim().optional(),
  categoriaId: z.number().int().positive().nullish(),
  fornecedorId: z.number().int().positive().nullish(),
  estoqueMinimoUnidades: z.number().int().min(0).default(0),
  embalagens: z.array(esquemaEmbalagem).min(1, 'Informe pelo menos a embalagem de unidade.'),
});

const esquemaEdicaoProduto = z.object({
  nome: z.string().trim().min(1, 'Informe o nome do produto.').optional(),
  descricao: z.string().trim().nullish(),
  categoriaId: z.number().int().positive().nullish(),
  fornecedorId: z.number().int().positive().nullish(),
  estoqueMinimoUnidades: z.number().int().min(0).optional(),
  ativo: z.boolean().optional(),
});

const esquemaEdicaoEmbalagem = z.object({
  quantidadeUnidades: z.number().int().min(1).optional(),
  precoCentavos: z.number().int().min(0).optional(),
  codigoBarras: z.string().trim().min(1).nullish(),
  ativo: z.boolean().optional(),
});

const esquemaEntrada = z.object({
  embalagemId: z.number().int().positive(),
  quantidade: z.number().int().min(1, 'A quantidade deve ser maior que zero.'),
});

const esquemaAjuste = z.object({
  embalagemId: z.number().int().positive(),
  quantidade: z.number().int().min(1, 'A quantidade deve ser maior que zero.'),
  direcao: z.enum(['aumentar', 'diminuir']),
  observacao: z.string().trim().optional(),
});

interface LinhaProduto {
  id: number;
  nome: string;
  descricao: string | null;
  categoria_id: number | null;
  fornecedor_id: number | null;
  quantidade_estoque_unidades: number;
  estoque_minimo_unidades: number;
  ativo: number;
  foto: string | null;
  categoria_nome?: string | null;
  fornecedor_nome?: string | null;
}

interface LinhaEmbalagem {
  id: number;
  produto_id: number;
  tipo: string;
  quantidade_unidades: number;
  preco_centavos: number;
  codigo_barras: string | null;
  ativo: number;
}

function embalagemParaJson(linha: LinhaEmbalagem) {
  return {
    id: linha.id,
    tipo: linha.tipo,
    quantidadeUnidades: linha.quantidade_unidades,
    precoCentavos: linha.preco_centavos,
    codigoBarras: linha.codigo_barras,
    ativo: linha.ativo === 1,
  };
}

function produtoParaJson(linha: LinhaProduto, embalagens: LinhaEmbalagem[]) {
  return {
    id: linha.id,
    nome: linha.nome,
    descricao: linha.descricao,
    categoriaId: linha.categoria_id,
    categoriaNome: linha.categoria_nome ?? null,
    fornecedorId: linha.fornecedor_id,
    fornecedorNome: linha.fornecedor_nome ?? null,
    quantidadeEstoqueUnidades: linha.quantidade_estoque_unidades,
    estoqueMinimoUnidades: linha.estoque_minimo_unidades,
    estoqueBaixo: linha.quantidade_estoque_unidades <= linha.estoque_minimo_unidades,
    ativo: linha.ativo === 1,
    fotoUrl: linha.foto ? `/api/fotos/${linha.foto}` : null,
    embalagens: embalagens.map(embalagemParaJson),
  };
}

function buscarEmbalagens(produtoIds: number[]): Map<number, LinhaEmbalagem[]> {
  const mapa = new Map<number, LinhaEmbalagem[]>();
  if (produtoIds.length === 0) return mapa;
  const marcadores = produtoIds.map(() => '?').join(',');
  const linhas = db
    .prepare(`SELECT * FROM produto_embalagens WHERE produto_id IN (${marcadores}) ORDER BY tipo`)
    .all(...produtoIds) as LinhaEmbalagem[];
  for (const linha of linhas) {
    const lista = mapa.get(linha.produto_id) ?? [];
    lista.push(linha);
    mapa.set(linha.produto_id, lista);
  }
  return mapa;
}

function validarRegrasEmbalagem(embalagem: z.infer<typeof esquemaEmbalagem>): void {
  if (embalagem.tipo === 'unidade' && embalagem.quantidadeUnidades !== undefined && embalagem.quantidadeUnidades !== 1) {
    throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'A unidade sempre vale 1.', { embalagens: 'A embalagem de unidade deve ter quantidade 1.' });
  }
  if (embalagem.tipo === 'caixa') {
    if (!embalagem.quantidadeUnidades || embalagem.quantidadeUnidades < 2) {
      throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'Informe quantas unidades tem a caixa.', { embalagens: 'A caixa deve ter pelo menos 2 unidades.' });
    }
  }
}

function validarEmbalagens(embalagens: z.infer<typeof esquemaEmbalagem>[]): void {
  const tipos = embalagens.map((e) => e.tipo);
  if (new Set(tipos).size !== tipos.length) {
    throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'Não repita o mesmo tipo de embalagem.', { embalagens: 'Só pode existir uma unidade e uma caixa por produto.' });
  }
  const unidade = embalagens.find((e) => e.tipo === 'unidade');
  if (!unidade) {
    throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'Informe o preço da unidade.', { embalagens: 'A venda por unidade é obrigatória.' });
  }
  for (const embalagem of embalagens) {
    validarRegrasEmbalagem(embalagem);
  }
}

const SELECAO_PRODUTO = `
  SELECT p.*, c.nome AS categoria_nome, f.nome AS fornecedor_nome
  FROM produtos p
  LEFT JOIN categorias c ON c.id = p.categoria_id
  LEFT JOIN fornecedores f ON f.id = p.fornecedor_id
`;

rotasProdutos.get('/', (req, res) => {
  const { busca, categoriaId, codigoBarras } = req.query as Record<string, string | undefined>;

  // Busca por código de barras: identifica a embalagem dona do código.
  // Resposta mantém o mesmo formato paginado da listagem, com no máximo um item.
  if (codigoBarras) {
    const embalagem = db
      .prepare('SELECT * FROM produto_embalagens WHERE codigo_barras = ?')
      .get(codigoBarras.trim()) as LinhaEmbalagem | undefined;
    if (!embalagem) {
      res.json({ produtos: [], total: 0, pagina: 1, limite: 1 });
      return;
    }
    const produto = db.prepare(`${SELECAO_PRODUTO} WHERE p.id = ?`).get(embalagem.produto_id) as LinhaProduto;
    const resultado = produtoParaJson(produto, [embalagem]);
    res.json({ produtos: [{ ...resultado, embalagemEncontradaId: embalagem.id }], total: 1, pagina: 1, limite: 1 });
    return;
  }

  const condicoes: string[] = ['p.ativo = 1'];
  const parametros: (string | number)[] = [];

  if (busca) {
    condicoes.push('p.nome LIKE ?');
    parametros.push(`%${busca.trim()}%`);
  }
  if (categoriaId) {
    condicoes.push('p.categoria_id = ?');
    parametros.push(Number(categoriaId));
  }

  const total = (db.prepare(`SELECT COUNT(*) as n FROM produtos p WHERE ${condicoes.join(' AND ')}`).get(...parametros) as { n: number }).n;

  const limite = Math.min(Number(req.query.limite) || 20, 100);
  const pagina = Math.max(Number(req.query.pagina) || 1, 1);
  const deslocamento = (pagina - 1) * limite;

  const linhas = db
    .prepare(`${SELECAO_PRODUTO} WHERE ${condicoes.join(' AND ')} ORDER BY p.nome LIMIT ? OFFSET ?`)
    .all(...parametros, limite, deslocamento) as LinhaProduto[];

  const mapaEmbalagens = buscarEmbalagens(linhas.map((l) => l.id));
  const produtos = linhas.map((linha) => produtoParaJson(linha, mapaEmbalagens.get(linha.id) ?? []));
  res.json({ produtos, total, pagina, limite });
});

rotasProdutos.get('/:id', (req, res) => {
  const linha = db.prepare(`${SELECAO_PRODUTO} WHERE p.id = ?`).get(req.params.id) as LinhaProduto | undefined;
  if (!linha) throw naoEncontrado('Produto não encontrado.');
  const embalagens = db.prepare('SELECT * FROM produto_embalagens WHERE produto_id = ? ORDER BY tipo').all(req.params.id) as LinhaEmbalagem[];
  res.json(produtoParaJson(linha, embalagens));
});

rotasProdutos.post('/', (req, res) => {
  const dados = esquemaProduto.parse(req.body);
  validarEmbalagens(dados.embalagens);

  const criar = db.transaction(() => {
    const resultado = db
      .prepare('INSERT INTO produtos (nome, descricao, categoria_id, fornecedor_id, estoque_minimo_unidades) VALUES (?, ?, ?, ?, ?)')
      .run(dados.nome, dados.descricao ?? null, dados.categoriaId ?? null, dados.fornecedorId ?? null, dados.estoqueMinimoUnidades);
    const produtoId = resultado.lastInsertRowid;

    const inserirEmbalagem = db.prepare(
      'INSERT INTO produto_embalagens (produto_id, tipo, quantidade_unidades, preco_centavos, codigo_barras) VALUES (?, ?, ?, ?, ?)',
    );
    for (const embalagem of dados.embalagens) {
      inserirEmbalagem.run(
        produtoId,
        embalagem.tipo,
        embalagem.tipo === 'unidade' ? 1 : embalagem.quantidadeUnidades!,
        embalagem.precoCentavos,
        embalagem.codigoBarras ?? null,
      );
    }
    return produtoId;
  });

  const produtoId = criar();
  const linha = db.prepare(`${SELECAO_PRODUTO} WHERE p.id = ?`).get(produtoId) as LinhaProduto;
  const embalagens = db.prepare('SELECT * FROM produto_embalagens WHERE produto_id = ? ORDER BY tipo').all(produtoId) as LinhaEmbalagem[];
  res.status(201).json(produtoParaJson(linha, embalagens));
});

rotasProdutos.patch('/:id', (req, res) => {
  const existente = db.prepare('SELECT * FROM produtos WHERE id = ?').get(req.params.id) as LinhaProduto | undefined;
  if (!existente) throw naoEncontrado('Produto não encontrado.');

  const dados = esquemaEdicaoProduto.parse(req.body);
  db.prepare(
    `UPDATE produtos SET
      nome = ?, descricao = ?, categoria_id = ?, fornecedor_id = ?,
      estoque_minimo_unidades = ?, ativo = ?, atualizado_em = datetime('now', 'localtime')
    WHERE id = ?`,
  ).run(
    dados.nome ?? existente.nome,
    dados.descricao !== undefined ? dados.descricao : existente.descricao,
    dados.categoriaId !== undefined ? dados.categoriaId : existente.categoria_id,
    dados.fornecedorId !== undefined ? dados.fornecedorId : existente.fornecedor_id,
    dados.estoqueMinimoUnidades ?? existente.estoque_minimo_unidades,
    dados.ativo === undefined ? existente.ativo : dados.ativo ? 1 : 0,
    req.params.id,
  );

  const linha = db.prepare(`${SELECAO_PRODUTO} WHERE p.id = ?`).get(req.params.id) as LinhaProduto;
  const embalagens = db.prepare('SELECT * FROM produto_embalagens WHERE produto_id = ? ORDER BY tipo').all(req.params.id) as LinhaEmbalagem[];
  res.json(produtoParaJson(linha, embalagens));
});

rotasProdutos.patch('/:id/embalagens/:embalagemId', (req, res) => {
  const embalagem = db
    .prepare('SELECT * FROM produto_embalagens WHERE id = ? AND produto_id = ?')
    .get(req.params.embalagemId, req.params.id) as LinhaEmbalagem | undefined;
  if (!embalagem) throw naoEncontrado('Embalagem não encontrada.');

  const dados = esquemaEdicaoEmbalagem.parse(req.body);
  if (embalagem.tipo === 'unidade' && dados.quantidadeUnidades !== undefined && dados.quantidadeUnidades !== 1) {
    throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'A unidade sempre vale 1.', { embalagens: 'A embalagem de unidade deve ter quantidade 1.' });
  }
  if (embalagem.tipo === 'caixa' && dados.quantidadeUnidades !== undefined && dados.quantidadeUnidades < 2) {
    throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'A caixa deve ter pelo menos 2 unidades.', { embalagens: 'A caixa deve ter pelo menos 2 unidades.' });
  }

  db.prepare(
    `UPDATE produto_embalagens SET
      quantidade_unidades = ?, preco_centavos = ?, codigo_barras = ?, ativo = ?,
      atualizado_em = datetime('now', 'localtime')
    WHERE id = ?`,
  ).run(
    dados.quantidadeUnidades ?? embalagem.quantidade_unidades,
    dados.precoCentavos ?? embalagem.preco_centavos,
    dados.codigoBarras !== undefined ? dados.codigoBarras : embalagem.codigo_barras,
    dados.ativo === undefined ? embalagem.ativo : dados.ativo ? 1 : 0,
    req.params.embalagemId,
  );

  const linha = db.prepare('SELECT * FROM produto_embalagens WHERE id = ?').get(req.params.embalagemId) as LinhaEmbalagem;
  res.json(embalagemParaJson(linha));
});

rotasProdutos.post('/:id/embalagens', (req, res) => {
  const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(req.params.id) as LinhaProduto | undefined;
  if (!produto) throw naoEncontrado('Produto não encontrado.');

  const dados = esquemaEmbalagem.parse(req.body);
  validarRegrasEmbalagem(dados);

  const resultado = db
    .prepare('INSERT INTO produto_embalagens (produto_id, tipo, quantidade_unidades, preco_centavos, codigo_barras) VALUES (?, ?, ?, ?, ?)')
    .run(req.params.id, dados.tipo, dados.tipo === 'unidade' ? 1 : dados.quantidadeUnidades!, dados.precoCentavos, dados.codigoBarras ?? null);

  const linha = db.prepare('SELECT * FROM produto_embalagens WHERE id = ?').get(resultado.lastInsertRowid) as LinhaEmbalagem;
  res.status(201).json(embalagemParaJson(linha));
});

function registrarMovimentacao(
  produtoId: number,
  embalagemId: number,
  tipo: 'entrada' | 'ajuste_manual',
  quantidadeInformada: number,
  unidadesMovimentadas: number,
  observacao?: string,
): LinhaProduto {
  const embalagem = db
    .prepare('SELECT * FROM produto_embalagens WHERE id = ? AND produto_id = ?')
    .get(embalagemId, produtoId) as LinhaEmbalagem | undefined;
  if (!embalagem) throw naoEncontrado('Embalagem não encontrada para este produto.');

  const executar = db.transaction(() => {
    db.prepare('UPDATE produtos SET quantidade_estoque_unidades = quantidade_estoque_unidades + ?, atualizado_em = datetime(\'now\', \'localtime\') WHERE id = ?')
      .run(unidadesMovimentadas, produtoId);
    const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(produtoId) as LinhaProduto;
    db.prepare(
      `INSERT INTO movimentacoes_estoque (produto_id, produto_embalagem_id, tipo, quantidade_informada, unidades_movimentadas, saldo_apos_unidades, observacao)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(produtoId, embalagemId, tipo, quantidadeInformada, unidadesMovimentadas, produto.quantidade_estoque_unidades, observacao ?? null);
    return produto;
  });

  return executar();
}

rotasProdutos.post('/:id/entradas-estoque', (req, res) => {
  const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(req.params.id) as LinhaProduto | undefined;
  if (!produto) throw naoEncontrado('Produto não encontrado.');

  const dados = esquemaEntrada.parse(req.body);
  const embalagem = db.prepare('SELECT * FROM produto_embalagens WHERE id = ?').get(dados.embalagemId) as LinhaEmbalagem | undefined;
  if (!embalagem) throw naoEncontrado('Embalagem não encontrada.');

  const unidades = dados.quantidade * embalagem.quantidade_unidades;
  const produtoAtualizado = registrarMovimentacao(Number(req.params.id), dados.embalagemId, 'entrada', dados.quantidade, unidades);
  res.json({ quantidadeEstoqueUnidades: produtoAtualizado.quantidade_estoque_unidades, unidadesAdicionadas: unidades });
});

rotasProdutos.post('/:id/ajustes-estoque', (req, res) => {
  const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(req.params.id) as LinhaProduto | undefined;
  if (!produto) throw naoEncontrado('Produto não encontrado.');

  const dados = esquemaAjuste.parse(req.body);
  const embalagem = db.prepare('SELECT * FROM produto_embalagens WHERE id = ?').get(dados.embalagemId) as LinhaEmbalagem | undefined;
  if (!embalagem) throw naoEncontrado('Embalagem não encontrada.');

  const unidadesBase = dados.quantidade * embalagem.quantidade_unidades;
  const unidades = dados.direcao === 'aumentar' ? unidadesBase : -unidadesBase;
  const produtoAtualizado = registrarMovimentacao(Number(req.params.id), dados.embalagemId, 'ajuste_manual', dados.quantidade, unidades, dados.observacao);
  res.json({ quantidadeEstoqueUnidades: produtoAtualizado.quantidade_estoque_unidades, unidadesMovimentadas: unidades });
});

rotasProdutos.get('/:id/movimentacoes-estoque', (req, res) => {
  const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(req.params.id) as LinhaProduto | undefined;
  if (!produto) throw naoEncontrado('Produto não encontrado.');

  const linhas = db
    .prepare(
      `SELECT m.*, e.tipo AS embalagem_tipo, e.quantidade_unidades AS embalagem_quantidade_unidades
       FROM movimentacoes_estoque m
       LEFT JOIN produto_embalagens e ON e.id = m.produto_embalagem_id
       WHERE m.produto_id = ?
       ORDER BY m.criado_em DESC, m.id DESC
       LIMIT 100`,
    )
    .all(req.params.id) as {
    id: number;
    tipo: string;
    quantidade_informada: number;
    unidades_movimentadas: number;
    saldo_apos_unidades: number;
    observacao: string | null;
    criado_em: string;
    embalagem_tipo: string | null;
  }[];

  res.json(
    linhas.map((linha) => ({
      id: linha.id,
      tipo: linha.tipo,
      quantidadeInformada: linha.quantidade_informada,
      embalagemTipo: linha.embalagem_tipo,
      unidadesMovimentadas: linha.unidades_movimentadas,
      saldoAposUnidades: linha.saldo_apos_unidades,
      observacao: linha.observacao,
      criadoEm: linha.criado_em,
    })),
  );
});

// ---- Fotos do produto ----
// Upload em base64 no corpo JSON (imagens já redimensionadas pelo navegador),
// o que evita multipart e dependências nativas. Limite de 10 MB só nesta rota.

const TIPOS_IMAGEM: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export const PASTA_FOTOS = path.resolve(diretorioServidor, '..', '..', 'data', 'fotos');
mkdirSync(PASTA_FOTOS, { recursive: true });

function removerArquivoFoto(nomeArquivo: string | null): void {
  if (!nomeArquivo) return;
  const caminho = path.join(PASTA_FOTOS, path.basename(nomeArquivo));
  if (existsSync(caminho)) unlinkSync(caminho);
}

rotasProdutos.post('/:id/foto', expressJsonFotos, (req, res) => {
  const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(req.params.id) as LinhaProduto | undefined;
  if (!produto) throw naoEncontrado('Produto não encontrado.');

  const dados = z.object({ imagemBase64: z.string().min(1, 'Envie a imagem.') }).parse(req.body);
  const correspondencia = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(dados.imagemBase64);
  if (!correspondencia) {
    throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'A imagem enviada é inválida.', { foto: 'Formato de imagem inválido.' });
  }
  const tipoMime = correspondencia[1].toLowerCase();
  const extensao = TIPOS_IMAGEM[tipoMime];
  if (!extensao) {
    throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'Tipo de imagem não aceito.', { foto: 'Use imagem JPEG, PNG, WebP ou GIF.' });
  }

  const conteudo = Buffer.from(correspondencia[2], 'base64');
  if (conteudo.length === 0) {
    throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'A imagem enviada está vazia.', { foto: 'A imagem está vazia.' });
  }

  removerArquivoFoto(produto.foto);
  const nomeArquivo = `produto-${produto.id}-${Date.now()}${extensao}`;
  writeFileSync(path.join(PASTA_FOTOS, nomeArquivo), conteudo);
  db.prepare('UPDATE produtos SET foto = ?, atualizado_em = datetime(\'now\', \'localtime\') WHERE id = ?').run(nomeArquivo, produto.id);
  res.json({ fotoUrl: `/api/fotos/${nomeArquivo}` });
});

rotasProdutos.delete('/:id/foto', (req, res) => {
  const produto = db.prepare('SELECT * FROM produtos WHERE id = ?').get(req.params.id) as LinhaProduto | undefined;
  if (!produto) throw naoEncontrado('Produto não encontrado.');
  removerArquivoFoto(produto.foto);
  db.prepare('UPDATE produtos SET foto = NULL, atualizado_em = datetime(\'now\', \'localtime\') WHERE id = ?').run(produto.id);
  res.json({ fotoUrl: null });
});
