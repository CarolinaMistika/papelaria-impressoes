import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const diretorioServidor = path.dirname(fileURLToPath(import.meta.url));
const diretorioDados = path.resolve(diretorioServidor, '..', 'data');
mkdirSync(diretorioDados, { recursive: true });

export const caminhoBanco = process.env.PAPELARIA_DB ?? path.join(diretorioDados, 'papelaria.db');

export const db = new Database(caminhoBanco);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

interface Migracao {
  versao: number;
  nome: string;
  sql: string;
}

/**
 * Migrações numeradas e em ordem. Nunca editar uma migração já aplicada;
 * correções devem virar uma nova migração.
 */
const migracoes: Migracao[] = [
  {
    versao: 1,
    nome: 'esquema-inicial',
    sql: `
      CREATE TABLE categorias (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL UNIQUE COLLATE NOCASE,
        ativo INTEGER NOT NULL DEFAULT 1,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE fornecedores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL UNIQUE COLLATE NOCASE,
        ativo INTEGER NOT NULL DEFAULT 1,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE produtos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        descricao TEXT,
        categoria_id INTEGER REFERENCES categorias(id),
        fornecedor_id INTEGER REFERENCES fornecedores(id),
        quantidade_estoque_unidades INTEGER NOT NULL DEFAULT 0,
        estoque_minimo_unidades INTEGER NOT NULL DEFAULT 0,
        ativo INTEGER NOT NULL DEFAULT 1,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE produto_embalagens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        produto_id INTEGER NOT NULL REFERENCES produtos(id),
        tipo TEXT NOT NULL CHECK (tipo IN ('unidade', 'caixa')),
        quantidade_unidades INTEGER NOT NULL CHECK (quantidade_unidades >= 1),
        preco_centavos INTEGER NOT NULL CHECK (preco_centavos >= 0),
        codigo_barras TEXT UNIQUE,
        ativo INTEGER NOT NULL DEFAULT 1,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        UNIQUE (produto_id, tipo)
      );

      CREATE TABLE servicos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL UNIQUE COLLATE NOCASE,
        descricao TEXT,
        preco_centavos INTEGER NOT NULL CHECK (preco_centavos >= 0),
        unidade_cobranca TEXT NOT NULL CHECK (unidade_cobranca IN ('pagina', 'folha', 'unidade', 'arquivo', 'copia')),
        ativo INTEGER NOT NULL DEFAULT 1,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE vendas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        data_hora TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        subtotal_itens_centavos INTEGER NOT NULL,
        desconto_percentual REAL NOT NULL DEFAULT 0,
        desconto_centavos INTEGER NOT NULL DEFAULT 0,
        acrescimo_percentual REAL NOT NULL DEFAULT 0,
        acrescimo_centavos INTEGER NOT NULL DEFAULT 0,
        total_centavos INTEGER NOT NULL,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE itens_venda (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        venda_id INTEGER NOT NULL REFERENCES vendas(id),
        produto_embalagem_id INTEGER REFERENCES produto_embalagens(id),
        servico_id INTEGER REFERENCES servicos(id),
        descricao TEXT NOT NULL,
        quantidade INTEGER NOT NULL CHECK (quantidade >= 1),
        unidade_quantidade TEXT NOT NULL,
        unidades_por_embalagem INTEGER,
        quantidade_estoque_unidades INTEGER,
        preco_unitario_centavos INTEGER NOT NULL,
        subtotal_centavos INTEGER NOT NULL,
        CHECK (
          (produto_embalagem_id IS NOT NULL AND servico_id IS NULL)
          OR (produto_embalagem_id IS NULL AND servico_id IS NOT NULL)
        )
      );

      CREATE TABLE pagamentos_venda (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        venda_id INTEGER NOT NULL REFERENCES vendas(id),
        forma_pagamento TEXT NOT NULL CHECK (forma_pagamento IN ('dinheiro', 'cartao_credito', 'cartao_debito', 'pix', 'outro')),
        valor_aplicado_centavos INTEGER NOT NULL CHECK (valor_aplicado_centavos >= 0),
        valor_recebido_centavos INTEGER,
        troco_centavos INTEGER,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE movimentacoes_estoque (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        produto_id INTEGER NOT NULL REFERENCES produtos(id),
        produto_embalagem_id INTEGER REFERENCES produto_embalagens(id),
        tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'ajuste_manual')),
        quantidade_informada INTEGER NOT NULL,
        unidades_movimentadas INTEGER NOT NULL,
        saldo_apos_unidades INTEGER NOT NULL,
        observacao TEXT,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE configuracoes (
        chave TEXT PRIMARY KEY,
        valor TEXT NOT NULL
      );

      CREATE INDEX idx_embalagens_codigo_barras ON produto_embalagens(codigo_barras);
      CREATE INDEX idx_itens_venda_venda ON itens_venda(venda_id);
      CREATE INDEX idx_pagamentos_venda ON pagamentos_venda(venda_id);
      CREATE INDEX idx_movimentacoes_produto ON movimentacoes_estoque(produto_id);
      CREATE INDEX idx_vendas_data_hora ON vendas(data_hora);
    `,
  },
  {
    versao: 2,
    nome: 'carga-inicial',
    sql: `
      INSERT INTO servicos (nome, descricao, preco_centavos, unidade_cobranca) VALUES
        ('Impressão colorida', 'Impressão em cores, cobrada por página', 300, 'pagina'),
        ('Impressão preto e branco', 'Impressão em preto e branco, cobrada por página', 150, 'pagina'),
        ('Digitalização', 'Digitalização de documentos, cobrada por página', 100, 'pagina'),
        ('Foto 3x4', 'Fotos tamanho 3x4, cobradas por folha', 1500, 'folha');

      INSERT INTO configuracoes (chave, valor) VALUES
        ('nome_papelaria', 'Papelaria Marwan'),
        ('telefone_papelaria', '(85) 9 9999-0000');
    `,
  },
  {
    versao: 3,
    nome: 'foto-do-produto',
    sql: `
      ALTER TABLE produtos ADD COLUMN foto TEXT;
    `,
  },
  {
    versao: 4,
    nome: 'usuarios-e-autenticacao',
    sql: `
      CREATE TABLE usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        nome_usuario TEXT NOT NULL UNIQUE COLLATE NOCASE,
        senha_hash TEXT NOT NULL,
        papel TEXT NOT NULL DEFAULT 'operador' CHECK (papel IN ('admin', 'operador')),
        totp_secreto TEXT,
        codigo_recuperacao_hash TEXT,
        ativo INTEGER NOT NULL DEFAULT 1,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE sessoes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token_hash TEXT NOT NULL UNIQUE,
        usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
        expira_em TEXT NOT NULL,
        criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE INDEX idx_sessoes_token ON sessoes(token_hash);
      CREATE INDEX idx_sessoes_usuario ON sessoes(usuario_id);

      ALTER TABLE vendas ADD COLUMN usuario_id INTEGER REFERENCES usuarios(id);
    `,
  },
  {
    versao: 5,
    nome: 'limite-de-tentativas-e-confirmacao-do-autenticador',
    sql: `
      ALTER TABLE usuarios ADD COLUMN totp_pendente TEXT;

      CREATE TABLE tentativas_login (
        chave TEXT PRIMARY KEY,
        falhas INTEGER NOT NULL DEFAULT 0,
        bloqueado_ate TEXT
      );
    `,
  },
];

export function executarMigracoes(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS migracoes_aplicadas (
      versao INTEGER PRIMARY KEY,
      nome TEXT NOT NULL,
      aplicada_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  const aplicadas = new Set(
    (db.prepare('SELECT versao FROM migracoes_aplicadas').all() as { versao: number }[]).map((m) => m.versao),
  );

  for (const migracao of migracoes) {
    if (aplicadas.has(migracao.versao)) continue;
    const aplicar = db.transaction(() => {
      db.exec(migracao.sql);
      db.prepare('INSERT INTO migracoes_aplicadas (versao, nome) VALUES (?, ?)').run(migracao.versao, migracao.nome);
    });
    aplicar();
    console.log(`Migração ${migracao.versao} (${migracao.nome}) aplicada.`);
  }
}
