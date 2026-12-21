import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { ErroNegocio, naoEncontrado } from '../erros.js';

export const rotasVendas = Router();

const FORMAS_PAGAMENTO = ['dinheiro', 'cartao_credito', 'cartao_debito', 'pix', 'outro'] as const;

const esquemaItemProduto = z.object({
  tipo: z.literal('produto'),
  embalagemId: z.number().int().positive(),
  quantidade: z.number().int().min(1),
});

const esquemaItemServico = z.object({
  tipo: z.literal('servico'),
  id: z.number().int().positive(),
  quantidade: z.number().int().min(1),
});

const esquemaPagamento = z.object({
  formaPagamento: z.enum(FORMAS_PAGAMENTO),
  valorAplicadoCentavos: z.number().int().min(0),
  valorRecebidoCentavos: z.number().int().min(0).optional(),
});

const esquemaVenda = z.object({
  itens: z.array(z.discriminatedUnion('tipo', [esquemaItemProduto, esquemaItemServico])).min(1, 'A venda precisa ter pelo menos um item.'),
  descontoPercentual: z.number().min(0).max(100).default(0),
  acrescimoPercentual: z.number().min(0).max(100).default(0),
  pagamentos: z.array(esquemaPagamento).min(1, 'Informe pelo menos uma forma de pagamento.'),
  confirmarSemEstoque: z.boolean().default(false),
});

/** Arredonda para o centavo mais próximo, meio centavo para cima. */
function arredondarCentavos(valor: number): number {
  return Math.round(valor);
}

interface LinhaEmbalagem {
  id: number;
  produto_id: number;
  tipo: string;
  quantidade_unidades: number;
  preco_centavos: number;
  ativo: number;
  produto_nome?: string;
  produto_estoque?: number;
  produto_ativo?: number;
}

interface LinhaServico {
  id: number;
  nome: string;
  preco_centavos: number;
  unidade_cobranca: string;
  ativo: number;
}

