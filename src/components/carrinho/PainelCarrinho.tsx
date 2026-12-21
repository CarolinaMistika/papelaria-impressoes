import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Minus, Trash2, ShoppingCart, ChevronDown } from 'lucide-react';
import { BotaoOuvir } from '../acessibilidade/BotaoOuvir';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { api, FalhaApi } from '../../services/api';
import { useCarrinho } from '../../services/carrinho';
import { formatarDinheiro, reaisTextoParaCentavos, centavosParaReaisTexto } from '../../services/formatacao';
import { falar, falarDinheiro } from '../../services/fala';
import { anunciar } from '../../services/anuncios';
import { ROTULOS_PAGAMENTO } from '../../services/recibo';

interface Pagamento {
  chave: string;
  formaPagamento: string;
  valorReais: string;
  valorRecebidoReais: string;
}

/**
 * Painel de finalização da venda: carrinho, desconto, total, pagamentos e
 * o botão de finalizar. Usado na coluna direita da Nova venda e no painel
 * lateral deslizante das demais telas — o conteúdo é o mesmo carrinho global.
 */
export function PainelCarrinho({ aoFinalizarVenda }: { aoFinalizarVenda?: () => void }) {
  const navigate = useNavigate();
  const {
    itens,
    descontoTexto,
    acrescimoTexto,
    definirDescontoTexto,
    definirAcrescimoTexto,
    alterarQuantidade,
    definirQuantidade,
    removerItem,
    limparCarrinho,
    subtotal,
    descontoPercentual,
    acrescimoPercentual,
    descontoCentavos,
    acrescimoCentavos,
    total,
  } = useCarrinho();

  const [pagamentos, setPagamentos] = useState<Pagamento[]>([
    { chave: crypto.randomUUID(), formaPagamento: 'dinheiro', valorReais: '', valorRecebidoReais: '' },
  ]);
  const [finalizando, setFinalizando] = useState(false);
  const [erroEstoque, setErroEstoque] = useState<string[] | null>(null);

  const somaPagamentos = useMemo(
    () => pagamentos.reduce((soma, p) => soma + (reaisTextoParaCentavos(p.valorReais) ?? 0), 0),
    [pagamentos],
  );
  const restante = total - somaPagamentos;

  const atualizarPagamento = (chave: string, campo: keyof Pagamento, valor: string) => {
    setPagamentos((anteriores) => anteriores.map((p) => (p.chave === chave ? { ...p, [campo]: valor } : p)));
  };

  const finalizar = async (confirmarSemEstoque: boolean) => {
    if (itens.length === 0) {
      falar('O carrinho está vazio. Adicione produtos ou serviços antes de finalizar.');
      return;
    }

    const pagamentosConvertidos = [];
    for (const pagamento of pagamentos) {
      const valorCentavos = reaisTextoParaCentavos(pagamento.valorReais);
      if (valorCentavos === null || valorCentavos <= 0) {
        falar('Verifique os valores dos pagamentos. Todo pagamento precisa de um valor.');
        return;
      }
      const convertido: { formaPagamento: string; valorAplicadoCentavos: number; valorRecebidoCentavos?: number } = {
        formaPagamento: pagamento.formaPagamento,
        valorAplicadoCentavos: valorCentavos,
      };
      if (pagamento.formaPagamento === 'dinheiro') {
        const recebido = reaisTextoParaCentavos(pagamento.valorRecebidoReais);
        if (recebido === null) {
          falar('Informe o valor recebido em dinheiro para calcular o troco.');
          return;
        }
        convertido.valorRecebidoCentavos = recebido;
      }
      pagamentosConvertidos.push(convertido);
    }

    if (somaPagamentos !== total) {
      falar(`A soma dos pagamentos é ${falarDinheiro(somaPagamentos)}, mas o total da venda é ${falarDinheiro(total)}. Ajuste os pagamentos.`);
      return;
    }

    setFinalizando(true);
    try {
      const venda = await api.post<{ id: number; totalCentavos: number }>('/api/vendas', {
        itens: itens.map((item) =>
          item.tipo === 'produto'
            ? { tipo: 'produto', embalagemId: item.referenciaId, quantidade: item.quantidade }
            : { tipo: 'servico', id: item.referenciaId, quantidade: item.quantidade },
        ),
        descontoPercentual,
        acrescimoPercentual,
        pagamentos: pagamentosConvertidos,
        confirmarSemEstoque,
      });

      const trocoTotal = pagamentosConvertidos
        .filter((p) => p.formaPagamento === 'dinheiro' && p.valorRecebidoCentavos)
        .reduce((soma, p) => soma + (p.valorRecebidoCentavos! - p.valorAplicadoCentavos), 0);

      const mensagem = trocoTotal > 0
        ? `Venda finalizada com sucesso! Total ${falarDinheiro(venda.totalCentavos)}. Troco: ${falarDinheiro(trocoTotal)}.`
        : `Venda finalizada com sucesso! Total ${falarDinheiro(venda.totalCentavos)}.`;
      anunciar(mensagem);
      limparCarrinho();
      setErroEstoque(null);
      aoFinalizarVenda?.();
      navigate(`/vendas/${venda.id}`, { state: { falarSucesso: mensagem } });
    } catch (e) {
      if (e instanceof FalhaApi && e.erro.codigo === 'ESTOQUE_INSUFICIENTE') {
        const detalhes = e.erro.detalhes ? Object.values(e.erro.detalhes) : [e.erro.mensagem];
        setErroEstoque(detalhes);
        falar(`Atenção! ${e.erro.mensagem} ${detalhes.join(' ')}`);
        anunciar('Estoque insuficiente. Confirme se deseja continuar.');
      } else {
        const mensagem = e instanceof FalhaApi ? e.erro.mensagem : 'Não foi possível finalizar a venda.';
        falar(mensagem);
        anunciar(mensagem);
      }
    } finally {
      setFinalizando(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {erroEstoque && (
        <section role="alertdialog" aria-label="Estoque insuficiente" className="flex flex-col gap-4 rounded-2xl border-4 border-red-500 bg-red-50 p-5">
          <h2 className="text-xl font-bold text-red-800">Atenção: estoque insuficiente!</h2>
          <ul className="text-base text-red-800">
            {erroEstoque.map((detalhe, indice) => (
              <li key={indice}>• {detalhe}</li>
            ))}
          </ul>
          <p className="text-base text-red-800">O estoque ficará negativo. Deseja continuar mesmo assim?</p>
          <div className="flex flex-col gap-2">
            <Button variante="aviso" disabled={finalizando} onClick={() => finalizar(true)}>
              Sim, continuar a venda
            </Button>
            <Button
              variante="secundario"
              onClick={() => {
                setErroEstoque(null);
                falar('Venda não finalizada. Corrija o carrinho.');
              }}
            >
              Não, voltar e corrigir
            </Button>
          </div>
        </section>
      )}

      <section aria-label="Carrinho" className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-xl font-bold text-gray-800">
          <ShoppingCart size={22} aria-hidden="true" />
          Carrinho
          {itens.length > 0 && (
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-sm font-bold text-blue-800">
              {itens.length} {itens.length === 1 ? 'item' : 'itens'}
            </span>
          )}
          {itens.length > 0 && (
            <button
              type="button"
              onClick={() => {
                limparCarrinho();
                falar('Carrinho esvaziado.');
                anunciar('Carrinho esvaziado.');
              }}
              onFocus={() => falar('Esvaziar o carrinho, remove todos os itens')}
              className="ml-auto rounded-lg px-2 py-1 text-sm font-semibold text-red-700 underline hover:bg-red-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-400"
            >
              Esvaziar
            </button>
          )}
        </h2>
        {itens.length === 0 ? (
          <p className="rounded-xl bg-gray-100 px-4 py-4 text-lg text-gray-600">O carrinho está vazio.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {itens.map((item) => (
              <li key={item.chave} className="flex flex-col gap-2 rounded-xl border border-gray-200 px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <BotaoOuvir texto={`${item.descricao}, quantidade ${item.quantidade}, total ${falarDinheiro(item.quantidade * item.precoUnitarioCentavos)}`} />
                  {item.fotoUrl && (
                    <img src={item.fotoUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg border border-gray-200 bg-white object-contain" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold leading-tight text-gray-800">{item.descricao}</p>
                    <p className="text-sm text-gray-600">{formatarDinheiro(item.precoUnitarioCentavos)} cada</p>
                  </div>
                  <span className="shrink-0 text-right text-lg font-bold text-gray-800">
                    {formatarDinheiro(item.quantidade * item.precoUnitarioCentavos)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Diminuir quantidade de ${item.descricao}`}
                    onClick={() => alterarQuantidade(item.chave, -1)}
                    className="rounded-lg border-2 border-red-300 p-1.5 text-red-700 hover:bg-red-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                  >
                    <Minus size={18} aria-hidden="true" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    value={item.quantidade}
                    aria-label={`Quantidade de ${item.descricao}`}
                    onChange={(e) => definirQuantidade(item.chave, parseInt(e.target.value, 10) || 0)}
                    className="w-14 rounded-lg border-2 border-gray-300 px-1 py-1 text-center text-lg"
                  />
                  <button
                    type="button"
                    aria-label={`Aumentar quantidade de ${item.descricao}`}
                    onClick={() => alterarQuantidade(item.chave, 1)}
                    className="rounded-lg border-2 border-green-300 p-1.5 text-green-700 hover:bg-green-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                  >
                    <Plus size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover ${item.descricao} do carrinho`}
                    onClick={() => removerItem(item.chave)}
                    className="ml-auto rounded-lg border-2 border-red-300 p-1.5 text-red-700 hover:bg-red-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between rounded-xl bg-gray-100 px-4 py-2.5">
          <span className="text-base text-gray-600">Subtotal</span>
          <span className="text-xl font-bold text-gray-800">{formatarDinheiro(subtotal)}</span>
        </div>
      </section>

      <section aria-label="Desconto, total e pagamento" className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-base font-semibold text-blue-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400">
            <ChevronDown size={18} aria-hidden="true" className="transition group-open:rotate-180" />
            Desconto ou acréscimo (opcional)
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Input rotulo="Desconto %" inputMode="decimal" value={descontoTexto} onChange={(e) => definirDescontoTexto(e.target.value)} placeholder="Ex.: 10" />
            <Input rotulo="Acréscimo %" inputMode="decimal" value={acrescimoTexto} onChange={(e) => definirAcrescimoTexto(e.target.value)} placeholder="Ex.: 5" />
          </div>
        </details>
        {(descontoCentavos > 0 || acrescimoCentavos > 0) && (
          <div className="flex flex-col gap-0.5 text-base">
            {descontoCentavos > 0 && <p className="text-gray-700">Desconto ({descontoPercentual}%): − {formatarDinheiro(descontoCentavos)}</p>}
            {acrescimoCentavos > 0 && <p className="text-gray-700">Acréscimo ({acrescimoPercentual}%): + {formatarDinheiro(acrescimoCentavos)}</p>}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 rounded-xl bg-blue-700 px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold">Total</span>
            <BotaoOuvir texto={`Total da venda: ${falarDinheiro(total)}`} rotulo="Ouvir total" />
          </div>
          <span className="text-3xl font-bold">{formatarDinheiro(total)}</span>
        </div>

        <h2 className="text-xl font-bold text-gray-800">Pagamento</h2>
        {pagamentos.map((pagamento, indice) => {
          const valorCentavos = reaisTextoParaCentavos(pagamento.valorReais) ?? 0;
          const recebidoCentavos = reaisTextoParaCentavos(pagamento.valorRecebidoReais) ?? 0;
          const troco = pagamento.formaPagamento === 'dinheiro' ? recebidoCentavos - valorCentavos : 0;
          return (
            <div key={pagamento.chave} className="flex flex-col gap-3 rounded-xl border border-gray-300 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-gray-700">Pagamento {indice + 1}</h3>
                {pagamentos.length > 1 && (
                  <Button variante="perigo" className="px-3 py-1 text-sm" onClick={() => setPagamentos((anteriores) => anteriores.filter((p) => p.chave !== pagamento.chave))}>
                    Remover
                  </Button>
                )}
              </div>
              <Select
                rotulo="Forma de pagamento"
                value={pagamento.formaPagamento}
                onChange={(e) => atualizarPagamento(pagamento.chave, 'formaPagamento', e.target.value)}
                opcoes={Object.entries(ROTULOS_PAGAMENTO).map(([valor, rotulo]) => ({ valor, rotulo }))}
              />
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input rotulo="Valor (R$)" inputMode="decimal" value={pagamento.valorReais} onChange={(e) => atualizarPagamento(pagamento.chave, 'valorReais', e.target.value)} placeholder="Ex.: 36,00" />
                </div>
                {restante > 0 && (
                  <Button
                    variante="secundario"
                    className="whitespace-nowrap px-3 py-3 text-sm"
                    onClick={() => {
                      const novoValor = centavosParaReaisTexto(valorCentavos + restante);
                      atualizarPagamento(pagamento.chave, 'valorReais', novoValor);
                      falar('Valor preenchido com o restante da venda.');
                    }}
                  >
                    Restante
                  </Button>
                )}
              </div>
              {pagamento.formaPagamento === 'dinheiro' && (
                <>
                  <Input rotulo="Valor recebido do cliente (R$)" inputMode="decimal" value={pagamento.valorRecebidoReais} onChange={(e) => atualizarPagamento(pagamento.chave, 'valorRecebidoReais', e.target.value)} placeholder="Ex.: 50,00" />
                  {troco >= 0 && recebidoCentavos > 0 && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-green-50 px-4 py-2.5">
                      <p className="text-xl font-bold text-green-800">Troco: {formatarDinheiro(troco)}</p>
                      <BotaoOuvir texto={`Troco: ${falarDinheiro(troco)}`} rotulo="Ouvir troco" />
                    </div>
                  )}
                  {troco < 0 && (
                    <p role="alert" className="text-base font-semibold text-red-700">
                      O valor recebido é menor que o valor do pagamento.
                    </p>
                  )}
                </>
              )}
            </div>
          );
        })}

        <Button
          variante="secundario"
          className="self-start px-4 py-2 text-base"
          onClick={() => {
            setPagamentos((anteriores) => [...anteriores, { chave: crypto.randomUUID(), formaPagamento: 'pix', valorReais: '', valorRecebidoReais: '' }]);
            falar('Pagamento adicionado. Informe a forma e o valor.');
          }}
        >
          + Adicionar outra forma de pagamento
        </Button>

        <div role="status" className={`rounded-xl px-4 py-2.5 text-base font-bold ${restante === 0 && total > 0 ? 'bg-green-50 text-green-800' : 'bg-yellow-50 text-yellow-900'}`}>
          {total === 0
            ? 'Adicione itens ao carrinho.'
            : restante === 0
              ? 'Pagamentos conferem com o total.'
              : restante > 0
                ? `Faltam ${formatarDinheiro(restante)} em pagamentos.`
                : `Pagamentos excedem o total em ${formatarDinheiro(-restante)}.`}
        </div>

        <Button variante="sucesso" className="w-full py-5 text-2xl" disabled={finalizando || itens.length === 0 || restante !== 0 || total <= 0} onClick={() => finalizar(false)}>
          {finalizando ? 'Finalizando...' : 'Finalizar venda'}
        </Button>
      </section>
    </div>
  );
}
