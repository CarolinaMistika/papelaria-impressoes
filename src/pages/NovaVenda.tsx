import { useCallback, useEffect, useRef, useState } from 'react';
import { ShoppingCart } from 'lucide-react';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { Button } from '../components/ui/Button';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { PainelCarrinho } from '../components/carrinho/PainelCarrinho';
import { Input } from '../components/ui/Input';
import { api } from '../services/api';
import type { Produto } from '../services/api';
import { useCarrinho } from '../services/carrinho';
import { formatarDinheiro } from '../services/formatacao';
import { falar, falarDinheiro } from '../services/fala';
import { anunciar } from '../services/anuncios';

interface Servico {
  id: number;
  nome: string;
  precoCentavos: number;
  unidadeCobranca: string;
  ativo: boolean;
}

const ROTULOS_UNIDADE: Record<string, string> = {
  pagina: 'página',
  folha: 'folha',
  unidade: 'unidade',
  arquivo: 'arquivo',
  copia: 'cópia',
  caixa: 'caixa',
};

/**
 * Nova venda: à esquerda a busca de produtos e a lista de serviços;
 * à direita o painel do carrinho global (compartilhado com as telas de
 * impressão), sempre visível, onde a venda é finalizada.
 */
export default function NovaVenda() {
  const { adicionarItem, adicionarServico } = useCarrinho();
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [busca, setBusca] = useState('');
  const [resultados, setResultados] = useState<Produto[]>([]);
  const [buscando, setBuscando] = useState(false);
  const campoBuscaRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.get<Servico[]>('/api/servicos').then((lista) => setServicos(lista.filter((s) => s.ativo))).catch(() => {});
  }, []);

  const buscarProdutos = useCallback(async (termo: string, comFala = true) => {
    if (!termo.trim()) return;
    setBuscando(true);
    try {
      // Se o termo parecer código de barras (só números, 8+ dígitos), tenta primeiro por código
      if (/^\d{8,}$/.test(termo.trim())) {
        const porCodigo = await api.get<{ produtos: Produto[] }>(`/api/produtos?codigoBarras=${encodeURIComponent(termo.trim())}`);
        if (porCodigo.produtos.length > 0) {
          setResultados(porCodigo.produtos);
          const produto = porCodigo.produtos[0];
          const mensagemCodigo = `Produto encontrado pelo código de barras: ${produto.nome}. Escolha a forma de venda para adicionar.`;
          if (comFala) falar(mensagemCodigo);
          else anunciar(mensagemCodigo);
          setBuscando(false);
          return;
        }
      }
      const resultado = await api.get<{ produtos: Produto[]; total: number }>(`/api/produtos?busca=${encodeURIComponent(termo.trim())}&limite=10`);
      setResultados(resultado.produtos);
      const mensagem =
        resultado.total === 0
          ? 'Nenhum produto encontrado.'
          : resultado.total === 1
            ? 'Um produto encontrado.'
            : resultado.total <= 10
              ? `${resultado.total} produtos encontrados.`
              : `${resultado.total} produtos encontrados. Mostrando os 10 primeiros, refine a busca se precisar.`;
      if (comFala) falar(mensagem);
      else anunciar(mensagem);
    } catch {
      if (comFala) falar('Não foi possível buscar produtos.');
      else anunciar('Não foi possível buscar produtos.');
    } finally {
      setBuscando(false);
    }
  }, []);

  // Busca automática enquanto digita (sem interromper a fala; o scanner de código
  // de barras digita rápido demais para disparar o atraso de 400 ms)
  useEffect(() => {
    const termo = busca.trim();
    if (termo.length < 2) {
      setResultados([]);
      return;
    }
    const temporizador = setTimeout(() => buscarProdutos(termo, false), 400);
    return () => clearTimeout(temporizador);
  }, [busca, buscarProdutos]);

  const aoAdicionarProduto = (produto: Produto, tipoEmbalagem: 'unidade' | 'caixa') => {
    const embalagem = produto.embalagens.find((e) => e.tipo === tipoEmbalagem && e.ativo);
    if (!embalagem) return;
    const descricao = tipoEmbalagem === 'caixa' ? `${produto.nome} (caixa com ${embalagem.quantidadeUnidades})` : `${produto.nome} (unidade)`;

    adicionarItem({
      tipo: 'produto',
      referenciaId: embalagem.id,
      descricao,
      quantidade: 1,
      precoUnitarioCentavos: embalagem.precoCentavos,
      fotoUrl: produto.fotoUrl,
    });
    falar(`${descricao} adicionado ao carrinho por ${falarDinheiro(embalagem.precoCentavos)}.`);
    setResultados([]);
    setBusca('');
    campoBuscaRef.current?.focus();
  };

  const aoAdicionarServico = (servico: Servico) => {
    adicionarServico(servico);
    const unidade = ROTULOS_UNIDADE[servico.unidadeCobranca] ?? servico.unidadeCobranca;
    falar(`${servico.nome} adicionado. Cobrado por ${unidade}. Ajuste a quantidade no carrinho.`);
  };

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <CabecalhoPagina titulo="Nova venda" icone={ShoppingCart} descricao="Busque produtos, monte o carrinho e receba o pagamento" resumo="Nova venda. À esquerda, busque produtos pelo nome ou código de barras, ou toque em um serviço para adicionar. À direita ficam o carrinho, o total e o pagamento, sempre visíveis. Ao final, toque em finalizar venda." />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
          {/* Coluna esquerda: adicionar itens */}
          <div className="flex min-w-0 flex-col gap-6">
            <section aria-label="Adicionar produtos" className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-bold text-gray-800">Adicionar produtos</h2>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    rotulo="Nome ou código de barras do produto"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        buscarProdutos(busca);
                      }
                    }}
                    placeholder="Digite ou passe o scanner"
                    ref={campoBuscaRef}
                  />
                </div>
                <Button className="px-4 py-3 text-base" disabled={buscando} onClick={() => buscarProdutos(busca)}>
                  {buscando ? 'Buscando...' : 'Buscar'}
                </Button>
              </div>

              {resultados.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {resultados.map((produto) => {
                    const unidade = produto.embalagens.find((e) => e.tipo === 'unidade' && e.ativo);
                    const caixa = produto.embalagens.find((e) => e.tipo === 'caixa' && e.ativo);
                    return (
                      <li key={produto.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5">
                        <BotaoOuvir texto={`${produto.nome}. Estoque: ${produto.quantidadeEstoqueUnidades} unidades.`} />
                        {produto.fotoUrl && (
                          <img src={produto.fotoUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-gray-200 bg-white object-contain" />
                        )}
                        <span className="min-w-32 flex-1 text-lg font-semibold leading-tight text-gray-800">
                          {produto.nome}
                          <span className="block text-sm font-normal text-gray-600">{produto.quantidadeEstoqueUnidades} un. em estoque</span>
                        </span>
                        {unidade && (
                          <Button className="px-3 py-2 text-base" onClick={() => aoAdicionarProduto(produto, 'unidade')}>
                            + Unidade {formatarDinheiro(unidade.precoCentavos)}
                          </Button>
                        )}
                        {caixa && (
                          <Button variante="secundario" className="px-3 py-2 text-base" onClick={() => aoAdicionarProduto(produto, 'caixa')}>
                            + Caixa {formatarDinheiro(caixa.precoCentavos)}
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section aria-label="Adicionar serviços" className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-bold text-gray-800">Adicionar serviços</h2>
              {servicos.length === 0 ? (
                <p className="text-lg text-gray-600">Carregando serviços...</p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {servicos.map((servico) => (
                    <li key={servico.id}>
                      <button
                        type="button"
                        onClick={() => aoAdicionarServico(servico)}
                        onFocus={() => falar(`${servico.nome}, ${falarDinheiro(servico.precoCentavos)} por ${ROTULOS_UNIDADE[servico.unidadeCobranca] ?? servico.unidadeCobranca}`)}
                        className="h-full w-full rounded-xl border-2 border-green-200 bg-green-50 px-4 py-3 text-left transition hover:border-green-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                      >
                        <span className="block text-lg font-semibold leading-tight text-gray-800">+ {servico.nome}</span>
                        <span className="block text-base text-gray-600">
                          {formatarDinheiro(servico.precoCentavos)} por {ROTULOS_UNIDADE[servico.unidadeCobranca] ?? servico.unidadeCobranca}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Coluna direita: carrinho e pagamento, sempre visíveis */}
          <div className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1">
            <PainelCarrinho />
          </div>
        </div>
      </div>
    </main>
  );
}
