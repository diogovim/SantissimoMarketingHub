# Pendências

## Antes de usar em produção
1. Criar o projeto Supabase e percorrer o roteiro de `SUPABASE.md`.
2. Configurar SMTP e os dois modelos de e-mail.
3. Publicar (Vercel Pro) e repetir o roteiro no endereço final.
4. Ligar o Turnstile.
5. Cadastrar setores, equipe e canal oficial de contato.
6. Definir com o responsável pela LGPD o aviso de privacidade e a retenção.
7. Testar em um iPhone e um Android reais.

## Decisões tomadas durante o desenvolvimento (confirme)
- "Justificativa do prazo" e campos extras por categoria foram mantidos do primeiro briefing.
- Acesso a dados por conexão direta ao PostgreSQL (RLS aplicada à equipe), sem Realtime: atualização a cada 30 s.
- Solicitação finalizada ou cancelada não pode ser reaberta.
- Arquivos enviados pelo Marketing são sempre visíveis ao solicitante.
- O cancelamento tem justificativa interna; para explicar ao solicitante, escreva também a mensagem.
- Se duas pessoas editarem a mesma solicitação, vale a última gravação (o histórico registra ambas).

## Ainda não incluído
Notificações automáticas, renomear setores, exportação/relatórios, exclusão de dados pessoais por pedido do titular (hoje é manual, no banco) e logos originais do designer (usamos os vetores do manual).
