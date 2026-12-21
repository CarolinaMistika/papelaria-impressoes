/**
 * Carga de catálogo de demonstração: categorias, fornecedores e produtos
 * realistas de papelaria, com venda por unidade e/ou caixa, códigos de
 * barras e entradas de estoque (que ficam registradas no histórico).
 *
 * Uso: npx tsx server/scripts/catalogoDemo.ts  (com a API rodando)
 */

const API = process.env.API_BASE ?? 'http://localhost:3001/api';

interface Embalagem {
  id: number;
  tipo: 'unidade' | 'caixa';
  quantidadeUnidades: number;
  precoCentavos: number;
}

interface ProdutoCriado {
  id: number;
  nome: string;
  embalagens: Embalagem[];
}

async function apiGet<T>(caminho: string): Promise<T> {
  const res = await fetch(`${API}${caminho}`);
  if (!res.ok) throw new Error(`GET ${caminho} falhou: ${res.status}`);
  return res.json() as Promise<T>;
}

async function apiPost<T>(caminho: string, corpo: unknown): Promise<T> {
  const res = await fetch(`${API}${caminho}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  const dados = await res.json();
  if (!res.ok) throw new Error(`POST ${caminho} falhou: ${JSON.stringify(dados)}`);
  return dados as T;
}

/** Gera códigos de barras únicos de 13 dígitos para a demonstração. */
let sequenciaCodigo = 1;
function codigoBarras(): string {
  return `789${String(sequenciaCodigo++).padStart(10, '0')}`;
}

interface ProdutoDemo {
  nome: string;
  descricao?: string;
  categoria: string;
  fornecedor: string;
  estoqueMinimo: number;
  precoUnidade: number; // centavos
  caixa?: { quantidadeUnidades: number; precoCentavos: number };
  entrada: { caixas?: number; unidades?: number };
}

const CATEGORIAS = ['Escolar', 'Escritório', 'Papéis', 'Arte e desenho', 'Mochilas e acessórios'];
const FORNECEDORES = ['Tilibra Atacado', 'Faber-Castell Distribuidora', 'BIC do Brasil', 'Papelaria União'];

const PRODUTOS: ProdutoDemo[] = [
  // ---- Escolar ----
  { nome: 'Caderno universitário 10 matérias', categoria: 'Escolar', fornecedor: 'Tilibra Atacado', estoqueMinimo: 10, precoUnidade: 2490, entrada: { unidades: 25 } },
  { nome: 'Caderno universitário 1 matéria', categoria: 'Escolar', fornecedor: 'Tilibra Atacado', estoqueMinimo: 10, precoUnidade: 1290, caixa: { quantidadeUnidades: 5, precoCentavos: 5990 }, entrada: { caixas: 4 } },
  { nome: 'Caderno de brochura 48 folhas', categoria: 'Escolar', fornecedor: 'Tilibra Atacado', estoqueMinimo: 15, precoUnidade: 850, caixa: { quantidadeUnidades: 10, precoCentavos: 7990 }, entrada: { caixas: 3 } },
  { nome: 'Lápis preto nº 2', categoria: 'Escolar', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 24, precoUnidade: 150, caixa: { quantidadeUnidades: 12, precoCentavos: 1500 }, entrada: { caixas: 6 } },
  { nome: 'Lápis de cor 12 cores', categoria: 'Escolar', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 6, precoUnidade: 1290, caixa: { quantidadeUnidades: 6, precoCentavos: 7200 }, entrada: { caixas: 3 } },
  { nome: 'Caneta esferográfica azul', categoria: 'Escolar', fornecedor: 'BIC do Brasil', estoqueMinimo: 30, precoUnidade: 200, caixa: { quantidadeUnidades: 50, precoCentavos: 8500 }, entrada: { caixas: 3 } },
  { nome: 'Caneta esferográfica preta', categoria: 'Escolar', fornecedor: 'BIC do Brasil', estoqueMinimo: 30, precoUnidade: 200, caixa: { quantidadeUnidades: 50, precoCentavos: 8500 }, entrada: { caixas: 3 } },
  { nome: 'Caneta esferográfica vermelha', categoria: 'Escolar', fornecedor: 'BIC do Brasil', estoqueMinimo: 20, precoUnidade: 200, caixa: { quantidadeUnidades: 50, precoCentavos: 8500 }, entrada: { caixas: 2 } },
  { nome: 'Borracha branca', categoria: 'Escolar', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 15, precoUnidade: 300, caixa: { quantidadeUnidades: 20, precoCentavos: 5000 }, entrada: { caixas: 2 } },
  { nome: 'Apontador simples', categoria: 'Escolar', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 12, precoUnidade: 250, caixa: { quantidadeUnidades: 24, precoCentavos: 4800 }, entrada: { caixas: 2 } },
  { nome: 'Apontador com depósito', categoria: 'Escolar', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 5, precoUnidade: 590, entrada: { unidades: 15 } },
  { nome: 'Régua 30 cm', categoria: 'Escolar', fornecedor: 'Papelaria União', estoqueMinimo: 6, precoUnidade: 450, caixa: { quantidadeUnidades: 12, precoCentavos: 4500 }, entrada: { caixas: 1, unidades: 5 } },
  { nome: 'Jogo de esquadros', categoria: 'Escolar', fornecedor: 'Papelaria União', estoqueMinimo: 4, precoUnidade: 790, entrada: { unidades: 8 } },
  { nome: 'Compasso escolar', categoria: 'Escolar', fornecedor: 'Papelaria União', estoqueMinimo: 3, precoUnidade: 990, entrada: { unidades: 6 } },
  { nome: 'Tesoura escolar sem ponta', categoria: 'Escolar', fornecedor: 'Papelaria União', estoqueMinimo: 6, precoUnidade: 650, caixa: { quantidadeUnidades: 12, precoCentavos: 6600 }, entrada: { caixas: 1 } },
  { nome: 'Cola branca 90 g', categoria: 'Escolar', fornecedor: 'Papelaria União', estoqueMinimo: 8, precoUnidade: 550, caixa: { quantidadeUnidades: 12, precoCentavos: 5800 }, entrada: { caixas: 2 } },
  { nome: 'Cola em bastão 20 g', categoria: 'Escolar', fornecedor: 'Papelaria União', estoqueMinimo: 8, precoUnidade: 690, caixa: { quantidadeUnidades: 10, precoCentavos: 6200 }, entrada: { caixas: 2 } },
  { nome: 'Marca-texto amarelo', categoria: 'Escolar', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 8, precoUnidade: 450, caixa: { quantidadeUnidades: 12, precoCentavos: 4800 }, entrada: { caixas: 1 } },
  { nome: 'Kit marca-texto 6 cores', categoria: 'Escolar', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 4, precoUnidade: 2290, entrada: { unidades: 10 } },
  { nome: 'Corretivo em fita', categoria: 'Escolar', fornecedor: 'Papelaria União', estoqueMinimo: 6, precoUnidade: 890, caixa: { quantidadeUnidades: 10, precoCentavos: 7900 }, entrada: { caixas: 1 } },
  { nome: 'Corretivo líquido', categoria: 'Escolar', fornecedor: 'Papelaria União', estoqueMinimo: 4, precoUnidade: 650, entrada: { unidades: 2 } }, // estoque baixo de propósito

  // ---- Papéis ----
  { nome: 'Resma de papel A4 branco 500 folhas', categoria: 'Papéis', fornecedor: 'Papelaria União', estoqueMinimo: 10, precoUnidade: 2790, caixa: { quantidadeUnidades: 5, precoCentavos: 13500 }, entrada: { caixas: 5 } },
  { nome: 'Papel A4 colorido pacote com 50 folhas', categoria: 'Papéis', fornecedor: 'Papelaria União', estoqueMinimo: 6, precoUnidade: 1490, entrada: { unidades: 12 } },
  { nome: 'Papel cartão branco pacote com 20 folhas', categoria: 'Papéis', fornecedor: 'Papelaria União', estoqueMinimo: 5, precoUnidade: 1290, entrada: { unidades: 10 } },
  { nome: 'Cartolina branca', categoria: 'Papéis', fornecedor: 'Papelaria União', estoqueMinimo: 20, precoUnidade: 250, caixa: { quantidadeUnidades: 50, precoCentavos: 10000 }, entrada: { caixas: 1 } },
  { nome: 'Papel crepom', categoria: 'Papéis', fornecedor: 'Papelaria União', estoqueMinimo: 5, precoUnidade: 400, entrada: { unidades: 12 } },
  { nome: 'Bloco de notas adesivas', categoria: 'Papéis', fornecedor: 'Papelaria União', estoqueMinimo: 6, precoUnidade: 990, caixa: { quantidadeUnidades: 12, precoCentavos: 10000 }, entrada: { caixas: 1 } },

  // ---- Escritório ----
  { nome: 'Clipes para papel caixa com 100', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 5, precoUnidade: 500, caixa: { quantidadeUnidades: 10, precoCentavos: 4500 }, entrada: { caixas: 1, unidades: 3 } },
  { nome: 'Grampeador pequeno', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 3, precoUnidade: 1290, entrada: { unidades: 8 } },
  { nome: 'Grampeador grande', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 2, precoUnidade: 2990, entrada: { unidades: 4 } },
  { nome: 'Grampos caixa com 1000', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 6, precoUnidade: 690, caixa: { quantidadeUnidades: 10, precoCentavos: 6200 }, entrada: { caixas: 2 } },
  { nome: 'Furador de papel', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 2, precoUnidade: 1890, entrada: { unidades: 5 } },
  { nome: 'Fita adesiva transparente', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 6, precoUnidade: 450, caixa: { quantidadeUnidades: 12, precoCentavos: 4800 }, entrada: { caixas: 1 } },
  { nome: 'Fita adesiva larga para empacotamento', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 3, precoUnidade: 1290, entrada: { unidades: 6 } },
  { nome: 'Tesoura de escritório', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 3, precoUnidade: 990, entrada: { unidades: 6 } },
  { nome: 'Elástico de dinheiro pacote', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 4, precoUnidade: 790, entrada: { unidades: 10 } },
  { nome: 'Pasta catálogo', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 4, precoUnidade: 890, entrada: { unidades: 8 } },
  { nome: 'Pasta com elástico', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 4, precoUnidade: 690, entrada: { unidades: 10 } },
  { nome: 'Envelope branco carta', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 50, precoUnidade: 50, caixa: { quantidadeUnidades: 100, precoCentavos: 4000 }, entrada: { caixas: 2 } },
  { nome: 'Envelope pardo A4', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 30, precoUnidade: 100, caixa: { quantidadeUnidades: 50, precoCentavos: 4200 }, entrada: { caixas: 1 } },
  { nome: 'Calculadora básica', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 2, precoUnidade: 2490, entrada: { unidades: 5 } },
  { nome: 'Tinta para carimbo', categoria: 'Escritório', fornecedor: 'Papelaria União', estoqueMinimo: 2, precoUnidade: 1190, entrada: { unidades: 1 } }, // estoque baixo de propósito

  // ---- Arte e desenho ----
  { nome: 'Giz de cera 12 cores', categoria: 'Arte e desenho', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 6, precoUnidade: 890, caixa: { quantidadeUnidades: 10, precoCentavos: 7900 }, entrada: { caixas: 1 } },
  { nome: 'Tinta guache kit 6 cores', categoria: 'Arte e desenho', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 4, precoUnidade: 1990, entrada: { unidades: 8 } },
  { nome: 'Kit de pincéis', categoria: 'Arte e desenho', fornecedor: 'Faber-Castell Distribuidora', estoqueMinimo: 4, precoUnidade: 1290, entrada: { unidades: 6 } },
  { nome: 'Bloco de desenho A4', categoria: 'Arte e desenho', fornecedor: 'Tilibra Atacado', estoqueMinimo: 5, precoUnidade: 1490, entrada: { unidades: 10 } },
  { nome: 'Massa de modelar', categoria: 'Arte e desenho', fornecedor: 'Papelaria União', estoqueMinimo: 4, precoUnidade: 990, entrada: { unidades: 8 } },
  { nome: 'Folha de EVA', categoria: 'Arte e desenho', fornecedor: 'Papelaria União', estoqueMinimo: 20, precoUnidade: 200, caixa: { quantidadeUnidades: 10, precoCentavos: 1800 }, entrada: { caixas: 4 } },
  { nome: 'Glitter colorido', categoria: 'Arte e desenho', fornecedor: 'Papelaria União', estoqueMinimo: 4, precoUnidade: 690, entrada: { unidades: 6 } },

  // ---- Mochilas e acessórios ----
  { nome: 'Mochila escolar', categoria: 'Mochilas e acessórios', fornecedor: 'Papelaria União', estoqueMinimo: 2, precoUnidade: 12990, entrada: { unidades: 6 } },
  { nome: 'Estojo simples', categoria: 'Mochilas e acessórios', fornecedor: 'Papelaria União', estoqueMinimo: 4, precoUnidade: 1590, entrada: { unidades: 10 } },
  { nome: 'Estojo duplo', categoria: 'Mochilas e acessórios', fornecedor: 'Papelaria União', estoqueMinimo: 3, precoUnidade: 2490, entrada: { unidades: 6 } },
  { nome: 'Lancheira térmica', categoria: 'Mochilas e acessórios', fornecedor: 'Papelaria União', estoqueMinimo: 2, precoUnidade: 4990, entrada: { unidades: 4 } },
];

async function garantirCadastroSimples(tipo: 'categorias' | 'fornecedores', nomes: string[]): Promise<Map<string, number>> {
  const existentes = await apiGet<{ id: number; nome: string }[]>(`/${tipo}`);
  const mapa = new Map(existentes.map((e) => [e.nome.toLowerCase(), e.id]));
  for (const nome of nomes) {
    if (!mapa.has(nome.toLowerCase())) {
      const criado = await apiPost<{ id: number }>(`/${tipo}`, { nome });
      mapa.set(nome.toLowerCase(), criado.id);
      console.log(`+ ${tipo.slice(0, -1)} criado: ${nome}`);
    }
  }
  return mapa;
}

async function main() {
  const saude = await apiGet<{ status: string }>('/saude').catch(() => null);
  if (!saude) {
    console.error('A API não está respondendo. Rode npm run dev:all antes.');
    process.exit(1);
  }

  const produtosExistentes = await apiGet<{ produtos: { nome: string }[] }>('/produtos?limite=100');
  const nomesExistentes = new Set(produtosExistentes.produtos.map((p) => p.nome.toLowerCase()));

  const categorias = await garantirCadastroSimples('categorias', CATEGORIAS);
  const fornecedores = await garantirCadastroSimples('fornecedores', FORNECEDORES);

  let criados = 0;
  let pulados = 0;

  for (const p of PRODUTOS) {
    if (nomesExistentes.has(p.nome.toLowerCase())) {
      pulados++;
      continue;
    }

    const embalagens = [
      { tipo: 'unidade', quantidadeUnidades: 1, precoCentavos: p.precoUnidade, codigoBarras: codigoBarras() },
    ];
    if (p.caixa) {
      embalagens.push({
        tipo: 'caixa',
        quantidadeUnidades: p.caixa.quantidadeUnidades,
        precoCentavos: p.caixa.precoCentavos,
        codigoBarras: codigoBarras(),
      } as never);
    }

    const produto = await apiPost<ProdutoCriado>('/produtos', {
      nome: p.nome,
      descricao: p.descricao,
      categoriaId: categorias.get(p.categoria.toLowerCase()),
      fornecedorId: fornecedores.get(p.fornecedor.toLowerCase()),
      estoqueMinimoUnidades: p.estoqueMinimo,
      embalagens,
    });

    const unidade = produto.embalagens.find((e) => e.tipo === 'unidade');
    const caixa = produto.embalagens.find((e) => e.tipo === 'caixa');

    if (p.entrada.caixas && caixa) {
      await apiPost(`/produtos/${produto.id}/entradas-estoque`, { embalagemId: caixa.id, quantidade: p.entrada.caixas });
    }
    if (p.entrada.unidades && unidade) {
      await apiPost(`/produtos/${produto.id}/entradas-estoque`, { embalagemId: unidade.id, quantidade: p.entrada.unidades });
    }

    criados++;
    console.log(`+ produto: ${p.nome}${caixa ? ' (unidade + caixa)' : ' (unidade)'}`);
  }

  console.log(`\nConcluído: ${criados} produtos criados, ${pulados} já existiam e foram pulados.`);
}

main().catch((erro) => {
  console.error('Falha na carga:', erro.message);
  process.exit(1);
});
