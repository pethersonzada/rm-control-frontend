# RC1: segurança e risco residual

## Auditoria de dependências
A CI executa npm audit --audit-level=high. O lockfile mantém unzipper 0.12.5 e uuid 11.1.1; não há alertas altos/críticos na última auditoria de referência. Há cinco entradas moderadas, propagadas por uma única cadeia: glob 7.2.3, archiver-utils (2.1.0 e 3.0.4 aninhado), archiver 5.3.2, zip-stream 4.1.1 e exceljs 4.4.0. Todas são dependências de produção no lockfile, não apenas de desenvolvimento.

- glob: GHSA-c6wh-w8c3-cv3g; exclusões absolutas podem falhar quando o diretório raiz contém chaves. O impacto depende de uso de glob no sistema de arquivos e de padrões de exclusão.
- archiver-utils: depende de glob; eventual inclusão indevida depende de coleta de arquivos por padrão.
- archiver: propaga archiver-utils; o risco é de arquivamento de arquivos que deveriam ser excluídos.
- zip-stream: propaga a utilidade de arquivamento; mesma condição de exposição.
- exceljs: propaga archiver; sua API de documentos no navegador recebe bytes/valores, sem acesso de arquivamento de diretório do servidor. Não oferecemos operações glob/directory nem paths locais fornecidos pelo usuário.

O uso do navegador reduz a exposição ao cenário do aviso, não elimina toda possibilidade de vulnerabilidade. Os testes de Node usam fixtures locais sintéticas. O npm sugere downgrade incompatível para ExcelJS 0.3.0; não executar npm audit fix --force. A substituição por versão/biblioteca compatível precisa preservar XLSX, estilos, mesclagens, tipos e roundtrip. Reavaliar em cada release e bloquear novos alertas altos/críticos. A decisão de aceitar temporariamente moderados deve ser registrada pelo responsável técnico.

## Controles
FLV valida ZIP antes de carregar ExcelJS: 5 MB compactados, 24 MB totais descompactados, 8 MB por entrada, 250 entradas, 11 colunas e 10 mil linhas. Verifica nomes, duplicatas, dimensões XML, vínculos externos, tamanho real descompactado e rejeita conteúdo ativo. A saída TSV não permite criar novas células com controles de texto. A saída de inventário grava strings, nunca objetos formula, preservando identificadores, decimais e ausência de valor.

Backend: arquivo institucional máximo 5 MB, ZIP 48 MB total/16 MB por entrada, 250 mil células e 1.000 mesclagens. Sem autorização de macros, assinaturas, conexões externas ou fórmulas ativas. A rejeição é conservadora; limites não são garantia absoluta contra esgotamento de memória. O proprietário deve validar os modelos reais e limites operacionais. A execução remota não recebe credenciais de produção nos testes.

Referências: https://github.com/advisories/GHSA-c6wh-w8c3-cv3g e https://github.com/advisories/GHSA-hp5p-9wvv-f553 (correção incompleta em versões posteriores). A CI do backend mantém pip-audit e Gitleaks. Não confundir auditoria de dependências com pentest.
