import { useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { EscolhaCorImpressao } from '../components/impressao/EscolhaCorImpressao';
import { Button } from '../components/ui/Button';
import { Image as ImageIcon } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Card } from '../components/ui/Card';
import { falar, falarDinheiro } from '../services/fala';
import { anunciar } from '../services/anuncios';
import { formatarDinheiro } from '../services/formatacao';
import { useCarrinho } from '../services/carrinho';
import { buscarPrecosImpressao, prepararPaginasParaImpressao, ROTULO_COR } from '../services/impressao';
import { api } from '../services/api';
import type { CorImpressao } from '../services/impressao';

interface ImagemSelecionada {
  chave: string;
  nome: string;
  url: string;
}

let proximaChave = 1;

/** Impressão de imagens do cliente: cada imagem sai em uma página. */
export default function ImpressaoImagens() {
  const navigate = useNavigate();
  const { adicionarServico } = useCarrinho();
  const [cor, setCor] = useState<CorImpressao>('preto-e-branco');
  const [imagens, setImagens] = useState<ImagemSelecionada[]>([]);
  const [copias, setCopias] = useState(1);
  const [imprimindo, setImprimindo] = useState(false);
  const [impressaoFalhou, setImpressaoFalhou] = useState(false);
  const [precos, setPrecos] = useState<Record<CorImpressao, { id: number; nome: string; precoCentavos: number; unidadeCobranca: string } | null>>({
    colorido: null,
    'preto-e-branco': null,
  });

  useEffect(() => {
    buscarPrecosImpressao()
      .then((encontrados) => {
        setPrecos({ colorido: encontrados.colorido, 'preto-e-branco': encontrados['preto-e-branco'] });
      })
      .catch(() => {});
  }, []);

  const totalPaginas = imagens.length * Math.max(copias, 1);
  const servico = precos[cor];
  const totalCentavos = servico ? totalPaginas * servico.precoCentavos : null;

  const pretoebranco = cor === 'preto-e-branco';

  const aoSelecionarArquivos = (evento: ChangeEvent<HTMLInputElement>) => {
    const arquivos = Array.from(evento.target.files ?? []).filter((a) => a.type.startsWith('image/'));
    if (arquivos.length === 0) {
      falar('Nenhuma imagem selecionada.');
      return;
    }
    const novas = arquivos.map((arquivo) => ({
      chave: `img-${proximaChave++}`,
      nome: arquivo.name,
      url: URL.createObjectURL(arquivo),
    }));
    setImagens((anteriores) => [...anteriores, ...novas]);
    const mensagem = novas.length === 1 ? 'Uma imagem adicionada.' : `${novas.length} imagens adicionadas.`;
    falar(mensagem);
    anunciar(mensagem);
    evento.target.value = '';
  };

  const removerImagem = (chave: string) => {
    setImagens((anteriores) => {
      const removida = anteriores.find((i) => i.chave === chave);
      if (removida) URL.revokeObjectURL(removida.url);
      return anteriores.filter((i) => i.chave !== chave);
    });
    falar('Imagem removida.');
  };

  const textoCobranca = useMemo(() => {
    if (totalPaginas === 0) return '';
    const base = `${totalPaginas} ${totalPaginas === 1 ? 'página' : 'páginas'} de impressão ${ROTULO_COR[cor].toLowerCase()}`;
    if (totalCentavos === null || !servico) return base;
    return `${base}, total ${falarDinheiro(totalCentavos)}`;
  }, [totalPaginas, totalCentavos, cor, servico]);

  // A impressão é feita pelo servidor, direto na impressora padrão do
  // Windows, sem abrir nenhuma janela. O serviço só entra no carrinho
  // quando a impressora aceita o trabalho — impressão que não sai não é cobrada.
  const aoImprimir = async () => {
    if (imagens.length === 0) {
      falar('Selecione pelo menos uma imagem.');
      return;
    }
    setImprimindo(true);
    setImpressaoFalhou(false);
    falar('Enviando para a impressora. Aguarde.');
    try {
      const paginasFinais = await prepararPaginasParaImpressao(imagens.map((i) => i.url), cor, copias);
      await api.post('/api/impressao/paginas', { paginas: paginasFinais });
      if (servico && totalCentavos !== null) {
        adicionarServico(servico, totalPaginas);
        const mensagemCarrinho = `${totalPaginas} ${totalPaginas === 1 ? 'página' : 'páginas'} de ${servico.nome} adicionadas ao carrinho, total ${falarDinheiro(totalCentavos)}.`;
        falar(`Impressão enviada para a impressora. ${mensagemCarrinho}`);
        anunciar(mensagemCarrinho);
      } else {
        falar(`Impressão enviada para a impressora. Lembre-se: cobrar ${textoCobranca}.`);
      }
    } catch {
      setImpressaoFalhou(true);
      falar('A impressão não foi enviada. Verifique se a impressora está ligada e tem papel, e toque em tentar imprimir de novo. Nada foi cobrado.');
      anunciar('A impressão falhou. Nada foi cobrado.');
    } finally {
      setImprimindo(false);
    }
  };

  return (
    <>
      <main className="px-4 py-6 lg:px-8 print:hidden">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          <CabecalhoPagina titulo="Impressão de imagens" icone={ImageIcon} resumo="Impressão de imagens. Passo um: escolha preto e branco ou colorido. Passo dois: selecione as imagens do cliente. Passo três: informe o número de cópias. Ao imprimir, o valor entra sozinho no carrinho de compras. Depois é só finalizar o pagamento no carrinho." />

          <Card>
            <EscolhaCorImpressao valor={cor} aoMudar={setCor} />
          </Card>

          <Card>
            <fieldset>
              <legend className="mb-3 text-lg font-bold text-gray-800">2. Selecione as imagens</legend>
              <label
                className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-blue-400 bg-blue-50 px-6 py-8 text-center hover:bg-blue-100 focus-within:outline-none focus-within:ring-4 focus-within:ring-blue-400"
                onFocus={() => falar('Selecionar imagens do computador')}
                tabIndex={0}
              >
                <span className="text-xl font-bold text-blue-800">Toque aqui para escolher as imagens</span>
                <span className="text-base text-gray-600">Pode selecionar várias de uma vez</span>
                <input type="file" accept="image/*" multiple className="sr-only" onChange={aoSelecionarArquivos} />
              </label>

              {imagens.length > 0 && (
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Imagens selecionadas">
                  {imagens.map((imagem) => (
                    <li key={imagem.chave} className="relative rounded-lg border border-gray-200 bg-white p-2">
                      <img
                        src={imagem.url}
                        alt={`Imagem selecionada: ${imagem.nome}`}
                        className="h-32 w-full rounded object-contain"
                        style={pretoebranco ? { filter: 'grayscale(1)' } : undefined}
                      />
                      <button
                        type="button"
                        aria-label={`Remover imagem ${imagem.nome}`}
                        onClick={() => removerImagem(imagem.chave)}
                        className="absolute -right-2 -top-2 rounded-full bg-red-600 p-2 text-white shadow hover:bg-red-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-400"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>
          </Card>

          <Card>
            <fieldset>
              <legend className="mb-3 text-lg font-bold text-gray-800">3. Quantas cópias?</legend>
              <input
                type="number"
                min={1}
                value={copias}
                aria-label="Número de cópias de cada imagem"
                onChange={(e) => setCopias(Math.max(1, parseInt(e.target.value, 10) || 1))}
                onFocus={() => falar('Número de cópias de cada imagem')}
                className="w-32 rounded-lg border-2 border-gray-400 px-4 py-3 text-center text-2xl font-bold focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
              />
            </fieldset>

            {totalPaginas > 0 && (
              <div className="mt-4 rounded-lg border-2 border-green-300 bg-green-50 px-4 py-3">
                <div className="flex items-center gap-2">
                  <p className="flex-1 text-lg font-bold text-green-900">
                    {totalPaginas} {totalPaginas === 1 ? 'página' : 'páginas'} no total
                    {totalCentavos !== null && servico && (
                      <>
                        {' '}
                        — {formatarDinheiro(totalCentavos)}
                        <span className="block text-base font-semibold text-green-800">
                          ({servico.nome}: {formatarDinheiro(servico.precoCentavos)} por página) — entra no carrinho ao imprimir
                        </span>
                      </>
                    )}
                  </p>
                  <BotaoOuvir texto={`${textoCobranca}. Ao imprimir, o valor entra no carrinho de compras.`} rotulo="Ouvir" />
                </div>
              </div>
            )}
          </Card>

          {impressaoFalhou && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3">
              <p role="alert" className="mb-3 text-lg font-semibold text-amber-900">
                A impressão não saiu. Verifique se a impressora está ligada e tem papel. Nada foi cobrado.
              </p>
              <Button variante="aviso" onClick={aoImprimir} disabled={imprimindo} className="w-full">
                {imprimindo ? 'Enviando para a impressora...' : 'Tentar imprimir de novo'}
              </Button>
            </div>
          )}

          <Button variante="sucesso" onClick={aoImprimir} disabled={imagens.length === 0 || imprimindo} className="w-full">
            {imprimindo ? 'Enviando para a impressora...' : 'Imprimir'}
          </Button>
          <Button variante="secundario" onClick={() => navigate('/impressao')}>
            Voltar ao menu de impressão
          </Button>
        </div>
      </main>
    </>
  );
}
