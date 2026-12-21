import { Router } from 'express';
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync, createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { naoEncontrado, ErroNegocio } from '../erros.js';
import { db } from '../db.js';

/**
 * Autoatendimento: pasta de arquivos recebidos (por e-mail ou copiados
 * manualmente). Os arquivos ficam disponíveis para o cliente imprimir
 * e são apagados depois da impressão.
 */

const diretorioServidor = path.dirname(fileURLToPath(import.meta.url));
export const PASTA_RECEBIDOS = path.resolve(diretorioServidor, '..', '..', 'data', 'recebidos');
mkdirSync(PASTA_RECEBIDOS, { recursive: true });

const TIPOS_CONTEUDO: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

/** Pasta de origem dos arquivos (ex.: pasta de respostas do Google Drive). */
export function obterPastaOrigem(): string {
  if (process.env.PAPELARIA_PASTA_RECEBIDOS) return process.env.PAPELARIA_PASTA_RECEBIDOS;
  const linha = db.prepare("SELECT valor FROM configuracoes WHERE chave = 'pasta_origem_recebidos'").get() as { valor: string } | undefined;
  return linha?.valor ?? '';
}

/** Impede acesso a caminhos fora da pasta de recebidos. */
function caminhoSeguro(nome: string): string {
  const limpo = path.basename(nome);
  if (limpo !== nome || nome.includes('..')) {
    throw new ErroNegocio(400, 'VALIDACAO_FALHOU', 'Nome de arquivo inválido.', { arquivo: 'Nome inválido.' });
  }
  return path.join(PASTA_RECEBIDOS, limpo);
}

export const rotasAutoatendimento = Router();

rotasAutoatendimento.get('/recebidos', (_req, res) => {
  const arquivos = readdirSync(PASTA_RECEBIDOS)
    .filter((nome) => TIPOS_CONTEUDO[path.extname(nome).toLowerCase()])
    .map((nome) => {
      const info = statSync(path.join(PASTA_RECEBIDOS, nome));
      return {
        nome,
        tamanhoBytes: info.size,
        tipo: path.extname(nome).toLowerCase() === '.pdf' ? 'pdf' : 'imagem',
        recebidoEm: info.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.recebidoEm.localeCompare(a.recebidoEm));
  res.json({ arquivos });
});

rotasAutoatendimento.get('/recebidos/:nome', (req, res) => {
  const caminho = caminhoSeguro(req.params.nome);
  if (!existsSync(caminho)) throw naoEncontrado('Arquivo não encontrado.');
  const tipo = TIPOS_CONTEUDO[path.extname(caminho).toLowerCase()];
  res.setHeader('Content-Type', tipo ?? 'application/octet-stream');
  createReadStream(caminho).pipe(res);
});

rotasAutoatendimento.delete('/recebidos/:nome', (req, res) => {
  const caminho = caminhoSeguro(req.params.nome);
  if (!existsSync(caminho)) throw naoEncontrado('Arquivo não encontrado.');
  unlinkSync(caminho);

  // Apaga também o arquivo original na pasta de origem (ex.: respostas do
  // Google Drive), para não ficar lixo nem parecer que ainda há pendências.
  // Falhas aqui não impedem a remoção local — o controle de já-copiados
  // evita que o arquivo reapareça no autoatendimento.
  try {
    const origem = obterPastaOrigem();
    if (origem) {
      const caminhoOrigem = path.join(origem, path.basename(req.params.nome));
      if (existsSync(caminhoOrigem)) {
        unlinkSync(caminhoOrigem);
        console.log(`[recebidos] Arquivo original apagado da pasta de origem: ${req.params.nome}`);
      }
    }
  } catch (erro) {
    console.error(`[recebidos] Não foi possível apagar o arquivo original ${req.params.nome}:`, erro);
  }

  res.json({ removido: true });
});

/**
 * Impressão silenciosa: recebe as páginas como imagens JPEG em base64
 * (já na ordem final, com cópias repetidas e preto e branco aplicado)
 * e imprime na impressora padrão sem abrir nenhuma janela.
 */
rotasAutoatendimento.post('/imprimir', async (req, res) => {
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
