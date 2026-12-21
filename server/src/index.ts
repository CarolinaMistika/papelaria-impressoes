import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executarMigracoes } from './db.js';
import { middlewareErros } from './erros.js';
import { rotasServicos } from './rotas/servicos.js';
import { rotasConfiguracoes } from './rotas/configuracoes.js';
import { rotasProdutos } from './rotas/produtos.js';
import { rotasVendas } from './rotas/vendas.js';
import { rotasRelatorios } from './rotas/relatorios.js';
import { criarRotasCadastroSimples } from './rotas/cadastroSimples.js';
import { rotasAutoatendimento } from './rotas/autoatendimento.js';
import { rotasImpressao } from './rotas/impressao.js';
import { executarBackupDiario } from './backup.js';
import { iniciarSincronizacaoRecebidos } from './recebidosSync.js';
import { PASTA_FOTOS } from './rotas/produtos.js';
import { rotasAuth } from './rotas/auth.js';
import { anexarUsuario, exigirLogin, limparSessoesVencidas } from './autenticacao.js';

executarMigracoes();
executarBackupDiario();
iniciarSincronizacaoRecebidos();
limparSessoesVencidas();

const app = express();
// Limite alto por causa das páginas de impressão e fotos em base64 (rede local confiável).
app.use(express.json({ limit: '80mb' }));

app.use('/api', anexarUsuario);

// Caminhos que não exigem login: o autoatendimento do cliente precisa
// funcionar livre, e a tela de login precisa das rotas de autenticação.
function caminhoLivre(req: express.Request): boolean {
  // originalUrl mantém o caminho completo mesmo com o middleware montado em /api.
  const p = req.originalUrl.split('?')[0];
  if (p === '/api/saude') return true;
  if (p.startsWith('/api/auth/')) return true;
  if (p.startsWith('/api/autoatendimento')) return true;
  if (p.startsWith('/api/fotos/')) return true;
  // O quiosque consulta o link do formulário e os preços de impressão.
  if (p === '/api/configuracoes/autoatendimento' && req.method === 'GET') return true;
  // As cores do sistema também valem na tela de entrada e no autoatendimento.
  if (p === '/api/configuracoes/tema' && req.method === 'GET') return true;
  if (p === '/api/servicos' && req.method === 'GET') return true;
  return false;
}

app.use('/api', (req, res, next) => {
  if (caminhoLivre(req)) {
    next();
    return;
  }
  exigirLogin(req, res, next);
});

app.get('/api/saude', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', rotasAuth);

// Fotos dos produtos, servidas como arquivos estáticos.
app.use('/api/fotos', express.static(PASTA_FOTOS));

app.use('/api/servicos', rotasServicos);
app.use('/api/configuracoes', rotasConfiguracoes);
app.use('/api/produtos', rotasProdutos);
app.use('/api/vendas', rotasVendas);
app.use('/api/relatorios', rotasRelatorios);
app.use('/api/categorias', criarRotasCadastroSimples('categorias', 'da categoria'));
app.use('/api/fornecedores', criarRotasCadastroSimples('fornecedores', 'do fornecedor'));
app.use('/api/autoatendimento', rotasAutoatendimento);
app.use('/api/impressao', rotasImpressao);

// Modo produção: quando existe a pasta dist/ (frontend buildado), o próprio
// servidor entrega o sistema inteiro — páginas e API na mesma porta. No
// desenvolvimento a pasta não é usada: quem serve o frontend é o Vite.
const diretorioServidor = path.dirname(fileURLToPath(import.meta.url));
const PASTA_DIST = path.resolve(diretorioServidor, '..', '..', 'dist');
const PASTA_CERTS = path.resolve(diretorioServidor, '..', '..', 'certs');
const sistemaEstatico = existsSync(path.join(PASTA_DIST, 'index.html'));

if (sistemaEstatico) {
  app.use(express.static(PASTA_DIST));
  // SPA: qualquer endereço que não seja da API cai na tela principal,
  // que resolve a rota no navegador.
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(PASTA_DIST, 'index.html'));
  });
}

// Erros do Express 4 não capturam exceções assíncronas automaticamente;
// este middleware deve ser o último registrado.
app.use(middlewareErros);

const PORTA = Number(process.env.PORTA ?? process.env.PORTA_API ?? 3001);

// HTTPS com os mesmos certificados do mkcert usados pelo Vite no
// desenvolvimento. Sem eles, o sistema continua em HTTP.
const caminhoCert = path.join(PASTA_CERTS, 'papelaria.pem');
const caminhoChave = path.join(PASTA_CERTS, 'papelaria-key.pem');
const temCertificado = existsSync(caminhoCert) && existsSync(caminhoChave);

// 0.0.0.0 expõe na rede local, conforme decisão de implantação do SDD.
if (temCertificado) {
  const certificados = { cert: readFileSync(caminhoCert), key: readFileSync(caminhoChave) };
  https.createServer(certificados, app).listen(PORTA, '0.0.0.0', () => {
    console.log(`Sistema da papelaria rodando em https://localhost:${PORTA}`);
  });
} else {
  app.listen(PORTA, '0.0.0.0', () => {
    console.log(`Sistema da papelaria rodando em http://localhost:${PORTA} (sem HTTPS — rode o instalar.bat)`);
  });
}
