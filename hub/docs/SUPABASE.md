# Configurar o Supabase

1. Crie o projeto (região sugerida: São Paulo, `sa-east-1`). Para uso diário use o plano Pro (o gratuito pausa por inatividade e não tem backup automático).
2. **API Keys:** copie a URL, a chave *publishable* e a *secret* para o `.env.local`.
3. **Connect > Transaction pooler:** copie a string de conexão (porta 6543) para `DATABASE_URL`. A conexão remota é sempre criptografada.
4. Rode `npm run db:migrate` (se o pooler recusar, use a string *Session pooler* só para este passo).
5. **Authentication > Sign In / Providers:** desative *Allow new users to sign up*. Mantenha só E-mail.
6. **Authentication > URL Configuration:** *Site URL* = endereço do app; adicione `<endereço>/auth/confirm` em *Redirect URLs*.
7. **Authentication > Emails > SMTP:** configure um provedor próprio. O envio padrão do Supabase é muito limitado.
8. **Authentication > Emails > Templates:** troque o link de dois modelos.
   - *Invite user:* `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite">Aceitar convite</a>`
   - *Reset password:* `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Criar nova senha</a>`
9. **Storage:** a migração cria o bucket `attachments` privado, com limite de 10 MB e lista de formatos. Confira que continua privado e sem políticas públicas.
10. Crie o primeiro administrador: `npm run admin:create -- email "Nome"`.

## Roteiro de validação (obrigatório antes de usar de verdade)

- [ ] `npm run db:migrate` termina sem erro.
- [ ] O convite chega, abre `/admin/definir-senha` e a senha é salva.
- [ ] "Esqueci minha senha" funciona.
- [ ] Enviar uma solicitação com PDF, imagem e DOCX; baixar pelo portal e pelo painel.
- [ ] O link assinado de download expira em 1 minuto.
- [ ] Um arquivo renomeado (texto com extensão .png) é recusado.
- [ ] Com a chave *publishable*, um GET em `/rest/v1/requests` é negado.
