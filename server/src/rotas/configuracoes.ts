import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { exigirAdmin } from '../autenticacao.js';

export const rotasConfiguracoes = Router();

/** Dados da papelaria exibidos no recibo (SDD 9.7). */
rotasConfiguracoes.get('/papelaria', (_req, res) => {
  const linhas = db.prepare("SELECT chave, valor FROM configuracoes WHERE chave IN ('nome_papelaria', 'telefone_papelaria')").all() as {
    chave: string;
    valor: string;
  }[];
  const mapa = Object.fromEntries(linhas.map((l) => [l.chave, l.valor]));
  res.json({
    nome: mapa['nome_papelaria'] ?? '',
    telefone: mapa['telefone_papelaria'] ?? '',
  });
});

const esquemaPapelaria = z.object({
  nome: z.string().trim().min(1, 'Informe o nome da papelaria.'),
  telefone: z.string().trim().min(1, 'Informe o telefone da papelaria.'),
});

rotasConfiguracoes.put('/papelaria', (req, res) => {
  const dados = esquemaPapelaria.parse(req.body);
  const atualizar = db.transaction(() => {
    db.prepare('INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run('nome_papelaria', dados.nome);
    db.prepare('INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run('telefone_papelaria', dados.telefone);
  });
  atualizar();
  res.json(dados);
});

/** Configurações do autoatendimento: link do formulário e pasta de origem. */
rotasConfiguracoes.get('/autoatendimento', (_req, res) => {
  const linhas = db.prepare("SELECT chave, valor FROM configuracoes WHERE chave IN ('formulario_url', 'pasta_origem_recebidos')").all() as {
    chave: string;
    valor: string;
  }[];
  const mapa = Object.fromEntries(linhas.map((l) => [l.chave, l.valor]));
  res.json({
    formularioUrl: mapa['formulario_url'] ?? '',
    pastaOrigem: process.env.PAPELARIA_PASTA_RECEBIDOS ?? mapa['pasta_origem_recebidos'] ?? '',
  });
});

const esquemaAutoatendimento = z.object({
  formularioUrl: z.string().trim(),
  pastaOrigem: z.string().trim(),
});

rotasConfiguracoes.put('/autoatendimento', (req, res) => {
  const dados = esquemaAutoatendimento.parse(req.body);
  const gravar = db.prepare('INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor');
  const atualizar = db.transaction(() => {
    gravar.run('formulario_url', dados.formularioUrl);
    gravar.run('pasta_origem_recebidos', dados.pastaOrigem);
  });
  atualizar();
  res.json(dados);
});

/** Cores do sistema por função (primaria, sucesso, perigo, aviso). Cor nula = padrão. */
const PAPEIS_COR = ['primaria', 'sucesso', 'perigo', 'aviso'] as const;
const corOpcional = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida.').nullable();
const esquemaTema = z.object({
  cores: z.object({
    primaria: corOpcional,
    sucesso: corOpcional,
    perigo: corOpcional,
    aviso: corOpcional,
  }),
});

rotasConfiguracoes.get('/tema', (_req, res) => {
  const linha = db.prepare("SELECT valor FROM configuracoes WHERE chave = 'tema_cores'").get() as { valor: string } | undefined;
  const padrao = Object.fromEntries(PAPEIS_COR.map((p) => [p, null]));
  try {
    res.json({ cores: { ...padrao, ...(linha ? JSON.parse(linha.valor) : {}) } });
  } catch {
    res.json({ cores: padrao });
  }
});

rotasConfiguracoes.put('/tema', exigirAdmin, (req, res) => {
  const dados = esquemaTema.parse(req.body);
  db.prepare("INSERT INTO configuracoes (chave, valor) VALUES ('tema_cores', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").run(JSON.stringify(dados.cores));
  res.json(dados);
});
