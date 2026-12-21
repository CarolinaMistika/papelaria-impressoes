import { useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { jsPDF } from 'jspdf';
import { Button } from '../components/ui/Button';
import { Camera } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Card } from '../components/ui/Card';
import { falar, falarDinheiro } from '../services/fala';
import { useLeituraVoz } from '../services/useLeituraVoz';
import { anunciar } from '../services/anuncios';
import { api, FalhaApi } from '../services/api';
import { useCarrinho } from '../services/carrinho';
import { formatarDinheiro } from '../services/formatacao';
import {
  calcularFolhas,
  LAYOUT_FOTOS,
  FOTO_LARGURA,
  FOTO_ALTURA,
  MARGEM,
  ESPACO_X,
  ESPACO_Y,
  PAGINA_ALTURA,
} from '../services/fotosLayout';

const LAYOUT = LAYOUT_FOTOS;

interface ServicoFoto {
  id: number;
  nome: string;
  precoCentavos: number;
  unidadeCobranca: string;
}

export default function Fotos() {
  const leituraAtiva = useLeituraVoz();
  const { adicionarServico } = useCarrinho();
  const [imagemSelecionada, setImagemSelecionada] = useState<string | null>(null);
  const [quantidadeFotos, setQuantidadeFotos] = useState(8);
  const [servicoFoto, setServicoFoto] = useState<ServicoFoto | null>(null);
  const [imprimindo, setImprimindo] = useState(false);
  const [falhaImpressao, setFalhaImpressao] = useState<string | null>(null);

  const folhas = useMemo(() => calcularFolhas(quantidadeFotos), [quantidadeFotos]);
  const totalCentavos = servicoFoto ? folhas * servicoFoto.precoCentavos : null;

  useEffect(() => {
    api
      .get<ServicoFoto[]>('/api/servicos')
      .then((servicos) => {
        const foto = servicos.find((s) => s.unidadeCobranca === 'folha');
        if (foto) setServicoFoto(foto);
      })
      .catch(() => {
        // Sem preço, o gerador continua funcionando normalmente.
      });
  }, []);

  useEffect(() => {
    if (quantidadeFotos > 0) {
      anunciar(`O PDF terá ${folhas} ${folhas === 1 ? 'folha' : 'folhas'}.`);
    }
  }, [folhas, quantidadeFotos]);

  const aoTrocarArquivo = (evento: ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;
    if (!arquivo.type.startsWith('image/')) {
      falar('Arquivo inválido. Selecione uma imagem.');
      return;
    }
    const leitor = new FileReader();
    leitor.onloadend = () => {
      setImagemSelecionada(leitor.result as string);
      falar('Imagem selecionada.');
    };
    leitor.readAsDataURL(arquivo);
  };

  /** Monta o documento com as fotos em medidas exatas (3x4 cm), sem salvar. */
  const montarPdf = (): jsPDF | null => {
    if (!imagemSelecionada) {
      falar('Por favor, selecione uma imagem primeiro.');
      return null;
    }
    if (quantidadeFotos < 1) {
      falar('Informe uma quantidade de fotos maior que zero.');
      return null;
    }

    const doc = new jsPDF();
    const formatoImagem = imagemSelecionada
      .substring(imagemSelecionada.indexOf('/') + 1, imagemSelecionada.indexOf(';'))
      .toUpperCase();

    let x = MARGEM;
    let y = MARGEM;

    for (let i = 0; i < quantidadeFotos; i++) {
      if (i > 0 && i % LAYOUT.fotosPorLinha === 0) {
        x = MARGEM;
        y += FOTO_ALTURA + ESPACO_Y;
      }
      if (y + FOTO_ALTURA > PAGINA_ALTURA - MARGEM) {
        doc.addPage();
        x = MARGEM;
        y = MARGEM;
      }
      doc.addImage(imagemSelecionada, formatoImagem, x, y, FOTO_LARGURA, FOTO_ALTURA);
      x += FOTO_LARGURA + ESPACO_X;
    }

    return doc;
  };

  /**
   * Impressão automatizada: o PDF vai direto para a impressora pelo servidor,
   * sem baixar arquivo e sem janela de impressão. Como as medidas das fotos
   * precisam sair exatas, o servidor imprime o PDF pronto, sem redimensionar.
   * Só entra no carrinho quando a impressora aceita o trabalho.
   */
  const imprimirFotos = async () => {
    const doc = montarPdf();
    if (!doc) return;

    setImprimindo(true);
    setFalhaImpressao(null);
    falar(`Enviando ${quantidadeFotos} fotos para a impressora, em ${folhas} ${folhas === 1 ? 'folha' : 'folhas'}.`);
    try {
      const pdfBase64 = doc.output('datauristring');
      await api.post('/api/impressao/pdf', { pdfBase64 });

      if (servicoFoto && totalCentavos !== null) {
        adicionarServico(servicoFoto, folhas);
        const mensagemCarrinho = `${folhas} ${folhas === 1 ? 'folha' : 'folhas'} de ${servicoFoto.nome} adicionadas ao carrinho, total ${falarDinheiro(totalCentavos)}.`;
        falar(`Impressão enviada! As fotos vão sair na impressora. ${mensagemCarrinho}`);
        anunciar(mensagemCarrinho);
      } else {
        falar('Impressão enviada! As fotos vão sair na impressora.');
        anunciar('Impressão enviada.');
      }
    } catch (e) {
      const mensagem =
        e instanceof FalhaApi ? e.erro.mensagem : 'Não foi possível imprimir. Verifique se a impressora está ligada.';
      setFalhaImpressao(mensagem);
      falar(`A impressão não foi enviada. ${mensagem} Nada foi cobrado. Você pode tentar de novo.`);
      anunciar('A impressão falhou. Nada foi cobrado.');
    } finally {
      setImprimindo(false);
    }
  };

  /** Caminho alternativo para casos especiais: baixa o PDF sem cobrar. */
  const baixarPdf = () => {
    const doc = montarPdf();
    if (!doc) return;
    doc.save('fotos_3x4.pdf');
    falar('PDF baixado. Atenção: baixar não imprime nem cobra. Se imprimir este arquivo depois, adicione o serviço na venda.');
  };

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-6">
        <CabecalhoPagina titulo="Fotos 3x4" descricao="Imprima fotos 3 por 4 direto na impressora." icone={Camera} resumo="Fotos três por quatro. Passo um: selecione a imagem do cliente. Passo dois: informe a quantidade de fotos. Passo três: toque em imprimir fotos. A impressão sai sozinha na impressora, sem nenhuma janela, e o valor entra no carrinho de compras. Se a impressora falhar, nada é cobrado e você pode tentar de novo." />

        <Card className="w-full">
          <div className="flex flex-col gap-6">
            <div>
              <label htmlFor="arquivo-foto" className="mb-2 block text-lg font-semibold text-gray-800">
                1. Selecione a foto
              </label>
              <input
                id="arquivo-foto"
                type="file"
                accept="image/png, image/jpeg"
                onChange={aoTrocarArquivo}
                className="block w-full cursor-pointer text-lg text-gray-600 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-100 file:px-4 file:py-3 file:font-semibold file:text-blue-800 hover:file:bg-blue-200"
              />
            </div>

            {imagemSelecionada && (
              <div className="rounded-lg bg-gray-100 p-4 text-center">
                <p className="mb-2 text-base font-medium text-gray-700">Pré-visualização</p>
                <img
                  src={imagemSelecionada}
                  alt="Pré-visualização da foto selecionada"
                  className="mx-auto rounded border-4 border-white shadow-lg"
                  style={{ width: '90px', height: '120px', objectFit: 'cover' }}
                />
              </div>
            )}

            <div>
              <label htmlFor="quantidade-fotos" className="mb-2 block text-lg font-semibold text-gray-800">
                2. Quantidade de fotos
              </label>
              <input
                id="quantidade-fotos"
                type="number"
                value={quantidadeFotos}
                min={1}
                onChange={(e) => setQuantidadeFotos(parseInt(e.target.value, 10) || 0)}
                onFocus={() => falar('Quantidade de fotos')}
                className="w-full rounded-lg border-2 border-gray-400 px-4 py-3 text-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
              />
              {quantidadeFotos > 0 && (
                <output className="mt-3 block rounded-lg bg-blue-50 px-4 py-3 text-lg font-bold text-blue-900">
                  Vai imprimir em {folhas} {folhas === 1 ? 'folha' : 'folhas'}
                  {folhas > 0 && ` (cabem ${LAYOUT.fotosPorFolha} fotos por folha)`}
                </output>
              )}

              {servicoFoto && totalCentavos !== null && quantidadeFotos > 0 && (
                <div className="mt-3 rounded-lg border-2 border-green-300 bg-green-50 px-4 py-3">
                  <p className="text-lg font-bold text-green-900">
                    {folhas} {folhas === 1 ? 'folha' : 'folhas'} de {servicoFoto.nome} — {formatarDinheiro(totalCentavos)}
                    <span className="block text-base font-semibold text-green-800">entra no carrinho quando a impressão sai</span>
                  </p>
                  {leituraAtiva && (
                    <button
                      type="button"
                      onClick={() =>
                        falar(
                          `${folhas} ${folhas === 1 ? 'folha' : 'folhas'} de ${servicoFoto.nome}, total ${falarDinheiro(totalCentavos)}. Quando a impressão sai, o valor entra no carrinho de compras.`,
                        )
                      }
                      className="mt-1 text-base font-semibold text-green-800 underline"
                    >
                      Ouvir valor
                    </button>
                  )}
                </div>
              )}
            </div>

            {falhaImpressao && (
              <div role="alert" className="flex flex-col gap-3 rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3">
                <p className="text-lg font-bold text-red-800">A impressão não foi enviada. Nada foi cobrado.</p>
                <p className="text-base text-red-700">{falhaImpressao}</p>
                <Button variante="aviso" onClick={imprimirFotos} disabled={imprimindo} className="self-start px-4 py-2 text-base">
                  Tentar imprimir de novo
                </Button>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Button variante="sucesso" onClick={imprimirFotos} disabled={!imagemSelecionada || imprimindo} className="w-full">
                {imprimindo ? 'Enviando para a impressora...' : 'Imprimir fotos'}
              </Button>
              <Button variante="secundario" onClick={baixarPdf} disabled={!imagemSelecionada || imprimindo} className="w-full py-2 text-base">
                Baixar PDF (não imprime nem cobra)
              </Button>
            </div>

          </div>
        </Card>
      </div>
    </main>
  );
}
