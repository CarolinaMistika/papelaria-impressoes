// Monta o pacote de entrega da Papelaria Marwan.
//
// Gera a pasta "distribuicao/papelaria-marwan/" pronta para uso e o arquivo
// "distribuicao/papelaria-marwan.zip". O pacote NAO precisa de npm nem de
// internet na loja: leva Node portatil, node_modules prontos, o frontend
// buildado e os scripts de instalacao.
//
// Uso:  node montar-pacote.mjs
// Pre-requisito: pacote-cache/node.exe ja baixado (Node v22 portatil).

import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const SAIDA = path.join(RAIZ, 'distribuicao');
const PACOTE = path.join(SAIDA, 'papelaria-marwan');
const TEMP = path.join(os.tmpdir(), 'papelaria-pacote-build');

function rodar(comando, cwd) {
  console.log(`> ${comando}`);
  execSync(comando, { cwd, stdio: 'inherit', shell: true });
}

function copiar(de, para) {
  cpSync(de, para, { recursive: true });
}

console.log('=== 1/6 Build do frontend ===');
rodar('npm run build', RAIZ);

console.log('=== 2/6 Dependencias de producao (npm ci, versoes exatas do lock) ===');
rmSync(TEMP, { recursive: true, force: true });
mkdirSync(TEMP, { recursive: true });
copiar(path.join(RAIZ, 'package.json'), path.join(TEMP, 'package.json'));
copiar(path.join(RAIZ, 'package-lock.json'), path.join(TEMP, 'package-lock.json'));
rodar('npm ci --omit=dev --no-audit --no-fund', TEMP);

// O servidor usa apenas express, better-sqlite3, pdf-lib e zod. As outras
// dependencias de producao sao exclusivas do frontend (ja embutido no dist
// pelo build). Remover essas folhas nao afeta nada do servidor.
console.log('=== 3/6 Poda dos pacotes exclusivos do frontend ===');
const PODAR = ['react', 'react-dom', 'react-router-dom', 'lucide-react', 'jspdf', 'pdfjs-dist', 'qrcode'];
for (const pacoteName of PODAR) {
  rmSync(path.join(TEMP, 'node_modules', pacoteName), { recursive: true, force: true });
}

// tsx (executa o TypeScript do servidor sem compilacao) e seu unico
// requisito nativo, o esbuild. Copiados da instalacao de desenvolvimento,
// que ja tem as versoes exatas testadas.
for (const pacoteName of ['tsx', 'esbuild']) {
  copiar(path.join(RAIZ, 'node_modules', pacoteName), path.join(TEMP, 'node_modules', pacoteName));
}
mkdirSync(path.join(TEMP, 'node_modules', '@esbuild'), { recursive: true });
copiar(
  path.join(RAIZ, 'node_modules', '@esbuild', 'win32-x64'),
  path.join(TEMP, 'node_modules', '@esbuild', 'win32-x64'),
);

console.log('=== 4/6 Montagem da estrutura do pacote ===');
rmSync(PACOTE, { recursive: true, force: true });
mkdirSync(PACOTE, { recursive: true });

copiar(path.join(TEMP, 'node_modules'), path.join(PACOTE, 'node_modules'));
copiar(path.join(RAIZ, 'dist'), path.join(PACOTE, 'dist'));
copiar(path.join(RAIZ, 'server', 'src'), path.join(PACOTE, 'server', 'src'));
copiar(path.join(RAIZ, 'server', 'tools'), path.join(PACOTE, 'server', 'tools'));
copiar(path.join(RAIZ, 'server', 'tsconfig.json'), path.join(PACOTE, 'server', 'tsconfig.json'));
copiar(path.join(RAIZ, 'quiosque-trava.ahk'), path.join(PACOTE, 'quiosque-trava.ahk'));
copiar(path.join(RAIZ, 'pacote', 'instalar.bat'), path.join(PACOTE, 'instalar.bat'));
copiar(path.join(RAIZ, 'pacote', 'iniciar-papelaria.bat'), path.join(PACOTE, 'iniciar-papelaria.bat'));
copiar(path.join(RAIZ, 'iniciar-autoatendimento.bat'), path.join(PACOTE, 'iniciar-autoatendimento.bat'));
copiar(path.join(RAIZ, 'pacote', 'LEIA-ME.txt'), path.join(PACOTE, 'LEIA-ME.txt'));

mkdirSync(path.join(PACOTE, 'runtime'), { recursive: true });
const nodePortatil = path.join(RAIZ, 'pacote-cache', 'node.exe');
if (!existsSync(nodePortatil)) {
  throw new Error('pacote-cache/node.exe nao encontrado — baixe o Node v22 portatil antes.');
}
copiar(nodePortatil, path.join(PACOTE, 'runtime', 'node.exe'));

// O certificado da autoridade em dist/ e o DA MAQUINA DE DESENVOLVIMENTO.
// Na loja ele nao vale: o instalar.bat gera a autoridade local e sobrescreve
// esse arquivo. Ate la, melhor nao distribuir um certificado errado.
rmSync(path.join(PACOTE, 'dist', 'certificado-papelaria.crt'), { force: true });
writeFileSync(
  path.join(PACOTE, 'dist', 'certificado-papelaria.crt'),
  'O instalar.bat substitui este arquivo pelo certificado da loja.\r\n',
);

// Marcador de versao para suporte: saber de quando e este pacote.
const versao = {
  montadoEm: new Date().toISOString(),
  commit: execSync('git rev-parse --short HEAD', { cwd: RAIZ }).toString().trim(),
};
writeFileSync(path.join(PACOTE, 'versao.json'), JSON.stringify(versao, null, 2));

console.log('=== 5/6 Compactacao ===');
rmSync(TEMP, { recursive: true, force: true });
const zipPath = path.join(SAIDA, 'papelaria-marwan.zip');
rmSync(zipPath, { force: true });
rodar(
  `powershell -NoProfile -Command "Compress-Archive -Path '${PACOTE}' -DestinationPath '${zipPath}' -CompressionLevel Optimal"`,
  RAIZ,
);

console.log('=== 6/6 Resumo ===');
const tamanhoZip = (readFileSync(zipPath).length / 1024 / 1024).toFixed(1);
console.log(`Pacote pronto: ${zipPath} (${tamanhoZip} MB)`);
console.log(`Versao: commit ${versao.commit}`);
