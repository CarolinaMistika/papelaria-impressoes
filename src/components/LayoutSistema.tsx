import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Briefcase,
  History,
  LogOut,
  Menu,
  Monitor,
  Package,
  Palette,
  Printer,
  Settings,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api } from '../services/api';
import { falar, falarDinheiro } from '../services/fala';
import { useCarrinho } from '../services/carrinho';
import { formatarDinheiro } from '../services/formatacao';
import { PainelCarrinho } from './carrinho/PainelCarrinho';
import type { UsuarioLogado } from './ProtecaoRotas';

interface ItemMenu {
  rotulo: string;
  fala: string;
  caminho: string;
  icone: LucideIcon;
  /** Outros caminhos que também marcam este item como o atual. */
  tambem?: string[];
  somenteAdmin?: boolean;
}

interface GrupoMenu {
  titulo: string;
  itens: ItemMenu[];
}

const GRUPOS: GrupoMenu[] = [
  {
    titulo: 'Vendas',
    itens: [
      { rotulo: 'Nova venda', fala: 'Nova venda', caminho: '/vendas/nova', icone: ShoppingCart },
      { rotulo: 'Histórico de vendas', fala: 'Histórico de vendas', caminho: '/vendas/historico', icone: History },
      { rotulo: 'Relatórios', fala: 'Relatórios de vendas e estoque baixo', caminho: '/relatorios', icone: BarChart3 },
    ],
  },
  {
    titulo: 'Cadastros',
    itens: [
      { rotulo: 'Produtos', fala: 'Produtos e estoque', caminho: '/produtos', icone: Package },
      { rotulo: 'Serviços', fala: 'Serviços e preços', caminho: '/servicos', icone: Briefcase },
    ],
  },
  {
    titulo: 'Impressão',
    itens: [
      { rotulo: 'Impressão', fala: 'Impressão de imagens, arquivos e fotos três por quatro', caminho: '/impressao', icone: Printer, tambem: ['/fotos'] },
      { rotulo: 'Autoatendimento', fala: 'Abrir a tela de autoatendimento do cliente', caminho: '/autoatendimento', icone: Monitor },
    ],
  },
  {
    titulo: 'Sistema',
    itens: [
      { rotulo: 'Usuários', fala: 'Usuários do sistema', caminho: '/usuarios', icone: Users, somenteAdmin: true },
      { rotulo: 'Cores do sistema', fala: 'Cores do sistema', caminho: '/aparencia', icone: Palette, somenteAdmin: true },
      { rotulo: 'Configurações', fala: 'Configurações do autoatendimento', caminho: '/configuracoes', icone: Settings },
    ],
  },
];

function itemAtivo(item: ItemMenu, caminhoAtual: string): boolean {
  return [item.caminho, ...(item.tambem ?? [])].some((c) => caminhoAtual === c || caminhoAtual.startsWith(`${c}/`));
}

/**
 * Moldura das telas internas: menu lateral fixo no computador e menu
 * deslizante (botão "Menu") em telas pequenas. Não aparece na tela inicial,
 * que já é o próprio menu, nem no login e no autoatendimento.
 */
