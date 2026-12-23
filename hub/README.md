# Santíssimo Marketing Hub (v1.0)

Central de Solicitações de Marketing do Santíssimo Resort. Next.js 16, TypeScript, Tailwind 4, Supabase (PostgreSQL, Auth, Storage).

**Estado:** funcional e testado localmente. **Ainda não está pronto para produção**: falta validar com um projeto Supabase real (veja `docs/PENDENCIAS.md`).

## Executar localmente

Requisitos: Node 22+ e um projeto Supabase de desenvolvimento.

```bash
npm ci
cp .env.example .env.local      # preencha (docs/SUPABASE.md)
npm run db:migrate              # cria tabelas, regras, RLS e o bucket privado
npm run admin:create -- voce@dominio.com "Seu Nome"
npm run dev                     # http://localhost:3000
```

Depois entre em `/admin`, abra **Configurações**, cadastre os setores e o canal de contato. Sem setores o formulário fica bloqueado.

Dados de demonstração (só desenvolvimento): `npm run seed:dev -- --este-banco-e-de-desenvolvimento`.

## Variáveis de ambiente

| Variável | Obrigatória | Segredo | Uso |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | sim | não | endereço do projeto |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | não | login |
| `SUPABASE_SECRET_KEY` | sim | **sim** | arquivos e convites |
| `DATABASE_URL` | sim | **sim** | banco (Transaction pooler) |
| `RATE_LIMIT_SALT` | sim | **sim** | limite de requisições |
| `NEXT_PUBLIC_SITE_URL` | sim em produção | não | links de e-mail e de acompanhamento |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | recomendado | a secreta | antispam |
| `CRON_SECRET` | opcional | **sim** | limpeza agendada de anexos |

As variáveis `NEXT_PUBLIC_*` precisam existir **no momento do build**.

## Estrutura

```
src/app          telas e rotas (portal, /admin, /api)
src/components   design system, marca, portal, painel
src/features     regras de solicitações, acompanhamento e ações do painel
src/lib          banco, Supabase, segurança, arquivos, domínio
supabase/migrations   esquema, regras de negócio, RLS, storage
scripts          migração, primeiro admin, testes
tests            unitários, banco (SQL real) e navegador
docs             Supabase, publicação, segurança, testes, pendências
public/brand     logos em SVG extraídos do Manual de Marca (sem redesenho)
```

## Comandos

`npm run dev` · `build` · `start` · `typecheck` · `lint` · `test` · `test:db` · `test:e2e`

`test:db` e `test:e2e` usam um PostgreSQL 16 local descartável (`PG_BIN` indica a pasta dos binários) e, no caso do navegador, um Chromium do Playwright (`npx playwright install chromium`, ou `CHROMIUM_PATH`). São scripts bash (Linux, macOS ou WSL).

## Preparado para depois

WhatsApp, notificações, classificação automática e relatórios podem ser acrescentados a partir da tabela `request_history` (um evento por mudança) e dos módulos em `src/features`.
