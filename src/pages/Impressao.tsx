import { Camera, FileText, Image as ImageIcon, Printer } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { CartaoAcao } from '../components/ui/CartaoAcao';

export default function Impressao() {
  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <CabecalhoPagina
          titulo="Impressão"
          descricao="Escolha o que vai imprimir."
          icone={Printer}
          resumo="Menu de impressão. Escolha uma opção: impressão de imagens, para fotos e imagens do cliente; impressão de arquivos, para documentos em PDF, com escolha de preto e branco ou colorido; ou fotos três por quatro, para gerar folhas de fotos para documento."
        />

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <CartaoAcao
            rotulo="Imagens"
            descricao="Fotos e imagens do cliente"
            fala="Impressão de imagens. Para fotos e imagens que o cliente trouxer."
            icone={ImageIcon}
            caminho="/impressao/imagens"
          />
          <CartaoAcao
            rotulo="Arquivos"
            descricao="Documentos em PDF"
            fala="Impressão de arquivos. Para documentos em PDF, com escolha de preto e branco ou colorido."
            icone={FileText}
            caminho="/impressao/arquivos"
          />
          <CartaoAcao
            rotulo="Fotos 3x4"
            descricao="Fotos para documento"
            fala="Fotos três por quatro. Para gerar folhas de fotos para documento."
            icone={Camera}
            caminho="/fotos"
          />
        </div>
      </div>
    </main>
  );
}
