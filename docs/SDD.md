# SDD — Sistema Web Acessível para Papelaria

**Versão:** 1.2 — implementado, com adições pós-validação (autenticação, quiosque bloqueado, pacote de entrega)  
**Data:** 20/12/2026  
**Tipo de documento:** requisitos + design técnico  
**Status:** decisões de negócio da primeira versão fechadas; restam apenas verificações práticas no equipamento real (seção 16)

### Adições aprovadas após a versão 1.0 (implementadas)

1. **Foto do produto** (opcional): cada produto pode ter uma foto, enviada pelo cadastro/edição. A foto é redimensionada no navegador (máx. 800 px, JPEG) antes do upload em base64; o servidor grava o arquivo em `server/data/fotos/` e serve em `/api/fotos/`. Fotos aparecem na lista de produtos, nos resultados da busca da venda e no carrinho — recurso de acessibilidade para reconhecimento visual por quem não sabe ler.
2. **Paginação da lista de produtos**: 12 itens por página, com anúncio falado da posição. A busca na venda mostra no máximo 10 resultados.
3. **Interruptor de leitura em voz alta**: botão flutuante com ícone de som no canto inferior direito de todas as telas liga/desliga toda a leitura (automática e botões de áudio), para usuários que não precisam dela. A preferência fica salva no navegador (`localStorage`, por computador). O botão fica sempre visível e no mesmo lugar para ser reencontrado por quem não sabe ler; ao desligar, o sistema avisa falando onde religar.
4. **Menu de impressão**: hub acessível do menu inicial com três fluxos — impressão de imagens, impressão de arquivos PDF e fotos 3x4. Nos fluxos de impressão, a primeira decisão é sempre preto e branco ou colorido, em botões grandes. As páginas de PDF são renderizadas como imagens no navegador (pdf.js), o que conta as páginas para o cálculo do preço e garante o preto e branco real, sem depender da configuração da impressora. Aceita somente PDF no fluxo de arquivos. **Seleção visual de páginas**: todas as páginas do documento vêm marcadas para impressão por padrão; a pessoa toca numa página para removê-la (ela fica apagada com um X vermelho) e toca de novo para incluir — vale tanto no painel do operador quanto no autoatendimento, com feedback falado em cada mudança e botão "Selecionar todas" quando alguma foi removida. O preço sempre reflete só as páginas selecionadas. **Toda impressão é automática pelo servidor, sem janela do navegador**: documentos e imagens seguem o mesmo caminho do autoatendimento — a tela envia as páginas (JPEG, preto e branco real, cópias repetidas) para `POST /api/impressao/paginas` e o servidor imprime direto na impressora padrão; o recibo de venda e as fotos 3x4 vão como PDF pronto para `POST /api/impressao/pdf`. Não existe mais diálogo de impressão do navegador em nenhuma tela. **Cobrança automática pelo carrinho global**: quando a impressora aceita o trabalho, o serviço correspondente entra sozinho no carrinho de compras com a quantidade certa (páginas × cópias, ou folhas nas fotos 3x4) — não depende mais de o operador lembrar de cobrar, e impressão que falha não é cobrada. Se o serviço não for encontrado (renomeado no cadastro), o sistema volta a informar o valor por voz, como antes. **Fotos 3x4 com impressão automatizada**: a tela de fotos não gera mais download como fluxo principal — o PDF com medidas exatas é enviado ao servidor (`POST /api/impressao/pdf`, exige login) e impresso direto na impressora padrão, sem janela e sem redimensionar (`imprimirPdfPronto` em `impressora.ts`; redimensionar quebraria a medida exata de 3×4 cm). O serviço só entra no carrinho quando a impressora aceita o trabalho; se falhar, nada é cobrado e a tela oferece tentar de novo. Baixar o PDF continua possível como caminho alternativo, sem cobrança. O carrinho é global e persistente na aba (`sessionStorage`): o operador pode imprimir vários documentos, passear pelas telas e finalizar tudo em um único pagamento. Nas telas internas (menos na Nova venda, onde o carrinho já é a coluna direita fixa), o menu lateral mostra um botão "Carrinho" com a quantidade de itens e o total, que abre o painel lateral deslizante com os itens, o total e o pagamento completo — dá para finalizar a venda de qualquer tela. O carrinho é limpo ao finalizar a venda e ao sair do sistema. Como a impressão não passa mais pelo navegador, não há cancelamento no meio do caminho: ou o trabalho vai para a impressora (e é cobrado), ou falha (e não é cobrado).
5. **Autoatendimento** (`/autoatendimento`): tela separada, com visual próprio, em que o cliente imprime documentos PDF e imagens sem acesso ao restante do sistema. Fluxo guiado: tipo de impressão → origem do arquivo → cor e cópias → pagamento na maquininha → impressão automática → reinício após 15 segundos. Origens de arquivo: pendrive/computador ou pasta de recebidos. **Recebimento de arquivos por Google Formulários**: o cliente escaneia um código QR na tela, envia o arquivo pelo formulário no celular e toca em "Verificar arquivos novos"; o formulário e a pasta são configurados em `/configuracoes`. Como o Google Formulários deposita os envios na pasta de respostas do Google Drive do proprietário, a integração é feita por **sincronização de pasta**: o Google Drive para computadores sincroniza a pasta de respostas para o computador da loja e o sistema copia os arquivos novos para `server/data/recebidos` a cada 20 segundos (rotina `recebidosSync`, com controle de já-copiados para não repetir arquivos apagados após a impressão). Arquivos usados são apagados automaticamente após a impressão. O pagamento é uma abstração (`pagamentoMaquininha.ts`) preparada para integração real com a maquininha Point Smart do Mercado Pago (API oficial: o sistema cria a cobrança, a maquininha exibe o valor e o sistema confirma o pagamento pela internet); depende de a papelaria adquirir o equipamento e informar a credencial.
6. **Menu lateral e cores por função**: todas as telas internas (menos a inicial) ganham menu lateral (menu deslizante em telas pequenas). A cor de cada botão indica sua função — principal (azul), confirmar (verde), atenção (âmbar), perigo (vermelho) e neutro (cinza). O administrador pode trocar as quatro cores coloridas no painel "Cores do sistema"; o sistema recusa cores com contraste insuficiente com o texto branco (mínimo 4,5:1) ou muito parecidas entre si.
7. **Autenticação e segurança** (substitui a decisão original "sem login" da seção 2.5): o sistema exige login em todas as telas de operação — apenas o autoatendimento e as rotas de entrada ficam livres. Há dois papéis, **administrador** e **operador**; o primeiro usuário (criado na primeira execução, com o banco vazio) é sempre administrador. Senhas com scrypt e sal; sessões em cookie httpOnly de 12 horas (só o hash vai ao banco). **Segundo fator obrigatório** por aplicativo autenticador (TOTP, offline): o vínculo só vale depois que a pessoa confirma um código de 6 números — até lá a sessão fica restrita e qualquer rota responde 403. Cada pessoa vincula o próprio celular no primeiro acesso; o administrador não vê o código QR de ninguém. **Código de recuperação** de uso único é mostrado uma vez na criação do usuário; usá-lo redefine a senha e desliga o autenticador (novo vínculo no próximo acesso). **Bloqueio por tentativas**: 3 erros seguidos (senha, código do autenticador, código de recuperação ou confirmação) bloqueiam o acesso por 15 minutos; o administrador desbloqueia na tela Usuários. Efeito colateral aceito: alguém na mesma rede pode bloquear um usuário errando de propósito — mitigável pela rede privada da loja.
8. **Quiosque bloqueado do autoatendimento**: como o Windows 11 Home não tem o modo quiosque oficial (Assigned Access), o bloqueio é feito por `quiosque-trava.ahk` (AutoHotkey v2 portátil): abre o Chrome em modo quiosque com perfil separado, bloqueia as teclas de escape no sistema inteiro (Windows, Alt+Tab/F4, Ctrl+W/N/T, F11/F12, gerenciador de tarefas) e reabre o navegador automaticamente se ele fechar. A saída é exclusiva do atendente, por um **atalho reservado** definido no script. Limitação registrada: Ctrl+Alt+Del é imbloqueável por design do Windows — mitigado pela supervisão visual do balcão.

---

## 1. Objetivo

Este documento define os requisitos e o design técnico inicial de um sistema web local para papelaria, com acessibilidade como requisito central. O sistema deve ser utilizável por pessoas que não sabem ler, oferecendo leitura em voz alta dos textos da interface, leitura de elementos individuais e retorno falado das ações.

