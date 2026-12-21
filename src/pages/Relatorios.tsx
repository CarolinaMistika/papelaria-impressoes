import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { Button } from '../components/ui/Button';
import { BarChart3 } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Input } from '../components/ui/Input';
import { api } from '../services/api';
import { formatarDinheiro } from '../services/formatacao';
import { falar, falarDinheiro } from '../services/fala';
import { rotuloPagamento } from '../services/recibo';

interface RelatorioVendas {
  inicio: string;
  fim: string;
  quantidadeVendas: number;
  totalCentavos: number;
  porFormaPagamento: { formaPagamento: string; totalCentavos: number; quantidadeVendas: number }[];
}

interface ProdutoEstoqueBaixo {
  id: number;
  nome: string;
  categoriaNome: string | null;
  quantidadeEstoqueUnidades: number;
  estoqueMinimoUnidades: number;
}

function dataLocal(data: Date): string {
  return data.toLocaleDateString('en-CA'); // AAAA-MM-DD
}

function calcularAtalho(atalho: string): { inicio: string; fim: string } {
  const hoje = new Date();
  const fim = dataLocal(hoje);
  if (atalho === 'hoje') return { inicio: fim, fim };
  if (atalho === 'ontem') {
    const ontem = new Date(hoje);
    ontem.setDate(ontem.getDate() - 1);
    return { inicio: dataLocal(ontem), fim: dataLocal(ontem) };
  }
  if (atalho === 'semana') {
    const inicioSemana = new Date(hoje);
    inicioSemana.setDate(inicioSemana.getDate() - 6);
    return { inicio: dataLocal(inicioSemana), fim };
  }
  // mes: últimos 30 dias
  const inicioMes = new Date(hoje);
  inicioMes.setDate(inicioMes.getDate() - 29);
  return { inicio: dataLocal(inicioMes), fim };
}

const ATALHOS = [
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: 'ontem', rotulo: 'Ontem' },
  { valor: 'semana', rotulo: 'Últimos 7 dias' },
  { valor: 'mes', rotulo: 'Últimos 30 dias' },
];

