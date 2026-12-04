# Direção visual e fluxo operacional

Quatro entradas principais: Operação / Chamados, Divergências, Planilha institucional e Configurações / Modelos. A abertura inicial é a fila de chamados; indicadores, recebimento, fornecedores e inventários continuam acessíveis por atalhos contextuais. Usuários, lojas, catálogo e políticas ficam em administração, conforme permissões.

Use Inter, números tabulares, tokens semânticos de superfície, texto, ação e borda. Espaçamento de 4/8/12/16/24px, bordas de 1px, raio de 8px nos controles e 12px nas superfícies, contraste AA e foco visível. Evite cartões e texto repetido. Uma ação primária por estágio. Tabelas editáveis com rótulos acessíveis e rolagem horizontal localizada.

Fluxo de divergência: dados, itens e notas na mesma tela; salvar e emitir documento. Importação: entrada e revisão; mapeamento opcional de XLSX quando necessário. Planilha: analisar o modelo oficial, copiar cada intervalo ou baixar uma cópia. Nunca misturar exportação gerencial com o documento institucional nem alterar contratos da API. Aprovação por cor continua exigindo revisão e os dados ausentes não são inventados.

## Acabamento de interface

A camada `src/ui-polish.css` centraliza os tokens finais de superfície, texto, borda, foco, elevação e movimento. Fundo frio neutro, superfícies brancas, verde petróleo para ações, bordas de 1px e sombra mínima. Tipografia Inter com números tabulares, títulos compactos e alinhamento numérico à direita. O cabeçalho das tabelas permanece fixo dentro do contêiner de rolagem, sem impedir a navegação por teclado.

Badges usam texto explícito e um marcador discreto: pendente (âmbar), aprovado (verde), reprovado/divergente/atrasado (vermelho), finalizado (azul) e demais estados (neutro). Finalização não implica aprovação de produto. Use o componente StatusBadge nas visualizações de ocorrências. Transições de 150ms, com respeito a prefers-reduced-motion; feedback de cópia no próprio botão, com mensagem acessível. Nenhuma mudança de contrato, navegação, passo ou documento institucional nesta rodada.

## Ergonomia e resiliência

A busca de chamados aguarda 180ms de digitação antes de consultar; exportações ficam indisponíveis enquanto o filtro está pendente. A fila sinaliza atrasos com texto e mantém o identificador fixo na rolagem. Na divergência, Enter no PLU consulta o catálogo, e adicionar item posiciona o foco na nova linha. Em telas estreitas, os itens editáveis são apresentados em grupos de campos, preservando os mesmos dados e a mesma ação de salvar.

Feedback de status deve permanecer dentro do drawer. Mensagens de falha permanecem até nova tentativa, sem repetir gravações automaticamente. Na consolidação, contagens, intervalos e ações de cópia são organizados separadamente. Requisições respeitam cancelamento e prazo inclusive durante a aquisição de token. O lint do projeto usa regras estáticas de sintaxe e segurança do TypeScript; não equivale a uma auditoria ESLint completa. Não altere os contratos da API, banco ou documentos oficiais.

## Triagem institucional por produto
A atualização em lote cruza loja, chamado e PLU com listagem explícita do D-Supply e planilha selecionada. Toda finalização com item pendente exige decisão individual; chaves repetidas na planilha exigem revisão; chaves ambíguas na origem e decisões já consolidadas ficam preservadas. A edição XLSX acontece localmente, em cópia, somente na coluna L, sem reserializar o documento. A colagem exige confirmação de intervalo físico contíguo. A exportação fica bloqueada enquanto houver conferências sem decisão. Não há persistência de dados brutos, mudança de banco ou atualização de status no D-Supply.