rotasVendas.post('/', (req, res) => {
  const usuarioId = (req as import('express').Request & { usuario?: { id: number } }).usuario?.id ?? null;
  const dados = esquemaVenda.parse(req.body);

  // 1. Resolver itens com preços e dados atuais do banco — nunca confiar no navegador
  interface ItemResolvido {
    produtoEmbalagemId: number | null;
    servicoId: number | null;
    descricao: string;
    quantidade: number;
    unidadeQuantidade: string;
    unidadesPorEmbalagem: number | null;
    quantidadeEstoqueUnidades: number | null;
    precoUnitarioCentavos: number;
    subtotalCentavos: number;
    produtoId: number | null;
    estoqueDisponivel: number | null;
  }

  const itensResolvidos: ItemResolvido[] = dados.itens.map((item) => {
    if (item.tipo === 'produto') {
      const embalagem = db
        .prepare(
          `SELECT e.*, p.nome AS produto_nome, p.quantidade_estoque_unidades AS produto_estoque, p.ativo AS produto_ativo
           FROM produto_embalagens e JOIN produtos p ON p.id = e.produto_id WHERE e.id = ?`,
        )
        .get(item.embalagemId) as LinhaEmbalagem | undefined;
      if (!embalagem || !embalagem.ativo || !embalagem.produto_ativo) {
        throw new ErroNegocio(400, 'ITEM_INVALIDO', 'Um dos produtos não está disponível para venda.');
      }
      return {
        produtoEmbalagemId: embalagem.id,
        servicoId: null,
        descricao: `${embalagem.produto_nome} (${embalagem.tipo === 'caixa' ? `caixa com ${embalagem.quantidade_unidades}` : 'unidade'})`,
        quantidade: item.quantidade,
        unidadeQuantidade: embalagem.tipo,
        unidadesPorEmbalagem: embalagem.quantidade_unidades,
        quantidadeEstoqueUnidades: item.quantidade * embalagem.quantidade_unidades,
        precoUnitarioCentavos: embalagem.preco_centavos,
        subtotalCentavos: item.quantidade * embalagem.preco_centavos,
        produtoId: embalagem.produto_id,
        estoqueDisponivel: embalagem.produto_estoque ?? 0,
      };
    }

    const servico = db.prepare('SELECT * FROM servicos WHERE id = ?').get(item.id) as LinhaServico | undefined;
    if (!servico || !servico.ativo) {
      throw new ErroNegocio(400, 'ITEM_INVALIDO', 'Um dos serviços não está disponível para venda.');
    }
    return {
      produtoEmbalagemId: null,
      servicoId: servico.id,
      descricao: servico.nome,
      quantidade: item.quantidade,
      unidadeQuantidade: servico.unidade_cobranca,
      unidadesPorEmbalagem: null,
      quantidadeEstoqueUnidades: null,
      precoUnitarioCentavos: servico.preco_centavos,
      subtotalCentavos: item.quantidade * servico.preco_centavos,
      produtoId: null,
      estoqueDisponivel: null,
    };
  });

  // 2. Verificar estoque insuficiente antes de finalizar
  const necessidadePorProduto = new Map<number, { necessario: number; disponivel: number; descricao: string }>();
  for (const item of itensResolvidos) {
    if (item.produtoId === null) continue;
    const atual = necessidadePorProduto.get(item.produtoId) ?? { necessario: 0, disponivel: item.estoqueDisponivel ?? 0, descricao: item.descricao };
    atual.necessario += item.quantidadeEstoqueUnidades ?? 0;
    necessidadePorProduto.set(item.produtoId, atual);
  }

  const insuficientes = [...necessidadePorProduto.entries()].filter(([, n]) => n.necessario > n.disponivel);
  if (insuficientes.length > 0 && !dados.confirmarSemEstoque) {
    const detalhes: Record<string, string> = {};
    for (const [produtoId, n] of insuficientes) {
      detalhes[`produto_${produtoId}`] = `${n.descricao}: precisa de ${n.necessario} unidades, mas só há ${n.disponivel} em estoque.`;
    }
    throw new ErroNegocio(
      409,
      'ESTOQUE_INSUFICIENTE',
      `Estoque insuficiente para ${insuficientes.length === 1 ? 'um produto' : `${insuficientes.length} produtos`}. Confirme se deseja continuar mesmo assim.`,
      detalhes,
    );
  }

  // 3. Calcular totais no backend
  const subtotalItens = itensResolvidos.reduce((soma, item) => soma + item.subtotalCentavos, 0);
  const descontoCentavos = arredondarCentavos((subtotalItens * dados.descontoPercentual) / 100);
  const acrescimoCentavos = arredondarCentavos((subtotalItens * dados.acrescimoPercentual) / 100);
  const total = subtotalItens - descontoCentavos + acrescimoCentavos;

  if (total < 0) {
    throw new ErroNegocio(400, 'TOTAL_INVALIDO', 'O desconto não pode ser maior que o total da venda.');
  }

  // 4. Validar pagamentos contra o total final
  const somaPagamentos = dados.pagamentos.reduce((soma, p) => soma + p.valorAplicadoCentavos, 0);
  if (somaPagamentos !== total) {
    throw new ErroNegocio(
      400,
      'PAGAMENTO_NAO_CONFERE',
      `A soma dos pagamentos não corresponde ao total da venda.`,
      { total: `Total da venda em centavos: ${total}`, pagamentos: `Soma dos pagamentos em centavos: ${somaPagamentos}` },
    );
  }
  for (const pagamento of dados.pagamentos) {
    if (pagamento.formaPagamento === 'dinheiro') {
      if (pagamento.valorRecebidoCentavos === undefined) {
        throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'Informe o valor recebido em dinheiro.', { pagamentos: 'O valor recebido é obrigatório no dinheiro.' });
      }
      if (pagamento.valorRecebidoCentavos < pagamento.valorAplicadoCentavos) {
        throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'O valor recebido em dinheiro é menor que o valor aplicado.', { pagamentos: 'O cliente entregou menos dinheiro que o necessário.' });
      }
    }
  }

  // 5. Gravar tudo em uma única transação — ou tudo confirma, ou tudo desfaz
  const gravarVenda = db.transaction(() => {
    const resultadoVenda = db
      .prepare(
        `INSERT INTO vendas (subtotal_itens_centavos, desconto_percentual, desconto_centavos, acrescimo_percentual, acrescimo_centavos, total_centavos, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(subtotalItens, dados.descontoPercentual, descontoCentavos, dados.acrescimoPercentual, acrescimoCentavos, total, usuarioId);
    const vendaId = resultadoVenda.lastInsertRowid;

    const inserirItem = db.prepare(
      `INSERT INTO itens_venda (venda_id, produto_embalagem_id, servico_id, descricao, quantidade, unidade_quantidade, unidades_por_embalagem, quantidade_estoque_unidades, preco_unitario_centavos, subtotal_centavos)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const reduzirEstoque = db.prepare(
      "UPDATE produtos SET quantidade_estoque_unidades = quantidade_estoque_unidades - ?, atualizado_em = datetime('now', 'localtime') WHERE id = ?",
    );

    for (const item of itensResolvidos) {
      inserirItem.run(
        vendaId,
        item.produtoEmbalagemId,
        item.servicoId,
        item.descricao,
        item.quantidade,
        item.unidadeQuantidade,
        item.unidadesPorEmbalagem,
        item.quantidadeEstoqueUnidades,
        item.precoUnitarioCentavos,
        item.subtotalCentavos,
      );
      if (item.produtoId !== null && item.quantidadeEstoqueUnidades !== null) {
        reduzirEstoque.run(item.quantidadeEstoqueUnidades, item.produtoId);
      }
    }

    const inserirPagamento = db.prepare(
      'INSERT INTO pagamentos_venda (venda_id, forma_pagamento, valor_aplicado_centavos, valor_recebido_centavos, troco_centavos) VALUES (?, ?, ?, ?, ?)',
    );
    for (const pagamento of dados.pagamentos) {
      const troco =
        pagamento.formaPagamento === 'dinheiro' && pagamento.valorRecebidoCentavos !== undefined
          ? pagamento.valorRecebidoCentavos - pagamento.valorAplicadoCentavos
          : null;
      inserirPagamento.run(
        vendaId,
        pagamento.formaPagamento,
        pagamento.valorAplicadoCentavos,
        pagamento.formaPagamento === 'dinheiro' ? pagamento.valorRecebidoCentavos ?? null : null,
        troco,
      );
    }

    return vendaId;
  });

  const vendaId = gravarVenda();
  res.status(201).json(buscarVendaCompleta(vendaId as number));
});