O documento serve como base para:

- continuar o desenvolvimento com arquitetura consistente;
- evitar requisitos implícitos ou inventados;
- registrar decisões já confirmadas;
- identificar pontos que ainda precisam de refinamento;
- orientar implementação, testes e validação de acessibilidade.

---

## 2. Decisões já confirmadas

As decisões abaixo foram respondidas durante o levantamento inicial e são a base desta versão.

### 2.1 Formato do documento

O SDD deve conter **requisitos e design técnico**, não apenas um plano de tarefas.

### 2.2 Escopo do sistema

O escopo oficial é **loja + serviços**, incluindo:

- cadastro de produtos da papelaria;
- busca de produtos;
- vendas;
- impressão, digitalização e fotos 3x4 como serviços com preço;
- geração de fotos 3x4 em PDF, funcionalidade já iniciada no projeto.

### 2.3 Persistência

O sistema será web, mas usará **SQLite local** por meio de um backend local. A proposta não é armazenar os dados apenas no navegador.

### 2.4 Acessibilidade por voz

A leitura em voz alta será uma **combinação** de:

- botão para ouvir o conteúdo da tela;
- ícone de áudio por elemento ou campo;
- leitura ao focar ou tocar em elementos;
- feedback falado das ações e erros.

### 2.5 Usuários e autenticação

~~A primeira versão será **sem login**.~~ **Decisão alterada na implementação:** o sistema tem autenticação completa com papéis (administrador/operador), segundo fator por aplicativo autenticador e bloqueio por tentativas erradas — ver adição 7 no início do documento.

### 2.6 Produtos

Além de nome, preço, quantidade, descrição e categoria, um produto deve ter:

- código de barras;
- estoque mínimo;
- fornecedor.

Alguns produtos podem ser vendidos tanto em **caixa** quanto em **unidade**. Nesses casos, o sistema deve usar conversão automática: o cadastro informa quantas unidades existem na caixa, e o estoque é controlado na menor unidade. Caixa e unidade podem ter preços independentes e códigos de barras diferentes.

Na primeira versão, as únicas embalagens serão caixa e unidade. Não será permitido vender fração de uma embalagem, como meia caixa; nesse caso, a venda deve ser feita pela quantidade correspondente em unidades.

A entrada de estoque pode ser informada em caixas ou unidades, dependendo do produto, e deve ser convertida automaticamente para a menor unidade. Entradas e ajustes manuais de estoque devem ficar registrados em histórico.

Categorias e fornecedores serão cadastros separados, não textos livres. Depois de criados, poderão ser **editados e desativados**, mas não excluídos nesta versão. Código de barras poderá ser informado por scanner ou digitação manual.

A interpretação anterior sobre venda fracionada por medida foi substituída por essa decisão. Portanto, metro, peso, volume e venda fracionada genérica não fazem parte do escopo confirmado.

### 2.7 Vendas

Uma venda deve:

- usar carrinho;
- permitir produtos e serviços em uma mesma venda;
- reduzir automaticamente o estoque dos produtos vendidos;
- avisar quando a quantidade vendida for maior que o estoque disponível e exigir confirmação explícita antes de permitir a finalização;
- permitir uma ou mais formas de pagamento na mesma venda;
- em dinheiro, registrar valor recebido e calcular troco;
- diferenciar cartão de crédito e cartão de débito;
- gerar recibo em PDF e também disponibilizar versão para impressão;
- permitir consultar o histórico de vendas e reimprimir ou gerar novamente o PDF do recibo;
- permitir desconto ou acréscimo aplicado sobre o total da venda.

As formas de pagamento consideradas inicialmente são dinheiro, cartão de crédito, cartão de débito, Pix ou outra forma.

Depois de finalizada, uma venda **não poderá ser cancelada nem corrigida** nesta versão.

### 2.8 Serviços

Impressão, digitalização e fotos 3x4 devem entrar nas vendas como **serviços com preço fixo**. O usuário poderá cadastrar e editar serviços pelo próprio sistema. Nesta versão, não foi confirmado controle de arquivos, status de produção ou fluxo operacional específico para esses serviços.

Unidades de cobrança confirmadas para os serviços iniciais:

- impressão: quantidade representa **páginas**;
- digitalização: quantidade representa **páginas**;
- fotos 3x4: quantidade representa **folhas**.

Ao cadastrar novos serviços, as unidades disponíveis serão: **página, folha, unidade/atendimento, arquivo e cópia**.

A diferença entre colorido e preto e branco aplica-se somente à impressão. Ela será representada por serviços separados, cada um com seu próprio preço fixo.

Serviços iniciais confirmados para carga inicial do sistema:

| Serviço | Unidade de cobrança | Preço inicial |
|---|---|---|
| Impressão colorida | página | R$ 3,00 |
| Impressão preto e branco | página | R$ 1,50 |
| Digitalização | página | R$ 1,00 |
| Foto 3x4 | folha | R$ 15,00 |

Esses preços são apenas a carga inicial: o usuário poderá editá-los pelo sistema, e as vendas preservarão o preço praticado no momento de cada venda.

Para fotos 3x4, o sistema deve calcular quantas folhas o PDF terá e mostrar esse número para que o operador cobre a quantidade correta na venda.

### 2.9 Recibo

O recibo deve ser disponibilizado em PDF e em versão para impressão. Ele deve conter obrigatoriamente:

- itens, quantidades, preços unitários e subtotais;
- data e hora da venda;
- desconto ou acréscimo, quando houver;
- total e formas de pagamento, incluindo troco quando houver;
- nome da papelaria;
- telefone da papelaria.

Dados confirmados que aparecerão no recibo:

- **Nome:** Papelaria Marwan
- **Telefone:** (85) 9 9999-0000

### 2.10 Implantação e backup

O sistema será usado em **rede local**: o backend ficará em um computador e poderá ser acessado por outros dispositivos da loja na mesma rede. O acesso às telas de operação exige login (ver adição 7), mas a rede da loja deve mesmo assim ser privada e controlada, e o sistema jamais deve ser exposto à internet.

O backup do banco SQLite será **automático e diário**: a cópia será feita **ao abrir o sistema**, uma vez por dia, mantendo **30 cópias** (aproximadamente um mês) e descartando as mais antigas. As cópias ficarão em uma **pasta sincronizada com a nuvem** (por exemplo, OneDrive ou Google Drive instalado no computador), para que o backup também fique protegido fora do computador. O provedor de nuvem e o caminho exato serão confirmados na implantação, conforme o que estiver instalado no computador principal.

O navegador de referência no computador principal será o **Google Chrome**. A compatibilidade da leitura em voz alta deve ser validada nesse navegador.

A entrega à loja é feita como **pacote autossuficiente** (gerado por `montar-pacote.mjs`): um zip com Node portátil, dependências prontas e o frontend buildado servido pelo próprio backend em uma porta única. A instalação na loja não exige npm nem internet — apenas o `instalar.bat` (certificado HTTPS, firewall e atalho) e a criação do primeiro usuário. Detalhes operacionais na skill `operacao-e-implantacao`.

---

## 3. Estado atual do projeto

O projeto já existe em `papelaria-sistema/` e usa principalmente:

- React;
- TypeScript com Vite;
- React Router;
- Bootstrap;
- Tailwind CSS;
- `jspdf`;
- `lucide-react`;
- Web Speech API (`window.speechSynthesis`).

### 3.1 Estrutura existente relevante

- `src/App.tsx`: rotas e tela inicial;
- `src/pages/produtos.jsx`: formulário visual inicial de produtos;
- `src/pages/servicos.jsx`: página inicial de serviços;
- `src/pages/fotos.jsx`: geração de PDF com fotos 3x4;
- `src/components/ui/input.jsx`: campo com ícone de leitura;
- `src/components/ui/button.jsx` e `src/components/ui/card.jsx`: componentes visuais simples.

### 3.2 Lacunas e problemas identificados no levantamento inicial

Estes pontos foram identificados no início do projeto. Situação após as Fases 0, 1 e 2:

