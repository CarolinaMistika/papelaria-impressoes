import { useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Settings } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Input } from '../components/ui/Input';
import { api } from '../services/api';
import { falar } from '../services/fala';
import { anunciar } from '../services/anuncios';

interface ConfigAutoatendimento {
  formularioUrl: string;
  pastaOrigem: string;
}

/** Configurações do sistema: autoatendimento (formulário de envio e pasta de recebidos). */
export default function Configuracoes() {
  const [formularioUrl, setFormularioUrl] = useState('');
  const [pastaOrigem, setPastaOrigem] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    api
      .get<ConfigAutoatendimento>('/api/configuracoes/autoatendimento')
      .then((config) => {
        setFormularioUrl(config.formularioUrl);
        setPastaOrigem(config.pastaOrigem);
      })
      .catch(() => {})
      .finally(() => setCarregando(false));
  }, []);

  const salvar = async () => {
    setSalvando(true);
    try {
      await api.put<ConfigAutoatendimento>('/api/configuracoes/autoatendimento', { formularioUrl, pastaOrigem });
      falar('Configurações salvas.');
      anunciar('Configurações salvas.');
    } catch {
      falar('Não foi possível salvar as configurações.');
      anunciar('Erro ao salvar as configurações.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <CabecalhoPagina titulo="Configurações" descricao="Ajustes do autoatendimento." icone={Settings} resumo="Área de configurações. Aqui você informa o link do formulário do Google, por onde os clientes enviam os arquivos, e a pasta do computador onde esses arquivos chegam. Normalmente a pasta fica dentro do Google Drive, na pasta de respostas do formulário. Depois de preencher, toque em salvar configurações." />


        {carregando ? (
          <p className="text-xl text-gray-700">Carregando configurações...</p>
        ) : (
          <form
            aria-label="Configurações do autoatendimento"
            className="flex flex-col gap-5 rounded-xl border-2 border-gray-200 bg-white p-6 shadow"
            onSubmit={(e) => {
              e.preventDefault();
              salvar();
            }}
          >
            <h2 className="text-2xl font-bold text-gray-800">Autoatendimento</h2>

            <Input
              rotulo="Link do formulário do Google"
              value={formularioUrl}
              onChange={(e) => setFormularioUrl(e.target.value)}
              placeholder="https://forms.gle/..."
              type="url"
            />
            <p className="-mt-3 text-base text-gray-600">
              Este link vira o código QR da tela de autoatendimento.
            </p>

            <Input
              rotulo="Pasta onde os arquivos chegam"
              value={pastaOrigem}
              onChange={(e) => setPastaOrigem(e.target.value)}
              placeholder="C:\Users\...\Meu Drive\Respostas do formulário"
            />
            <p className="-mt-3 text-base text-gray-600">
              Caminho completo da pasta do Google Drive onde ficam os arquivos enviados no formulário. O sistema copia os arquivos novos para o autoatendimento sozinho.
            </p>

            <Button variante="sucesso" type="submit" disabled={salvando}>
              {salvando ? 'Salvando...' : 'Salvar configurações'}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
