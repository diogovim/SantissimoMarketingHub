# Relatório de testes (23/12/2026)

| Conjunto | Resultado | Ambiente |
| --- | --- | --- |
| Unitários (`npm test`) | 5/5 | Node 22 |
| Banco (`npm run test:db`) | 14/14 | PostgreSQL 16 real, com as migrações do projeto |
| Navegador (`npm run test:e2e`) | 17/17 | build de produção, Chromium, telas de 390 px e 1366 px |
| Tipos e build | sem erros | |
| Lint | sem erros (2 avisos em arquivos de configuração) | |
| Migração, repetição e dados de demonstração | ok | banco vazio |

**Cobertos:** protocolo sob concorrência; ordem da fila e retorno com a data original; transições; aprovação e ajuste; isolamento por token; notas internas fora do portal; bloqueio do papel anônimo; limites da equipe e do membro; anexo falsificado; login, convite, permissões; rolagem horizontal; acessibilidade automática (axe, sem violações sérias).

## O que estes testes não provam

- **Auth e Storage foram substituídos** por um servidor de teste (`tests/e2e/fake-supabase.mjs`). Senhas, e-mails, URLs assinadas e limites do bucket precisam ser validados no Supabase real (roteiro em `SUPABASE.md`).
- O banco usa um pequeno substituto dos objetos da plataforma (`tests/db/supabase_shim.sql`).
- Não testados: Vercel, SMTP, Turnstile, cron, Safari/iOS, aparelhos físicos, carga.
- Acessibilidade sem avaliação manual com leitor de tela.
