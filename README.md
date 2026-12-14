# RM Control | Frontend

Painel proprietário de ocorrências logísticas, importação, indicadores financeiros e conferência de inventário.

## Demo local no navegador

O build `npm run build:demo` abre o painel Hoje com 40 chamados e três lojas fictícias. Após o primeiro carregamento completo em HTTPS ou localhost, o service worker permite reabrir a demo sem rede. Os dados ficam no navegador e **Restaurar demonstração** repõe a amostra local. Use apenas planilhas sintéticas e selecione uma das três lojas do exemplo. A aprovação de acesso na demo também é simulada.

A versão autenticada oferece a mesma demo em `/demo`, com cache limitado a esse caminho. O modo autenticado usa outra configuração de API e mantém Firebase. O [plano de separação de ambientes](https://github.com/pethersonzada/rm-control-backend/blob/main/docs/separacao-ambientes.md) descreve bancos, credenciais e origens independentes.

## Desenvolvimento

Use Node.js 24.15.0 (ver `.nvmrc` e `engines` em `package.json`). O CI usa a mesma versão. O lockfile fixa unzipper 0.12.5 e uuid 11.1.1 na cadeia do ExcelJS. Auditoria de altas/críticas é obrigatória; glob 7 permanece moderado até migração compatível.

```bash
npm ci
npm run dev
npm run build:demo
npm test
npx playwright install chromium
npm run test:e2e
```

O modo de desenvolvimento abre em http://127.0.0.1:5173. Os testes Playwright executam o build público em desktop e mobile, incluindo acessibilidade automatizada e um contexto anônimo separado.

## Ambiente operacional

O [portal principal](https://rm-control-frontend.vercel.app) reúne o acesso autenticado e a demonstração em `/demo`. O endereço anterior redireciona para o mesmo caminho no domínio principal. O portal usa o projeto Firebase `rm-control-webapp` e a API existente no Render. Configure `VITE_FIREBASE_*` e `VITE_API_URL` no projeto Vercel. O build autenticado (`npm run build:homologacao`) usa o diretório `homologacao` e gera `homologacao/dist`. A origem pública que precisa estar autorizada no Firebase e no CORS é a do portal principal. A sessão Firebase dura a aba, restaura após recarregar e o SDK renova o token. O frontend carrega as permissões de `/me` e limpa os dados ao sair, trocar de conta ou perder o vínculo. O botão **Criar conta** cadastra e-mail e senha no Firebase. O usuário fica bloqueado e solicita liberação ao administrador por UID. O responsável cadastra lojas e aprova ou rejeita solicitações na interface. O primeiro administrador é provisionado pelo procedimento documentado no [backend](https://github.com/pethersonzada/rm-control-backend/blob/main/docs/firebase-homologacao.md).

O XLSX vai por multipart à API privada, que executa a leitura. A interface mostra o estado de processamento e permite cancelar a espera pela prévia. A prévia usa páginas de 50 chamados. O limite por arquivo é 21 MB e o lote de gravação tem limite de 12 MB JSON. O transporte direto preserva o arquivo e evita expansão em base64. Web Workers foram avaliados para leitura local. Eles ajudariam em uma futura prévia privada offline. O parser Python é a única implementação de regras XLSX neste fluxo.

A interface usa React Router, TanStack Query, Recharts carregado sob demanda e CSS responsivo. O CSS existente foi substituído por regras pequenas para as telas atuais. Tailwind CSS e shadcn/ui foram avaliados. O projeto mantém a estilização em CSS para limitar dependências e cobrir os componentes que usa.

Expanda um chamado para editar motivo e status na prévia. Corrija conflitos estruturais na origem. O relatório exporta até 10 mil chamados filtrados. A consulta e a exportação usam a ordenação por código selecionada. Os valores são agregados em decimal no backend e formatados com BigInt no navegador. Leia o [CHANGELOG](CHANGELOG.md) para detalhes e pendências.

## Verificação de deploy

Após concluir o fluxo de CI, valide o domínio sem sessão da Vercel.

```bash
node scripts/smoke.mjs
RM_TEST_URL=https://rm-control-frontend.vercel.app npm run test:e2e
```

Software proprietário. Consulte [LICENSE](LICENSE).


## Fluxo principal

A área **Chamados** permite abertura e edição nativas, com produtos, notas, dados de recebimento e número externo opcional. O botão **Gerar planilha Excel** baixa um XLSX do banco com os filtros selecionados. O histórico fica no painel lateral do chamado. Não há integração de abertura oficial no D-Supply. O modelo do relatório precisa de aceite do responsável.

O menu **Lojas** permite criar, editar e desativar unidades pelo administrador responsável. O menu **Usuários** gerencia os vínculos, fila de pendências e escopo. **Catálogo** cadastra referências explicitamente conferidas; o formulário do chamado permite buscar PLU para preencher campos vazios sem inferir valores ou converter embalagens.

A importação complementar apresenta comparação com os registros existentes, permite selecionar a loja do detalhe avulso, mapear cabeçalhos XLSX e cancelar/limpar a prévia. A confirmação usa a mesma chave de idempotência em tentativas de rede e pode exigir nova análise se os dados mudaram. A leitura multipart é limitada e síncrona; a barra de progresso é indeterminada, não representa percentual inventado.

Os indicadores de prazo só aparecem com calendário configurado no backend. A interface não aplica regras financeiras presumidas. Use exclusivamente dados sintéticos até a autorização corporativa.


## Fornecedores e configurações

Na área Fornecedores conferidos, registre somente conferências concluídas. O fornecedor pode aparecer mais de uma vez em entregas distintas, e o conferente pode ser diferente do usuário que registra. Os filtros por loja, período, fornecedor e conferente são aplicados também ao relatório XLSX. Correções e cancelamentos exigem motivo e preservam histórico. O formato inicial será homologado com a planilha de trabalho.

Configurações permite ao responsável cadastrar a regra de prazo, feriados e referências de conversão por embalagem de produtos ativos, sempre com fonte conferida. A conciliação preserva quantidades originais e não altera estoque. Na expansão dos chamados, a conferência financeira permite ao responsável registrar valores aprovados, recuperados e pendentes com referência, sem inferência automática. O diagnóstico é local ao processo e não mantém histórico.

Antes de utilização real, valide o modelo dos arquivos e as regras com a empresa, obtenha autorização e isole os ambientes. Ambos os endereços atuais continuam de teste; nenhum dado real deve ser inserido.

### Integração com API real no CI

O job browser-api-postgres usa PostgreSQL descartável, checkout fixado do backend e API FastAPI local. O provedor Firebase é simulado no navegador, mas os JWTs são assinados com uma chave RSA efêmera e verificados pelo backend real. A jornada cobre solicitação/aprovação de acesso, isolamento de loja, criação de chamado, persistência após reload, download XLSX, conferência de fornecedor e upload de arquivo sintético de 14–20 MB. Nenhuma conta externa, chave de serviço ou banco hospedado é usado. A validação com Google/Firebase real e domínio publicado permanece separada.

## Checklist manual da demonstração

- Abra `/demo` em uma janela anônima e confirme a presença dos dados fictícios.
- Após o carregamento completo, teste a reabertura sem rede no mesmo navegador.
- Restaure a demonstração e confira se a amostra inicial voltou.
- Repita em uma viewport móvel. Registre navegador, versão e resultado, sem anexar dados reais.

## Dados locais da demo

Use um perfil de navegador separado para ensaios. O armazenamento é específico do navegador e da origem; limpar os dados do site pode remover alterações locais. Exportações e planilhas de teste devem conter apenas dados sintéticos.

### Prévia do build de demonstração

Execute `npm run build:demo` e depois `npm run preview`. Abra o endereço informado pelo Vite para verificar a saída compilada, em vez de depender apenas do servidor de desenvolvimento. A prévia local não substitui a validação no domínio publicado.

## Evolução do recebimento

Consulte [arquitetura](ARCHITECTURE.md), [regras operacionais](BUSINESS_RULES.md) e [design](DESIGN.md).


### Fluxo institucional P0

Em Chamados, abra a consolidação institucional, envie a versão oficial da planilha e selecione a loja. Confira as linhas novas e situações alteradas; copie cada intervalo para o Excel ou gere uma cópia preservada. Após criar um chamado ou abrir seus detalhes, use a emissão de divergências e informe quantidades de NF/conferência quando conhecidas. O XLSX mantém o formulário e a área de impressão; salve a aba como PDF pelo Excel.

Em Importar, o print pode produzir candidatos de decisão por cor. Selecione a ocorrência e a loja, revise a associação de cada PLU e confirme; decisões anteriores diferentes exigem confirmação explícita. Status oficial, acompanhamento interno e decisão de produto são exibidos separadamente.

## Conversor FLV

No menu do RM Control, abra **Conversor FLV**. Cole a tabela da conferência com Ctrl+V ou selecione um XLSX de uma aba, CSV ou TSV. Clique em **Converter**, abra os produtos na prévia para revisar os campos e confira a aba **Formato antigo**. Produtos pendentes e registros inválidos aparecem na lista de exclusões. Revise os avisos e confirme a exportação parcial quando houver exclusões.

A conversão nova usa 11 colunas, com validade em B a E na segunda linha. Para reproduzir o layout com validade em F a I, escolha essa opção antes de exportar. Esse layout também é identificado automaticamente na leitura de planilhas antigas. Na leitura de um XLSX antigo com mais de um registro de validade por produto, o conversor preserva as linhas adicionais em F a I. A cópia e o TSV usam células tabuladas. O Excel e a cópia HTML podem representar as mesclagens.

Use **Copiar planilha convertida**, **Baixar Excel** ou **Baixar TSV**. O processamento ocorre na memória do navegador. Use **Limpar** ou saia da página para remover os dados da sessão de conversão. A compatibilidade com o aplicativo externo ainda requer uma importação real de homologação.

## Recebimentos

A fila operacional aceita períodos, filtros por fornecedor e conferente, programação, início de conferência, cancelamento justificado, histórico individual e exportação gerencial do mesmo recorte. Os indicadores de recebimento usam a API; não há dados simulados nesse módulo. A CI fixa a revisão candidata do backend para validar o contrato real.

### RC1: limites de arquivos FLV

O navegador valida o diretório ZIP e o tamanho real das partes antes de carregar o ExcelJS. Recusa caminhos anômalos, macros, vínculos externos, compactação excessiva e coordenadas fora de 11 colunas e 10 mil linhas. Limites provisórios: 5 MB comprimidos, 24 MB descompactados, 8 MB por parte. TSV normaliza tabulações/quebras internas para evitar criação de células não previstas. O aplicativo legado ainda requer homologação manual.

## RC1

A CI de integração usa o backend 06a8504ed5f7ba04bd0f9afead3776f96758b3f7. Consulte [matriz de aceite](docs/rc1-aceite.md), [riscos de segurança](docs/rc1-seguranca.md) e [reconciliação das PRs](docs/rc1-reconciliacao.md). O relatório de inventário XLSX separa as divergências e os chamados vinculados em abas distintas, sem inferir compensação financeira. Valores desconhecidos ficam em branco. A publicação depende de autorização e homologação operacional.
