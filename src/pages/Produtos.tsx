import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { Button } from '../components/ui/Button';
import { Package } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { api, FalhaApi } from '../services/api';
import type { Produto, CadastroSimples } from '../services/api';
import { formatarDinheiro } from '../services/formatacao';
import { falar, falarDinheiro } from '../services/fala';
import { anunciar } from '../services/anuncios';

function descricaoProduto(produto: Produto): string {
  const partes = [produto.nome];
  if (produto.categoriaNome) partes.push(`categoria ${produto.categoriaNome}`);
  partes.push(`${produto.quantidadeEstoqueUnidades} unidades em estoque`);
  if (produto.estoqueBaixo) partes.push('estoque baixo');
  for (const embalagem of produto.embalagens) {
    if (embalagem.tipo === 'unidade') {
      partes.push(`unidade a ${falarDinheiro(embalagem.precoCentavos)}`);
    } else {
      partes.push(`caixa com ${embalagem.quantidadeUnidades} unidades a ${falarDinheiro(embalagem.precoCentavos)}`);
    }
  }
  return partes.join(', ');
}

interface RespostaProdutos {
  produtos: Produto[];
  total: number;
  pagina: number;
  limite: number;
}

const LIMITE_POR_PAGINA = 12;

export default function Produtos() {
  const navigate = useNavigate();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [categorias, setCategorias] = useState<CadastroSimples[]>([]);
  const [busca, setBusca] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [codigoBarras, setCodigoBarras] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  const totalPaginas = Math.max(1, Math.ceil(total / LIMITE_POR_PAGINA));

  const carregar = useCallback(async (termoBusca: string, catId: string, codBarras: string, paginaDestino: number) => {
    setCarregando(true);
    setErro('');
    try {
      const parametros = new URLSearchParams();
      if (termoBusca.trim()) parametros.set('busca', termoBusca.trim());
      if (catId) parametros.set('categoriaId', catId);
      if (codBarras.trim()) parametros.set('codigoBarras', codBarras.trim());
      parametros.set('pagina', String(paginaDestino));
      parametros.set('limite', String(LIMITE_POR_PAGINA));
      const resultado = await api.get<RespostaProdutos>(`/api/produtos?${parametros.toString()}`);
      setProdutos(resultado.produtos);
      setTotal(resultado.total);
      setPagina(resultado.pagina);

      if (termoBusca.trim() || codBarras.trim()) {
        const mensagem =
          resultado.total === 0
            ? 'Nenhum produto encontrado.'
            : resultado.total === 1
              ? 'Um produto encontrado.'
              : `${resultado.total} produtos encontrados.`;
        falar(mensagem);
        anunciar(mensagem);
      }
    } catch (e) {
      const mensagem = e instanceof FalhaApi ? e.erro.mensagem : 'Não foi possível carregar os produtos.';
      setErro(mensagem);
      falar(mensagem);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar('', '', '', 1);
    api.get<CadastroSimples[]>('/api/categorias?ativos=true').then(setCategorias).catch(() => {});
  }, [carregar]);

  const aoBuscarTexto = () => {
    setCodigoBarras('');
    carregar(busca, categoriaId, '', 1);
  };

  const aoBuscarCodigo = () => {
    if (!codigoBarras.trim()) return;
    carregar('', '', codigoBarras, 1);
  };

  const mudarPagina = (novaPagina: number) => {
    carregar(busca, categoriaId, codigoBarras, novaPagina).then(() => {
      const inicio = (novaPagina - 1) * LIMITE_POR_PAGINA + 1;
      const fim = Math.min(novaPagina * LIMITE_POR_PAGINA, total);
      falar(`Página ${novaPagina} de ${totalPaginas}. Mostrando produtos ${inicio} a ${fim} de ${total}.`);
    });
  };

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <CabecalhoPagina titulo="Produtos" icone={Package} resumo="Área de produtos. Você pode buscar um produto pelo nome, pela categoria ou pelo código de barras. Para cadastrar um novo produto, use o botão cadastrar produto." />

        <div className="flex flex-wrap gap-3">
          <Button onClick={() => navigate('/produtos/novo')}>Cadastrar produto</Button>
          <Button variante="secundario" onClick={() => navigate('/produtos/cadastros')}>
            Categorias e fornecedores
          </Button>
        </div>

        <section aria-label="Busca de produtos" className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              rotulo="Buscar por nome"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && aoBuscarTexto()}
              placeholder="Nome do produto"
            />
            <Select
              rotulo="Categoria"
              value={categoriaId}
              onChange={(e) => {
                setCategoriaId(e.target.value);
                carregar(busca, e.target.value, '', 1);
              }}
              rotuloVazio="Todas as categorias"
              opcoes={categorias.map((c) => ({ valor: c.id, rotulo: c.nome }))}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              rotulo="Código de barras"
              value={codigoBarras}
              onChange={(e) => setCodigoBarras(e.target.value)}
              onKeyDown={(e) => {
                // Leitores de código de barras enviam Enter ao final da leitura
                if (e.key === 'Enter') aoBuscarCodigo();
              }}
              placeholder="Passe o scanner ou digite"
            />
            <div className="flex items-end gap-3">
              <Button onClick={aoBuscarTexto} className="flex-1">
                Buscar
              </Button>
              <Button
                variante="secundario"
                onClick={() => {
                  setBusca('');
                  setCategoriaId('');
                  setCodigoBarras('');
                  carregar('', '', '', 1);
                }}
              >
                Limpar
              </Button>
            </div>
          </div>
        </section>

        {erro && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-lg font-semibold text-red-700">
            {erro}
          </p>
        )}

        <section aria-label="Lista de produtos">
          {carregando ? (
            <p className="text-lg text-gray-600">Carregando produtos...</p>
          ) : produtos.length === 0 ? (
            <p className="rounded-lg bg-gray-100 px-4 py-6 text-center text-lg text-gray-600">
              Nenhum produto encontrado.
            </p>
          ) : (
            <>
            <p className="mb-2 flex items-center gap-2 text-base text-gray-600">
              {total} {total === 1 ? 'produto' : 'produtos'} — página {pagina} de {totalPaginas}
              <BotaoOuvir
                texto={`Mostrando produtos ${(pagina - 1) * LIMITE_POR_PAGINA + 1} a ${Math.min(pagina * LIMITE_POR_PAGINA, total)} de ${total}. Página ${pagina} de ${totalPaginas}.`}
                rotulo="Ouvir posição da lista"
              />
            </p>
            <ul className="flex flex-col gap-3">
              {produtos.map((produto) => {
                const unidade = produto.embalagens.find((e) => e.tipo === 'unidade');
                const caixa = produto.embalagens.find((e) => e.tipo === 'caixa');
                return (
                  <li
                    key={produto.id}
                    className={`rounded-xl border-2 bg-white p-5 shadow-sm ${
                      produto.estoqueBaixo ? 'border-red-400' : 'border-gray-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-2">
                        <BotaoOuvir texto={descricaoProduto(produto)} />
                        {produto.fotoUrl && (
                          <img
                            src={produto.fotoUrl}
                            alt={`Foto de ${produto.nome}`}
                            className="h-20 w-20 shrink-0 rounded-lg border border-gray-200 object-contain"
                          />
                        )}
                        <div>
                          <h2 className="text-xl font-bold text-gray-800">{produto.nome}</h2>
                          {produto.categoriaNome && <p className="text-base text-gray-600">{produto.categoriaNome}</p>}
                          <p className={`text-lg font-semibold ${produto.estoqueBaixo ? 'text-red-700' : 'text-gray-700'}`}>
                            Estoque: {produto.quantidadeEstoqueUnidades} unidades
                            {produto.estoqueBaixo && ' — estoque baixo!'}
                          </p>
                          <p className="text-base text-gray-700">
                            {unidade && `Unidade: ${formatarDinheiro(unidade.precoCentavos)}`}
                            {unidade && caixa && ' · '}
                            {caixa && `Caixa (${caixa.quantidadeUnidades} un.): ${formatarDinheiro(caixa.precoCentavos)}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button variante="secundario" className="px-4 py-2 text-base" onClick={() => navigate(`/produtos/${produto.id}/estoque`)}>
                          Estoque
                        </Button>
                        <Button variante="secundario" className="px-4 py-2 text-base" onClick={() => navigate(`/produtos/${produto.id}/editar`)}>
                          Editar
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {totalPaginas > 1 && (
              <nav aria-label="Paginação da lista de produtos" className="mt-4 flex items-center justify-center gap-3">
                <Button variante="secundario" disabled={pagina <= 1} onClick={() => mudarPagina(pagina - 1)}>
                  Página anterior
                </Button>
                <span className="text-lg font-semibold text-gray-700" aria-hidden="true">
                  {pagina} / {totalPaginas}
                </span>
                <Button variante="secundario" disabled={pagina >= totalPaginas} onClick={() => mudarPagina(pagina + 1)}>
                  Próxima página
                </Button>
              </nav>
            )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
