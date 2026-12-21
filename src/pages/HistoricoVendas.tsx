import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { Button } from '../components/ui/Button';
import { History } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { api } from '../services/api';
import { formatarDinheiro } from '../services/formatacao';
import { falar, falarDinheiro } from '../services/fala';

interface VendaResumo {
  id: number;
  dataHora: string;
  totalCentavos: number;
  vendedor: string | null;
}

interface RespostaVendas {
  vendas: VendaResumo[];
  total: number;
  pagina: number;
  limite: number;
}

export default function HistoricoVendas() {
  const navigate = useNavigate();
  const [dados, setDados] = useState<RespostaVendas | null>(null);
  const [pagina, setPagina] = useState(1);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    setCarregando(true);
    api.get<RespostaVendas>(`/api/vendas?pagina=${pagina}&limite=20`)
      .then(setDados)
      .catch(() => falar('Não foi possível carregar o histórico de vendas.'))
      .finally(() => setCarregando(false));
  }, [pagina]);

  const totalPaginas = dados ? Math.max(1, Math.ceil(dados.total / dados.limite)) : 1;

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <CabecalhoPagina titulo="Histórico de vendas" icone={History} resumo="Histórico de vendas. Aqui você vê as vendas já finalizadas. Toque em uma venda para ver os detalhes, ouvir o recibo, gerar o PDF ou imprimir novamente." />

        {carregando ? (
          <p className="text-lg text-gray-600">Carregando vendas...</p>
        ) : !dados || dados.vendas.length === 0 ? (
          <p className="rounded-lg bg-gray-100 px-4 py-6 text-center text-lg text-gray-600">Nenhuma venda registrada ainda.</p>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {dados.vendas.map((venda) => (
                <li key={venda.id}>
                  <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-4 shadow-sm">
                    <BotaoOuvir texto={`Venda ${venda.id}, de ${venda.dataHora}, total ${falarDinheiro(venda.totalCentavos)}${venda.vendedor ? `, feita por ${venda.vendedor}` : ""}`} />
                    <button
                      type="button"
                      onClick={() => navigate(`/vendas/${venda.id}`)}
                      className="flex flex-1 items-center justify-between rounded-lg px-2 py-1 text-left hover:bg-blue-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                    >
                      <span className="text-lg font-semibold text-gray-800">
                        Venda {venda.id} — {venda.dataHora}
                        {venda.vendedor && <span className="block text-sm font-normal text-gray-500">por {venda.vendedor}</span>}
                      </span>
                      <span className="text-lg font-bold text-blue-800">{formatarDinheiro(venda.totalCentavos)}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {totalPaginas > 1 && (
              <div className="flex items-center justify-center gap-3">
                <Button variante="secundario" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>
                  Anterior
                </Button>
                <span className="text-lg text-gray-700">
                  Página {pagina} de {totalPaginas}
                </span>
                <Button variante="secundario" disabled={pagina >= totalPaginas} onClick={() => setPagina(pagina + 1)}>
                  Próxima
                </Button>
              </div>
            )}
          </>
        )}

        <div className="flex gap-3">
          <Button onClick={() => navigate('/vendas/nova')}>Nova venda</Button>
        </div>
      </div>
    </main>
  );
}
