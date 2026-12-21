import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { Button } from '../components/ui/Button';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Boxes } from 'lucide-react';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { api, FalhaApi } from '../services/api';
import type { Produto, MovimentacaoEstoque } from '../services/api';
import { falar } from '../services/fala';
import { anunciar } from '../services/anuncios';

export default function ProdutoEstoque() {
  const navigate = useNavigate();
  const { id } = useParams();

  const [produto, setProduto] = useState<Produto | null>(null);
  const [movimentacoes, setMovimentacoes] = useState<MovimentacaoEstoque[]>([]);
  const [embalagemId, setEmbalagemId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [observacao, setObservacao] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const [dadosProduto, dadosMovimentacoes] = await Promise.all([
        api.get<Produto>(`/api/produtos/${id}`),
        api.get<MovimentacaoEstoque[]>(`/api/produtos/${id}/movimentacoes-estoque`),
      ]);
      setProduto(dadosProduto);
      setMovimentacoes(dadosMovimentacoes);
      if (!embalagemId && dadosProduto.embalagens.length > 0) {
        const unidade = dadosProduto.embalagens.find((e) => e.tipo === 'unidade');
        setEmbalagemId(String((unidade ?? dadosProduto.embalagens[0]).id));
      }
    } catch {
      falar('Não foi possível carregar o produto.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const registrar = async (tipo: 'entrada' | 'ajuste', direcao?: 'aumentar' | 'diminuir') => {
    const quantidadeNumero = parseInt(quantidade, 10);
    if (!quantidadeNumero || quantidadeNumero < 1) {
      falar('Informe a quantidade.');
      setErro('Informe a quantidade.');
      return;
    }
    if (!embalagemId) {
      falar('Selecione a embalagem.');
      return;
    }

    setSalvando(true);
    setErro('');
    try {
      const embalagem = produto?.embalagens.find((e) => e.id === Number(embalagemId));
      const endpoint = tipo === 'entrada' ? 'entradas-estoque' : 'ajustes-estoque';
      const corpo =
        tipo === 'entrada'
          ? { embalagemId: Number(embalagemId), quantidade: quantidadeNumero }
          : { embalagemId: Number(embalagemId), quantidade: quantidadeNumero, direcao, observacao: observacao.trim() || undefined };

      const resultado = await api.post<{ quantidadeEstoqueUnidades: number }>(`/api/produtos/${id}/${endpoint}`, corpo);

      const nomeEmbalagem = embalagem?.tipo === 'caixa' ? 'caixas' : 'unidades';
      const mensagem =
        tipo === 'entrada'
          ? `Entrada registrada: ${quantidadeNumero} ${nomeEmbalagem}. Novo estoque: ${resultado.quantidadeEstoqueUnidades} unidades.`
          : `Ajuste registrado. Novo estoque: ${resultado.quantidadeEstoqueUnidades} unidades.`;
      falar(mensagem);
      anunciar(mensagem);
      setQuantidade('');
      setObservacao('');
      await carregar();
    } catch (e) {
      const mensagem = e instanceof FalhaApi ? e.erro.mensagem : 'Não foi possível registrar.';
      setErro(mensagem);
      falar(mensagem);
    } finally {
      setSalvando(false);
    }
  };

  if (!produto) {
    return (
      <main className="px-4 py-6 lg:px-8">
        <p className="text-center text-lg text-gray-600">Carregando produto...</p>
      </main>
    );
  }

  const opcoesEmbalagem = produto.embalagens
    .filter((e) => e.ativo)
    .map((e) => ({
      valor: e.id,
      rotulo: e.tipo === 'unidade' ? 'Unidade' : `Caixa (${e.quantidadeUnidades} unidades)`,
    }));

  const descricaoMovimentacao = (mov: MovimentacaoEstoque) => {
    const tipoTexto = mov.tipo === 'entrada' ? 'Entrada' : mov.unidadesMovimentadas >= 0 ? 'Ajuste para mais' : 'Ajuste para menos';
    const sinal = mov.unidadesMovimentadas >= 0 ? '+' : '';
    return `${tipoTexto} de ${mov.quantidadeInformada} ${mov.embalagemTipo === 'caixa' ? 'caixas' : 'unidades'} (${sinal}${mov.unidadesMovimentadas} unidades) em ${mov.criadoEm}. Saldo depois: ${mov.saldoAposUnidades} unidades.${mov.observacao ? ` Observação: ${mov.observacao}` : ''}`;
  };

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <CabecalhoPagina
          titulo={`Estoque: ${produto.nome}`}
          icone={Boxes}
          descricao={
            <span className={`font-bold ${produto.estoqueBaixo ? 'text-red-700' : 'text-gray-700'}`}>
              Estoque atual: {produto.quantidadeEstoqueUnidades} unidades
              {produto.estoqueBaixo && ' — estoque baixo!'}
            </span>
          }
          resumo={`Estoque do produto ${produto.nome}. Estoque atual: ${produto.quantidadeEstoqueUnidades} unidades. Para registrar entrada de mercadoria, escolha a embalagem, informe a quantidade e use o botão registrar entrada. Para corrigir o estoque, use os botões de ajuste.`}
        />

        <section aria-label="Registrar movimentação" className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select rotulo="Embalagem" value={embalagemId} onChange={(e) => setEmbalagemId(e.target.value)} opcoes={opcoesEmbalagem} />
            <Input rotulo="Quantidade" inputMode="numeric" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} erro={erro} />
          </div>
          <Input rotulo="Observação (opcional)" value={observacao} onChange={(e) => setObservacao(e.target.value)} />

          <div className="grid gap-3 sm:grid-cols-3">
            <Button variante="sucesso" onClick={() => registrar('entrada')} disabled={salvando}>
              Registrar entrada
            </Button>
            <Button variante="aviso" onClick={() => registrar('ajuste', 'aumentar')} disabled={salvando}>
              Ajustar para mais
            </Button>
            <Button variante="perigo" onClick={() => registrar('ajuste', 'diminuir')} disabled={salvando}>
              Ajustar para menos
            </Button>
          </div>
          <BotaoOuvir texto="Registrar entrada: use quando chegar mercadoria. Ajustar para mais ou para menos: use para corrigir o estoque, por exemplo em caso de perda ou erro de contagem." rotulo="Qual botão usar?" />
        </section>

        <section aria-label="Histórico de movimentações">
          <h2 className="mb-3 text-2xl font-bold text-gray-800">Histórico</h2>
          {movimentacoes.length === 0 ? (
            <p className="rounded-lg bg-gray-100 px-4 py-4 text-lg text-gray-600">Nenhuma movimentação registrada ainda.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {movimentacoes.map((mov) => (
                <li key={mov.id} className="flex items-start gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3">
                  <BotaoOuvir texto={descricaoMovimentacao(mov)} />
                  <div>
                    <p className="text-lg font-semibold text-gray-800">
                      {mov.tipo === 'entrada' ? 'Entrada' : mov.unidadesMovimentadas >= 0 ? 'Ajuste (+)' : 'Ajuste (−)'}
                      {' — '}
                      {mov.quantidadeInformada} {mov.embalagemTipo === 'caixa' ? 'caixas' : 'unidades'}
                      {' ('}
                      {mov.unidadesMovimentadas >= 0 ? '+' : ''}
                      {mov.unidadesMovimentadas} un.)
                    </p>
                    <p className="text-base text-gray-600">
                      {mov.criadoEm} · Saldo depois: {mov.saldoAposUnidades} unidades
                      {mov.observacao && ` · ${mov.observacao}`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Button variante="secundario" onClick={() => navigate('/produtos')}>
          Voltar para produtos
        </Button>
      </div>
    </main>
  );
}
