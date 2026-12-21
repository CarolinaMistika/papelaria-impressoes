import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { naoEncontrado } from '../erros.js';

interface LinhaCadastroSimples {
  id: number;
  nome: string;
  ativo: number;
}

function paraJson(linha: LinhaCadastroSimples) {
  return { id: linha.id, nome: linha.nome, ativo: linha.ativo === 1 };
}

/**
 * Gera as rotas de cadastros auxiliares com estrutura idêntica:
 * categorias e fornecedores (SDD 5.7).
 * Suporta criar, listar, editar nome e ativar/desativar — sem exclusão.
 */
export function criarRotasCadastroSimples(tabela: 'categorias' | 'fornecedores', nomeEntidade: string): Router {
  const rotas = Router();

  const esquemaCriacao = z.object({
    nome: z.string().trim().min(1, `Informe o nome ${nomeEntidade}.`),
  });

  const esquemaEdicao = z.object({
    nome: z.string().trim().min(1, `Informe o nome ${nomeEntidade}.`).optional(),
    ativo: z.boolean().optional(),
  });

  rotas.get('/', (req, res) => {
    const somenteAtivos = req.query.ativos === 'true';
    const sql = somenteAtivos
      ? `SELECT * FROM ${tabela} WHERE ativo = 1 ORDER BY nome`
      : `SELECT * FROM ${tabela} ORDER BY ativo DESC, nome`;
    const linhas = db.prepare(sql).all() as LinhaCadastroSimples[];
    res.json(linhas.map(paraJson));
  });

  rotas.post('/', (req, res) => {
    const dados = esquemaCriacao.parse(req.body);
    const resultado = db.prepare(`INSERT INTO ${tabela} (nome) VALUES (?)`).run(dados.nome);
    const linha = db.prepare(`SELECT * FROM ${tabela} WHERE id = ?`).get(resultado.lastInsertRowid) as LinhaCadastroSimples;
    res.status(201).json(paraJson(linha));
  });

  rotas.patch('/:id', (req, res) => {
    const existente = db.prepare(`SELECT * FROM ${tabela} WHERE id = ?`).get(req.params.id) as LinhaCadastroSimples | undefined;
    if (!existente) throw naoEncontrado(`${nomeEntidade} não encontrado(a).`);

    const dados = esquemaEdicao.parse(req.body);
    db.prepare(
      `UPDATE ${tabela} SET nome = ?, ativo = ?, atualizado_em = datetime('now', 'localtime') WHERE id = ?`,
    ).run(
      dados.nome ?? existente.nome,
      dados.ativo === undefined ? existente.ativo : dados.ativo ? 1 : 0,
      req.params.id,
    );

    const linha = db.prepare(`SELECT * FROM ${tabela} WHERE id = ?`).get(req.params.id) as LinhaCadastroSimples;
    res.json(paraJson(linha));
  });

  return rotas;
}
