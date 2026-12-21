/* eslint-disable react-refresh/only-export-components -- arquivo de serviço: exporta o Provider e o hook do mesmo contexto */
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

/**
 * Carrinho de compras global da loja. Tudo que é vendido — produtos,
 * serviços avulsos e impressões — entra aqui, e o pagamento é finalizado
 * no painel lateral (presente na Nova venda e no menu lateral das demais
 * telas). O conteúdo sobrevive a recarregamentos da aba (sessionStorage)
 * e é limpo quando a venda é finalizada ou quando o usuário sai do sistema.
 */

export interface ItemCarrinho {
  chave: string;
  tipo: 'produto' | 'servico';
  referenciaId: number; // embalagemId ou servicoId
  descricao: string;
  quantidade: number;
  precoUnitarioCentavos: number;
  fotoUrl?: string | null;
}

export interface ServicoParaCarrinho {
  id: number;
  nome: string;
  precoCentavos: number;
  unidadeCobranca: string;
}

interface ContextoCarrinhoTipo {
  itens: ItemCarrinho[];
  descontoTexto: string;
  acrescimoTexto: string;
  definirDescontoTexto: (valor: string) => void;
  definirAcrescimoTexto: (valor: string) => void;
  /** Adiciona um item; se o mesmo produto/serviço já estiver no carrinho, soma a quantidade. */
  adicionarItem: (item: Omit<ItemCarrinho, 'chave'>) => void;
  adicionarServico: (servico: ServicoParaCarrinho, quantidade?: number) => void;
  alterarQuantidade: (chave: string, delta: number) => void;
  definirQuantidade: (chave: string, quantidade: number) => void;
  removerItem: (chave: string) => void;
  limparCarrinho: () => void;
  subtotal: number;
  descontoPercentual: number;
  acrescimoPercentual: number;
  descontoCentavos: number;
  acrescimoCentavos: number;
  total: number;
}

const ContextoCarrinho = createContext<ContextoCarrinhoTipo | null>(null);

const CHAVE_ARMAZENAMENTO = 'papelaria_carrinho';

interface EstadoGuardado {
  itens: ItemCarrinho[];
  descontoTexto: string;
  acrescimoTexto: string;
}

function restaurarEstado(): EstadoGuardado {
  try {
    const texto = sessionStorage.getItem(CHAVE_ARMAZENAMENTO);
    if (!texto) return { itens: [], descontoTexto: '0', acrescimoTexto: '0' };
    const estado = JSON.parse(texto) as EstadoGuardado;
    if (!Array.isArray(estado.itens)) return { itens: [], descontoTexto: '0', acrescimoTexto: '0' };
    return estado;
  } catch {
    return { itens: [], descontoTexto: '0', acrescimoTexto: '0' };
  }
}

export function CarrinhoProvider({ children }: { children: ReactNode }) {
  const [estadoInicial] = useState(restaurarEstado);
  const [itens, setItens] = useState<ItemCarrinho[]>(estadoInicial.itens);
  const [descontoTexto, definirDescontoTexto] = useState(estadoInicial.descontoTexto);
  const [acrescimoTexto, definirAcrescimoTexto] = useState(estadoInicial.acrescimoTexto);

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify({ itens, descontoTexto, acrescimoTexto }));
    } catch {
      // Armazenamento indisponível: o carrinho simplesmente não sobrevive ao recarregamento.
    }
  }, [itens, descontoTexto, acrescimoTexto]);

  const adicionarItem = (item: Omit<ItemCarrinho, 'chave'>) => {
    setItens((anteriores) => {
      const existente = anteriores.find((i) => i.tipo === item.tipo && i.referenciaId === item.referenciaId);
      if (existente) {
        return anteriores.map((i) => (i.chave === existente.chave ? { ...i, quantidade: i.quantidade + item.quantidade } : i));
      }
      return [...anteriores, { ...item, chave: crypto.randomUUID() }];
    });
  };

  const adicionarServico = (servico: ServicoParaCarrinho, quantidade = 1) => {
    adicionarItem({
      tipo: 'servico',
      referenciaId: servico.id,
      descricao: servico.nome,
      quantidade,
      precoUnitarioCentavos: servico.precoCentavos,
    });
  };

  const alterarQuantidade = (chave: string, delta: number) => {
    setItens((anteriores) =>
      anteriores
        .map((item) => (item.chave === chave ? { ...item, quantidade: Math.max(0, item.quantidade + delta) } : item))
        .filter((item) => item.quantidade > 0),
    );
  };

  const definirQuantidade = (chave: string, quantidade: number) => {
    setItens((anteriores) =>
      quantidade < 1 ? anteriores.filter((item) => item.chave !== chave) : anteriores.map((item) => (item.chave === chave ? { ...item, quantidade } : item)),
    );
  };

  const removerItem = (chave: string) => {
    setItens((anteriores) => anteriores.filter((i) => i.chave !== chave));
  };

  const limparCarrinho = () => {
    setItens([]);
    definirDescontoTexto('0');
    definirAcrescimoTexto('0');
  };

  const subtotal = useMemo(() => itens.reduce((soma, item) => soma + item.quantidade * item.precoUnitarioCentavos, 0), [itens]);
  const descontoPercentual = parseFloat(descontoTexto.replace(',', '.')) || 0;
  const acrescimoPercentual = parseFloat(acrescimoTexto.replace(',', '.')) || 0;
  const descontoCentavos = Math.round((subtotal * descontoPercentual) / 100);
  const acrescimoCentavos = Math.round((subtotal * acrescimoPercentual) / 100);
  const total = subtotal - descontoCentavos + acrescimoCentavos;

  const valor: ContextoCarrinhoTipo = {
    itens,
    descontoTexto,
    acrescimoTexto,
    definirDescontoTexto,
    definirAcrescimoTexto,
    adicionarItem,
    adicionarServico,
    alterarQuantidade,
    definirQuantidade,
    removerItem,
    limparCarrinho,
    subtotal,
    descontoPercentual,
    acrescimoPercentual,
    descontoCentavos,
    acrescimoCentavos,
    total,
  };

  return <ContextoCarrinho.Provider value={valor}>{children}</ContextoCarrinho.Provider>;
}

export function useCarrinho(): ContextoCarrinhoTipo {
  const contexto = useContext(ContextoCarrinho);
  if (!contexto) throw new Error('useCarrinho precisa estar dentro de CarrinhoProvider.');
  return contexto;
}
