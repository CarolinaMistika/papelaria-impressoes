import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, Camera, CreditCard, Printer, Mail, CheckCircle, RefreshCw, Smartphone } from 'lucide-react';
import QRCode from 'qrcode';
import { BotaoOuvirTela } from '../components/acessibilidade/BotaoOuvirTela';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { EscolhaCorImpressao } from '../components/impressao/EscolhaCorImpressao';
import { SelecaoPaginas } from '../components/impressao/SelecaoPaginas';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { falar, falarDinheiro } from '../services/fala';
import { formatarDinheiro } from '../services/formatacao';
import { api } from '../services/api';
import { buscarPrecosImpressao, prepararPaginasParaImpressao } from '../services/impressao';
import type { CorImpressao } from '../services/impressao';
import { renderizarPdfParaImagens } from '../services/pdfPaginas';
import { iniciarCobranca } from '../services/pagamentoMaquininha';

type Etapa = 'inicio' | 'arquivo' | 'opcoes' | 'pagamento' | 'imprimindo' | 'finalizado';
type TipoServico = 'documento' | 'imagem';

interface ArquivoRecebido {
  nome: string;
  tamanhoBytes: number;
  tipo: 'pdf' | 'imagem';
  recebidoEm: string;
}

/**
 * Tela de autoatendimento: o cliente imprime e paga sozinho.
 * Não tem nenhum acesso às áreas de operação da loja.
 *
 * Pagamento: a estrutura já está pronta para a integração com a
 * maquininha (Mercado Pago Point). Enquanto ela não é configurada,
 * a confirmação é manual para testes.
 */