export default function Relatorios() {
  const navigate = useNavigate();
  const [relatorio, setRelatorio] = useState<RelatorioVendas | null>(null);
  const [estoqueBaixo, setEstoqueBaixo] = useState<ProdutoEstoqueBaixo[]>([]);
  const [inicioLivre, setInicioLivre] = useState('');
  const [fimLivre, setFimLivre] = useState('');
  const [carregando, setCarregando] = useState(true);

  const carregarVendas = useCallback(async (inicio: string, fim: string) => {
    try {
      const dados = await api.get<RelatorioVendas>(`/api/relatorios/vendas?inicio=${inicio}&fim=${fim}`);
      setRelatorio(dados);
      const mensagem =
        dados.quantidadeVendas === 0
          ? `Nenhuma venda no período de ${inicio} a ${fim}.`
          : `Período de ${inicio} a ${fim}: ${dados.quantidadeVendas} ${dados.quantidadeVendas === 1 ? 'venda' : 'vendas'}, total ${falarDinheiro(dados.totalCentavos)}.`;
      falar(mensagem);
    } catch {
      falar('Não foi possível carregar o relatório de vendas.');
    }
  }, []);

  const carregarEstoqueBaixo = useCallback(async () => {
    try {
      const dados = await api.get<ProdutoEstoqueBaixo[]>('/api/relatorios/estoque-baixo');
      setEstoqueBaixo(dados);
    } catch {
      // silencioso: seção mostra erro vazio
    }
  }, []);

  useEffect(() => {
    const { inicio, fim } = calcularAtalho('hoje');
    Promise.all([carregarVendas(inicio, fim), carregarEstoqueBaixo()]).finally(() => setCarregando(false));
  }, [carregarVendas, carregarEstoqueBaixo]);

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <CabecalhoPagina titulo="Relatórios" icone={BarChart3} resumo="Relatórios. Escolha o período das vendas usando os botões hoje, ontem, últimos sete dias ou últimos trinta dias, ou informe datas específicas. Abaixo, veja os produtos com estoque baixo." />

        <section aria-label="Relatório de vendas" className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-2xl font-bold text-gray-800">Vendas por período</h2>

          <div className="flex flex-wrap gap-2">
            {ATALHOS.map((atalho) => (
              <Button
                key={atalho.valor}
                variante="secundario"
                className="px-4 py-2 text-base"
                onClick={() => {
                  const { inicio, fim } = calcularAtalho(atalho.valor);
                  carregarVendas(inicio, fim);
                }}
              >
                {atalho.rotulo}
              </Button>
            ))}
          </div>

          <div className="flex items-end gap-2">
            <Input rotulo="Data inicial" type="date" value={inicioLivre} onChange={(e) => setInicioLivre(e.target.value)} />
            <Input rotulo="Data final" type="date" value={fimLivre} onChange={(e) => setFimLivre(e.target.value)} />
            <Button
              className="px-4 py-3 text-base"
              disabled={!inicioLivre || !fimLivre}
              onClick={() => carregarVendas(inicioLivre, fimLivre)}
            >
              Buscar
            </Button>
          </div>

          {carregando ? (
            <p className="text-lg text-gray-600">Carregando relatório...</p>
          ) : relatorio ? (
            <div className="flex flex-col gap-3 rounded-lg bg-blue-50 p-4">
              <div className="flex items-center gap-2">
                <BotaoOuvir
                  texto={`De ${relatorio.inicio} a ${relatorio.fim}: ${relatorio.quantidadeVendas} ${relatorio.quantidadeVendas === 1 ? 'venda' : 'vendas'}, total ${falarDinheiro(relatorio.totalCentavos)}.`}
                />
                <p className="text-xl font-bold text-blue-900">
                  {relatorio.quantidadeVendas} {relatorio.quantidadeVendas === 1 ? 'venda' : 'vendas'} — Total: {formatarDinheiro(relatorio.totalCentavos)}
                </p>
              </div>
              <p className="text-base text-gray-600">
                Período: {relatorio.inicio} a {relatorio.fim}
              </p>
              {relatorio.porFormaPagamento.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {relatorio.porFormaPagamento.map((linha) => (
                    <li key={linha.formaPagamento} className="flex items-center gap-2 text-lg text-gray-800">
                      <BotaoOuvir texto={`${rotuloPagamento(linha.formaPagamento)}: ${falarDinheiro(linha.totalCentavos)} em ${linha.quantidadeVendas} ${linha.quantidadeVendas === 1 ? 'venda' : 'vendas'}`} />
                      <span>
                        {rotuloPagamento(linha.formaPagamento)}: <strong>{formatarDinheiro(linha.totalCentavos)}</strong> ({linha.quantidadeVendas}{' '}
                        {linha.quantidadeVendas === 1 ? 'venda' : 'vendas'})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </section>

        <section aria-label="Produtos com estoque baixo" className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-2xl font-bold text-gray-800">Estoque baixo</h2>
          {estoqueBaixo.length === 0 ? (
            <p className="rounded-lg bg-green-50 px-4 py-3 text-lg text-green-800">Nenhum produto com estoque baixo.</p>
          ) : (
            <>
              <BotaoOuvir
                texto={`${estoqueBaixo.length} ${estoqueBaixo.length === 1 ? 'produto com estoque baixo' : 'produtos com estoque baixo'}: ${estoqueBaixo.map((p) => `${p.nome}, ${p.quantidadeEstoqueUnidades} unidades`).join('. ')}`}
                rotulo="Ouvir lista"
              />
              <ul className="flex flex-col gap-2">
                {estoqueBaixo.map((produto) => (
                  <li key={produto.id} className="flex items-center gap-2 rounded-lg border-2 border-red-300 bg-red-50 px-4 py-3">
                    <BotaoOuvir texto={`${produto.nome}: ${produto.quantidadeEstoqueUnidades} unidades em estoque. Mínimo: ${produto.estoqueMinimoUnidades}.`} />
                    <div className="flex-1">
                      <p className="text-lg font-semibold text-gray-800">{produto.nome}</p>
                      <p className="text-base text-red-700">
                        Estoque: {produto.quantidadeEstoqueUnidades} un. · Mínimo: {produto.estoqueMinimoUnidades} un.
                      </p>
                    </div>
                    <Button variante="secundario" className="px-3 py-2 text-base" onClick={() => navigate(`/produtos/${produto.id}/estoque`)}>
                      Repor
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

      </div>
    </main>
  );
}
