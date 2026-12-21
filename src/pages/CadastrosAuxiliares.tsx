import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { Button } from '../components/ui/Button';
import { Tags } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Input } from '../components/ui/Input';
import { api, FalhaApi } from '../services/api';
import type { CadastroSimples } from '../services/api';
import { falar } from '../services/fala';
import { anunciar } from '../services/anuncios';

function SecaoCadastro({
  titulo,
  endpoint,
  itens,
  aoMudar,
}: {
  titulo: string;
  endpoint: string;
  itens: CadastroSimples[];
  aoMudar: () => void;
}) {
  const [novoNome, setNovoNome] = useState('');
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [nomeEdicao, setNomeEdicao] = useState('');
  const [erro, setErro] = useState('');

  const tratarErro = (e: unknown) => {
    const mensagem = e instanceof FalhaApi ? e.erro.mensagem : 'Não foi possível salvar.';
    setErro(mensagem);
    falar(mensagem);
  };

  const cadastrar = async () => {
    if (!novoNome.trim()) return;
    setErro('');
    try {
      await api.post(endpoint, { nome: novoNome.trim() });
      falar(`${titulo} cadastrado com sucesso.`);
      anunciar(`${titulo} cadastrado.`);
      setNovoNome('');
      aoMudar();
    } catch (e) {
      tratarErro(e);
    }
  };

  const salvarEdicao = async (item: CadastroSimples) => {
    if (!nomeEdicao.trim()) return;
    setErro('');
    try {
      await api.patch(`${endpoint}/${item.id}`, { nome: nomeEdicao.trim() });
      falar('Nome atualizado.');
      setEditandoId(null);
      aoMudar();
    } catch (e) {
      tratarErro(e);
    }
  };

  const alternarAtivo = async (item: CadastroSimples) => {
    setErro('');
    try {
      await api.patch(`${endpoint}/${item.id}`, { ativo: !item.ativo });
      falar(item.ativo ? `${item.nome} desativado.` : `${item.nome} ativado.`);
      aoMudar();
    } catch (e) {
      tratarErro(e);
    }
  };

  return (
    <section aria-label={titulo} className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-bold text-gray-800">{titulo}</h2>

      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Input rotulo={`Nova(o) ${titulo.toLowerCase()}`} value={novoNome} onChange={(e) => setNovoNome(e.target.value)} erro={erro} />
        </div>
        <Button variante="sucesso" className="px-4 py-3 text-base" onClick={cadastrar}>
          Cadastrar
        </Button>
      </div>

      {itens.length === 0 ? (
        <p className="text-lg text-gray-600">Nenhum cadastro ainda.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {itens.map((item) => (
            <li key={item.id} className={`flex flex-wrap items-center gap-2 rounded-lg border px-4 py-3 ${item.ativo ? 'border-gray-200' : 'border-gray-300 bg-gray-100 opacity-70'}`}>
              <BotaoOuvir texto={`${item.nome}${item.ativo ? '' : ', desativado'}`} />
              {editandoId === item.id ? (
                <div className="flex flex-1 items-end gap-2">
                  <Input rotulo="Novo nome" value={nomeEdicao} onChange={(e) => setNomeEdicao(e.target.value)} />
                  <Button variante="sucesso" className="px-3 py-2 text-base" onClick={() => salvarEdicao(item)}>
                    Salvar
                  </Button>
                  <Button variante="secundario" className="px-3 py-2 text-base" onClick={() => setEditandoId(null)}>
                    Cancelar
                  </Button>
                </div>
              ) : (
                <>
                  <span className="flex-1 text-lg font-semibold text-gray-800">
                    {item.nome}
                    {!item.ativo && <span className="ml-2 text-base text-gray-500">(desativado)</span>}
                  </span>
                  <Button
                    variante="secundario"
                    className="px-3 py-2 text-base"
                    onClick={() => {
                      setEditandoId(item.id);
                      setNomeEdicao(item.nome);
                    }}
                  >
                    Editar
                  </Button>
                  <Button variante={item.ativo ? 'perigo' : 'sucesso'} className="px-3 py-2 text-base" onClick={() => alternarAtivo(item)}>
                    {item.ativo ? 'Desativar' : 'Ativar'}
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function CadastrosAuxiliares() {
  const navigate = useNavigate();
  const [categorias, setCategorias] = useState<CadastroSimples[]>([]);
  const [fornecedores, setFornecedores] = useState<CadastroSimples[]>([]);

  const carregar = useCallback(async () => {
    try {
      const [cats, forns] = await Promise.all([
        api.get<CadastroSimples[]>('/api/categorias'),
        api.get<CadastroSimples[]>('/api/fornecedores'),
      ]);
      setCategorias(cats);
      setFornecedores(forns);
    } catch {
      falar('Não foi possível carregar os cadastros.');
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <CabecalhoPagina titulo="Categorias e fornecedores" icone={Tags} resumo="Tela de categorias e fornecedores. Aqui você cadastra, edita, ativa e desativa categorias e fornecedores usados nos produtos." />

        <SecaoCadastro titulo="Categorias" endpoint="/api/categorias" itens={categorias} aoMudar={carregar} />
        <SecaoCadastro titulo="Fornecedores" endpoint="/api/fornecedores" itens={fornecedores} aoMudar={carregar} />

        <Button variante="secundario" onClick={() => navigate('/produtos')}>
          Voltar para produtos
        </Button>
      </div>
    </main>
  );
}
