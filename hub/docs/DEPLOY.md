# Publicar na Vercel

1. Envie o código para um repositório **privado**.
2. Importe na Vercel (framework Next.js). Uso interno de uma empresa exige o plano Pro: o Hobby é só para uso não comercial.
3. Em *Settings > Environment Variables*, cadastre as variáveis do `README.md` **antes** do primeiro build.
4. Em *Settings > Functions*, escolha a região `gru1` (São Paulo), próxima do banco.
5. Publique, ajuste `NEXT_PUBLIC_SITE_URL` para o domínio final e publique de novo.
6. Atualize *Site URL* e *Redirect URLs* no Supabase.
7. `vercel.json` agenda a limpeza de anexos (diária). Só funciona com `CRON_SECRET` definido e, no painel, um prazo de retenção.

Use um projeto Supabase separado para testes. Não aponte o ambiente de *Preview* para o banco de produção.
