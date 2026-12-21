import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, Briefcase, History, LogOut, Monitor, Package, Palette, Printer, Settings, ShoppingCart, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { BotaoOuvirTela } from '../components/acessibilidade/BotaoOuvirTela';
import { CartaoAcao } from '../components/ui/CartaoAcao';
import { api } from '../services/api';
import { falar } from '../services/fala';

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold uppercase tracking-wide text-gray-500">{titulo}</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

function LinkSistema({ rotulo, fala, icone: Icone, caminho }: { rotulo: string; fala: string; icone: LucideIcon; caminho: string }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate(caminho)}
      onFocus={() => falar(fala)}
      className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-base font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
    >
      <Icone size={20} aria-hidden="true" />
      {rotulo}
    </button>
  );
}

/** Tela inicial: o menu principal do sistema, organizado por tipo de tarefa. */
export default function Home() {
  const navigate = useNavigate();
  const [usuario, setUsuario] = useState<{ nome: string; papel: string } | null>(null);

  useEffect(() => {
    api
      .get<{ usuario: { nome: string; papel: string } }>('/api/auth/sessao')
      .then((r) => setUsuario(r.usuario))
      .catch(() => {});
  }, []);

  const sair = async () => {
    await api.post('/api/auth/sair', {}).catch(() => {});
    falar('Você saiu do sistema.');
    navigate('/login');
  };

  const primeiroNome = usuario?.nome.split(' ')[0];

  return (
    <main className="min-h-screen bg-gray-100 px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-700 text-xl font-bold text-white shadow-sm" aria-hidden="true">
              PM
            </span>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-gray-900">Papelaria Marwan</h1>
              <p className="text-lg text-gray-600">{primeiroNome ? `Olá, ${primeiroNome}! O que vamos fazer?` : 'O que vamos fazer?'}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <BotaoOuvirTela resumo="Tela inicial da Papelaria Marwan. Em Atendimento: nova venda, impressão e histórico de vendas. Em Gestão: produtos, serviços e relatórios. No final da tela ficam os atalhos do sistema." />
            <button
              type="button"
              onClick={sair}
              onFocus={() => falar('Sair do sistema')}
              className="flex items-center gap-2 rounded-xl border-2 border-gray-300 bg-white px-4 py-3 text-base font-semibold text-gray-700 transition hover:bg-gray-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
            >
              <LogOut size={20} aria-hidden="true" />
              Sair
            </button>
          </div>
        </header>

        <Grupo titulo="Atendimento">
          <CartaoAcao destaque rotulo="Nova venda" descricao="Vender produtos e serviços" icone={ShoppingCart} caminho="/vendas/nova" fala="Nova venda. Vender produtos e serviços." />
          <CartaoAcao rotulo="Impressão" descricao="Arquivos e fotos 3x4" icone={Printer} caminho="/impressao" fala="Impressão. Imprimir imagens, arquivos PDF ou fotos três por quatro." />
          <CartaoAcao rotulo="Histórico" descricao="Ver e reimprimir vendas" icone={History} caminho="/vendas/historico" fala="Histórico de vendas. Ver e reimprimir vendas anteriores." />
        </Grupo>

        <Grupo titulo="Gestão">
          <CartaoAcao rotulo="Produtos" descricao="Cadastro, estoque e preços" icone={Package} caminho="/produtos" fala="Produtos. Cadastrar, buscar e controlar estoque." />
          <CartaoAcao rotulo="Serviços" descricao="Impressão, fotos e outros" icone={Briefcase} caminho="/servicos" fala="Serviços. Impressão, digitalização e outros serviços." />
          <CartaoAcao rotulo="Relatórios" descricao="Vendas e estoque baixo" icone={BarChart3} caminho="/relatorios" fala="Relatórios de vendas e estoque baixo." />
        </Grupo>

        <section aria-label="Sistema" className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold uppercase tracking-wide text-gray-500">Sistema</h2>
          <div className="flex flex-wrap gap-3">
            <LinkSistema rotulo="Autoatendimento" fala="Abrir a tela de autoatendimento, onde o cliente imprime e paga sozinho." icone={Monitor} caminho="/autoatendimento" />
            {usuario?.papel === 'admin' && <LinkSistema rotulo="Usuários" fala="Gerenciar os usuários do sistema." icone={Users} caminho="/usuarios" />}
            {usuario?.papel === 'admin' && <LinkSistema rotulo="Cores do sistema" fala="Mudar as cores do sistema." icone={Palette} caminho="/aparencia" />}
            <LinkSistema rotulo="Configurações" fala="Abrir as configurações do sistema." icone={Settings} caminho="/configuracoes" />
          </div>
        </section>
      </div>
    </main>
  );
}
