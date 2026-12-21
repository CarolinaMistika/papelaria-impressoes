import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { EscolhaCorImpressao } from '../components/impressao/EscolhaCorImpressao';
import { SelecaoPaginas } from '../components/impressao/SelecaoPaginas';
import { Button } from '../components/ui/Button';
import { FileText } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Card } from '../components/ui/Card';
import { falar, falarDinheiro } from '../services/fala';
import { anunciar } from '../services/anuncios';
import { formatarDinheiro } from '../services/formatacao';
import { useCarrinho } from '../services/carrinho';
import { buscarPrecosImpressao, prepararPaginasParaImpressao, ROTULO_COR } from '../services/impressao';
import { api } from '../services/api';
import type { CorImpressao } from '../services/impressao';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Escala de renderização das páginas; 2x é suficiente para leitura nítida. */
const ESCALA_RENDERIZACAO = 2;

/**
 * Impressão de arquivos PDF. As páginas são renderizadas como imagens, o que
 * garante o preto e branco de verdade (não depende da configuração da impressora)
 * e permite contar as páginas para o preço.
 */
export default function ImpressaoArquivos() {
  const navigate = useNavigate();
  const { adicionarServico } = useCarrinho();
  const [cor, setCor] = useState<CorImpressao>('preto-e-branco');
  const [nomeArquivo, setNomeArquivo] = useState('');
  const [numeroPaginas, setNumeroPaginas] = useState(0);
  const [paginasRenderizadas, setPaginasRenderizadas] = useState<string[]>([]);
  const [copias, setCopias] = useState(1);
  const [processando, setProcessando] = useState(false);
  const [progresso, setProgresso] = useState('');
  const [imprimindo, setImprimindo] = useState(false);
  const [impressaoFalhou, setImpressaoFalhou] = useState(false);
  const [selecionadas, setSelecionadas] = useState<boolean[]>([]);
  const bytesPdfRef = useRef<ArrayBuffer | null>(null);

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

  const pretoebranco = cor === 'preto-e-branco';
  const numeroSelecionadas = selecionadas.filter(Boolean).length;
  const totalPaginas = numeroSelecionadas * Math.max(copias, 1);
  const servico = precos[cor];
  const totalCentavos = servico ? totalPaginas * servico.precoCentavos : null;

  const textoCobranca = () => {
    const base = `${totalPaginas} ${totalPaginas === 1 ? 'página' : 'páginas'} de impressão ${ROTULO_COR[cor].toLowerCase()}`;
    if (totalCentavos === null || !servico) return base;
    return `${base}, total ${falarDinheiro(totalCentavos)}`;
  };

  const renderizarPaginas = async (bytes: ArrayBuffer): Promise<string[]> => {
    const tarefa = pdfjs.getDocument({ data: bytes });
    const documento = await tarefa.promise;
    const imagensPaginas: string[] = [];

    for (let numero = 1; numero <= documento.numPages; numero++) {
      setProgresso(`Preparando página ${numero} de ${documento.numPages}...`);
      const pagina = await documento.getPage(numero);
      const area = pagina.getViewport({ scale: ESCALA_RENDERIZACAO });

      const canvas = document.createElement('canvas');
      canvas.width = area.width;
      canvas.height = area.height;
      const contexto = canvas.getContext('2d');
      if (!contexto) throw new Error('Não foi possível preparar a página.');

      await pagina.render({ canvas, viewport: area }).promise;
      imagensPaginas.push(canvas.toDataURL('image/jpeg', 0.92));
      pagina.cleanup();
    }

    await tarefa.destroy();
    return imagensPaginas;
  };

  const aoSelecionarArquivo = async (evento: ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!arquivo) return;

    if (arquivo.type !== 'application/pdf' && !arquivo.name.toLowerCase().endsWith('.pdf')) {
      falar('Este arquivo não é um PDF. No momento, a impressão de arquivos aceita somente PDF.');
      return;
    }

    setProcessando(true);
    setProgresso('Lendo o arquivo...');
    try {
      const bytes = await arquivo.arrayBuffer();
      bytesPdfRef.current = bytes;
      const paginas = await renderizarPaginas(bytes.slice(0));
      setNomeArquivo(arquivo.name);
      setNumeroPaginas(paginas.length);
      setPaginasRenderizadas(paginas);
      setSelecionadas(paginas.map(() => true));
      setImpressaoFalhou(false);
      const mensagem = `Arquivo ${arquivo.name} pronto. Ele tem ${paginas.length} ${paginas.length === 1 ? 'página' : 'páginas'}. Todas vão ser impressas — se quiser tirar alguma, toque nela na tela.`;
      falar(mensagem);
      anunciar(mensagem);
    } catch {
      falar('Não foi possível ler este arquivo PDF. Ele pode estar protegido ou corrompido.');
      setNomeArquivo('');
      setNumeroPaginas(0);
      setPaginasRenderizadas([]);
      setSelecionadas([]);
    } finally {
      setProcessando(false);
      setProgresso('');
    }
  };

  // A impressão é feita pelo servidor, direto na impressora padrão do
  // Windows, sem abrir nenhuma janela. O serviço só entra no carrinho
  // quando a impressora aceita o trabalho — impressão que não sai não é cobrada.
  const aoImprimir = async () => {
    if (paginasRenderizadas.length === 0) {
      falar('Selecione um arquivo PDF primeiro.');
      return;
    }
    const paginasEscolhidas = paginasRenderizadas.filter((_, indice) => selecionadas[indice]);
    if (paginasEscolhidas.length === 0) {
      falar('Nenhuma página selecionada. Toque nas páginas que você quer imprimir.');
      return;
    }
    setImprimindo(true);
    setImpressaoFalhou(false);
    falar('Enviando para a impressora. Aguarde.');
    try {
      const paginasFinais = await prepararPaginasParaImpressao(paginasEscolhidas, cor, copias);
      await api.post('/api/impressao/paginas', { paginas: paginasFinais });
      if (servico && totalCentavos !== null) {
        adicionarServico(servico, totalPaginas);
        const mensagemCarrinho = `${totalPaginas} ${totalPaginas === 1 ? 'página' : 'páginas'} de ${servico.nome} adicionadas ao carrinho, total ${falarDinheiro(totalCentavos)}.`;
        falar(`Impressão enviada para a impressora. ${mensagemCarrinho}`);
        anunciar(mensagemCarrinho);
      } else {
        falar(`Impressão enviada para a impressora. Lembre-se: cobrar ${textoCobranca()}.`);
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
          <CabecalhoPagina titulo="Impressão de arquivos" icone={FileText} resumo="Impressão de arquivos PDF. Passo um: escolha preto e branco ou colorido. Passo dois: selecione o arquivo PDF do cliente. Todas as páginas vêm marcadas para imprimir — se quiser tirar alguma, toque nela na tela. Passo três: informe o número de cópias. Ao imprimir, o valor entra sozinho no carrinho de compras. Depois é só finalizar o pagamento no carrinho." />

          <Card>
            <EscolhaCorImpressao valor={cor} aoMudar={setCor} />
            {pretoebranco && (
              <p className="mt-3 rounded-lg bg-gray-100 px-4 py-2 text-base text-gray-700">
                O preto e branco é aplicado pelo sistema — não precisa mudar nada na impressora.
              </p>
            )}
          </Card>

          <Card>
            <fieldset>
              <legend className="mb-3 text-lg font-bold text-gray-800">2. Selecione o arquivo PDF</legend>
              <label
                className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-blue-400 bg-blue-50 px-6 py-8 text-center hover:bg-blue-100 focus-within:outline-none focus-within:ring-4 focus-within:ring-blue-400"
                tabIndex={0}
                onFocus={() => falar('Selecionar arquivo PDF do computador')}
              >
                <span className="text-xl font-bold text-blue-800">
                  {processando ? progresso || 'Preparando...' : 'Toque aqui para escolher o arquivo PDF'}
                </span>
                <span className="text-base text-gray-600">Somente arquivos PDF</span>
                <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={processando} onChange={aoSelecionarArquivo} />
              </label>

              {processando && progresso && (
                <p role="status" className="mt-3 text-center text-lg font-semibold text-blue-800">
                  {progresso}
                </p>
              )}

              {nomeArquivo && !processando && (
                <div className="mt-4">
                  <p className="text-lg font-semibold text-gray-800">
                    {nomeArquivo} — {numeroPaginas} {numeroPaginas === 1 ? 'página' : 'páginas'}
                  </p>
                  <div className="mt-3">
                    <SelecaoPaginas
                      paginas={paginasRenderizadas}
                      selecionadas={selecionadas}
                      aoAlternar={(indice) => setSelecionadas((anteriores) => anteriores.map((valor, i) => (i === indice ? !valor : valor)))}
                      aoSelecionarTodas={() => setSelecionadas((anteriores) => anteriores.map(() => true))}
                      pretoebranco={pretoebranco}
                    />
                  </div>
                </div>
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
                aria-label="Número de cópias do documento"
                onChange={(e) => setCopias(Math.max(1, parseInt(e.target.value, 10) || 1))}
                onFocus={() => falar('Número de cópias do documento')}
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
                  <BotaoOuvir texto={`${textoCobranca()}. Ao imprimir, o valor entra no carrinho de compras.`} rotulo="Ouvir" />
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

          <Button variante="sucesso" onClick={aoImprimir} disabled={paginasRenderizadas.length === 0 || numeroSelecionadas === 0 || processando || imprimindo} className="w-full">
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
