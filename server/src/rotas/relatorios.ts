import { Router } from 'express';
import { db } from '../db.js';

export const rotasRelatorios = Router();

/**
 * Relatório de vendas por período (SDD 5.9).
 * inicio/fim no formato AAAA-MM-DD; padrão: hoje.
 */
rotasRelatorios.get('/vendas', (req, res) => {
  const hoje = new Date().toLocaleDateString('en-CA'); // AAAA-MM-DD no fuso local
  const inicio = typeof req.query.inicio === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.inicio) ? req.query.inicio : hoje;
  const fim = typeof req.query.fim === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fim) ? req.query.fim : inicio;

  const resumo = db
    .prepare(
      `SELECT COUNT(*) AS quantidade_vendas, COALESCE(SUM(total_centavos), 0) AS total_centavos
       FROM vendas WHERE date(data_hora) BETWEEN date(?) AND date(?)`,
    )
    .get(inicio, fim) as { quantidade_vendas: number; total_centavos: number };

  const porFormaPagamento = db
    .prepare(
      `SELECT p.forma_pagamento, COALESCE(SUM(p.valor_aplicado_centavos), 0) AS total_centavos, COUNT(DISTINCT p.venda_id) AS quantidade_vendas
       FROM pagamentos_venda p
       JOIN vendas v ON v.id = p.venda_id
       WHERE date(v.data_hora) BETWEEN date(?) AND date(?)
       GROUP BY p.forma_pagamento
       ORDER BY total_centavos DESC`,
    )
    .all(inicio, fim) as { forma_pagamento: string; total_centavos: number; quantidade_vendas: number }[];

  res.json({
    inicio,
    fim,
    quantidadeVendas: resumo.quantidade_vendas,
    totalCentavos: resumo.total_centavos,
    porFormaPagamento: porFormaPagamento.map((linha) => ({
      formaPagamento: linha.forma_pagamento,
      totalCentavos: linha.total_centavos,
      quantidadeVendas: linha.quantidade_vendas,
    })),
  });
});

/** Produtos com estoque igual ou inferior ao mínimo (SDD 5.9). */
rotasRelatorios.get('/estoque-baixo', (_req, res) => {
  const linhas = db
    .prepare(
      `SELECT p.id, p.nome, p.quantidade_estoque_unidades, p.estoque_minimo_unidades, c.nome AS categoria_nome
       FROM produtos p
       LEFT JOIN categorias c ON c.id = p.categoria_id
       WHERE p.ativo = 1 AND p.quantidade_estoque_unidades <= p.estoque_minimo_unidades
       ORDER BY p.quantidade_estoque_unidades, p.nome`,
    )
    .all() as {
    id: number;
    nome: string;
    quantidade_estoque_unidades: number;
    estoque_minimo_unidades: number;
    categoria_nome: string | null;
  }[];

  res.json(
    linhas.map((linha) => ({
      id: linha.id,
      nome: linha.nome,
      categoriaNome: linha.categoria_nome,
      quantidadeEstoqueUnidades: linha.quantidade_estoque_unidades,
      estoqueMinimoUnidades: linha.estoque_minimo_unidades,
    })),
  );
});