1. ~~Não existe backend nem persistência em SQLite.~~ **Resolvido (Fase 1):** backend Express + SQLite com migrações em `server/`.
2. Não existe implementação de vendas, carrinho, pagamento ou recibo. **Pendente — Fase 5.**
3. Não existe busca real de produtos. **Pendente — Fase 3.**
4. ~~A leitura em voz alta está duplicada em vários arquivos.~~ **Resolvido (Fase 2):** serviço central em `src/services/fala.ts`.
5. ~~`servicos.jsx` usa `speak(...)` sem definir.~~ **Resolvido (Fase 0):** arquivo reescrito em TypeScript.
6. ~~`input.jsx` usa `class` e `for`.~~ **Resolvido (Fase 0):** novo `src/components/ui/Input.tsx` com `className`/`htmlFor`.
7. ~~Label não associado ao campo.~~ **Resolvido (Fase 0):** associação via `useId` + `htmlFor`.
8. ~~Mistura de `.tsx` e `.jsx`.~~ **Resolvido (Fase 0):** código padronizado em TypeScript.
9. ~~Bootstrap e Tailwind ao mesmo tempo.~~ **Resolvido (Fase 0):** Tailwind CSS v4 é o design system único; Bootstrap removido.
10. ~~Sem estratégia de leitura consistente.~~ **Resolvido (Fase 2):** serviço central cancela a fala anterior antes de iniciar outra, botão "Ouvir tela" com opção "Parar leitura", região `aria-live` para mensagens dinâmicas.

---

## 4. Usuários e princípios de uso

### 4.1 Usuário principal

O usuário principal é a pessoa que opera a papelaria e pode não saber ler. Portanto, a interface não deve depender apenas de texto para transmitir informações essenciais.

### 4.2 Princípios de interação

1. Nenhuma informação essencial pode estar disponível somente como texto silencioso.
2. O usuário deve conseguir ouvir a tela inteira sem precisar ler.
3. Campos, botões, mensagens de erro, confirmações e resultados devem ter representação falada.
4. Ícones e organização visual devem ajudar o reconhecimento das funções, sem substituir totalmente o texto.
5. O sistema deve evitar sobrecarga auditiva: a leitura precisa ser controlada, sem várias falas simultâneas.
6. Mensagens devem usar linguagem simples, direta e em português.
7. Ações destrutivas ou financeiras devem ter confirmação clara e falada.

---

## 5. Requisitos funcionais

### 5.1 Acessibilidade e leitura em voz alta

| ID | Requisito |
|---|---|
| RFA-01 | Toda tela deve ter um botão grande e facilmente localizável para ouvir o conteúdo importante da tela. |
| RFA-02 | Títulos, instruções, botões, campos, valores, mensagens de validação, erros e confirmações devem poder ser lidos individualmente. |
| RFA-03 | O sistema deve ler elementos ao receberem foco ou toque, respeitando o modo combinado confirmado. |
| RFA-04 | O sistema deve falar o resultado de ações importantes, como cadastro concluído, erro de validação, item adicionado, venda finalizada ou falha na operação. |
| RFA-05 | O sistema deve impedir falas sobrepostas, mantendo uma fila centralizada de leitura. |
| RFA-06 | Deve existir uma forma clara de interromper a leitura em andamento. **Pendente de validação**, embora seja considerada necessária para uma boa experiência. |
| RFA-07 | A leitura da tela deve seguir uma ordem lógica definida pela aplicação, não uma ordem aleatória obtida do HTML. |
| RFA-08 | Mensagens dinâmicas precisam ser registradas de forma que tanto leitores de tela quanto a leitura interna do sistema possam anunciá-las. |

### 5.2 Produtos

| ID | Requisito |
|---|---|
| RFP-01 | Cadastrar produto com nome, preço, quantidade em estoque, descrição, categoria, código de barras, estoque mínimo e fornecedor. |
| RFP-02 | Consultar produtos cadastrados. |
| RFP-03 | Buscar produtos por nome, categoria e código de barras. |
| RFP-04 | Editar dados de um produto após o cadastro. |
| RFP-05 | Indicar produtos com quantidade igual ou inferior ao estoque mínimo. |
| RFP-06 | Impedir dados inválidos, como preço ou quantidade negativa. |
| RFP-07 | Permitir códigos de barras diferentes para unidade e caixa, mantendo cada código único quando informado. |
| RFP-08 | Permitir configurar venda por unidade e por caixa para um mesmo produto. |
| RFP-09 | Quando houver caixa, registrar quantas unidades ela contém. |
| RFP-10 | Permitir preços independentes para unidade e caixa. |
| RFP-11 | Controlar estoque na menor unidade e converter automaticamente vendas de caixa para unidades. |
| RFP-12 | Permitir entrada de estoque em caixas ou unidades, conforme o produto, convertendo automaticamente para a menor unidade. |
| RFP-13 | Na primeira versão, suportar somente caixa e unidade como embalagens. |
| RFP-14 | Permitir somente quantidades inteiras de caixas e unidades; fração de embalagem não será vendida. |

### 5.3 Serviços

| ID | Requisito |
|---|---|
| RFS-01 | Representar impressão, digitalização e fotos 3x4 como serviços vendáveis com preço fixo. |
| RFS-02 | Permitir cadastrar e editar serviços pelo sistema. |
| RFS-03 | Permitir ativar ou desativar serviços sem apagar histórico de vendas. |
| RFS-04 | Permitir incluir serviços no carrinho da mesma venda que também pode conter produtos. |
| RFS-05 | Serviços não devem reduzir estoque. |
| RFS-06 | O controle de arquivos, produção ou status dos serviços está fora do escopo confirmado desta versão. |
| RFS-07 | Para impressão, a quantidade vendida representa páginas. |
| RFS-08 | Para digitalização, a quantidade vendida representa páginas. |
| RFS-09 | Para fotos 3x4, a quantidade vendida representa folhas. |
| RFS-10 | Cada serviço deve registrar sua unidade de cobrança para que o cálculo da venda seja compreensível e consistente. |
| RFS-11 | No cadastro de serviços, as unidades disponíveis devem ser página, folha, unidade/atendimento, arquivo e cópia. |
| RFS-12 | Impressão colorida e impressão preto e branco devem ser tratadas como serviços separados, cada um com seu próprio preço fixo. |

### 5.4 Carrinho e vendas

| ID | Requisito |
|---|---|
| RFV-01 | Criar uma venda usando carrinho. |
| RFV-02 | Adicionar produtos e serviços ao carrinho. |
| RFV-03 | Alterar quantidades e remover itens antes de finalizar a venda. |
| RFV-04 | Calcular subtotais e total no backend, não confiando em valores enviados pelo navegador. |
| RFV-05 | Registrar dinheiro, cartão de crédito, cartão de débito, Pix ou outra forma de pagamento. |
| RFV-06 | Finalizar a venda em uma transação única e consistente. |
| RFV-07 | Reduzir automaticamente o estoque dos produtos vendidos. |
| RFV-08 | Quando a quantidade vendida for maior que o estoque disponível, avisar o usuário e exigir confirmação explícita antes de permitir a finalização. |
| RFV-09 | Preservar na venda o nome/descrição e o preço praticado no momento da venda. |
| RFV-10 | Gerar recibo em PDF e disponibilizar versão para impressão após a finalização da venda, contendo itens e valores, data e hora, total, pagamentos, troco quando houver, nome e telefone da papelaria. |
| RFV-11 | Informar por voz o sucesso ou a falha da venda. |
| RFV-12 | Serviços devem usar o preço fixo cadastrado no momento da venda, sem edição manual de preço durante o checkout. |
| RFV-13 | Ao vender uma caixa, calcular e reduzir do estoque a quantidade equivalente em unidades. |
| RFV-14 | Aceitar somente quantidades inteiras de caixas e unidades na venda de produtos. |
| RFV-15 | Permitir mais de uma forma de pagamento na mesma venda. |
| RFV-16 | Validar se a soma dos valores aplicados nos pagamentos corresponde ao total da venda antes de finalizar. |
| RFV-17 | Em pagamento em dinheiro, registrar valor recebido e calcular troco. |
| RFV-18 | Permitir consultar o histórico de vendas. |
| RFV-19 | Permitir reimprimir ou gerar novamente o PDF do recibo de uma venda anterior. |
| RFV-20 | Não permitir cancelamento ou correção de uma venda depois de finalizada nesta versão. |
| RFV-21 | Permitir aplicar desconto e/ou acréscimo em percentual sobre o total da venda antes de finalizar; os dois podem ser aplicados na mesma venda. |
| RFV-22 | Calcular o total final no backend como soma dos itens menos desconto mais acréscimo, com arredondamento para o centavo mais próximo, e validar os pagamentos contra esse total final. |
| RFV-23 | Registrar percentual e valor calculado de desconto/acréscimo na venda e exibi-los no recibo quando houver. |
| RFV-24 | Anunciar por voz o desconto ou acréscimo aplicado e o total final. |

