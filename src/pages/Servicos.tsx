import { useCallback, useEffect, useState } from 'react';
import { BotaoOuvir } from '../components/acessibilidade/BotaoOuvir';
import { Button } from '../components/ui/Button';
import { Briefcase } from 'lucide-react';
import { CabecalhoPagina } from '../components/ui/CabecalhoPagina';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { api, FalhaApi } from '../services/api';
import { centavosParaReaisTexto, formatarDinheiro, reaisTextoParaCentavos } from '../services/formatacao';
import { falar, falarDinheiro } from '../services/fala';
import { anunciar } from '../services/anuncios';

interface Servico {
  id: number;
  nome: string;
  descricao: string | null;
  precoCentavos: number;
  unidadeCobranca: 'pagina' | 'folha' | 'unidade' | 'arquivo' | 'copia';
  ativo: boolean;
}

const ROTULOS_UNIDADE: Record<string, string> = {
  pagina: 'página',
  folha: 'folha',
  unidade: 'unidade/atendimento',
  arquivo: 'arquivo',
  copia: 'cópia',
};

const OPCOES_UNIDADE = Object.entries(ROTULOS_UNIDADE).map(([valor, rotulo]) => ({ valor, rotulo }));

function rotuloUnidade(unidade: string): string {
  return ROTULOS_UNIDADE[unidade] ?? unidade;
}

interface FormularioServico {
  nome: string;
  descricao: string;
  preco: string;
  unidadeCobranca: string;
}

const formularioVazio: FormularioServico = { nome: '', descricao: '', preco: '', unidadeCobranca: 'unidade' };

