import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { Button } from '../components/ui/Button';
import { api } from '../services/api';
import { formatarDinheiro } from '../services/formatacao';
import { falar } from '../services/fala';
import { useLeituraVoz } from '../services/useLeituraVoz';
import { gerarPdfRecibo, reciboPdfBase64, textoReciboParaFala, rotuloPagamento } from '../services/recibo';
import type { DadosRecibo } from '../services/recibo';

export default function ReciboVenda() {
  const navigate = useNavigate();
  const leituraAtiva = useLeituraVoz();
  const location = useLocation();
  const { id } = useParams();
  const [recibo, setRecibo] = useState<DadosRecibo | null>(null);
  const [erro, setErro] = useState('');
  const [imprimindo, setImprimindo] = useState(false);

  // O recibo vai direto para a impressora padrão pelo servidor, sem abrir
  // nenhuma janela — o atendente não precisa confirmar nada no navegador.
  const imprimirRecibo = async () => {
    if (!recibo) return;
    setImprimindo(true);
    falar('Enviando o recibo para a impressora. Aguarde.');
    try {
      await api.post('/api/impressao/pdf', { pdfBase64: reciboPdfBase64(recibo) });
      falar('Recibo enviado para a impressora.');
    } catch {
      falar('A impressão do recibo falhou. Verifique se a impressora está ligada e tem papel, e tente de novo.');
    } finally {
      setImprimindo(false);
    }
  };

  useEffect(() => {
    api.get<DadosRecibo>(`/api/vendas/${id}`)
      .then((dados) => {
        setRecibo(dados);
        const falaSucesso = (location.state as { falarSucesso?: string } | null)?.falarSucesso;
        falar(falaSucesso ?? `Recibo da venda ${dados.id}.`);
      })
      .catch(() => {
        setErro('Não foi possível carregar a venda.');
        falar('Não foi possível carregar a venda.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (erro) {
    return (
      <main className="px-4 py-6 lg:px-8">
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-center text-lg font-semibold text-red-700">{erro}</p>
      </main>
    );
  }

  if (!recibo) {
    return (
      <main className="px-4 py-6 lg:px-8">
        <p className="text-center text-lg text-gray-600">Carregando recibo...</p>
      </main>
    );
  }

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-xl flex-col gap-6">
        <h1 className="text-center text-3xl font-bold tracking-tight text-gray-900">Recibo da venda {recibo.id}</h1>

        <div className="flex flex-wrap justify-center gap-3 print:hidden">
          {leituraAtiva && (
            <Button variante="secundario" onClick={() => falar(textoReciboParaFala(recibo))}>
              Ouvir recibo
            </Button>
          )}
          <Button variante="secundario" onClick={() => gerarPdfRecibo(recibo)}>
            Gerar PDF
          </Button>
          <Button variante="secundario" onClick={imprimirRecibo} disabled={imprimindo}>
            {imprimindo ? 'Enviando para a impressora...' : 'Imprimir'}
          </Button>
        </div>

        {/* Área do recibo — também usada na impressão */}
        <div className="rounded-xl border border-gray-300 bg-white p-6 font-mono text-sm shadow-md print:rounded-none print:border-none print:shadow-none" aria-label="Recibo">
          <div className="text-center">
            <p className="text-lg font-bold">{recibo.papelaria.nome}</p>
            <p>Tel: {recibo.papelaria.telefone}</p>
            <p className="mt-1">Recibo da venda {recibo.id}</p>
            <p>{recibo.dataHora}</p>
          </div>

          <hr className="my-3 border-dashed" />

          <ul className="flex flex-col gap-2">
            {recibo.itens.map((item) => (
              <li key={item.id}>
                <p className="font-bold">{item.descricao}</p>
                <div className="flex justify-between">
                  <span>
                    {item.quantidade} x {formatarDinheiro(item.precoUnitarioCentavos)}
                  </span>
                  <span>{formatarDinheiro(item.subtotalCentavos)}</span>
                </div>
              </li>
            ))}
          </ul>

          <hr className="my-3 border-dashed" />

          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>{formatarDinheiro(recibo.subtotalItensCentavos)}</span>
          </div>
          {recibo.descontoCentavos > 0 && (
            <div className="flex justify-between">
              <span>Desconto ({recibo.descontoPercentual}%):</span>
              <span>− {formatarDinheiro(recibo.descontoCentavos)}</span>
            </div>
          )}
          {recibo.acrescimoCentavos > 0 && (
            <div className="flex justify-between">
              <span>Acréscimo ({recibo.acrescimoPercentual}%):</span>
              <span>+ {formatarDinheiro(recibo.acrescimoCentavos)}</span>
            </div>
          )}
          <div className="mt-1 flex justify-between text-lg font-bold">
            <span>TOTAL:</span>
            <span>{formatarDinheiro(recibo.totalCentavos)}</span>
          </div>

          <hr className="my-3 border-dashed" />

          {recibo.pagamentos.map((pagamento) => (
            <div key={pagamento.id}>
              <div className="flex justify-between">
                <span>{rotuloPagamento(pagamento.formaPagamento)}:</span>
                <span>{formatarDinheiro(pagamento.valorAplicadoCentavos)}</span>
              </div>
              {pagamento.formaPagamento === 'dinheiro' && pagamento.valorRecebidoCentavos !== null && (
                <>
                  <div className="flex justify-between pl-4">
                    <span>Recebido:</span>
                    <span>{formatarDinheiro(pagamento.valorRecebidoCentavos)}</span>
                  </div>
                  <div className="flex justify-between pl-4 font-bold">
                    <span>Troco:</span>
                    <span>{formatarDinheiro(pagamento.trocoCentavos ?? 0)}</span>
                  </div>
                </>
              )}
            </div>
          ))}

          <p className="mt-4 text-center">Obrigado pela preferência!</p>
        </div>

        <div className="flex justify-center gap-3 print:hidden">
          <BotaoOuvir texto="Use os botões acima para ouvir o recibo, gerar o PDF ou imprimir. Para começar uma nova venda, use o botão nova venda." rotulo="Ajuda" />
          <Button onClick={() => navigate('/vendas/nova')}>Nova venda</Button>
        </div>
      </div>
    </main>
  );
}
