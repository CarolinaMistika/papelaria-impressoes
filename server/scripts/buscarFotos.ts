/**
 * Busca fotos dos produtos na internet (busca de imagens do DuckDuckGo)
 * e grava em server/data/fotos, ligando ao cadastro. Pula produtos que
 * já têm foto. As fotos são apenas uma referência inicial — o operador
 * pode trocar qualquer uma pelo cadastro do produto.
 *
 * Uso: npx tsx server/scripts/buscarFotos.ts
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from '../src/db.js';

const diretorioServidor = path.dirname(fileURLToPath(import.meta.url));
const PASTA_FOTOS = path.resolve(diretorioServidor, '..', 'data', 'fotos');
mkdirSync(PASTA_FOTOS, { recursive: true });

const ESPERA_ENTRE_BUSCAS_MS = 900;
const TAMANHO_MINIMO_BYTES = 4000;

// Termos de busca ajustados quando o nome do produto não basta para
// achar uma boa foto. O padrão é usar o próprio nome do produto.
const CONSULTAS: Record<string, string> = {
  'Caderno universitário 10 matérias': 'caderno universitario 10 materias capa dura',
  'Caderno universitário 1 matéria': 'caderno universitario 1 materia espiral',
  'Caderno de brochura 48 folhas': 'caderno brochura 48 folhas',
  'Lápis preto nº 2': 'lapis preto numero 2 faber castell',
  'Lápis de cor 12 cores': 'lapis de cor 12 cores caixa',
  'Caneta esferográfica azul': 'caneta esferografica bic azul',
  'Caneta esferográfica preta': 'caneta esferografica bic preta',
  'Caneta esferográfica vermelha': 'caneta esferografica bic vermelha',
  'Borracha branca': 'borracha branca escolar',
  'Apontador simples': 'apontador lapis simples',
  'Apontador com depósito': 'apontador com deposito escolar',
  'Régua 30 cm': 'regua 30cm escolar',
  'Jogo de esquadros': 'jogo de esquadros escolar',
  'Compasso escolar': 'compasso escolar',
  'Tesoura escolar sem ponta': 'tesoura escolar sem ponta',
  'Cola branca 90 g': 'cola branca escolar 90g',
  'Cola em bastão 20 g': 'cola bastao escolar',
  'Marca-texto amarelo': 'marca texto amarelo stabilo',
  'Kit marca-texto 6 cores': 'kit marca texto 6 cores',
  'Corretivo em fita': 'corretivo em fita escolar',
  'Corretivo líquido': 'corretivo liquido caneta',
  'Resma de papel A4 branco 500 folhas': 'resma papel a4 sulfite 500 folhas',
  'Papel A4 colorido pacote com 50 folhas': 'papel a4 colorido pacote',
  'Papel cartão branco pacote com 20 folhas': 'papel cartao branco',
  'Cartolina branca': 'cartolina branca folha',
  'Papel crepom': 'papel crepom colorido',
  'Bloco de notas adesivas': 'bloco notas adesivas post-it',
  'Clipes para papel caixa com 100': 'clipes papel caixa',
  'Grampeador pequeno': 'grampeador pequeno escritorio',
  'Grampeador grande': 'grampeador grande mesa',
  'Grampos caixa com 1000': 'grampo grampeador caixa 1000',
  'Furador de papel': 'furador de papel escritorio',
  'Fita adesiva transparente': 'fita adesiva transparente durex pequena',
  'Fita adesiva larga para empacotamento': 'fita adesiva empacotamento larga marrom',
  'Tesoura de escritório': 'tesoura escritorio ponta fina',
  'Elástico de dinheiro pacote': 'elastico borracha dinheiro pacote',
  'Pasta catálogo': 'pasta catalogo plastico',
  'Pasta com elástico': 'pasta com elastico papelao',
  'Envelope branco carta': 'envelope branco carta papel',
  'Envelope pardo A4': 'envelope pardo a4 kraft',
  'Calculadora básica': 'calculadora basica escritorio',
  'Tinta para carimbo': 'tinta para carimbo frasco',
  'Giz de cera 12 cores': 'giz de cera 12 cores',
  'Tinta guache kit 6 cores': 'tinta guache kit cores',
  'Kit de pincéis': 'kit pinceis pintura escolar',
  'Bloco de desenho A4': 'bloco desenho a4',
  'Massa de modelar': 'massa de modelar escolar',
  'Folha de EVA': 'folha eva colorida artesanato',
  'Glitter colorido': 'glitter colorido artesanato',
  'Mochila escolar': 'mochila escolar juvenil',
  'Estojo simples': 'estojo escolar simples',
  'Estojo duplo': 'estojo escolar duplo',
  'Lancheira térmica': 'lancheira termica escolar',
};

function aguardar(ms: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, ms));
}

async function buscarUrlsImagens(consulta: string): Promise<string[]> {
  const pagina = await fetch(`https://duckduckgo.com/?q=${encodeURIComponent(consulta)}&iax=images&ia=images`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
  });
  const html = await pagina.text();
  const vqd = html.match(/vqd="([^"]+)"/)?.[1] ?? html.match(/vqd=([\d-]+)&/)?.[1];
  if (!vqd) return [];

  const resposta = await fetch(
    `https://duckduckgo.com/i.js?l=br-pt&o=json&q=${encodeURIComponent(consulta)}&vqd=${encodeURIComponent(vqd)}`,
    { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } },
  );
  if (!resposta.ok) return [];
  const dados = (await resposta.json()) as { results?: { image: string }[] };
  return (dados.results ?? []).map((r) => r.image).slice(0, 6);
}

function tipoImagem(conteudo: Buffer): string | null {
  if (conteudo.length >= 3 && conteudo[0] === 0xff && conteudo[1] === 0xd8) return '.jpg';
  if (conteudo.length >= 4 && conteudo[0] === 0x89 && conteudo[1] === 0x50) return '.png';
  if (conteudo.length >= 4 && conteudo[0] === 0x47 && conteudo[1] === 0x49) return '.gif';
  if (conteudo.length >= 12 && conteudo.toString('ascii', 0, 4) === 'RIFF' && conteudo.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  return null;
}

async function baixarImagem(url: string): Promise<{ conteudo: Buffer; extensao: string } | null> {
  try {
    const resposta = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', Accept: 'image/*' },
      signal: AbortSignal.timeout(10000),
    });
    if (!resposta.ok) return null;
    const conteudo = Buffer.from(await resposta.arrayBuffer());
    if (conteudo.length < TAMANHO_MINIMO_BYTES) return null;
    const extensao = tipoImagem(conteudo);
    if (!extensao) return null;
    return { conteudo, extensao };
  } catch {
    return null;
  }
}

async function main() {
  const produtos = db
    .prepare('SELECT id, nome, foto FROM produtos WHERE ativo = 1 ORDER BY nome')
    .all() as { id: number; nome: string; foto: string | null }[];

  const semFoto = produtos.filter((p) => !p.foto || !existsSync(path.join(PASTA_FOTOS, p.foto)));
  console.log(`${semFoto.length} produtos sem foto de ${produtos.length} ativos.\n`);

  let sucessos = 0;
  const falhas: string[] = [];

  for (const produto of semFoto) {
    const consulta = CONSULTAS[produto.nome] ?? produto.nome;
    process.stdout.write(`Buscando: ${produto.nome}... `);

    try {
      const urls = await buscarUrlsImagens(consulta);
      let salvo = false;

      for (const url of urls) {
        const imagem = await baixarImagem(url);
        if (!imagem) continue;

        const nomeArquivo = `produto-${produto.id}-${Date.now()}${imagem.extensao}`;
        writeFileSync(path.join(PASTA_FOTOS, nomeArquivo), imagem.conteudo);
        db.prepare('UPDATE produtos SET foto = ? WHERE id = ?').run(nomeArquivo, produto.id);
        console.log(`OK (${Math.round(imagem.conteudo.length / 1024)} KB)`);
        sucessos++;
        salvo = true;
        break;
      }

      if (!salvo) {
        console.log('nenhuma imagem válida encontrada');
        falhas.push(produto.nome);
      }
    } catch (erro) {
      console.log(`erro: ${(erro as Error).message}`);
      falhas.push(produto.nome);
    }

    await aguardar(ESPERA_ENTRE_BUSCAS_MS);
  }

  console.log(`\nConcluído: ${sucessos} fotos encontradas, ${falhas.length} produtos sem foto.`);
  if (falhas.length > 0) {
    console.log('Sem foto:', falhas.join(', '));
  }
}

main().catch((erro) => {
  console.error('Falha no script:', erro);
  process.exit(1);
});
