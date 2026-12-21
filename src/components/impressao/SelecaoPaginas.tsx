import { Check, X } from 'lucide-react';
import { falar } from '../../services/fala';

interface SelecaoPaginasProps {
  /** Páginas renderizadas como imagens (dataURL ou URL). */
  paginas: string[];
  /** Uma posição por página: true = vai imprimir. */
  selecionadas: boolean[];
  /** Alterna a seleção de uma página. */
  aoAlternar: (indice: number) => void;
  /** Marca todas as páginas. */
  aoSelecionarTodas: () => void;
  /** Aplica o filtro cinza da prévia de preto e branco. */
  pretoebranco: boolean;
}

/**
 * Seleção visual de páginas para impressão: todas vêm marcadas por padrão
 * e a pessoa toca na página para remover ou incluir. A página removida
 * fica apagada e com um X vermelho — feedback visual forte para quem
 * não sabe ler — e toda mudança é falada.
 */
export function SelecaoPaginas({ paginas, selecionadas, aoAlternar, aoSelecionarTodas, pretoebranco }: SelecaoPaginasProps) {
  const totalSelecionadas = selecionadas.filter(Boolean).length;
  const algumaRemovida = totalSelecionadas < paginas.length;

  const alternar = (indice: number) => {
    const estavaSelecionada = selecionadas[indice];
    aoAlternar(indice);
    if (estavaSelecionada) {
      falar(`Página ${indice + 1} removida. Ela não vai ser impressa. Toque nela de novo se quiser incluir.`);
    } else {
      falar(`Página ${indice + 1} incluída. Ela vai ser impressa.`);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-base font-semibold text-gray-700" aria-live="polite">
          {totalSelecionadas === paginas.length
            ? `Todas as ${paginas.length} ${paginas.length === 1 ? 'página' : 'páginas'} vão ser impressas. Toque numa página para remover.`
            : `${totalSelecionadas} de ${paginas.length} páginas vão ser impressas.`}
        </p>
        {algumaRemovida && (
          <button
            type="button"
            onClick={() => {
              aoSelecionarTodas();
              falar('Todas as páginas selecionadas de novo.');
            }}
            onFocus={() => falar('Selecionar todas as páginas de novo')}
            className="rounded-lg border-2 border-blue-500 bg-blue-50 px-4 py-2 text-base font-bold text-blue-800 hover:bg-blue-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
          >
            Selecionar todas
          </button>
        )}
      </div>

      <div className="mt-3 grid max-h-96 grid-cols-2 gap-3 overflow-y-auto rounded-lg border-2 border-gray-200 bg-gray-50 p-3 sm:grid-cols-3" role="group" aria-label="Escolha quais páginas imprimir">
        {paginas.map((imagem, indice) => {
          const selecionada = selecionadas[indice];
          return (
            <button
              key={indice}
              type="button"
              aria-pressed={selecionada}
              aria-label={`Página ${indice + 1}, ${selecionada ? 'vai ser impressa' : 'não vai ser impressa'}. Toque para ${selecionada ? 'remover' : 'incluir'}.`}
              onClick={() => alternar(indice)}
              className={`relative rounded-lg border-4 bg-white p-1 shadow-sm transition focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 ${
                selecionada ? 'border-blue-500' : 'border-gray-300 opacity-50'
              }`}
            >
              <img
                src={imagem}
                alt=""
                aria-hidden="true"
                className="w-full rounded object-contain"
                style={
                  selecionada
                    ? pretoebranco
                      ? { filter: 'grayscale(1)' }
                      : undefined
                    : { filter: 'grayscale(1) brightness(1.1)' }
                }
              />
              <span
                aria-hidden="true"
                className={`absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white shadow ${
                  selecionada ? 'bg-blue-600 text-white' : 'bg-red-600 text-white'
                }`}
              >
                {selecionada ? <Check size={18} strokeWidth={3} /> : <X size={18} strokeWidth={3} />}
              </span>
              <span className={`block text-center text-sm font-semibold ${selecionada ? 'text-gray-700' : 'text-red-700'}`}>
                Página {indice + 1}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
