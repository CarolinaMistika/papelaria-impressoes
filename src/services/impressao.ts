import { api } from './api';

export type CorImpressao = 'colorido' | 'preto-e-branco';

interface ServicoImpressao {
  id: number;
  nome: string;
  precoCentavos: number;
  unidadeCobranca: string;
  ativo?: boolean;
}

/**
 * Busca os serviços de impressão cadastrados (colorida e preto e branco),
 * identificados pela unidade de cobrança "página" e pelo nome.
 * Se o operador renomear os serviços, a correspondência pode falhar —
 * nesse caso a tela informa só a quantidade de páginas, sem preço.
 */
export async function buscarPrecosImpressao(): Promise<Record<CorImpressao, ServicoImpressao | null>> {
  const servicos = await api.get<ServicoImpressao[]>('/api/servicos');
  const dePagina = servicos.filter((s) => s.unidadeCobranca === 'pagina' && s.ativo !== false);
  return {
    colorido: dePagina.find((s) => s.nome.toLowerCase().includes('colorid')) ?? null,
    'preto-e-branco': dePagina.find((s) => /preto|p\s*&\s*b|pb/i.test(s.nome.toLowerCase())) ?? null,
  };
}

export const ROTULO_COR: Record<CorImpressao, string> = {
  colorido: 'Colorido',
  'preto-e-branco': 'Preto e branco',
};

/** Carrega uma imagem a partir de dataURL ou URL do servidor. */
function carregarImagem(fonte: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const imagem = new Image();
    imagem.onload = () => resolve(imagem);
    imagem.onerror = () => reject(new Error('Falha ao carregar a imagem.'));
    imagem.src = fonte;
  });
}

/** Converte qualquer fonte de imagem (dataURL ou URL) em dataURL JPEG. */
export async function paraDataUrl(fonte: string): Promise<string> {
  if (fonte.startsWith('data:')) return fonte;
  const resposta = await fetch(fonte);
  if (!resposta.ok) throw new Error('Falha ao baixar a imagem.');
  const blob = await resposta.blob();
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onloadend = () => resolve(leitor.result as string);
    leitor.onerror = () => reject(new Error('Falha ao ler a imagem.'));
    leitor.readAsDataURL(blob);
  });
}

/** Converte uma imagem para preto e branco de verdade (pixel a pixel). */
export async function converterParaPretoeBranco(dataUrl: string): Promise<string> {
  const imagem = await carregarImagem(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = imagem.naturalWidth;
  canvas.height = imagem.naturalHeight;
  const contexto = canvas.getContext('2d');
  if (!contexto) throw new Error('Não foi possível preparar a imagem.');
  contexto.filter = 'grayscale(1)';
  contexto.drawImage(imagem, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Reencoda a imagem para JPEG. O servidor só embute JPEG no PDF de
 * impressão — sem isso, imagens PNG/WebP/GIF coloridas falhariam.
 */
async function reencodarParaJpeg(dataUrl: string): Promise<string> {
  if (dataUrl.startsWith('data:image/jpeg')) return dataUrl;
  const imagem = await carregarImagem(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = imagem.naturalWidth;
  canvas.height = imagem.naturalHeight;
  const contexto = canvas.getContext('2d');
  if (!contexto) throw new Error('Não foi possível preparar a imagem.');
  contexto.drawImage(imagem, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Prepara as páginas para impressão pelo servidor: converte tudo para
 * dataURL JPEG, aplica preto e branco de verdade quando escolhido e
 * repete as páginas conforme o número de cópias.
 */
export async function prepararPaginasParaImpressao(
  paginas: string[],
  cor: CorImpressao,
  copias: number,
): Promise<string[]> {
  const convertidas: string[] = [];
  for (const fonte of paginas) {
    let dataUrl = await paraDataUrl(fonte);
    if (cor === 'preto-e-branco') {
      dataUrl = await converterParaPretoeBranco(dataUrl);
    }
    convertidas.push(await reencodarParaJpeg(dataUrl));
  }
  const resultado: string[] = [];
  for (let copia = 0; copia < Math.max(copias, 1); copia++) {
    resultado.push(...convertidas);
  }
  return resultado;
}
