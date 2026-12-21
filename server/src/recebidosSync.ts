import { existsSync, mkdirSync, readdirSync, copyFileSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { obterPastaOrigem, PASTA_RECEBIDOS } from './rotas/autoatendimento.js';

/**
 * Rotina de sincronização da pasta de recebidos do autoatendimento.
 *
 * Copia arquivos novos de uma pasta de origem para a pasta local de
 * recebidos. A origem típica é a pasta de respostas do Google Formulários
 * sincronizada pelo Google Drive para computadores — o cliente envia o
 * arquivo pelo formulário e ele aparece aqui automaticamente.
 *
 * Configuração: chave 'pasta_origem_recebidos' na tabela configuracoes,
 * ou a variável de ambiente PAPELARIA_PASTA_RECEBIDOS (tem prioridade).
 */

const INTERVALO_MS = 20_000;
const EXTENSOES_ACEITAS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.gif']);

const diretorioServidor = path.dirname(fileURLToPath(import.meta.url));
const CAMINHO_MARCADOR = path.resolve(diretorioServidor, '..', 'data', 'recebidos-copiados.json');

interface Marcador {
  /** nome do arquivo de origem -> tamanho em bytes quando copiado */
  copiados: Record<string, number>;
}

function lerMarcador(): Marcador {
  try {
    return JSON.parse(readFileSync(CAMINHO_MARCADOR, 'utf-8')) as Marcador;
  } catch {
    return { copiados: {} };
  }
}

function salvarMarcador(marcador: Marcador): void {
  mkdirSync(path.dirname(CAMINHO_MARCADOR), { recursive: true });
  writeFileSync(CAMINHO_MARCADOR, JSON.stringify(marcador));
}

function sincronizar(): void {
  const origem = obterPastaOrigem();
  if (!origem || !existsSync(origem)) return;

  const marcador = lerMarcador();
  let alterou = false;

  for (const nome of readdirSync(origem)) {
    const extensao = path.extname(nome).toLowerCase();
    if (!EXTENSOES_ACEITAS.has(extensao)) continue;

    const caminhoOrigem = path.join(origem, nome);
    let info;
    try {
      info = statSync(caminhoOrigem);
    } catch {
      continue; // arquivo ainda sendo sincronizado pela nuvem
    }
    if (!info.isFile() || info.size === 0) continue;

    // Já copiado e não mudou: ignora.
    if (marcador.copiados[nome] === info.size) continue;

    try {
      mkdirSync(PASTA_RECEBIDOS, { recursive: true });
      copyFileSync(caminhoOrigem, path.join(PASTA_RECEBIDOS, nome));
      marcador.copiados[nome] = info.size;
      alterou = true;
      console.log(`[recebidos] Novo arquivo recebido: ${nome}`);
    } catch (erro) {
      console.error(`[recebidos] Falha ao copiar ${nome}:`, erro);
    }
  }

  if (alterou) salvarMarcador(marcador);
}

/** Inicia a rotina em segundo plano. Falhas nunca derrubam o servidor. */
export function iniciarSincronizacaoRecebidos(): void {
  const executar = () => {
    try {
      sincronizar();
    } catch (erro) {
      console.error('[recebidos] Erro na sincronização:', erro);
    }
  };
  executar();
  setInterval(executar, INTERVALO_MS);
}
