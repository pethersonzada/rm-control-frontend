# RC1: matriz de verificação

Backend vinculado à CI do frontend: 646e75d5569ef01790884eb4f00f1875a56989b3. A SHA da própria revisão frontend é a SHA do run associado à PR #41; conferir resultado do run antes de liberar. Testes usam PostgreSQL descartável, identidades sintéticas e fixtures sem dados corporativos.

- /, /chamados: busca, filtros, histórico, exportação, teclado, limpeza de filtros.
- /indicadores: painel Hoje, indicadores e filas.
- /recebimento: agendamento, edição, histórico, filtros e XLSX gerencial.
- /fornecedores: registro, consulta, alterações e relatórios.
- /chamados/novo: abertura, persistência e edição em fluxo próprio.
- /importar: prévia, importação idempotente, comparação, cancelamento e arquivo sintético grande.
- /planilha e /modelos: triagem, preview, emissão versionada, download e autorização.
- /inventarios: conciliação e XLSX com valores textuais exatos e abas separadas.
- /gestao, /usuarios, /lojas, /catalogo, /configuracoes: navegação direta e reload administrativos.
- /ferramentas/conversor-flv: parser, saída XLSX/TSV, área de transferência, limites e testes de regressão; aplicativo legado ainda não homologado.
- /demo: isolamento, offline e testes em desktop/mobile.
- Login, cadastro, recuperação, sessão: suíte simulada; Firebase real e domínios/CORS exigem ambiente autorizado.

A cobertura de navegação não prova todos os botões, estados de erro e combinações de perfil. Conferir critérios funcionais e regras de negócio do proprietário. PDF permanece bloqueado até modelo real aprovado.

Runbook de backup, migração, publicação e rollback: https://github.com/pethersonzada/rm-control-backend/blob/integracao/fase-2/docs/rc1-publicacao.md

Em 28/12/2026, o backend passou a sinalizar CVE-2026-137940 (Pillow 13.0.0) na auditoria. A CI do frontend verifica integração funcional, mas a aprovação de release depende também da auditoria backend sem exceções. Acompanhar issue backend #31.