### 5.5 Busca

| ID | Requisito |
|---|---|
| RFB-01 | Permitir busca textual de produtos pelo nome. |
| RFB-02 | Permitir busca por categoria. |
| RFB-03 | Permitir busca por código de barras identificando também se o código pertence à unidade ou à caixa. O código poderá ser informado por scanner ou digitação manual. |
| RFB-04 | Resultados, ausência de resultados e erros devem ser anunciáveis por voz. |
| RFB-05 | A busca deve facilitar a adição do produto ao carrinho. |

### 5.6 Fotos 3x4

| ID | Requisito |
|---|---|
| RFF-01 | Permitir selecionar uma imagem local. |
| RFF-02 | Permitir informar a quantidade de fotos. |
| RFF-03 | Gerar PDF com fotos em tamanho 3x4. |
| RFF-04 | A página deve seguir o mesmo padrão de acessibilidade por voz do restante do sistema. |
| RFF-05 | Calcular quantas folhas o PDF gerado terá e informar esse número visualmente e por voz para apoiar a cobrança. |
| RFF-06 | A vinculação automática da geração de fotos com uma venda não foi confirmada e permanece fora do escopo inicial. |

### 5.7 Categorias e fornecedores

| ID | Requisito |
|---|---|
| RCF-01 | Manter categorias em cadastro separado. |
| RCF-02 | Manter fornecedores em cadastro separado. |
| RCF-03 | Selecionar categoria e fornecedor cadastrados ao criar ou editar produto. |
| RCF-04 | Evitar categorias e fornecedores duplicados. |
| RCF-05 | Permitir editar o nome de categorias e fornecedores. |
| RCF-06 | Permitir ativar e desativar categorias e fornecedores. |
| RCF-07 | Não permitir exclusão de categorias e fornecedores nesta versão. |
| RCF-08 | Registros desativados não devem aparecer para seleção em novos cadastros, mas continuam visíveis nos produtos já vinculados. |

### 5.8 Estoque

| ID | Requisito |
|---|---|
| RFE-01 | Registrar entrada de estoque em caixas ou unidades, conforme o produto. |
| RFE-02 | Converter entradas em caixas automaticamente para unidades. |
| RFE-03 | Permitir ajuste manual de estoque. |
| RFE-04 | Manter histórico das entradas e ajustes manuais de estoque. |
| RFE-05 | O histórico deve informar produto, tipo de movimentação, quantidade e data/hora. |
| RFE-06 | Apresentar e falar o resultado de entradas e ajustes de estoque. |

### 5.9 Relatórios

| ID | Requisito |
|---|---|
| RLR-01 | Apresentar relatório de vendas por período, com total vendido e quantidade de vendas. |
| RLR-02 | No relatório de vendas, separar totais por forma de pagamento. |
| RLR-03 | Apresentar relatório de produtos com estoque igual ou inferior ao estoque mínimo. |
| RLR-04 | Os relatórios devem seguir o mesmo padrão de acessibilidade por voz do restante do sistema. |
| RLR-05 | O período do relatório de vendas deve poder ser escolhido por atalhos simples (hoje, ontem, esta semana, este mês) e também por datas inicial e final livres. |

---

## 6. Requisitos não funcionais

### 6.1 Acessibilidade

- Usar HTML semântico e associação correta entre `label` e campo.
- Manter navegação por teclado.
- Manter foco visível.
- Não depender apenas de cor para indicar erro, alerta ou estoque baixo.
- Usar contrastes adequados e alvos de toque grandes.
- Usar `aria-live` para mensagens dinâmicas.
- Evitar dupla leitura quando o usuário estiver usando leitor de tela externo; esse comportamento precisa ser testado.
- Usar como referência recomendada as diretrizes WCAG 2.2 nível AA, sem transformar certificação formal em requisito confirmado desta versão.

### 6.2 Execução local

- O sistema deve funcionar localmente sem depender de internet para salvar produtos ou vendas.
- O banco SQLite ficará no computador que executa o backend.
- Em desenvolvimento, frontend e backend podem executar separados; em uso local, o backend poderá servir também o frontend compilado.

### 6.3 Integridade de dados

- Valores monetários devem ser armazenados internamente em centavos, evitando erros de aritmética com números de ponto flutuante.
- O estoque de produtos deve ser controlado em unidades inteiras na menor unidade de venda.
- A quantidade de unidades por caixa usada em cada venda deve ser preservada no item da venda, evitando divergência histórica se o cadastro da embalagem mudar depois.
- Alterações de venda e estoque devem ocorrer em transação única.
- Falhas na gravação da venda não podem reduzir estoque parcialmente.
- O preço histórico dos itens deve ser preservado nos itens da venda.

### 6.4 Segurança e privacidade

- Todo dado recebido pela API deve ser validado no backend.
- Consultas devem usar ORM ou mecanismo parametrizado, evitando SQL injection.
- A API ficará acessível na rede local, pois o uso por outros dispositivos da loja foi confirmado. As rotas de operação exigem login; mesmo assim, a rede da loja deve ser privada e controlada e o sistema não deve ser exposto à internet.
- Não deve haver exposição desnecessária de dados em logs.
- O backup do SQLite será automático, executado uma vez ao dia ao abrir o sistema, copiando o arquivo do banco para uma pasta sincronizada com a nuvem (OneDrive ou Google Drive) e mantendo 30 cópias. O caminho exato será confirmado na implantação.

### 6.5 Manutenibilidade

- Padronizar o código em TypeScript progressivamente.
- Separar interface, regras de aplicação, acesso a dados e modelos.
- Centralizar o serviço de fala.
- Evitar duplicação de componentes e estilos.
- Definir uma estratégia única de design system antes de expandir as telas.

### 6.6 Testabilidade

- Regras de cálculo, validação e transação devem ser testáveis sem depender da interface.
- Fluxos críticos devem ter testes automatizados ou roteiros de teste manual bem definidos.

---

## 7. Arquitetura proposta

Ainda não existe backend no projeto. A arquitetura abaixo é uma **proposta técnica**, coerente com a decisão confirmada de usar SQLite local.

### 7.1 Visão geral

```text
┌─────────────────────────────────────────────────────┐
│ Navegador                                           │
│ React + TypeScript                                  │
│ - telas                                             │
│ - carrinho                                          │
│ - componentes acessíveis                            │
│ - serviço central de leitura em voz alta            │
└───────────────────────┬─────────────────────────────┘
                        │ HTTP /api
┌───────────────────────▼─────────────────────────────┐
│ Backend local                                       │
│ Node.js + TypeScript                                │
│ - validação                                         │
│ - regras de negócio                                 │
│ - vendas e transações                               │
│ - API REST local                                    │
└───────────────────────┬─────────────────────────────┘
                        │
┌───────────────────────▼─────────────────────────────┐
│ SQLite local                                        │
│ - produtos                                          │
│ - serviços                                          │
│ - vendas                                            │
│ - itens de venda                                    │
└─────────────────────────────────────────────────────┘
```

### 7.2 Tecnologias definidas na implementação (Fase 0/1)

**Frontend — decisões já aplicadas:**

- React com TypeScript;
- React Router;
- Web Speech API centralizada no serviço `src/services/fala.ts`;
- **design system: Tailwind CSS v4 apenas** — o Bootstrap foi removido. Componentes próprios em `src/components/ui/` com alvos de toque grandes e foco visível.

**Backend — decisões já aplicadas:**

- Node.js com TypeScript, executado com `tsx`;
- **Express 4**;
- **better-sqlite3 (v11)** com SQL direto e migrações numeradas próprias, em vez de Prisma. Motivo: em um sistema local pequeno, o SQL direto com `better-sqlite3` é síncrono, simples de depurar e não exige engine adicional nem geração de cliente; as migrações próprias são transparentes e suficientes para o escopo. A v11 foi fixada porque a v13 apresentou incompatibilidade com o Node do computador de desenvolvimento;
- validação de entrada com **zod**, com erros no padrão da seção 10.6.

A porta padrão da API é 3001 e o Vite faz proxy de `/api` em desenvolvimento.

### 7.3 Organização proposta de pastas

A estrutura pode evoluir sem exigir uma reorganização radical imediata:

