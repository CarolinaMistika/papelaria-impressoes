import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';

/**
 * Impressão silenciosa pelo servidor: as páginas chegam do navegador como
 * imagens JPEG em base64, são montadas em um PDF no tamanho A4 e enviadas
 * direto para a impressora padrão do Windows pelo SumatraPDF — sem abrir
 * nenhuma janela e sem depender do navegador.
 */

const diretorioServidor = path.dirname(fileURLToPath(import.meta.url));
const CAMINHO_SUMATRA = path.resolve(diretorioServidor, '..', 'tools', 'SumatraPDF-3.5.2-64.exe');
const PASTA_TEMP = path.resolve(diretorioServidor, '..', 'data', 'impressao-temp');

/** A4 em pontos (72 pontos por polegada). */
const A4_LARGURA = 595.28;
const A4_ALTURA = 841.89;
const MARGEM = 20;

const TIMEOUT_IMPRESSAO_MS = 30_000;

export type ResultadoImpressao = { ok: true } | { ok: false; motivo: string };

/** Monta um PDF A4 com uma imagem por página, ajustada sem cortar. */
async function montarPdf(paginasBase64: string[]): Promise<Uint8Array> {
  const documento = await PDFDocument.create();

  for (const base64 of paginasBase64) {
    const dados = base64.replace(/^data:image\/\w+;base64,/, '');
    const bytes = Buffer.from(dados, 'base64');
    const imagem = await documento.embedJpg(bytes);

    const larguraUtil = A4_LARGURA - MARGEM * 2;
    const alturaUtil = A4_ALTURA - MARGEM * 2;
    const escala = Math.min(larguraUtil / imagem.width, alturaUtil / imagem.height);
    const larguraFinal = imagem.width * escala;
    const alturaFinal = imagem.height * escala;

    const pagina = documento.addPage([A4_LARGURA, A4_ALTURA]);
    pagina.drawImage(imagem, {
      x: (A4_LARGURA - larguraFinal) / 2,
      y: (A4_ALTURA - alturaFinal) / 2,
      width: larguraFinal,
      height: alturaFinal,
    });
  }

  return documento.save();
}

function executarSumatra(caminhoPdf: string): Promise<ResultadoImpressao> {
  return new Promise((resolve) => {
    const processo = execFile(
      CAMINHO_SUMATRA,
      ['-print-to-default', '-silent', caminhoPdf],
      { timeout: TIMEOUT_IMPRESSAO_MS },
      (erro) => {
        if (erro) {
          resolve({ ok: false, motivo: 'A impressora não aceitou o trabalho. Verifique se ela está ligada e tem papel.' });
        } else {
          resolve({ ok: true });
        }
      },
    );
    processo.on('error', () => {
      resolve({ ok: false, motivo: 'Não foi possível falar com a impressora.' });
    });
  });
}

/** Grava o PDF em arquivo temporário e manda para a impressora padrão. */
async function imprimirArquivoPdf(bytesPdf: Uint8Array, falhaPreparacao: string): Promise<ResultadoImpressao> {
  mkdirSync(PASTA_TEMP, { recursive: true });
  const caminhoPdf = path.join(PASTA_TEMP, `impressao-${Date.now()}.pdf`);

  try {
    writeFileSync(caminhoPdf, bytesPdf);
  } catch (erro) {
    console.error('[impressora] Falha ao preparar o PDF:', erro);
    return { ok: false, motivo: falhaPreparacao };
  }

  try {
    return await executarSumatra(caminhoPdf);
  } finally {
    // O trabalho já foi para a fila do Windows; o arquivo temporário pode sair.
    setTimeout(() => {
      try {
        unlinkSync(caminhoPdf);
      } catch {
        /* arquivo temporário residual não é problema */
      }
    }, 5000);
  }
}

/**
 * Imprime as páginas (JPEG em base64) na impressora padrão.
 * Nunca lança exceção: devolve o resultado para a tela decidir o que fazer.
 */
export async function imprimirPaginas(paginasBase64: string[]): Promise<ResultadoImpressao> {
  if (!existsSync(CAMINHO_SUMATRA)) {
    return { ok: false, motivo: 'A ferramenta de impressão do sistema não foi encontrada. Chame o suporte.' };
  }
  if (paginasBase64.length === 0) {
    return { ok: false, motivo: 'Não há páginas para imprimir.' };
  }

  let pdf: Uint8Array;
  try {
    pdf = await montarPdf(paginasBase64);
  } catch (erro) {
    console.error('[impressora] Falha ao montar o PDF:', erro);
    return { ok: false, motivo: 'Não foi possível preparar o documento para impressão.' };
  }

  return imprimirArquivoPdf(pdf, 'Não foi possível preparar o documento para impressão.');
}

/**
 * Imprime um PDF já pronto (base64), exatamente como veio — sem remontar nem
 * redimensionar. Essencial para documentos com medidas exatas, como as fotos
 * 3x4 (cada foto precisa sair com exatamente 3 por 4 centímetros).
 */
export async function imprimirPdfPronto(pdfBase64: string): Promise<ResultadoImpressao> {
  if (!existsSync(CAMINHO_SUMATRA)) {
    return { ok: false, motivo: 'A ferramenta de impressão do sistema não foi encontrada. Chame o suporte.' };
  }

  const dados = pdfBase64.replace(/^data:application\/pdf[^,]*,/, '');
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(Buffer.from(dados, 'base64'));
    if (bytes.length === 0) throw new Error('vazio');
  } catch {
    return { ok: false, motivo: 'O documento chegou inválido ao servidor.' };
  }

  return imprimirArquivoPdf(bytes, 'Não foi possível preparar o documento para impressão.');
}
