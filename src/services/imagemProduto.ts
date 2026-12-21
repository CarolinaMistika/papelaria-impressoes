/**
 * Redimensiona uma imagem no navegador (máx. 800px no maior lado) e
 * devolve em base64 JPEG, pronta para o upload. Reduzir no cliente
 * mantém o servidor simples e os arquivos pequenos.
 */
export function redimensionarImagem(arquivo: File, tamanhoMaximo = 800): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onloadend = () => {
      const imagem = new Image();
      imagem.onload = () => {
        const escala = Math.min(1, tamanhoMaximo / Math.max(imagem.width, imagem.height));
        const largura = Math.round(imagem.width * escala);
        const altura = Math.round(imagem.height * escala);

        const canvas = document.createElement('canvas');
        canvas.width = largura;
        canvas.height = altura;
        const contexto = canvas.getContext('2d');
        if (!contexto) {
          rejeitar(new Error('Não foi possível processar a imagem.'));
          return;
        }
        // Fundo branco para PNGs com transparência não ficarem pretos no JPEG.
        contexto.fillStyle = '#ffffff';
        contexto.fillRect(0, 0, largura, altura);
        contexto.drawImage(imagem, 0, 0, largura, altura);
        resolver(canvas.toDataURL('image/jpeg', 0.85));
      };
      imagem.onerror = () => rejeitar(new Error('Não foi possível ler a imagem.'));
      imagem.src = leitor.result as string;
    };
    leitor.onerror = () => rejeitar(new Error('Não foi possível ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
  });
}