```text
papelaria-sistema/
├── src/                         # frontend React
│   ├── app/                     # rotas, layout e configuração
│   ├── modules/
│   │   ├── produtos/
│   │   ├── vendas/
│   │   ├── servicos/
│   │   └── fotos/
│   └── shared/
│       ├── accessibility/
│       │   ├── speech-service.ts
│       │   ├── speak-button.tsx
│       │   └── speakable.tsx
│       ├── components/
│       ├── formatting/
│       └── validation/
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── db/
│   │   ├── modules/
│   │   │   ├── products/
│   │   │   ├── services/
│   │   │   └── sales/
│   │   └── shared/
│   └── prisma/
└── docs/
    └── SDD.md
```

### 7.4 Separação de responsabilidades

**Frontend**

- apresentar telas;
- controlar estado visual do carrinho;
- enviar intenções de operação para a API;
- apresentar e falar respostas, erros e confirmações;
- não calcular o total oficial da venda como valor confiável.

**Backend**

- validar dados;
- aplicar regras de negócio;
- calcular valores oficiais;
- controlar transações de venda e estoque;
- persistir e consultar dados.

**Banco de dados**

- garantir integridade relacional;
- aplicar restrições de unicidade e obrigatoriedade;
- preservar histórico das vendas.

---

## 8. Design de acessibilidade por voz

### 8.1 Serviço central de fala

Deve existir um único serviço de fala no frontend, responsável por:

- iniciar leitura;
- interromper leitura;
- controlar fila;
- evitar falas simultâneas;
- padronizar idioma e voz;
- tratar indisponibilidade da Web Speech API;
- permitir repetição de mensagem, caso essa opção seja validada.

Exemplo conceitual, não implementação final:

```ts
speechService.speak('Produto cadastrado com sucesso');
speechService.stop();
speechService.speakScreen(screenReadingScript);
```

### 8.2 Ordem de leitura da tela

A leitura completa de uma tela deve usar um roteiro explícito. Ordem proposta:

1. nome da tela;
2. instrução principal;
3. mensagens de erro ou alerta visíveis;
4. campos e valores relevantes;
5. ações disponíveis;
6. estado importante, como total do carrinho ou quantidade de resultados.

### 8.3 Leitura por elemento

Cada elemento importante deve ter uma descrição falada clara. Para campos, a leitura deve incluir, quando aplicável:

- nome do campo;
- valor preenchido;
- se é obrigatório;
- erro de validação;
- instrução curta de uso.

### 8.4 Leitura ao focar ou tocar

Ao focar ou tocar em um elemento, o sistema deve falar sua função. É necessário evitar repetições excessivas quando o usuário navega rapidamente. Uma estratégia de cancelamento da fala anterior deve ser implementada.

### 8.5 Feedback falado de ações

Exemplos de mensagens esperadas, sujeitas à revisão textual:

- “Produto cadastrado com sucesso.”
- “Informe o nome do produto.”
- “Item adicionado ao carrinho.”
- “Venda finalizada com sucesso.”
- “Não foi possível finalizar a venda.”

### 8.6 Limitações técnicas

A Web Speech API depende do navegador e das vozes instaladas no sistema operacional. É necessário testar se existe voz em português no computador de uso. Caso contrário, o sistema pode falar com sotaque inadequado ou não falar. Essa é uma dependência importante para validação antes da implantação.

---

## 9. Modelo de dados proposto

O modelo abaixo é inicial e deve ser ajustado conforme as decisões pendentes.

### 9.1 `produtos`

| Campo | Tipo conceitual | Observação |
|---|---|---|
| `id` | inteiro | identificador interno |
| `nome` | texto | obrigatório |
| `descricao` | texto | opcional ou obrigatório, a validar |
| `categoria_id` | inteiro | referência para `categorias` |
| `quantidade_estoque_unidades` | inteiro | estoque controlado na menor unidade |
| `estoque_minimo_unidades` | inteiro | quantidade mínima na menor unidade; obrigatoriedade/padrão a validar |
| `fornecedor_id` | inteiro | referência para `fornecedores` |
| `ativo` | booleano | permite descontinuar sem apagar histórico |
| `criado_em` | data/hora | auditoria técnica |
| `atualizado_em` | data/hora | auditoria técnica |

### 9.2 `produto_embalagens`

Representa as formas de venda de um produto. Inicialmente as formas confirmadas são unidade e caixa.

| Campo | Tipo conceitual | Observação |
|---|---|---|
| `id` | inteiro | identificador interno |
| `produto_id` | inteiro | referência para `produtos` |
| `tipo` | texto/enumerado | unidade ou caixa |
| `quantidade_unidades` | inteiro | 1 para unidade; quantidade de unidades dentro da caixa para caixa |
| `preco_centavos` | inteiro | preço independente da forma de venda |
| `codigo_barras` | texto | opcional e único; permite códigos diferentes para unidade e caixa |
| `ativo` | booleano | permite desativar uma forma de venda sem apagar histórico |
| `criado_em` | data/hora | auditoria técnica |
| `atualizado_em` | data/hora | auditoria técnica |

O preço e o código de barras ficam na embalagem, porque caixa e unidade podem ter preços e códigos independentes.

### 9.3 `servicos`

| Campo | Tipo conceitual | Observação |
|---|---|---|
| `id` | inteiro | identificador interno |
| `nome` | texto | por exemplo, impressão, digitalização ou foto 3x4 |
| `descricao` | texto | opcional |
| `preco_centavos` | inteiro | preço fixo por unidade de cobrança |
| `unidade_cobranca` | texto/enumerado | página, folha, unidade/atendimento, arquivo ou cópia |
| `ativo` | booleano | permite desativar sem perder histórico |
| `criado_em` | data/hora | auditoria técnica |
| `atualizado_em` | data/hora | auditoria técnica |

As unidades iniciais confirmadas são páginas para impressão e digitalização, e folhas para fotos 3x4. Para novos serviços, o cadastro deve permitir página, folha, unidade/atendimento, arquivo e cópia.

### 9.4 `vendas`

| Campo | Tipo conceitual | Observação |
|---|---|---|
| `id` | inteiro | identificador da venda |
| `data_hora` | data/hora | momento de finalização |
| `subtotal_itens_centavos` | inteiro | soma dos subtotais dos itens, calculada no backend |
| `desconto_percentual` | decimal | percentual de desconto informado; zero quando não houver |
| `desconto_centavos` | inteiro | valor do desconto em centavos, calculado no backend |
| `acrescimo_percentual` | decimal | percentual de acréscimo informado; zero quando não houver |
| `acrescimo_centavos` | inteiro | valor do acréscimo em centavos, calculado no backend |
| `total_centavos` | inteiro | subtotal dos itens menos desconto mais acréscimo, calculado no backend |
| `criado_em` | data/hora | auditoria técnica |

Desconto e acréscimo aplicam-se somente ao **total da venda**, nunca a itens individuais. São informados em **percentual** sobre o subtotal dos itens e **podem ser aplicados ao mesmo tempo** na mesma venda. O backend calcula os valores em centavos com arredondamento para o centavo mais próximo (meio centavo para cima) e grava tanto o percentual quanto o valor final calculado. Campos como cancelamento ou usuário responsável não foram confirmados e não devem entrar no modelo sem refinamento.

### 9.5 `pagamentos_venda`

Uma venda pode ter um ou mais pagamentos.

| Campo | Tipo conceitual | Observação |
|---|---|---|
| `id` | inteiro | identificador interno |
| `venda_id` | inteiro | referência para `vendas` |
| `forma_pagamento` | texto/enumerado | dinheiro, cartão de crédito, cartão de débito, Pix ou outro |
| `valor_aplicado_centavos` | inteiro | parte do total da venda paga por essa forma |
| `valor_recebido_centavos` | inteiro, opcional | valor entregue pelo cliente quando pagamento for em dinheiro |
| `troco_centavos` | inteiro, opcional | valor recebido menos valor aplicado quando pagamento for em dinheiro |
| `criado_em` | data/hora | auditoria técnica |

Regras conceituais:

- a soma de `valor_aplicado_centavos` deve ser igual ao total da venda;
- para dinheiro, `valor_recebido_centavos` deve ser maior ou igual ao valor aplicado;
- para formas não monetárias, valor recebido e troco não se aplicam.

### 9.6 `itens_venda`

