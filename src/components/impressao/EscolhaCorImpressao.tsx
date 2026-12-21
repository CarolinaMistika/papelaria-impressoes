import type { ReactNode } from 'react';
import { Palette, Contrast } from 'lucide-react';
import type { CorImpressao } from '../../services/impressao';
import { falar } from '../../services/fala';

interface EscolhaCorImpressaoProps {
  valor: CorImpressao;
  aoMudar: (cor: CorImpressao) => void;
}

/**
 * Escolha grande e visual entre impressão colorida e preto e branco.
 * Sempre a primeira decisão do fluxo de impressão.
 */
export function EscolhaCorImpressao({ valor, aoMudar }: EscolhaCorImpressaoProps) {
  const botao = (cor: CorImpressao, rotulo: string, icone: ReactNode, falaAjuda: string) => {
    const selecionado = valor === cor;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={selecionado}
        onClick={() => {
          aoMudar(cor);
          falar(`${rotulo} selecionado.`);
        }}
        onFocus={() => falar(falaAjuda)}
        className={`flex flex-1 min-w-40 flex-col items-center gap-2 rounded-xl border-4 px-6 py-6 text-xl font-bold shadow focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 ${
          selecionado ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
        }`}
      >
        {icone}
        {rotulo}
        {selecionado && <span className="text-base font-semibold text-blue-700">selecionado</span>}
      </button>
    );
  };

  return (
    <fieldset>
      <legend className="mb-3 text-lg font-bold text-gray-800">1. Como vai imprimir?</legend>
      <div role="radiogroup" aria-label="Cor da impressão" className="flex flex-wrap gap-4">
        {botao('preto-e-branco', 'Preto e branco', <Contrast size={44} aria-hidden="true" />, 'Impressão em preto e branco, mais barata')}
        {botao('colorido', 'Colorido', <Palette size={44} aria-hidden="true" />, 'Impressão colorida')}
      </div>
    </fieldset>
  );
}
