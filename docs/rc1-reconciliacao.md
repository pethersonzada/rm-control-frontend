# Reconciliação das PRs históricas

PR #22 (6 commits próprios, 37 atrás da main no início da revisão) e PR #30 (4 próprios, 21 atrás). Não são bases de merge: revisões posteriores já introduziram módulos, autenticação e navegação diferentes.

| Arquivo/alteração #22 | Decisão |
|---|---|
| README.md | Substituído pelas instruções atuais de ambiente e RC1. |
| e2e-auth/firebase.spec.ts | Manter suíte atual; seletores do layout antigo não são portáveis. |
| e2e-auth/operations.spec.ts | Manter suíte atual de operações e permissões. |
| e2e-integration/real-api.spec.ts | Manter e ampliar integração PostgreSQL e autorização atuais. |
| e2e/demo.spec.ts | Recuperar teste de limpeza de filtros; conservar testes de isolamento/offline. |
| src/App.tsx | Navegação antiga substituída por rotas e contexto de operação atuais. |
| src/components/Theme.tsx | Tema alternativo adiado; não é requisito funcional da RC1. |
| src/main.tsx | Provedor de tema adiado junto com Theme. |
| src/components/UiIcon.tsx | Ícones do layout antigo substituídos pelos NavigationIcon atuais. |
| src/components/FinanceChart.tsx | Recuperar cores do tooltip via tokens atuais, sem redesign. |
| src/components/RecordTable.tsx | Preservar StatusBadge, painel lateral, edição e histórico atuais. |
| src/pages/Catalog.tsx | Organização visual antiga adiada; preservar formulário e permissões atuais. |
| src/pages/Dashboard.tsx | Manter Hoje, filas, indicadores financeiros e recebimentos da revisão posterior. |
| src/pages/FirebaseAccess.tsx | Layout antigo substituído; manter cadastro, recuperação e mensagens atuais. |
| src/pages/FirebaseGate.tsx | Não retroceder fluxo atualizado de sessão e autorização; homologar falhas e acesso pendente. |
| src/pages/Import.tsx | Preservar mapeamento, prévia e confirmação da revisão posterior. |
| src/pages/Inventory.tsx | Preservar conciliação atual; adicionar relatório separado sem novas regras de compensação. |
| src/pages/Records.tsx | Recuperar limpeza global dos filtros e cancelamento de exportação; filtros recolhidos e atalhos já existem. |
| src/pages/Stores.tsx | Preservar cadastro, renomeação transacional e controles atuais. |
| src/pages/Suppliers.tsx | Preservar filtros, registros, histórico e exportações atuais. |
| src/pages/Tickets.tsx | Preservar abertura/edição, validações e emissão atuais; não trazer formulário antigo. |
| src/pages/Users.tsx | Preservar aprovação e permissões atuais; não trocar layout no release. |
| src/access.css | Layout visual antigo substituído. |
| src/styles.css | Não sobrepor estilos e responsividade atuais. |

PR #30: package.json (Node 24.15.0 já definido); package-lock.json (preservar lockfile atualizado e correções de segurança); .github/workflows/ci.yml (Node alinhado, integração fixada em SHA exato); README.md (instruções Node e npm ci já atualizadas). Finalidade técnica incorporada, não mesclar a branch antiga.

Nenhuma PR ou branch histórica foi excluída. Ajustes visuais adiados não são considerados defeitos resolvidos nem requisitos homologados.