export default function Servicos() {
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [formulario, setFormulario] = useState<FormularioServico>(formularioVazio);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [mostrandoForm, setMostrandoForm] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const resultado = await api.get<Servico[]>('/api/servicos');
      setServicos(resultado);
    } catch {
      falar('Não foi possível carregar os serviços.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const iniciarEdicao = (servico: Servico) => {
    setEditandoId(servico.id);
    setFormulario({
      nome: servico.nome,
      descricao: servico.descricao ?? '',
      preco: centavosParaReaisTexto(servico.precoCentavos),
      unidadeCobranca: servico.unidadeCobranca,
    });
    setMostrandoForm(true);
    setErros({});
    falar(`Editando o serviço ${servico.nome}`);
  };

  const cancelarForm = () => {
    setMostrandoForm(false);
    setEditandoId(null);
    setFormulario(formularioVazio);
    setErros({});
  };

  const salvar = async () => {
    const novosErros: Record<string, string> = {};
    if (!formulario.nome.trim()) novosErros.nome = 'Informe o nome do serviço.';
    const precoCentavos = reaisTextoParaCentavos(formulario.preco);
    if (precoCentavos === null) novosErros.preco = 'Informe o preço. Exemplo: 3,00';
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) {
      falar(`Não foi possível salvar. ${Object.values(novosErros)[0]}`);
      return;
    }

    setSalvando(true);
    try {
      const corpo = {
        nome: formulario.nome.trim(),
        descricao: formulario.descricao.trim() || undefined,
        precoCentavos: precoCentavos!,
        unidadeCobranca: formulario.unidadeCobranca,
      };
      if (editandoId) {
        await api.patch(`/api/servicos/${editandoId}`, corpo);
      } else {
        await api.post('/api/servicos', corpo);
      }
      const mensagem = editandoId ? 'Serviço atualizado com sucesso.' : 'Serviço cadastrado com sucesso.';
      falar(mensagem);
      anunciar(mensagem);
      cancelarForm();
      await carregar();
    } catch (e) {
      const mensagem = e instanceof FalhaApi ? e.erro.mensagem : 'Não foi possível salvar o serviço.';
      falar(mensagem);
      anunciar(mensagem);
    } finally {
      setSalvando(false);
    }
  };

  const alternarAtivo = async (servico: Servico) => {
    try {
      await api.patch(`/api/servicos/${servico.id}`, { ativo: !servico.ativo });
      falar(servico.ativo ? `${servico.nome} desativado.` : `${servico.nome} ativado.`);
      await carregar();
    } catch {
      falar('Não foi possível alterar o serviço.');
    }
  };

  const descricaoServico = (servico: Servico) =>
    `${servico.nome}, ${falarDinheiro(servico.precoCentavos)} por ${rotuloUnidade(servico.unidadeCobranca)}${servico.ativo ? '' : ', desativado'}`;

  return (
    <main className="px-4 py-6 lg:px-8">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <CabecalhoPagina titulo="Serviços" descricao="Impressão, digitalização, fotos e outros serviços." icone={Briefcase} resumo="Área de serviços. Aqui você vê os serviços da papelaria com os preços. Você pode cadastrar um serviço novo, editar um serviço ou desativar um serviço que não é mais oferecido." />

        <div className="flex flex-wrap gap-3">
          {!mostrandoForm && (
            <Button
              onClick={() => {
                cancelarForm();
                setMostrandoForm(true);
                falar('Cadastrar novo serviço. Informe o nome, o preço e a unidade de cobrança.');
              }}
            >
              Cadastrar serviço
            </Button>
          )}
        </div>

        {mostrandoForm && (
          <form
            aria-label={editandoId ? 'Editar serviço' : 'Cadastrar serviço'}
            className="flex flex-col gap-4 rounded-xl border-2 border-blue-200 bg-white p-6 shadow-md"
            onSubmit={(e) => {
              e.preventDefault();
              salvar();
            }}
          >
            <h2 className="text-2xl font-bold text-gray-800">{editandoId ? 'Editar serviço' : 'Novo serviço'}</h2>
            <Input rotulo="Nome do serviço" required value={formulario.nome} onChange={(e) => setFormulario({ ...formulario, nome: e.target.value })} erro={erros.nome} />
            <Input rotulo="Descrição (opcional)" value={formulario.descricao} onChange={(e) => setFormulario({ ...formulario, descricao: e.target.value })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input rotulo="Preço (R$)" required inputMode="decimal" placeholder="Ex.: 3,00" value={formulario.preco} onChange={(e) => setFormulario({ ...formulario, preco: e.target.value })} erro={erros.preco} />
              <Select
                rotulo="Cobrado por"
                required
                value={formulario.unidadeCobranca}
                onChange={(e) => setFormulario({ ...formulario, unidadeCobranca: e.target.value })}
                opcoes={OPCOES_UNIDADE}
              />
            </div>
            <BotaoOuvir texto="Cobrado por: escolha como o serviço é contado na hora da venda. Por exemplo: impressão é cobrada por página, foto três por quatro é cobrada por folha." rotulo="O que é cobrado por?" />
            <div className="flex gap-3">
              <Button variante="sucesso" type="submit" disabled={salvando} className="flex-1">
                {salvando ? 'Salvando...' : 'Salvar serviço'}
              </Button>
              <Button variante="secundario" onClick={cancelarForm}>
                Cancelar
              </Button>
            </div>
          </form>
        )}

        <section aria-label="Lista de serviços">
          {carregando ? (
            <p className="text-lg text-gray-600">Carregando serviços...</p>
          ) : servicos.length === 0 ? (
            <p className="rounded-lg bg-gray-100 px-4 py-6 text-center text-lg text-gray-600">Nenhum serviço cadastrado.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {servicos.map((servico) => (
                <li
                  key={servico.id}
                  className={`rounded-xl border-2 p-5 shadow-sm ${servico.ativo ? 'border-gray-200 bg-white' : 'border-gray-300 bg-gray-100 opacity-70'}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <BotaoOuvir texto={descricaoServico(servico)} />
                      <div>
                        <h2 className="text-xl font-bold text-gray-800">
                          {servico.nome}
                          {!servico.ativo && <span className="ml-2 text-base font-normal text-gray-500">(desativado)</span>}
                        </h2>
                        {servico.descricao && <p className="text-base text-gray-600">{servico.descricao}</p>}
                        <p className="text-lg font-semibold text-blue-800">
                          {formatarDinheiro(servico.precoCentavos)} por {rotuloUnidade(servico.unidadeCobranca)}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button variante="secundario" className="px-4 py-2 text-base" onClick={() => iniciarEdicao(servico)}>
                        Editar
                      </Button>
                      <Button variante={servico.ativo ? 'perigo' : 'sucesso'} className="px-4 py-2 text-base" onClick={() => alternarAtivo(servico)}>
                        {servico.ativo ? 'Desativar' : 'Ativar'}
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
