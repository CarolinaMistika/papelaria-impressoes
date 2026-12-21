import { jsPDF } from 'jspdf';
import { centavosParaReaisTexto } from './formatacao';
import { falarDinheiro } from './fala';

export interface ItemRecibo {
  id: number;
  descricao: string;
  quantidade: number;
  unidadeQuantidade: string;
  precoUnitarioCentavos: number;
  subtotalCentavos: number;
}

export interface PagamentoRecibo {
  id: number;
  formaPagamento: string;
  valorAplicadoCentavos: number;
  valorRecebidoCentavos: number | null;
  trocoCentavos: number | null;
}

export interface DadosRecibo {
  id: number;
  dataHora: string;
  subtotalItensCentavos: number;
  descontoPercentual: number;
  descontoCentavos: number;
  acrescimoPercentual: number;
  acrescimoCentavos: number;
  totalCentavos: number;
  papelaria: { nome: string; telefone: string };
  itens: ItemRecibo[];
  pagamentos: PagamentoRecibo[];
}

export const ROTULOS_PAGAMENTO: Record<string, string> = {
  dinheiro: 'Dinheiro',
  cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito',
  pix: 'Pix',
  outro: 'Outro',
};

export function rotuloPagamento(forma: string): string {
  return ROTULOS_PAGAMENTO[forma] ?? forma;
}

function dinheiroTexto(centavos: number): string {
  return `R$ ${centavosParaReaisTexto(centavos)}`;
}

/** Monta o documento PDF do recibo (SDD 2.9): itens, data/hora, desconto/acréscimo, total, pagamentos, nome e telefone. */
function montarPdfRecibo(recibo: DadosRecibo): jsPDF {
  // Recibo em bobina de 80mm
  const largura = 80;
  const margem = 5;
  const doc = new jsPDF({ unit: 'mm', format: [largura, 297] });
  let y = 10;

  const centro = largura / 2;
  const larguraTexto = largura - 2 * margem;

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(recibo.papelaria.nome, centro, y, { align: 'center' });
  y += 5;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Tel: ${recibo.papelaria.telefone}`, centro, y, { align: 'center' });
  y += 5;
  doc.text(`Recibo da venda ${recibo.id} - ${recibo.dataHora}`, centro, y, { align: 'center' });
  y += 3;
  doc.line(margem, y, largura - margem, y);
  y += 5;

  doc.setFontSize(9);
  for (const item of recibo.itens) {
    doc.setFont('helvetica', 'bold');
    const linhasDescricao = doc.splitTextToSize(item.descricao, larguraTexto) as string[];
    doc.text(linhasDescricao, margem, y);
    y += 4 * linhasDescricao.length;
    doc.setFont('helvetica', 'normal');
    doc.text(`${item.quantidade} x ${dinheiroTexto(item.precoUnitarioCentavos)}`, margem, y);
    doc.text(dinheiroTexto(item.subtotalCentavos), largura - margem, y, { align: 'right' });
    y += 5;
  }

  doc.line(margem, y, largura - margem, y);
  y += 5;

  doc.text('Subtotal:', margem, y);
  doc.text(dinheiroTexto(recibo.subtotalItensCentavos), largura - margem, y, { align: 'right' });
  y += 4;

  if (recibo.descontoCentavos > 0) {
    doc.text(`Desconto (${recibo.descontoPercentual}%):`, margem, y);
    doc.text(`- ${dinheiroTexto(recibo.descontoCentavos)}`, largura - margem, y, { align: 'right' });
    y += 4;
  }
  if (recibo.acrescimoCentavos > 0) {
    doc.text(`Acréscimo (${recibo.acrescimoPercentual}%):`, margem, y);
    doc.text(`+ ${dinheiroTexto(recibo.acrescimoCentavos)}`, largura - margem, y, { align: 'right' });
    y += 4;
  }

  y += 1;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('TOTAL:', margem, y);
  doc.text(dinheiroTexto(recibo.totalCentavos), largura - margem, y, { align: 'right' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  for (const pagamento of recibo.pagamentos) {
    doc.text(`${rotuloPagamento(pagamento.formaPagamento)}:`, margem, y);
    doc.text(dinheiroTexto(pagamento.valorAplicadoCentavos), largura - margem, y, { align: 'right' });
    y += 4;
    if (pagamento.formaPagamento === 'dinheiro' && pagamento.valorRecebidoCentavos !== null) {
      doc.text(`  Recebido: ${dinheiroTexto(pagamento.valorRecebidoCentavos)}`, margem, y);
      y += 4;
      doc.text(`  Troco: ${dinheiroTexto(pagamento.trocoCentavos ?? 0)}`, margem, y);
      y += 4;
    }
  }

  y += 2;
  doc.text('Obrigado pela preferência!', centro, y, { align: 'center' });

  return doc;
}

/** Gera o PDF do recibo e baixa o arquivo. */
export function gerarPdfRecibo(recibo: DadosRecibo): void {
  montarPdfRecibo(recibo).save(`recibo_venda_${recibo.id}.pdf`);
}

/** PDF do recibo em base64 (data URL), para impressão pelo servidor. */
export function reciboPdfBase64(recibo: DadosRecibo): string {
  return montarPdfRecibo(recibo).output('datauristring');
}

/** Texto completo do recibo para leitura em voz alta. */
export function textoReciboParaFala(recibo: DadosRecibo): string {
  const partes: string[] = [
    `Recibo da venda ${recibo.id}, de ${recibo.dataHora}.`,
    'Itens:',
  ];
  for (const item of recibo.itens) {
    partes.push(`${item.descricao}, ${item.quantidade} de ${falarDinheiro(item.precoUnitarioCentavos)} cada, total ${falarDinheiro(item.subtotalCentavos)}.`);
  }
  if (recibo.descontoCentavos > 0) {
    partes.push(`Desconto de ${recibo.descontoPercentual} por cento: ${falarDinheiro(recibo.descontoCentavos)}.`);
  }
  if (recibo.acrescimoCentavos > 0) {
    partes.push(`Acréscimo de ${recibo.acrescimoPercentual} por cento: ${falarDinheiro(recibo.acrescimoCentavos)}.`);
  }
  partes.push(`Total da venda: ${falarDinheiro(recibo.totalCentavos)}.`);
  for (const pagamento of recibo.pagamentos) {
    partes.push(`Pagamento em ${rotuloPagamento(pagamento.formaPagamento).toLowerCase()}: ${falarDinheiro(pagamento.valorAplicadoCentavos)}.`);
    if (pagamento.trocoCentavos) {
      partes.push(`Troco: ${falarDinheiro(pagamento.trocoCentavos)}.`);
    }
  }
  return partes.join(' ');
}