function buscarVendaCompleta(vendaId: number) {
  const venda = db
    .prepare('SELECT v.*, u.nome AS vendedor FROM vendas v LEFT JOIN usuarios u ON u.id = v.usuario_id WHERE v.id = ?')
    .get(vendaId) as Record<string, unknown>;
  const itens = db.prepare('SELECT * FROM itens_venda WHERE venda_id = ?').all(vendaId) as Record<string, unknown>[];
  const pagamentos = db.prepare('SELECT * FROM pagamentos_venda WHERE venda_id = ?').all(vendaId) as Record<string, unknown>[];
  const configuracoes = db.prepare("SELECT chave, valor FROM configuracoes WHERE chave IN ('nome_papelaria', 'telefone_papelaria')").all() as { chave: string; valor: string }[];
  const mapaConfig = Object.fromEntries(configuracoes.map((c) => [c.chave, c.valor]));

  return {
    id: venda.id,
    dataHora: venda.data_hora,
    vendedor: venda.vendedor ?? null,
    subtotalItensCentavos: venda.subtotal_itens_centavos,
    descontoPercentual: venda.desconto_percentual,
    descontoCentavos: venda.desconto_centavos,
    acrescimoPercentual: venda.acrescimo_percentual,
    acrescimoCentavos: venda.acrescimo_centavos,
    totalCentavos: venda.total_centavos,
    papelaria: { nome: mapaConfig['nome_papelaria'] ?? '', telefone: mapaConfig['telefone_papelaria'] ?? '' },
    itens: itens.map((item) => ({
      id: item.id,
      descricao: item.descricao,
      quantidade: item.quantidade,
      unidadeQuantidade: item.unidade_quantidade,
      precoUnitarioCentavos: item.preco_unitario_centavos,
      subtotalCentavos: item.subtotal_centavos,
    })),
    pagamentos: pagamentos.map((pagamento) => ({
      id: pagamento.id,
      formaPagamento: pagamento.forma_pagamento,
      valorAplicadoCentavos: pagamento.valor_aplicado_centavos,
      valorRecebidoCentavos: pagamento.valor_recebido_centavos,
      trocoCentavos: pagamento.troco_centavos,
    })),
  };
}

rotasVendas.get('/', (req, res) => {
  const limite = Math.min(Number(req.query.limite) || 50, 200);
  const pagina = Math.max(Number(req.query.pagina) || 1, 1);
  const deslocamento = (pagina - 1) * limite;

  const vendas = db
    .prepare(
      `SELECT v.id, v.data_hora, v.total_centavos, u.nome AS vendedor
       FROM vendas v LEFT JOIN usuarios u ON u.id = v.usuario_id
       ORDER BY v.data_hora DESC, v.id DESC LIMIT ? OFFSET ?`,
    )
    .all(limite, deslocamento) as { id: number; data_hora: string; total_centavos: number; vendedor: string | null }[];
  const totalRegistros = (db.prepare('SELECT COUNT(*) AS total FROM vendas').get() as { total: number }).total;

  res.json({
    vendas: vendas.map((v) => ({ id: v.id, dataHora: v.data_hora, totalCentavos: v.total_centavos, vendedor: v.vendedor })),
    total: totalRegistros,
    pagina,
    limite,
  });
});

rotasVendas.get('/:id', (req, res) => {
  const existe = db.prepare('SELECT id FROM vendas WHERE id = ?').get(req.params.id);
  if (!existe) throw naoEncontrado('Venda não encontrada.');
  res.json(buscarVendaCompleta(Number(req.params.id)));
});
