// Cálculo do layout das fotos 3x4 na folha A4.
// Compartilhado entre a geração do PDF e a informação de quantas folhas serão usadas.

export const FOTO_LARGURA = 30; // 3cm
export const FOTO_ALTURA = 40; // 4cm
export const MARGEM = 15;
export const ESPACO_X = 5;
export const ESPACO_Y = 5;
export const PAGINA_LARGURA = 210;
export const PAGINA_ALTURA = 297;

export interface LayoutFotos {
  fotosPorLinha: number;
  linhasPorFolha: number;
  fotosPorFolha: number;
}

function calcularLayout(): LayoutFotos {
  const larguraUtil = PAGINA_LARGURA - 2 * MARGEM + ESPACO_X;
  const fotosPorLinha = Math.floor(larguraUtil / (FOTO_LARGURA + ESPACO_X));

  let linhasPorFolha = 0;
  let y = MARGEM;
  while (y + FOTO_ALTURA <= PAGINA_ALTURA - MARGEM) {
    linhasPorFolha += 1;
    y += FOTO_ALTURA + ESPACO_Y;
  }

  return { fotosPorLinha, linhasPorFolha, fotosPorFolha: fotosPorLinha * linhasPorFolha };
}

export const LAYOUT_FOTOS = calcularLayout();

export function calcularFolhas(quantidadeFotos: number): number {
  if (quantidadeFotos <= 0) return 0;
  return Math.ceil(quantidadeFotos / LAYOUT_FOTOS.fotosPorFolha);
}
