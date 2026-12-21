import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Package } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { api, FalhaApi } from '../services/api';
import type { Produto, CadastroSimples } from '../services/api';
import { centavosParaReaisTexto, reaisTextoParaCentavos } from '../services/formatacao';
import { redimensionarImagem } from '../services/imagemProduto';
import { falar } from '../services/fala';
import { anunciar } from '../services/anuncios';

interface ErrosCampos {
  [campo: string]: string;
}

/** Campo de seleção com botão para cadastrar um novo item rapidamente. */
function SelecaoComCadastroRapido({
  rotulo,
  valor,
  aoMudar,
  opcoes,
  endpoint,
  erro,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: CadastroSimples[];
  endpoint: string;
  erro?: string;
}) {
  const [criando, setCriando] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [erroCadastro, setErroCadastro] = useState('');

  const cadastrar = async () => {
    if (!novoNome.trim()) return;
    try {
      const criado = await api.post<CadastroSimples>(endpoint, { nome: novoNome.trim() });
      aoMudar(String(criado.id));
      setCriando(false);
      setNovoNome('');
      setErroCadastro('');
      falar(`${rotulo} cadastrado: ${criado.nome}`);
      anunciar(`${rotulo} cadastrado com sucesso.`);
      window.dispatchEvent(new CustomEvent('recarregar-cadastros'));
    } catch (e) {
      const mensagem = e instanceof FalhaApi ? e.erro.mensagem : 'Não foi possível cadastrar.';
      setErroCadastro(mensagem);
      falar(mensagem);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Select
        rotulo={rotulo}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        rotuloVazio={`Sem ${rotulo.toLowerCase()}`}
        opcoes={opcoes.filter((o) => o.ativo).map((o) => ({ valor: o.id, rotulo: o.nome }))}
        erro={erro}
      />
      {!criando ? (
        <button
          type="button"
          onClick={() => {
            setCriando(true);
            falar(`Cadastrar nova opção em ${rotulo}`);
          }}
          className="self-start text-base font-semibold text-blue-700 underline hover:text-blue-900"
        >
          + Cadastrar novo(a) {rotulo.toLowerCase()}
        </button>
      ) : (
        <div className="flex items-end gap-2 rounded-lg bg-blue-50 p-3">
          <Input rotulo={`Nome do(a) novo(a) ${rotulo.toLowerCase()}`} value={novoNome} onChange={(e) => setNovoNome(e.target.value)} erro={erroCadastro} />
          <Button variante="sucesso" className="px-4 py-3 text-base" onClick={cadastrar}>
            Salvar
          </Button>
          <Button variante="secundario" className="px-4 py-3 text-base" onClick={() => setCriando(false)}>
            Cancelar
          </Button>
        </div>
      )}
    </div>
  );
}

export default function ProdutoForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const editando = Boolean(id);

  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [fornecedorId, setFornecedorId] = useState('');
  const [estoqueMinimo, setEstoqueMinimo] = useState('0');

  const [precoUnidade, setPrecoUnidade] = useState('');
  const [codigoUnidade, setCodigoUnidade] = useState('');
  const [vendePorCaixa, setVendePorCaixa] = useState(false);
  const [unidadesNaCaixa, setUnidadesNaCaixa] = useState('');
  const [precoCaixa, setPrecoCaixa] = useState('');
  const [codigoCaixa, setCodigoCaixa] = useState('');

  const [embalagemUnidadeId, setEmbalagemUnidadeId] = useState<number | null>(null);
  const [embalagemCaixaId, setEmbalagemCaixaId] = useState<number | null>(null);

  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [enviandoFoto, setEnviandoFoto] = useState(false);

  const [categorias, setCategorias] = useState<CadastroSimples[]>([]);
  const [fornecedores, setFornecedores] = useState<CadastroSimples[]>([]);
  const [erros, setErros] = useState<ErrosCampos>({});
  const [salvando, setSalvando] = useState(false);

  const carregarCadastros = async () => {
    try {
      const [cats, forns] = await Promise.all([
        api.get<CadastroSimples[]>('/api/categorias'),
        api.get<CadastroSimples[]>('/api/fornecedores'),
      ]);
      setCategorias(cats);
      setFornecedores(forns);
    } catch {
      // falha silenciosa: campos de seleção ficam vazios
    }
  };

  useEffect(() => {
    carregarCadastros();
    const ouvinte = () => carregarCadastros();
    window.addEventListener('recarregar-cadastros', ouvinte);
    return () => window.removeEventListener('recarregar-cadastros', ouvinte);
  }, []);

  useEffect(() => {
    if (!id) return;
    api.get<Produto>(`/api/produtos/${id}`).then((produto) => {
      setNome(produto.nome);
      setDescricao(produto.descricao ?? '');
      setCategoriaId(produto.categoriaId ? String(produto.categoriaId) : '');
      setFornecedorId(produto.fornecedorId ? String(produto.fornecedorId) : '');
      setEstoqueMinimo(String(produto.estoqueMinimoUnidades));
      setFotoUrl(produto.fotoUrl);
      const unidade = produto.embalagens.find((e) => e.tipo === 'unidade');
      const caixa = produto.embalagens.find((e) => e.tipo === 'caixa');
      if (unidade) {
        setEmbalagemUnidadeId(unidade.id);
        setPrecoUnidade(centavosParaReaisTexto(unidade.precoCentavos));
        setCodigoUnidade(unidade.codigoBarras ?? '');
      }
      if (caixa && caixa.ativo) {
        setEmbalagemCaixaId(caixa.id);
        setVendePorCaixa(true);
        setUnidadesNaCaixa(String(caixa.quantidadeUnidades));
        setPrecoCaixa(centavosParaReaisTexto(caixa.precoCentavos));
        setCodigoCaixa(caixa.codigoBarras ?? '');
      } else if (caixa) {
        setEmbalagemCaixaId(caixa.id);
      }
    }).catch(() => {
      falar('Não foi possível carregar o produto.');
    });
  }, [id]);

  const enviarFoto = async (arquivo: File) => {
    if (!id) return;
    if (!arquivo.type.startsWith('image/')) {
      falar('Arquivo inválido. Selecione uma imagem.');
      return;
    }
    setEnviandoFoto(true);
    try {
      const imagemBase64 = await redimensionarImagem(arquivo);
      const resposta = await api.post<{ fotoUrl: string }>(`/api/produtos/${id}/foto`, { imagemBase64 });
      setFotoUrl(resposta.fotoUrl);
      falar('Foto do produto salva.');
      anunciar('Foto do produto salva.');
    } catch {
      falar('Não foi possível salvar a foto.');
    } finally {
      setEnviandoFoto(false);
    }
  };

  const removerFoto = async () => {
    if (!id) return;
    try {
      await api.delete(`/api/produtos/${id}/foto`);
      setFotoUrl(null);
      falar('Foto removida.');
      anunciar('Foto removida.');
    } catch {
      falar('Não foi possível remover a foto.');
    }
  };

  const validar = (): ErrosCampos => {
    const novosErros: ErrosCampos = {};
    if (!nome.trim()) novosErros.nome = 'Informe o nome do produto.';
    if (reaisTextoParaCentavos(precoUnidade) === null) novosErros.precoUnidade = 'Informe o preço da unidade. Exemplo: 2,50';
    if (vendePorCaixa) {
      const quantidade = parseInt(unidadesNaCaixa, 10);
      if (!quantidade || quantidade < 2) novosErros.unidadesNaCaixa = 'A caixa deve ter pelo menos 2 unidades.';
      if (reaisTextoParaCentavos(precoCaixa) === null) novosErros.precoCaixa = 'Informe o preço da caixa. Exemplo: 100,00';
    }
    return novosErros;
  };

  const salvar = async () => {
    const novosErros = validar();
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) {
      const primeiroErro = Object.values(novosErros)[0];
      falar(`Não foi possível salvar. ${primeiroErro}`);
      anunciar('Verifique os campos do formulário.');
      return;
    }

    setSalvando(true);
    try {
      const embalagens = [
        {
          tipo: 'unidade' as const,
          precoCentavos: reaisTextoParaCentavos(precoUnidade)!,
          codigoBarras: codigoUnidade.trim() || undefined,
        },
        ...(vendePorCaixa
          ? [
              {
                tipo: 'caixa' as const,
                quantidadeUnidades: parseInt(unidadesNaCaixa, 10),
                precoCentavos: reaisTextoParaCentavos(precoCaixa)!,
                codigoBarras: codigoCaixa.trim() || undefined,
              },
            ]
          : []),
      ];

      const corpoProduto = {
        nome: nome.trim(),
        descricao: descricao.trim() || undefined,
        categoriaId: categoriaId ? Number(categoriaId) : null,
        fornecedorId: fornecedorId ? Number(fornecedorId) : null,
        estoqueMinimoUnidades: parseInt(estoqueMinimo, 10) || 0,
      };

      if (!editando) {
        await api.post('/api/produtos', { ...corpoProduto, embalagens });
      } else {
        await api.patch(`/api/produtos/${id}`, corpoProduto);

        // Unidade sempre existe na edição
        if (embalagemUnidadeId) {
          await api.patch(`/api/produtos/${id}/embalagens/${embalagemUnidadeId}`, {
            precoCentavos: reaisTextoParaCentavos(precoUnidade)!,
            codigoBarras: codigoUnidade.trim() || null,
          });
        }

        if (vendePorCaixa) {
          const corpoCaixa = {
            quantidadeUnidades: parseInt(unidadesNaCaixa, 10),
            precoCentavos: reaisTextoParaCentavos(precoCaixa)!,
            codigoBarras: codigoCaixa.trim() || null,
            ativo: true,
          };
          if (embalagemCaixaId) {
            await api.patch(`/api/produtos/${id}/embalagens/${embalagemCaixaId}`, corpoCaixa);
          } else {
            await api.post(`/api/produtos/${id}/embalagens`, { tipo: 'caixa', ...corpoCaixa });
          }
        } else if (embalagemCaixaId) {
          await api.patch(`/api/produtos/${id}/embalagens/${embalagemCaixaId}`, { ativo: false });
        }
      }

      const mensagem = editando ? 'Produto atualizado com sucesso.' : 'Produto cadastrado com sucesso.';
      falar(mensagem);
      anunciar(mensagem);
      navigate('/produtos');
    } catch (e) {
      if (e instanceof FalhaApi) {
        if (e.erro.detalhes) setErros(e.erro.detalhes);
        falar(`Não foi possível salvar. ${e.erro.mensagem}`);
      } else {
        falar('Não foi possível salvar o produto.');
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <CabecalhoPagina titulo={editando ? 'Editar produto' : 'Cadastrar produto'} icone={Package} resumo={
            editando
              ? 'Tela de edição de produto. Altere os campos que precisar e use o botão salvar.'
              : 'Tela de cadastro de produto. Informe o nome e o preço da unidade. Se o produto também for vendido em caixa, marque a opção vender por caixa e informe quantas unidades tem a caixa e o preço da caixa.'
          } />

        <form
          className="flex flex-col gap-5 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
          onSubmit={(e) => {
            e.preventDefault();
            salvar();
          }}
        >
          <Input rotulo="Nome do produto" required value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} />
          <Input rotulo="Descrição" value={descricao} onChange={(e) => setDescricao(e.target.value)} />

          <fieldset className="rounded-lg border-2 border-blue-200 p-4">
            <legend className="px-2 text-lg font-bold text-gray-800">Foto do produto</legend>
            {editando ? (
              <div className="flex flex-col items-center gap-4">
                {fotoUrl ? (
                  <img src={fotoUrl} alt={`Foto do produto ${nome}`} className="h-48 w-48 rounded-lg border-2 border-gray-200 object-contain" />
                ) : (
                  <p className="text-center text-base text-gray-600">Este produto ainda não tem foto.</p>
                )}
                <div className="flex flex-wrap justify-center gap-3">
                  <label
                    className="cursor-pointer rounded-lg bg-blue-700 px-5 py-3 text-lg font-bold text-white hover:bg-blue-800 focus-within:outline-none focus-within:ring-4 focus-within:ring-blue-400"
                    onFocus={() => falar(fotoUrl ? 'Trocar foto do produto' : 'Adicionar foto do produto')}
                  >
                    {enviandoFoto ? 'Enviando...' : fotoUrl ? 'Trocar foto' : 'Adicionar foto'}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={enviandoFoto}
                      onChange={(e) => {
                        const arquivo = e.target.files?.[0];
                        if (arquivo) enviarFoto(arquivo);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {fotoUrl && (
                    <Button type="button" variante="perigo" onClick={removerFoto}>
                      Remover foto
                    </Button>
                  )}
                </div>
                <p className="text-center text-sm text-gray-500">
                  A foto ajuda quem não sabe ler a reconhecer o produto na venda.
                </p>
              </div>
            ) : (
              <p className="text-center text-base text-gray-600">Salve o produto primeiro para poder adicionar a foto.</p>
            )}
          </fieldset>


          <SelecaoComCadastroRapido
            rotulo="Categoria"
            valor={categoriaId}
            aoMudar={setCategoriaId}
            opcoes={categorias}
            endpoint="/api/categorias"
            erro={erros.categoriaId}
          />
          <SelecaoComCadastroRapido
            rotulo="Fornecedor"
            valor={fornecedorId}
            aoMudar={setFornecedorId}
            opcoes={fornecedores}
            endpoint="/api/fornecedores"
            erro={erros.fornecedorId}
          />

          <Input
            rotulo="Estoque mínimo (em unidades)"
            inputMode="numeric"
            value={estoqueMinimo}
            onChange={(e) => setEstoqueMinimo(e.target.value)}
            erro={erros.estoqueMinimoUnidades}
          />

          <fieldset className="rounded-lg border-2 border-blue-200 p-4">
            <legend className="px-2 text-lg font-bold text-gray-800">Venda por unidade</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input rotulo="Preço da unidade (R$)" required inputMode="decimal" placeholder="Ex.: 2,50" value={precoUnidade} onChange={(e) => setPrecoUnidade(e.target.value)} erro={erros.precoUnidade} />
              <Input rotulo="Código de barras da unidade" value={codigoUnidade} onChange={(e) => setCodigoUnidade(e.target.value)} />
            </div>
          </fieldset>

          <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-gray-300 p-4">
            <input
              type="checkbox"
              checked={vendePorCaixa}
              onChange={(e) => {
                setVendePorCaixa(e.target.checked);
                falar(e.target.checked ? 'Venda por caixa ativada. Informe quantas unidades tem a caixa e o preço.' : 'Venda por caixa desativada.');
              }}
              onFocus={() => falar('Vender também por caixa. Marque se este produto é vendido em caixa fechada.')}
              className="h-6 w-6"
            />
            <span className="text-lg font-semibold text-gray-800">Este produto também é vendido por caixa</span>
          </label>

          {vendePorCaixa && (
            <fieldset className="rounded-lg border-2 border-green-200 p-4">
              <legend className="px-2 text-lg font-bold text-gray-800">Venda por caixa</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <Input rotulo="Unidades na caixa" required inputMode="numeric" placeholder="Ex.: 50" value={unidadesNaCaixa} onChange={(e) => setUnidadesNaCaixa(e.target.value)} erro={erros.unidadesNaCaixa} />
                <Input rotulo="Preço da caixa (R$)" required inputMode="decimal" placeholder="Ex.: 100,00" value={precoCaixa} onChange={(e) => setPrecoCaixa(e.target.value)} erro={erros.precoCaixa} />
                <Input rotulo="Código de barras da caixa" value={codigoCaixa} onChange={(e) => setCodigoCaixa(e.target.value)} />
              </div>
            </fieldset>
          )}

          <div className="flex gap-3">
            <Button variante="sucesso" type="submit" disabled={salvando} className="flex-1">
              {salvando ? 'Salvando...' : 'Salvar produto'}
            </Button>
            <Button variante="secundario" onClick={() => navigate('/produtos')}>
              Cancelar
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