| Campo | Tipo conceitual | Observação |
|---|---|---|
| `id` | inteiro | identificador interno |
| `venda_id` | inteiro | referência para `vendas` |
| `produto_embalagem_id` | inteiro, opcional | preenchido quando o item for produto |
| `servico_id` | inteiro, opcional | preenchido quando o item for serviço |
| `descricao` | texto | cópia histórica do nome/descrição vendida, incluindo a forma de venda quando aplicável |
| `quantidade` | inteiro | quantidade vendida da embalagem ou da unidade de cobrança do serviço |
| `unidade_quantidade` | texto | cópia histórica da forma de venda ou unidade de cobrança, como unidade, caixa, página ou folha |
| `unidades_por_embalagem` | inteiro, opcional | cópia histórica da conversão usada quando o item for produto |
| `quantidade_estoque_unidades` | inteiro, opcional | total de unidades reduzidas do estoque quando o item for produto |
| `preco_unitario_centavos` | inteiro | preço praticado por unidade, caixa, página, folha ou outra unidade de serviço |
| `subtotal_centavos` | inteiro | quantidade × preço unitário |

Regra conceitual: cada item deve referenciar **ou** uma embalagem de produto **ou** um serviço, nunca ambos.

### 9.7 Dados da papelaria

Os dados da papelaria exibidos no recibo são **nome: Papelaria Marwan** e **telefone: (85) 9 9999-0000**. Eles ficarão em configuração local editável (tabela ou arquivo de configuração), para que possam ser corrigidos futuramente sem alterar código; o formato exato dessa configuração é decisão técnica da implementação.

### 9.8 `categorias`

| Campo | Tipo conceitual | Observação |
|---|---|---|
| `id` | inteiro | identificador interno |
| `nome` | texto | obrigatório e único |
| `ativo` | booleano | permite desativar sem apagar vínculo histórico |
| `criado_em` | data/hora | auditoria técnica |
| `atualizado_em` | data/hora | auditoria técnica |

### 9.9 `fornecedores`

| Campo | Tipo conceitual | Observação |
|---|---|---|
| `id` | inteiro | identificador interno |
| `nome` | texto | obrigatório e único |
| `ativo` | booleano | permite desativar sem apagar vínculo histórico |
| `criado_em` | data/hora | auditoria técnica |
| `atualizado_em` | data/hora | auditoria técnica |

Outros dados de fornecedores não foram confirmados e não devem ser incluídos sem refinamento.

### 9.10 `movimentacoes_estoque`

Registra entradas e ajustes manuais de estoque.

| Campo | Tipo conceitual | Observação |
|---|---|---|
| `id` | inteiro | identificador interno |
| `produto_id` | inteiro | referência para `produtos` |
| `produto_embalagem_id` | inteiro, opcional | embalagem usada para informar a movimentação |
| `tipo` | texto/enumerado | entrada ou ajuste manual |
| `quantidade_informada` | inteiro | quantidade digitada na embalagem escolhida |
| `unidades_movimentadas` | inteiro | quantidade convertida para a menor unidade; positiva ou negativa conforme o ajuste |
| `saldo_apos_unidades` | inteiro | saldo do produto após a movimentação |
| `observacao` | texto, opcional | justificativa ou observação; opcional mesmo em ajustes manuais |
| `criado_em` | data/hora | momento da movimentação |

A observação é opcional em todos os tipos de movimentação, inclusive ajustes manuais.

---

## 10. API local proposta

### 10.1 Produtos

```text
GET   /api/produtos?busca=&categoria=&codigoBarras=
POST  /api/produtos
GET   /api/produtos/:id
PATCH /api/produtos/:id
GET   /api/produtos/:id/embalagens
POST  /api/produtos/:id/embalagens
PATCH /api/produtos/:id/embalagens/:embalagemId
POST  /api/produtos/:id/entradas-estoque
```

Não está definido se existirá exclusão física. A recomendação inicial é preferir desativação para preservar histórico de vendas. As embalagens representam as formas de venda, inicialmente unidade e caixa, cada uma com preço, código de barras e fator de conversão próprios.

A entrada de estoque deve informar a embalagem e a quantidade recebida. O backend converte para unidades antes de incrementar o estoque e registra a movimentação no histórico.

### 10.2 Serviços

```text
GET   /api/servicos
POST  /api/servicos
GET   /api/servicos/:id
PATCH /api/servicos/:id
```

O sistema deve ter tela para cadastrar, editar, ativar/desativar e consultar serviços. Os preços desses serviços são fixos no checkout: podem ser alterados no cadastro do serviço, mas não manualmente durante uma venda.

### 10.3 Vendas

```text
POST /api/vendas
GET  /api/vendas
GET  /api/vendas/:id
```

Exemplo conceitual de criação:

```json
{
  "itens": [
    { "tipo": "produto", "embalagemId": 10, "quantidade": 2 },
    { "tipo": "servico", "id": 3, "quantidade": 1 }
  ],
  "descontoPercentual": 10,
  "acrescimoPercentual": 0,
  "pagamentos": [
    { "formaPagamento": "pix", "valorAplicadoCentavos": 3000 },
    { "formaPagamento": "dinheiro", "valorAplicadoCentavos": 2000, "valorRecebidoCentavos": 5000 }
  ],
  "confirmarSemEstoque": false
}
```

Desconto e acréscimo são informados em percentual sobre o subtotal dos itens e podem ser usados juntos na mesma venda. O backend converte os percentuais em centavos com arredondamento para o centavo mais próximo, recalcula o total final e valida os pagamentos contra ele; valores enviados pelo navegador nunca são confiados sem recálculo.

O backend deve responder com a venda criada, itens, pagamentos, troco, valores calculados e dados necessários para o recibo. `GET /api/vendas` atende ao histórico de vendas; filtros e paginação ainda precisam ser definidos.

Quando houver estoque insuficiente e `confirmarSemEstoque` não for verdadeiro, a API deve recusar a finalização com erro específico e informar quais produtos não têm quantidade suficiente. A interface deve ler esse aviso, perguntar se o usuário deseja continuar e reenviar a operação com `confirmarSemEstoque: true` somente após confirmação explícita. Com essa confirmação, o estoque poderá ficar negativo.

Antes de finalizar, o backend também deve validar se a soma dos valores aplicados nos pagamentos é igual ao total calculado da venda. Para pagamento em dinheiro, deve calcular o troco a partir do valor recebido e rejeitar valor recebido menor que o valor aplicado.

### 10.4 Categorias, fornecedores e estoque

```text
GET   /api/categorias
POST  /api/categorias
PATCH /api/categorias/:id
GET   /api/fornecedores
POST  /api/fornecedores
PATCH /api/fornecedores/:id
POST  /api/produtos/:id/ajustes-estoque
GET   /api/produtos/:id/movimentacoes-estoque
```

`PATCH` em categorias e fornecedores atende à edição de nome e à ativação/desativação. Não haverá endpoint de exclusão nesta versão.

Os ajustes manuais também ficam registrados em `movimentacoes_estoque`. Uma venda finalizada não possui endpoint de cancelamento ou correção nesta versão.

### 10.5 Relatórios

```text
GET /api/relatorios/vendas?inicio=&fim=
GET /api/relatorios/estoque-baixo
```

O relatório de vendas retorna total vendido, quantidade de vendas e totais por forma de pagamento no período. O período é escolhido por atalhos (hoje, ontem, esta semana, este mês) ou por datas inicial e final livres. O relatório de estoque baixo retorna produtos com estoque igual ou inferior ao mínimo.

### 10.6 Erros

A API deve retornar erros consistentes contendo, no mínimo:

- código estável do erro;
- mensagem técnica ou chave de tradução;
- detalhes de validação por campo, quando houver.

A interface deve transformar esses erros em mensagens simples e faladas para o usuário.

---

## 11. Fluxos principais

### 11.1 Cadastro de produto

1. Usuário abre a área de produtos.
2. Sistema disponibiliza leitura da tela e dos campos.
3. Usuário informa os dados do produto e, quando aplicável, configura venda por unidade e caixa com quantidade de conversão e preços independentes.
4. Frontend envia o cadastro para a API.
5. Backend valida e persiste.
6. Sistema confirma visualmente e por voz.
7. Em caso de erro, o sistema informa qual campo precisa de correção.

### 11.2 Entrada de estoque

1. Usuário seleciona o produto.
2. Sistema informa as formas de entrada disponíveis, conforme o cadastro do produto.
3. Usuário informa se a entrada foi em caixas ou unidades e a quantidade recebida.
4. Backend converte a quantidade para a menor unidade.
5. Backend incrementa o estoque e registra a movimentação no histórico em uma mesma operação única.
6. Sistema informa visualmente e por voz o novo estoque ou o erro ocorrido.

### 11.3 Ajuste manual de estoque e histórico

