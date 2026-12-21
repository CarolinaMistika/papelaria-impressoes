/**
 * Abstração do pagamento na maquininha de cartão do autoatendimento.
 *
 * ARQUITETURA PREVISTA (pesquisa de dez/2026): Mercado Pago Point.
 * O backend cria a cobrança na API do Mercado Pago, a maquininha mostra
 * o valor sozinha e o backend confirma o pagamento consultando o status.
 * O token de acesso ficará no backend, nunca no navegador.
 *
 * Estado atual: modo de confirmação manual, para validar o fluxo da tela
 * enquanto a maquininha não é integrada.
 */

export type StatusPagamento = 'aguardando' | 'aprovado' | 'recusado' | 'cancelado';

export interface Cobranca {
  id: string;
  valorCentavos: number;
  descricao: string;
}

let proximoId = 1;

/**
 * Inicia uma cobrança na maquininha. Quando a integração estiver ativa,
 * enviará o valor para o visor da maquininha automaticamente.
 */
export async function iniciarCobranca(valorCentavos: number, descricao: string): Promise<Cobranca> {
  return {
    id: `manual-${proximoId++}`,
    valorCentavos,
    descricao,
  };
}

/**
 * Consulta o status do pagamento. Na integração real, o backend vai
 * perguntar ao Mercado Pago até aprovar, recusar ou expirar.
 */
export async function consultarStatus(_cobranca: Cobranca): Promise<StatusPagamento> {
  return 'aguardando';
}

/** Cancela uma cobrança em andamento (cliente desistiu). */
export async function cancelarCobranca(_cobranca: Cobranca): Promise<void> {
  // Na integração real, cancela a order na API do Mercado Pago.
}
