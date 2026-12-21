import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { naoEncontrado } from '../erros.js';

export const rotasServicos = Router();

const UNIDADES_COBRANCA = ['pagina', 'folha', 'unidade', 'arquivo', 'copia'] as const;

const esquemaServico = z.object({
  nome: z.string().trim().min(1, 'Informe o nome do serviço.'),
  descricao: z.string().trim().optional(),
  precoCentavos: z.number().int('O preço deve ser um número inteiro de centavos.').min(0, 'O preço não pode ser negativo.'),
  unidadeCobranca: z.enum(UNIDADES_COBRANCA),
});

const esquemaEdicaoServico = esquemaServico.partial().extend({
  ativo: z.boolean().optional(),
});

interface LinhaServico {
  id: number;
  nome: string;
  descricao: string | null;
  preco_centavos: number;
  unidade_cobranca: string;
  ativo: number;
}

function paraJson(linha: LinhaServico) {
  return {
    id: linha.id,
    nome: linha.nome,
    descricao: linha.descricao,
    precoCentavos: linha.preco_centavos,
    unidadeCobranca: linha.unidade_cobranca,
    ativo: linha.ativo === 1,
  };
}

rotasServicos.get('/', (_req, res) => {
  const linhas = db.prepare('SELECT * FROM servicos ORDER BY nome').all() as LinhaServico[];
  res.json(linhas.map(paraJson));
});

rotasServicos.get('/:id', (req, res) => {
  const linha = db.prepare('SELECT * FROM servicos WHERE id = ?').get(req.params.id) as LinhaServico | undefined;
  if (!linha) throw naoEncontrado('Serviço não encontrado.');
  res.json(paraJson(linha));
});

rotasServicos.post('/', (req, res) => {
  const dados = esquemaServico.parse(req.body);
  const resultado = db
    .prepare('INSERT INTO servicos (nome, descricao, preco_centavos, unidade_cobranca) VALUES (?, ?, ?, ?)')
    .run(dados.nome, dados.descricao ?? null, dados.precoCentavos, dados.unidadeCobranca);
  const linha = db.prepare('SELECT * FROM servicos WHERE id = ?').get(resultado.lastInsertRowid) as LinhaServico;
  res.status(201).json(paraJson(linha));
});

rotasServicos.patch('/:id', (req, res) => {
  const existente = db.prepare('SELECT * FROM servicos WHERE id = ?').get(req.params.id) as LinhaServico | undefined;
  if (!existente) throw naoEncontrado('Serviço não encontrado.');

  const dados = esquemaEdicaoServico.parse(req.body);

  db.prepare(
    `UPDATE servicos SET
      nome = ?,
      descricao = ?,
      preco_centavos = ?,
      unidade_cobranca = ?,
      ativo = ?,
      atualizado_em = datetime('now', 'localtime')
    WHERE id = ?`,
  ).run(
    dados.nome ?? existente.nome,
    dados.descricao !== undefined ? dados.descricao : existente.descricao,
    dados.precoCentavos ?? existente.preco_centavos,
    dados.unidadeCobranca ?? existente.unidade_cobranca,
    dados.ativo === undefined ? existente.ativo : dados.ativo ? 1 : 0,
    req.params.id,
  );

  const linha = db.prepare('SELECT * FROM servicos WHERE id = ?').get(req.params.id) as LinhaServico;
  res.json(paraJson(linha));
});