1. Usuário seleciona o produto.
2. Usuário informa a quantidade de ajuste em caixas ou unidades e se o ajuste aumenta ou diminui o estoque.
3. Backend converte a quantidade para a menor unidade e aplica o ajuste com sinal positivo ou negativo.
4. Backend registra o ajuste no histórico de movimentações na mesma transação.
5. Sistema informa visualmente e por voz o novo estoque ou o erro ocorrido.
6. Na área do produto, o usuário pode consultar o histórico de entradas e ajustes, com leitura por voz.

### 11.4 Busca de produto

1. Usuário informa texto, categoria ou código de barras.
2. API retorna resultados.
3. Interface apresenta quantidade de resultados e lista simplificada.
4. Usuário pode ouvir cada resultado.
5. Usuário pode adicionar um resultado ao carrinho.

### 11.5 Venda

1. Usuário inicia uma nova venda.
2. Busca produtos ou seleciona serviços.
3. Quando um produto permitir caixa e unidade, escolhe a forma de venda.
4. Adiciona itens ao carrinho.
5. Ajusta quantidades ou remove itens.
6. Sistema informa total parcial.
7. Quando houver, usuário aplica desconto e/ou acréscimo em percentual sobre o total; o sistema informa visualmente e por voz o valor calculado e o total final recalculado.
8. Usuário adiciona uma ou mais formas de pagamento e informa o valor aplicado em cada uma.
9. Quando houver dinheiro, usuário informa o valor recebido e o sistema apresenta e fala o troco calculado.
10. Sistema envia a venda para o backend.
11. Backend valida itens, preços, formas de venda, estoque em unidades, desconto/acréscimo e pagamentos.
12. Se houver produto sem estoque suficiente, o backend informa a inconsistência; a interface lê o aviso e pergunta se o usuário deseja continuar.
13. Somente após confirmação explícita, a interface reenvia a venda autorizando estoque insuficiente.
14. Backend executa transação:
   - cria venda;
   - cria itens;
   - cria pagamentos;
   - registra desconto ou acréscimo quando houver;
   - converte caixas para unidades quando necessário;
   - reduz o estoque na menor unidade;
   - confirma tudo ou desfaz tudo em caso de erro.
15. Interface informa sucesso e troco, quando houver, por voz.
16. Sistema apresenta opção de ver, ouvir, imprimir ou gerar PDF do recibo, que exibe o nome Papelaria Marwan e o telefone (85) 9 9999-0000.

### 11.5 Histórico de vendas e reimpressão

1. Usuário abre o histórico de vendas.
2. Sistema apresenta as vendas em uma navegação acessível e com leitura por voz.
3. Usuário seleciona uma venda.
4. Sistema apresenta itens, total, pagamentos e troco quando houver.
5. Usuário pode reimprimir ou gerar novamente o PDF do recibo.

Os filtros do histórico, como período ou forma de pagamento, ainda não foram definidos.

### 11.7 Fotos 3x4

1. Usuário abre a área de fotos 3x4.
2. Sistema lê instruções.
3. Usuário seleciona uma imagem.
4. Usuário informa a quantidade de fotos desejada.
5. Sistema calcula quantas folhas o PDF terá.
6. Sistema informa visualmente e por voz a quantidade de folhas para apoiar a cobrança.
7. Sistema gera PDF.
8. Sistema confirma visualmente e por voz.

### 11.8 Cadastro de categorias e fornecedores

1. Usuário abre a área de produtos ou o cadastro de produto.
2. Usuário acessa o cadastro de categoria ou fornecedor.
3. Usuário informa o nome.
4. Backend valida duplicidade e persiste.
5. Sistema confirma visualmente e por voz.
6. O novo registro fica disponível para seleção no cadastro e edição de produtos.

### 11.9 Relatórios

1. Usuário abre a área de relatórios.
2. Usuário escolhe relatório de vendas por período ou de estoque baixo.
3. No relatório de vendas, usuário escolhe o período por atalhos (hoje, ontem, esta semana, este mês) ou por datas livres; o sistema apresenta e lê o total vendido, a quantidade de vendas e os totais por forma de pagamento.
4. No relatório de estoque baixo, o sistema apresenta e lê a lista de produtos com estoque igual ou inferior ao mínimo.

---

## 12. Design de navegação proposto

```text
Início
├── Produtos
│   ├── Busca/listagem
│   ├── Cadastro/edição
│   ├── Entrada de estoque
│   ├── Ajuste manual e histórico de estoque
│   └── Categorias e fornecedores
├── Nova venda
│   ├── Busca de produtos
│   ├── Seleção de serviços
│   ├── Carrinho
│   ├── Pagamento
│   └── Recibo
├── Histórico de vendas
├── Relatórios
│   ├── Vendas por período
│   └── Estoque baixo
├── Serviços
│   ├── Listagem
│   └── Cadastro/edição
└── Fotos 3x4
```

A navegação deve usar ícones grandes e consistentes, sempre acompanhados de texto e leitura por voz. A disposição final deve ser validada com usuários reais ou, pelo menos, com testes manuais focados em pessoas com baixa familiaridade de leitura.

---

## 13. Estratégia de testes

### 13.1 Testes automatizados propostos

**Backend:**

- validação de produtos e formas de venda;
- conversão de caixas para unidades em entradas de estoque e vendas;
- cálculo de subtotal e total;
- cálculo de serviços conforme a unidade de cobrança;
- rejeição de dados inválidos;
- criação de venda;
- validação de pagamento único e pagamento misto;
- cálculo de troco em dinheiro;
- rejeição de pagamentos cuja soma não corresponda ao total;
- redução de estoque na menor unidade;
- fluxo de confirmação quando o estoque for insuficiente;
- rollback quando parte da operação falha;
- unicidade de código de barras;
- registro de entradas e ajustes no histórico de movimentações;
- unicidade de nomes de categorias e fornecedores;
- ausência de endpoint de cancelamento ou alteração de venda finalizada;
- cálculo do total com desconto e com acréscimo em percentual, incluindo arredondamento de centavos;
- desconto e acréscimo aplicados simultaneamente na mesma venda;
- validação dos pagamentos contra o total final após desconto ou acréscimo;
- relatório de vendas por período com totais por forma de pagamento;
- relatório de estoque baixo conforme o estoque mínimo.

**Frontend:**

- renderização dos componentes acessíveis;
- associação de labels e campos;
- chamadas ao serviço de fala;
- carrinho e estados de erro.

**Testes end-to-end propostos:**

- cadastrar produto e encontrá-lo na busca;
- registrar entrada de estoque em caixa e verificar conversão para unidades;
- vender unidade e verificar redução de estoque;
- vender caixa e verificar redução convertida para unidades;
- vender serviço sem alterar estoque;
- finalizar venda com mais de uma forma de pagamento;
- calcular troco em pagamento em dinheiro;
- consultar venda no histórico e reimprimir recibo;
- gerar recibo;
- calcular corretamente a quantidade de folhas de um PDF de fotos 3x4;
- acionar leitura da tela.

Ferramentas como Vitest, Testing Library, Playwright e axe-core podem ser avaliadas quando a implementação começar.

### 13.2 Testes manuais obrigatórios

- Testar leitura em português no navegador e computador reais de uso.
- Testar navegação apenas por teclado.
- Testar se erros são falados.
- Testar se não ocorrem falas simultâneas ou excessivas.
- Testar uso com pessoas que representem o público-alvo sempre que possível.

---

## 14. Plano de continuação por fases

### Fase 0 — Refinamento das decisões pendentes

Entregas:

- respostas às perguntas da seção 16;
- ajuste do SDD;
- definição do design system;
- confirmação da stack do backend.

### Fase 1 — Base técnica

Entregas:

- backend local em Node.js/TypeScript;
- configuração do SQLite e migrations;
- estrutura modular da API;
- proxy de desenvolvimento entre Vite e API;
- padronização inicial de erros.

### Fase 2 — Fundação de acessibilidade

Entregas:

- serviço central de fala;
- botão “ouvir tela”;
- componentes de leitura por elemento;
- feedback falado de ações;
- padrão para mensagens dinâmicas;
- correção da leitura já existente.

### Fase 3 — Produtos e busca

Entregas:

- cadastro e edição de produtos;
- cadastro de categorias e fornecedores;
- configuração de venda por unidade e caixa;
- entrada de estoque com conversão automática;
- ajuste manual de estoque com histórico;
- listagem;
- busca por nome, categoria e código de barras (scanner ou digitação);
- indicação de estoque mínimo.