export function LayoutSistema({ usuario, children }: { usuario: UsuarioLogado | null; children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [carrinhoAberto, setCarrinhoAberto] = useState(false);
  const [caminhoAnterior, setCaminhoAnterior] = useState(pathname);
  const { itens, total, limparCarrinho } = useCarrinho();

  // Na Nova venda o carrinho já ocupa a coluna direita da tela — o painel
  // deslizante seria redundante lá.
  const mostrarCarrinhoLateral = pathname !== '/vendas/nova';
  const quantidadeItens = itens.length;

  // Fecha o menu deslizante ao trocar de tela.
  if (caminhoAnterior !== pathname) {
    setCaminhoAnterior(pathname);
    setAberto(false);
  }

  const sair = async () => {
    await api.post('/api/auth/sair', {}).catch(() => {});
    limparCarrinho();
    falar('Você saiu do sistema.');
    navigate('/login');
  };

  const abrirCarrinho = () => {
    setCarrinhoAberto(true);
    falar(
      quantidadeItens === 0
        ? 'Carrinho aberto. O carrinho está vazio.'
        : `Carrinho aberto. ${quantidadeItens} ${quantidadeItens === 1 ? 'item' : 'itens'}, total ${falarDinheiro(total)}.`,
    );
  };

  const ehAdmin = usuario?.papel === 'admin';

  return (
    <div className="flex min-h-screen bg-gray-50">
      {aberto && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden print:hidden" onClick={() => setAberto(false)} aria-hidden="true" />}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-blue-900 text-white shadow-xl transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:shadow-none print:hidden ${
          aberto ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-blue-800 px-4 py-3">
          <Link
            to="/"
            aria-label="Papelaria Marwan, voltar para a tela inicial"
            onFocus={() => falar('Papelaria Marwan. Voltar para a tela inicial.')}
            className="flex items-center gap-3 rounded-lg text-xl font-bold leading-tight focus:outline-none focus-visible:ring-4 focus-visible:ring-white"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-base" aria-hidden="true">
              PM
            </span>
            Papelaria Marwan
          </Link>
          <button
            type="button"
            onClick={() => setAberto(false)}
            aria-label="Fechar o menu"
            className="rounded-lg p-2 hover:bg-blue-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-white lg:hidden"
          >
            <X size={26} aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 py-3">
          {GRUPOS.map((grupo) => {
            const itens = grupo.itens.filter((i) => !i.somenteAdmin || ehAdmin);
            if (itens.length === 0) return null;
            return (
              <div key={grupo.titulo} className="mt-4 first:mt-0">
                <p className="px-3 pb-1 text-sm font-semibold uppercase tracking-wide text-blue-200">{grupo.titulo}</p>
                <ul className="flex flex-col gap-0.5">
                  {itens.map((item) => (
                    <li key={item.caminho}>
                      <MenuLink item={item} ativo={itemAtivo(item, pathname)} />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        {mostrarCarrinhoLateral && (
          <div className="border-t border-blue-800 px-3 py-3">
            <button
              type="button"
              onClick={abrirCarrinho}
              onFocus={() =>
                falar(
                  quantidadeItens === 0
                    ? 'Carrinho de compras, vazio. Toque para abrir.'
                    : `Carrinho de compras com ${quantidadeItens} ${quantidadeItens === 1 ? 'item' : 'itens'}, total ${falarDinheiro(total)}. Toque para abrir.`,
                )
              }
              className="flex w-full items-center gap-3 rounded-xl bg-white/10 px-3 py-3 text-left text-white transition hover:bg-white/20 focus:outline-none focus-visible:ring-4 focus-visible:ring-white"
            >
              <span className="relative shrink-0">
                <ShoppingCart size={26} aria-hidden="true" />
                {quantidadeItens > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-yellow-400 px-1 text-xs font-bold text-gray-900">
                    {quantidadeItens}
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold">Carrinho</span>
                <span className="block text-sm text-blue-200">
                  {quantidadeItens === 0 ? 'Vazio' : `${formatarDinheiro(total)} — finalizar`}
                </span>
              </span>
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-blue-800 px-4 py-3">
          <p className="min-w-0 truncate text-base text-blue-100">
            Olá, <strong className="text-white">{usuario?.nome.split(' ')[0]}</strong>
          </p>
          <button
            type="button"
            onClick={sair}
            onFocus={() => falar('Sair do sistema')}
            className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-base font-semibold text-white hover:bg-blue-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-white"
          >
            <LogOut size={20} aria-hidden="true" />
            Sair
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 shadow-sm lg:hidden print:hidden">
          <button
            type="button"
            onClick={() => {
              setAberto(true);
              falar('Menu aberto');
            }}
            aria-label="Abrir o menu"
            aria-expanded={aberto}
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-lg font-bold text-white focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
          >
            <Menu size={26} aria-hidden="true" />
            Menu
          </button>
          <span className="text-lg font-bold text-gray-800">Papelaria Marwan</span>
          {mostrarCarrinhoLateral && (
            <button
              type="button"
              onClick={abrirCarrinho}
              aria-label={quantidadeItens === 0 ? 'Abrir o carrinho, vazio' : `Abrir o carrinho, ${quantidadeItens} ${quantidadeItens === 1 ? 'item' : 'itens'}`}
              className="relative ml-auto rounded-lg p-2 text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
            >
              <ShoppingCart size={26} aria-hidden="true" />
              {quantidadeItens > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-yellow-400 px-1 text-xs font-bold text-gray-900">
                  {quantidadeItens}
                </span>
              )}
            </button>
          )}
        </div>
        {children}
      </div>

      {/* Painel lateral do carrinho: desliza da direita em qualquer tela interna
          (menos na Nova venda, onde ele já é a coluna fixa). */}
      {mostrarCarrinhoLateral && carrinhoAberto && (
        <div className="fixed inset-0 z-50 print:hidden" role="dialog" aria-modal="true" aria-label="Carrinho de compras">
          <div className="absolute inset-0 bg-black/50" onClick={() => setCarrinhoAberto(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-gray-50 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
              <p className="flex items-center gap-2 text-lg font-bold text-gray-800">
                <ShoppingCart size={22} aria-hidden="true" />
                Carrinho de compras
              </p>
              <button
                type="button"
                onClick={() => setCarrinhoAberto(false)}
                aria-label="Fechar o carrinho"
                autoFocus
                className="rounded-lg p-2 hover:bg-gray-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"
              >
                <X size={24} aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <PainelCarrinho aoFinalizarVenda={() => setCarrinhoAberto(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({ item, ativo }: { item: ItemMenu; ativo: boolean }) {
  const Icone = item.icone;
  return (
    <Link
      to={item.caminho}
      aria-current={ativo ? 'page' : undefined}
      onFocus={() => falar(item.fala)}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[17px] font-semibold focus:outline-none focus-visible:ring-4 focus-visible:ring-white ${
        ativo ? 'bg-white text-blue-900' : 'text-white hover:bg-blue-800'
      }`}
    >
      <Icone size={22} aria-hidden="true" />
      {item.rotulo}
    </Link>
  );
}
