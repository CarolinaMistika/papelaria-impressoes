import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Escala de renderização das páginas; 2x é suficiente para leitura nítida. */
const ESCALA_RENDERIZACAO = 2;

/**
 * Renderiza todas as páginas de um PDF como imagens JPEG em base64.
 * Isso permite contar páginas para o preço e garante que o filtro
 * de preto e branco funcione na impressão, sem depender da impressora.
 */
export async function renderizarPdfParaImagens(
  bytes: ArrayBuffer,
  aoProgressar?: (paginaAtual: number, totalPaginas: number) => void,
): Promise<string[]> {
  const tarefa = pdfjs.getDocument({ data: bytes });
  const documento = await tarefa.promise;
  const imagensPaginas: string[] = [];

  for (let numero = 1; numero <= documento.numPages; numero++) {
    aoProgressar?.(numero, documento.numPages);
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
}