### Fase 4 — Serviços

Entregas:

- cadastro, edição, ativação/desativação e listagem de serviços;
- catálogo de serviços com preço fixo e unidade de cobrança;
- carga inicial dos quatro serviços confirmados (impressão colorida R$ 3,00/página, impressão preto e branco R$ 1,50/página, digitalização R$ 1,00/página e foto 3x4 R$ 15,00/folha);
- seleção de serviços para venda.

### Fase 5 — Vendas

Entregas:

- carrinho;
- finalização transacional;
- baixa de estoque;
- desconto e acréscimo no total;
- pagamento único e pagamento misto;
- cálculo de troco em dinheiro;
- recibo;
- histórico de vendas com reimpressão;
- relatórios de vendas por período e de estoque baixo.

### Fase 6 — Fotos 3x4

Entregas:

- correção e padronização da página existente;
- aplicação do mesmo padrão de acessibilidade;
- integração visual com o restante do sistema.

### Fase 7 — Qualidade e preparação para uso

Entregas:

- testes dos fluxos críticos;
- validação de voz no computador real;
- correção de problemas de usabilidade;
- backup automático diário do SQLite;
- configuração do acesso por rede local;
- empacotamento ou procedimento simples de execução local.

---

## 15. Critérios de aceite da primeira versão

A primeira versão só deve ser considerada completa quando:

1. Todas as telas principais tiverem botão para ouvir a tela.
2. Campos, botões, mensagens e resultados importantes puderem ser ouvidos individualmente.
3. Não houver falas simultâneas descontroladas.
4. For possível cadastrar e editar um produto com todos os campos confirmados.
5. For possível configurar venda por unidade e por caixa, com preços e códigos de barras independentes.
6. O estoque for controlado na menor unidade.
7. For possível registrar entrada de estoque em caixas ou unidades, conforme o produto.
8. A entrada em caixas ser convertida corretamente para unidades.
9. A venda de uma caixa reduzir corretamente a quantidade equivalente em unidades.
10. Caixas e unidades forem vendidas somente em quantidades inteiras.
11. For possível localizar produto por nome, categoria e código de barras.
12. A busca por código de barras identificar se o código pertence à unidade ou à caixa.
13. Produtos com estoque igual ou inferior ao mínimo forem identificados.
14. For possível cadastrar e editar serviços pelo sistema, incluindo preço fixo e unidade de cobrança.
15. Impressão colorida e impressão preto e branco forem serviços separados, ambos calculados por página.
16. Digitalização for calculada por página, e fotos 3x4 por folha.
17. For possível montar carrinho com produtos e serviços.
18. A venda reduzir estoque somente dos produtos.
19. Ao vender quantidade maior que o estoque, o sistema avisar e exigir confirmação explícita antes de finalizar.
20. Uma falha na venda não deixar estoque ou itens gravados parcialmente.
21. Uma ou mais formas de pagamento forem registradas na mesma venda.
22. A soma dos valores aplicados nos pagamentos for validada contra o total da venda.
23. Pagamento em dinheiro registrar valor recebido e calcular troco.
24. Cartão de crédito e cartão de débito forem diferenciados.
25. O recibo puder ser gerado em PDF e impresso, contendo itens e valores, data e hora, total, pagamentos, troco quando houver, nome e telefone da papelaria.
26. For possível consultar o histórico de vendas e reimprimir ou gerar novamente o PDF de um recibo anterior.
27. O gerador de fotos 3x4 calcular e informar quantas folhas o PDF terá.
28. Fotos 3x4 continuarem gerando PDF.
29. Todo fluxo crítico tiver feedback visual e falado.
30. Categorias e fornecedores forem cadastrados separadamente e selecionados no cadastro de produtos.
31. Código de barras puder ser informado por scanner ou digitação manual.
32. Entradas e ajustes manuais de estoque ficarem registrados no histórico de movimentações.
33. Uma venda finalizada não puder ser cancelada ou alterada pelo sistema.
34. Desconto e acréscimo puderem ser aplicados no total, recalculados no backend e exibidos no recibo.
35. O relatório de vendas por período apresentar total, quantidade de vendas e totais por forma de pagamento.
36. O relatório de estoque baixo listar produtos com estoque igual ou inferior ao mínimo.
37. O backup automático for executado uma vez ao dia ao abrir o sistema, mantendo 30 cópias.
38. O projeto passar por lint, typecheck e build sem erros.
39. A leitura em voz alta for validada no Google Chrome no computador onde o sistema será usado.

---

## 16. Validações pendentes de implantação

Todas as decisões de negócio relevantes para a primeira versão foram respondidas. Os itens abaixo **não são decisões de design**, mas verificações práticas a fazer no equipamento real durante a implantação:

| Item | Impacto |
|---|---|
| ~~Confirmar se existe voz em português no Google Chrome~~ **Confirmado em 18/12/2026: a leitura sai em português no equipamento de desenvolvimento.** Revalidar no computador da loja na implantação. | Viabilidade da leitura |
| ~~Confirmar qual provedor de nuvem está instalado~~ **Resolvido em 18/12/2026: o sistema detecta OneDrive/Google Drive automaticamente** (implementado em `server/src/backup.ts`; no desenvolvimento usa OneDrive). Se nenhum existir, usa pasta local e avisa; pode forçar caminho com a variável `PAPELARIA_BACKUP_DIR`. Revalidar no computador da loja. | Backup |
| Confirmar no computador da loja se a sincronização da nuvem está ativa para que os backups realmente saiam do computador. | Backup |
| Imprimir uma foto 3x4 real na impressora da loja e medir com régua se saiu com exatos 3×4 cm. Se sair menor, a impressora está aplicando "escalar para caber" e as margens do layout precisam de ajuste. | Fotos 3x4 |
| Rodar o `instalar.bat` do pacote no computador da loja (primeira execução real — em desenvolvimento os passos foram validados isoladamente, sem elevação completa) e confirmar certificado confiável, firewall liberado e acesso de um segundo aparelho. | Implantação |
| Testar o atalho de saída do quiosque (definido em `quiosque-trava.ahk`) no teclado físico da loja e ensiná-lo ao dono. | Autoatendimento |

---

## 17. Riscos técnicos

1. **Voz em português indisponível:** a Web Speech API depende do navegador e do sistema operacional.
2. **Dupla leitura:** o uso simultâneo de leitor de tela externo e leitura interna pode gerar repetição ou confusão.
3. **Falha no backup automático:** o backup diário em pasta de nuvem reduz o risco, mas depende da sincronização estar ativa e de internet para subir as cópias; é preciso verificar periodicamente se as cópias estão sendo geradas e sincronizadas.
4. ~~**Exposição na rede sem login**~~ **Resolvido:** o sistema implementou autenticação com segundo fator (adição 7). O risco residual é a exposição da API na rede local para quem tem credenciais ou explora falhas — mitigado pela rede privada e controlada da loja; o sistema jamais deve ser exposto à internet.
5. ~~**Mistura de Bootstrap e Tailwind**~~ **Resolvido (Fase 0):** Tailwind CSS v4 é o design system único; o Bootstrap foi removido.
6. **Preços alterados após vendas:** sem cópia histórica nos itens, recibos antigos ficariam incorretos; o modelo proposto já mitiga esse risco.
7. **Conversão de embalagem configurada incorretamente:** uma quantidade errada de unidades por caixa pode causar divergência relevante de estoque; alterações posteriores precisam preservar o histórico já vendido.

---

## 18. Diretrizes para não inventar requisitos

Durante a continuação:

- requisitos marcados como pendentes não devem ser implementados como regra definitiva;
- quando uma regra estiver ausente, implementar apenas a base técnica extensível ou registrar nova pergunta;
- mensagens, campos obrigatórios e fluxos de negócio precisam ser validados antes de serem tratados como requisitos finais;
- alterações neste documento devem registrar o motivo e a decisão tomada.

---

## 19. Próximos passos

Com as decisões de negócio fechadas, o documento está pronto para orientar a implementação. Ordem recomendada:

1. **Fase 0** — organização do projeto, padronização TypeScript e correção dos problemas já identificados no código existente;
2. **Fase 1** — backend Node.js + TypeScript com SQLite, migrações e carga inicial dos serviços;
3. **Fase 2** — fundação de acessibilidade (serviço central de fala e componentes acessíveis);
4. Fases seguintes conforme a seção 14.

Durante a implantação no equipamento real, executar as verificações práticas da seção 16.
