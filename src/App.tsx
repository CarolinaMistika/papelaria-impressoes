import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Fotos from './pages/Fotos';
import Impressao from './pages/Impressao';
import ImpressaoImagens from './pages/ImpressaoImagens';
import ImpressaoArquivos from './pages/ImpressaoArquivos';
import Produtos from './pages/Produtos';
import ProdutoForm from './pages/ProdutoForm';
import ProdutoEstoque from './pages/ProdutoEstoque';
import CadastrosAuxiliares from './pages/CadastrosAuxiliares';
import NovaVenda from './pages/NovaVenda';
import ReciboVenda from './pages/ReciboVenda';
import HistoricoVendas from './pages/HistoricoVendas';
import Relatorios from './pages/Relatorios';
import Servicos from './pages/Servicos';
import Autoatendimento from './pages/Autoatendimento';
import Configuracoes from './pages/Configuracoes';
import Login from './pages/Login';
import RecuperarSenha from './pages/RecuperarSenha';
import Usuarios from './pages/Usuarios';
import ConfigurarAutenticador from './pages/ConfigurarAutenticador';
import Aparencia from './pages/Aparencia';
import { ProtecaoRotas } from './components/ProtecaoRotas';
import { BotaoAlternarLeitura } from './components/acessibilidade/BotaoAlternarLeitura';
import { RegiaoAnuncios } from './components/acessibilidade/RegiaoAnuncios';
import { CarrinhoProvider } from './services/carrinho';

export default function App() {
  return (
    <Router>
      <CarrinhoProvider>
      <RegiaoAnuncios />
      <BotaoAlternarLeitura />
      <Routes>
        {/* Telas livres: entrada, recuperação e o autoatendimento do cliente */}
        <Route path="/login" element={<Login />} />
        <Route path="/recuperar-senha" element={<RecuperarSenha />} />
        <Route path="/autoatendimento" element={<Autoatendimento />} />

        {/* Todo o resto do sistema exige login */}
        <Route path="/" element={<ProtecaoRotas><Home /></ProtecaoRotas>} />
        <Route path="/fotos" element={<ProtecaoRotas><Fotos /></ProtecaoRotas>} />
        <Route path="/impressao" element={<ProtecaoRotas><Impressao /></ProtecaoRotas>} />
        <Route path="/impressao/imagens" element={<ProtecaoRotas><ImpressaoImagens /></ProtecaoRotas>} />
        <Route path="/impressao/arquivos" element={<ProtecaoRotas><ImpressaoArquivos /></ProtecaoRotas>} />
        <Route path="/configuracoes" element={<ProtecaoRotas><Configuracoes /></ProtecaoRotas>} />
        <Route path="/configurar-autenticador" element={<ProtecaoRotas><ConfigurarAutenticador /></ProtecaoRotas>} />
        <Route path="/aparencia" element={<ProtecaoRotas><Aparencia /></ProtecaoRotas>} />
        <Route path="/usuarios" element={<ProtecaoRotas><Usuarios /></ProtecaoRotas>} />
        <Route path="/produtos" element={<ProtecaoRotas><Produtos /></ProtecaoRotas>} />
        <Route path="/produtos/novo" element={<ProtecaoRotas><ProdutoForm /></ProtecaoRotas>} />
        <Route path="/produtos/cadastros" element={<ProtecaoRotas><CadastrosAuxiliares /></ProtecaoRotas>} />
        <Route path="/produtos/:id/editar" element={<ProtecaoRotas><ProdutoForm /></ProtecaoRotas>} />
        <Route path="/produtos/:id/estoque" element={<ProtecaoRotas><ProdutoEstoque /></ProtecaoRotas>} />
        <Route path="/servicos" element={<ProtecaoRotas><Servicos /></ProtecaoRotas>} />
        <Route path="/vendas/nova" element={<ProtecaoRotas><NovaVenda /></ProtecaoRotas>} />
        <Route path="/vendas/historico" element={<ProtecaoRotas><HistoricoVendas /></ProtecaoRotas>} />
        <Route path="/vendas/:id" element={<ProtecaoRotas><ReciboVenda /></ProtecaoRotas>} />
        <Route path="/relatorios" element={<ProtecaoRotas><Relatorios /></ProtecaoRotas>} />
      </Routes>
      </CarrinhoProvider>
    </Router>
  );
}
