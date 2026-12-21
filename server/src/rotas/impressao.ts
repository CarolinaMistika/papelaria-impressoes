import { Router } from 'express';
import { imprimirPdfPronto } from '../impressora.js';

/**
 * Impressão interna (telas do operador, exigem login pelo middleware global).
 * Diferente do autoatendimento, aqui o PDF chega pronto do navegador e é
 * impresso exatamente como veio — sem remontar nem redimensionar — porque
 * documentos como as fotos 3x4 têm medidas que precisam sair exatas no papel.
 */
export const rotasImpressao = Router();

/**
 * Impressão de páginas avulsas (telas do operador): as páginas chegam como
 * imagens JPEG em base64 — já na ordem final, com cópias repetidas e preto
 * e branco aplicado — e são montadas num PDF A4 antes de imprimir. É o
 * mesmo caminho da impressão do autoatendimento, mas exigindo login.
 */
rotasImpressao.post('/paginas', async (req, res) => {
  const corpo = req.body as { paginas?: unknown };
  if (!Array.isArray(corpo.paginas) || corpo.paginas.length === 0 || corpo.paginas.length > 200) {
    res.status(400).json({ codigo: 'VALIDACAO_FALHOU', mensagem: 'Lista de páginas inválida.' });
    return;
  }
  const paginas = corpo.paginas.filter((p): p is string => typeof p === 'string' && p.length < 8_000_000);
  if (paginas.length !== corpo.paginas.length) {
    res.status(400).json({ codigo: 'VALIDACAO_FALHOU', mensagem: 'Página inválida ou grande demais.' });
    return;
  }

  const { imprimirPaginas } = await import('../impressora.js');
  const resultado = await imprimirPaginas(paginas);
  if (resultado.ok) {
    res.json({ impresso: true });
  } else {
    res.status(502).json({ codigo: 'IMPRESSAO_FALHOU', mensagem: resultado.motivo });
  }
});

rotasImpressao.post('/pdf', async (req, res) => {
  const corpo = req.body as { pdfBase64?: unknown };
  if (typeof corpo.pdfBase64 !== 'string' || corpo.pdfBase64.length === 0 || corpo.pdfBase64.length > 60_000_000) {
    res.status(400).json({ codigo: 'VALIDACAO_FALHOU', mensagem: 'Documento inválido ou grande demais.' });
    return;
  }

  const resultado = await imprimirPdfPronto(corpo.pdfBase64);
  if (resultado.ok) {
    res.json({ impresso: true });
  } else {
    res.status(502).json({ codigo: 'IMPRESSAO_FALHOU', mensagem: resultado.motivo });
  }
});