export default function Autoatendimento() {
  const [etapa, setEtapa] = useState<Etapa>('inicio');
  const [tipoServico, setTipoServico] = useState<TipoServico>('documento');
  const [cor, setCor] = useState<CorImpressao>('preto-e-branco');
  const [copias, setCopias] = useState(1);

  // Páginas prontas para impressão: imagens em base64 ou URLs do servidor.
  const [paginas, setPaginas] = useState<string[]>([]);
  const [selecionadas, setSelecionadas] = useState<boolean[]>([]);
  const [nomeOriginal, setNomeOriginal] = useState('');
  const [arquivosRecebidosUsados, setArquivosRecebidosUsados] = useState<string[]>([]);
  const [processando, setProcessando] = useState('');
  const [erro, setErro] = useState('');

  const [recebidos, setRecebidos] = useState<ArquivoRecebido[]>([]);
  const [formularioUrl, setFormularioUrl] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [precos, setPrecos] = useState<Record<CorImpressao, { nome: string; precoCentavos: number } | null>>({
    colorido: null,
    'preto-e-branco': null,
  });

  useEffect(() => {
    api
      .get<{ formularioUrl: string }>('/api/configuracoes/autoatendimento')
      .then((config) => {
        setFormularioUrl(config.formularioUrl);
        if (config.formularioUrl) {
          QRCode.toDataURL(config.formularioUrl, { width: 320, margin: 2 })
            .then(setQrCodeUrl)
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    buscarPrecosImpressao()
      .then((encontrados) => {
        setPrecos({
          colorido: encontrados.colorido ? { nome: encontrados.colorido.nome, precoCentavos: encontrados.colorido.precoCentavos } : null,
          'preto-e-branco': encontrados['preto-e-branco']
            ? { nome: encontrados['preto-e-branco'].nome, precoCentavos: encontrados['preto-e-branco'].precoCentavos }
            : null,
        });
      })
      .catch(() => {});
  }, []);

  const carregarRecebidos = async () => {
    try {
      const dados = await api.get<{ arquivos: ArquivoRecebido[] }>('/api/autoatendimento/recebidos');
      setRecebidos(dados.arquivos);
      return dados.arquivos.length;
    } catch {
      setRecebidos([]);
      return 0;
    }
  };

  // Enquanto o cliente está na etapa de escolha do arquivo, a tela
  // verifica sozinha se chegou arquivo novo a cada 8 segundos.
  useEffect(() => {
    if (etapa !== 'arquivo') return;
    const intervalo = setInterval(() => {
      carregarRecebidos();
    }, 8000);
    return () => clearInterval(intervalo);
  }, [etapa]);

  const verificarArquivosNovos = async () => {
    const quantidade = await carregarRecebidos();
    if (quantidade === 0) {
      falar('Ainda não chegou nenhum arquivo. Se você acabou de enviar, aguarde um pouco e tente de novo.');
    } else {
      falar(quantidade === 1 ? 'Um arquivo disponível. Toque nele para continuar.' : `${quantidade} arquivos disponíveis. Toque no seu arquivo para continuar.`);
    }
  };

  const pretoebranco = cor === 'preto-e-branco';
  const numeroSelecionadas = selecionadas.filter(Boolean).length;
  const totalPaginas = numeroSelecionadas * Math.max(copias, 1);
  const servico = precos[cor];
  const totalCentavos = servico ? totalPaginas * servico.precoCentavos : null;

  const recomecar = () => {
    setEtapa('inicio');
    setPaginas([]);
    setSelecionadas([]);
    setNomeOriginal('');
    setArquivosRecebidosUsados([]);
    setCopias(1);
    setCor('preto-e-branco');
    setErro('');
    setProcessando('');
    setImpressaoFalhou(false);
    setTentativaImpressao(0);
  };

  const escolherServico = (tipo: TipoServico) => {
    setTipoServico(tipo);
    setEtapa('arquivo');
    carregarRecebidos();
    falar(
      tipo === 'documento'
        ? 'Impressão de documento. Envie o arquivo pelo celular: aponte a câmera para o código quadrado na tela.'
        : 'Impressão de imagem. Envie a imagem pelo celular: aponte a câmera para o código quadrado na tela.',
    );
  };

  const falhaArquivo = (mensagem: string) => {
    setErro(mensagem);
    falar(mensagem);
  };

  const processarPdfBytes = async (bytes: ArrayBuffer, nome: string) => {
    setProcessando('Preparando o documento, aguarde...');
    try {
      const paginasRenderizadas = await renderizarPdfParaImagens(bytes, (atual, total) => {
        setProcessando(`Preparando página ${atual} de ${total}...`);
      });
      setPaginas(paginasRenderizadas);
      setSelecionadas(paginasRenderizadas.map(() => true));
      setNomeOriginal(nome);
      setProcessando('');
      setEtapa('opcoes');
      falar(
        `Documento pronto com ${paginasRenderizadas.length} ${paginasRenderizadas.length === 1 ? 'página' : 'páginas'}. Todas vão ser impressas — se quiser tirar alguma, toque nela na tela. Depois escolha preto e branco ou colorido e o número de cópias.`,
      );
    } catch {
      setProcessando('');
      falhaArquivo('Não foi possível ler este PDF. Ele pode estar protegido ou corrompido. Chame o atendente.');
    }
  };

  const aoEscolherRecebido = async (arquivo: ArquivoRecebido) => {
    setErro('');
    if (arquivo.tipo === 'imagem') {
      if (tipoServico !== 'imagem') {
        falhaArquivo('Este arquivo é uma imagem. Volte e escolha impressão de imagem.');
        return;
      }
      setPaginas([`/api/autoatendimento/recebidos/${encodeURIComponent(arquivo.nome)}`]);
      setSelecionadas([true]);
      setNomeOriginal(arquivo.nome);
      setArquivosRecebidosUsados([arquivo.nome]);
      setEtapa('opcoes');
      falar('Imagem pronta. Agora escolha preto e branco ou colorido e o número de cópias.');
      return;
    }

    if (tipoServico !== 'documento') {
      falhaArquivo('Este arquivo é um PDF. Volte e escolha impressão de documento.');
      return;
    }

    setProcessando('Baixando o arquivo...');
    try {
      const resposta = await fetch(`/api/autoatendimento/recebidos/${encodeURIComponent(arquivo.nome)}`);
      if (!resposta.ok) throw new Error();
      const bytes = await resposta.arrayBuffer();
      setArquivosRecebidosUsados([arquivo.nome]);
      await processarPdfBytes(bytes, arquivo.nome);
    } catch {
      setProcessando('');
      falhaArquivo('Não foi possível abrir este arquivo. Chame o atendente.');
    }
  };

  const irParaPagamento = () => {
    if (totalCentavos === null) {
      falhaArquivo('Não foi possível calcular o preço. Chame o atendente.');
      return;
    }
    if (numeroSelecionadas === 0) {
      falar('Nenhuma página selecionada. Toque nas páginas que você quer imprimir.');
      return;
    }
    setEtapa('pagamento');
    falar(`Total a pagar: ${falarDinheiro(totalCentavos)}. Pague na maquininha de cartão.`);
  };

  const [tentativaImpressao, setTentativaImpressao] = useState(0);
  const [impressaoFalhou, setImpressaoFalhou] = useState(false);

  const confirmarPagamentoEImprimir = async () => {
    if (totalCentavos === null) return;
    // Registra a cobrança pela abstração da maquininha (integração real virá aqui).
    await iniciarCobranca(totalCentavos, `Impressão de ${totalPaginas} páginas`);

    falar('Pagamento confirmado. Enviando para a impressora. Aguarde.');
    setImpressaoFalhou(false);
    setEtapa('imprimindo');
  };

  // A impressão é feita pelo servidor, direto na impressora padrão do
  // Windows, sem abrir nenhuma janela: o cliente não precisa fazer nada.
  // Se falhar, pode tentar de novo sem nova cobrança. O arquivo recebido
  // só é apagado depois de impresso com sucesso — assim ele não pode ser
  // impresso (e cobrado) duas vezes.
  useEffect(() => {
    if (etapa !== 'imprimindo') return;
    let cancelado = false;

    const executar = async () => {
      try {
        const paginasFinais = await prepararPaginasParaImpressao(paginas.filter((_, indice) => selecionadas[indice]), cor, copias);
        await api.post('/api/autoatendimento/imprimir', { paginas: paginasFinais });
        if (cancelado) return;
        for (const nome of arquivosRecebidosUsados) {
          api.delete(`/api/autoatendimento/recebidos/${encodeURIComponent(nome)}`).catch(() => {});
        }
        falar('Impressão enviada para a impressora. Aguarde o documento sair.');
        setEtapa('finalizado');
      } catch (erro) {
        if (cancelado) return;
        console.error('Falha na impressão:', erro);
        setImpressaoFalhou(true);
        falar('A impressão não foi enviada. Toque em tentar imprimir de novo. Se não funcionar, chame o atendente.');
      }
    };
    executar();

    return () => {
      cancelado = true;
    };
  }, [etapa, tentativaImpressao, paginas, selecionadas, cor, copias, arquivosRecebidosUsados]);

  const tentarImprimirDeNovo = () => {
    setImpressaoFalhou(false);
    setTentativaImpressao((t) => t + 1);
    falar('Tentando imprimir de novo. Aguarde.');
  };

  useEffect(() => {
    if (etapa !== 'finalizado') return;
    const temporizador = setTimeout(recomecar, 15000);
    return () => clearTimeout(temporizador);
  }, [etapa]);

  return (
    <>
      <main className="min-h-screen bg-blue-900 px-4 py-8 print:hidden">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          <div className="text-center text-white">
            <h1 className="text-4xl font-bold">Papelaria Marwan</h1>
            <p className="mt-1 text-2xl">Autoatendimento de impressão</p>
          </div>

          <BotaoOuvirTela resumo="Autoatendimento de impressão da Papelaria Marwan. Aqui você imprime documentos e imagens e paga sozinho na maquininha de cartão." />

          {etapa === 'inicio' && (
            <Card className="flex flex-col gap-4">
              <p className="text-center text-2xl font-bold text-gray-800">O que você quer imprimir?</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => escolherServico('documento')}
                  className="flex flex-col items-center gap-3 rounded-xl border-4 border-blue-200 bg-white px-6 py-8 hover:border-blue-500 hover:bg-blue-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                >
                  <FileText size={64} className="text-blue-700" aria-hidden="true" />
                  <span className="text-2xl font-bold text-gray-800">Documento PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => escolherServico('imagem')}
                  className="flex flex-col items-center gap-3 rounded-xl border-4 border-blue-200 bg-white px-6 py-8 hover:border-blue-500 hover:bg-blue-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                >
                  <ImageIcon size={64} className="text-blue-700" aria-hidden="true" />
                  <span className="text-2xl font-bold text-gray-800">Imagem ou foto</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  falar('Para fotos três por quatro, chame o atendente.');
                }}
                className="flex items-center justify-center gap-3 rounded-xl border-2 border-gray-300 bg-gray-50 px-6 py-4 text-lg font-semibold text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
              >
                <Camera size={28} aria-hidden="true" />
                Foto 3x4? Chame o atendente
              </button>
            </Card>
          )}

          {etapa === 'arquivo' && (
            <Card className="flex flex-col gap-5">
              <p className="text-center text-2xl font-bold text-gray-800">Envie o arquivo pelo celular</p>

              {erro && (
                <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-lg font-semibold text-red-700">
                  {erro}
                </p>
              )}
              {processando && (
                <p role="status" className="rounded-lg bg-blue-50 px-4 py-3 text-center text-xl font-bold text-blue-800">
                  {processando}
                </p>
              )}

              {qrCodeUrl && (
                <div className="rounded-xl border-4 border-green-300 bg-green-50 px-6 py-6 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <Smartphone size={40} className="text-green-700" aria-hidden="true" />
                    <p className="text-xl font-bold text-gray-800">
                      Envie o arquivo pelo celular
                      <span className="block text-base font-normal text-gray-600">
                        Escaneie o código, envie o arquivo no formulário e depois toque em verificar arquivos novos
                      </span>
                    </p>
                    <img src={qrCodeUrl} alt="Código QR para enviar o arquivo pelo celular" className="h-56 w-56 rounded-lg border-4 border-white shadow" />
                    <p className="break-all text-sm text-gray-500">{formularioUrl}</p>
                    <BotaoOuvir texto="Para enviar o arquivo, aponte a câmera do seu celular para o código quadrado na tela. Um formulário vai abrir no celular. Envie o arquivo por lá e depois toque no botão verificar arquivos novos aqui na tela." rotulo="Ouvir como enviar" />
                  </div>
                </div>
              )}

              {!qrCodeUrl && (
                <p role="alert" className="rounded-lg bg-yellow-50 px-4 py-3 text-lg font-semibold text-yellow-800">
                  O envio de arquivos não está configurado. Chame o atendente.
                </p>
              )}

              <div className="rounded-xl border-4 border-blue-200 bg-white px-6 py-6">
                <div className="flex items-center gap-4">
                  <Mail size={48} className="shrink-0 text-blue-700" aria-hidden="true" />
                  <p className="flex-1 text-xl font-bold text-gray-800">
                    Arquivos recebidos
                    <span className="block text-base font-normal text-gray-600">Arquivos que você enviou para a papelaria</span>
                  </p>
                  <button
                    type="button"
                    onClick={verificarArquivosNovos}
                    className="flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-lg font-bold text-white shadow hover:bg-blue-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                  >
                    <RefreshCw size={24} aria-hidden="true" />
                    Verificar arquivos novos
                  </button>
                </div>
                {recebidos.length === 0 ? (
                  <p className="mt-3 text-center text-lg text-gray-500">Nenhum arquivo recebido no momento.</p>
                ) : (
                  <ul className="mt-4 flex flex-col gap-2">
                    {recebidos.map((arquivo) => (
                      <li key={arquivo.nome}>
                        <button
                          type="button"
                          disabled={Boolean(processando)}
                          onClick={() => aoEscolherRecebido(arquivo)}
                          className="flex w-full items-center gap-3 rounded-lg border-2 border-gray-200 px-4 py-3 text-left hover:border-blue-400 hover:bg-blue-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 disabled:opacity-50"
                        >
                          {arquivo.tipo === 'pdf' ? (
                            <FileText size={28} className="shrink-0 text-red-600" aria-hidden="true" />
                          ) : (
                            <ImageIcon size={28} className="shrink-0 text-green-600" aria-hidden="true" />
                          )}
                          <span className="text-lg font-semibold text-gray-800">{arquivo.nome}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <Button variante="secundario" onClick={recomecar}>
                Voltar ao começo
              </Button>
            </Card>
          )}

          {etapa === 'opcoes' && (
            <>
              <Card>
                <div className="flex items-center gap-2">
                  <p className="flex-1 text-lg font-bold text-gray-800">Confira o arquivo antes de imprimir</p>
                  <BotaoOuvir
                    texto={`Este é o arquivo ${nomeOriginal}, com ${paginas.length} ${paginas.length === 1 ? 'página' : 'páginas'}. Confira na tela se está certo antes de pagar. Todas as páginas vão ser impressas — se quiser tirar alguma, toque nela na tela.`}
                    rotulo="Ouvir sobre o arquivo"
                  />
                </div>
                <div className="mt-3">
                  {paginas.length > 1 ? (
                    <SelecaoPaginas
                      paginas={paginas}
                      selecionadas={selecionadas}
                      aoAlternar={(indice) => setSelecionadas((anteriores) => anteriores.map((valor, i) => (i === indice ? !valor : valor)))}
                      aoSelecionarTodas={() => setSelecionadas((anteriores) => anteriores.map(() => true))}
                      pretoebranco={pretoebranco}
                    />
                  ) : (
                    <div className="grid max-h-96 grid-cols-2 gap-3 overflow-y-auto rounded-lg border-2 border-gray-200 bg-gray-50 p-3 sm:grid-cols-3">
                      {paginas.map((imagem, indice) => (
                        <img
                          key={indice}
                          src={imagem}
                          alt={`Página ${indice + 1} de ${paginas.length}`}
                          className="w-full rounded border border-gray-300 bg-white shadow-sm"
                          style={pretoebranco ? { filter: 'grayscale(1)' } : undefined}
                        />
                      ))}
                    </div>
                  )}
                </div>
                <p className="mt-2 text-center text-base text-gray-600">{nomeOriginal}</p>
              </Card>

              <Card>
                <EscolhaCorImpressao valor={cor} aoMudar={setCor} />
              </Card>

              <Card>
                <fieldset>
                  <legend className="mb-3 text-lg font-bold text-gray-800">Quantas cópias?</legend>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      aria-label="Diminuir cópias"
                      onClick={() => setCopias(Math.max(1, copias - 1))}
                      className="rounded-xl border-2 border-gray-400 px-6 py-3 text-3xl font-bold hover:bg-gray-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                    >
                      −
                    </button>
                    <span className="w-16 text-center text-4xl font-bold text-gray-800" aria-live="polite">
                      {copias}
                    </span>
                    <button
                      type="button"
                      aria-label="Aumentar cópias"
                      onClick={() => setCopias(copias + 1)}
                      className="rounded-xl border-2 border-gray-400 px-6 py-3 text-3xl font-bold hover:bg-gray-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
                    >
                      +
                    </button>
                  </div>
                </fieldset>

                <div className="mt-5 rounded-lg border-2 border-green-300 bg-green-50 px-4 py-4">
                  <div className="flex items-center gap-2">
                    <p className="flex-1 text-2xl font-bold text-green-900">
                      Total: {totalCentavos !== null ? formatarDinheiro(totalCentavos) : '—'}
                      <span className="block text-base font-semibold text-green-800">
                        {totalPaginas} {totalPaginas === 1 ? 'página' : 'páginas'} — {nomeOriginal}
                      </span>
                    </p>
                    {totalCentavos !== null && servico && (
                      <BotaoOuvir
                        texto={`Total a pagar: ${falarDinheiro(totalCentavos)}. ${totalPaginas} páginas de ${servico.nome}.`}
                        rotulo="Ouvir total"
                      />
                    )}
                  </div>
                </div>

                {erro && (
                  <p role="alert" className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-lg font-semibold text-red-700">
                    {erro}
                  </p>
                )}
              </Card>

              <div className="flex flex-col gap-3">
                <Button onClick={irParaPagamento} className="w-full">
                  Ir para o pagamento
                </Button>
                <Button variante="secundario" onClick={recomecar}>
                  Cancelar e voltar ao começo
                </Button>
              </div>
            </>
          )}

          {etapa === 'pagamento' && totalCentavos !== null && (
            <Card className="flex flex-col items-center gap-5">
              <CreditCard size={72} className="text-blue-700" aria-hidden="true" />
              <p className="text-center text-3xl font-bold text-gray-800">Total: {formatarDinheiro(totalCentavos)}</p>
              <p className="text-center text-xl text-gray-700">Passe ou insira o cartão na maquininha.</p>

              {/* Integração com a maquininha em configuração: quando ativa, o valor
                  aparece na maquininha sozinho e esta tela avança automaticamente. */}
              <div className="w-full rounded-lg border-2 border-yellow-300 bg-yellow-50 px-4 py-3 text-center">
                <p className="text-lg font-semibold text-yellow-900">Pagamento na maquininha em configuração.</p>
                <p className="text-base text-yellow-800">Por enquanto, chame o atendente para cobrar na maquininha.</p>
              </div>

              <div className="flex w-full flex-col gap-3">
                <Button variante="sucesso" onClick={confirmarPagamentoEImprimir} className="w-full">
                  Pagamento feito — imprimir
                </Button>
                <Button variante="secundario" onClick={recomecar}>
                  Cancelar e voltar ao começo
                </Button>
              </div>
            </Card>
          )}

          {etapa === 'imprimindo' && (
            <Card className="flex flex-col items-center gap-5">
              <Printer size={72} className={impressaoFalhou ? 'text-red-600' : 'text-blue-700'} aria-hidden="true" />
              {impressaoFalhou ? (
                <>
                  <p className="text-center text-3xl font-bold text-red-700">A impressão não foi enviada</p>
                  <p className="text-center text-xl text-gray-700">
                    Toque no botão abaixo para tentar de novo. Se não funcionar, chame o atendente — seu pagamento já foi feito e a impressão será resolvida.
                  </p>
                  <div className="flex items-center gap-2">
                    <BotaoOuvir texto="A impressão não foi enviada. Toque em tentar imprimir de novo. Se não funcionar, chame o atendente. Seu pagamento já foi feito e a impressão será resolvida." rotulo="Ouvir o que fazer" />
                  </div>
                  <Button variante="aviso" onClick={tentarImprimirDeNovo} className="w-full">
                    Tentar imprimir de novo
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-center text-3xl font-bold text-gray-800">Imprimindo...</p>
                  <p className="text-center text-xl text-gray-700">Aguarde o documento sair na impressora.</p>
                </>
              )}
            </Card>
          )}

          {etapa === 'finalizado' && (
            <Card className="flex flex-col items-center gap-5">
              <CheckCircle size={72} className="text-green-600" aria-hidden="true" />
              <p className="text-center text-3xl font-bold text-gray-800">Impressão enviada!</p>
              <p className="text-center text-xl text-gray-700">
                Aguarde na impressora. Obrigado por usar a Papelaria Marwan!
              </p>
              <div className="flex items-center gap-2">
                <Printer size={24} className="text-gray-500" aria-hidden="true" />
                <p className="text-base text-gray-500">Voltando ao começo em alguns segundos...</p>
              </div>
              <Button onClick={recomecar}>Imprimir outro documento</Button>
            </Card>
          )}
        </div>
      </main>
    </>
  );
}
