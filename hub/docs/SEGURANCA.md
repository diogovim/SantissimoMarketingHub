# Segurança e LGPD

## Caminhos de acesso ao banco

| Quem | Como | Proteção |
| --- | --- | --- |
| Visitante | só pelas rotas `/api` do app | validação no servidor, origem, limite, antispam; o papel `anon` não tem nenhuma permissão |
| Solicitante | protocolo + token | funções SQL que conferem o hash; devolvem só campos públicos |
| Equipe | sessão do Supabase Auth | o app executa como `authenticated` com o id do usuário: RLS e permissões por coluna valem no banco |
| Servidor | chave secreta / `service_role` | apenas arquivos, convites e operações públicas já verificadas |

## Políticas RLS (arquivo `supabase/migrations/0003_security.sql`)

| Tabela | Equipe ativa | Só administrador |
| --- | --- | --- |
| `requests` | lê (sem o hash do token); altera só status, prioridade, responsável, previsão e retirada | — |
| `request_history` | lê; ninguém edita ou apaga pelo app | — |
| `request_internal_notes`, `public_messages` | lê e cria em nome próprio | — |
| `request_attachments` | lê; cria os da equipe | — |
| `announcements` | lê, cria, ativa/oculta | — |
| `system_settings` | lê; liga o aviso de alta demanda | contato, orientações, retenção |
| `profiles`, `departments`, `request_categories` | lê | cria e altera |

Regras no banco: matriz de status, justificativa no cancelamento, ao menos um administrador ativo, fila e protocolo.

## Token de acompanhamento

256 bits aleatórios; o banco guarda só o SHA-256. Viaja no fragmento do link (`#t=`), que o navegador não envia ao servidor nem grava em logs de acesso. Gerar novo link invalida o anterior.

## Anexos

Bucket privado; nome no armazenamento gerado pelo sistema; conteúdo conferido após o envio; download forçado por link de 60 s. **Não há antivírus**: trate arquivos recebidos com o cuidado usual.

## LGPD (a validar pelo responsável)

- Dados pessoais: nome, contato, setor, textos e arquivos da solicitação.
- O endereço IP é usado apenas em forma de hash, para limitar requisições, e apagado em até 2 dias quando há novo tráfego.
- A retenção configurável exclui **anexos**. Os dados da solicitação não são apagados automaticamente.
- Falta definir: base legal, aviso de privacidade completo, prazo de retenção e canal do encarregado.

## Limites conhecidos

- A política de conteúdo (CSP) permite scripts inline, necessários ao Next.js nesta configuração.
- O limite de requisições é por IP; no resort, muitas pessoas podem compartilhar o mesmo. Envios: 30 por hora.
- Fora da Vercel, configure o proxy para definir `x-real-ip`, ou o limite pode ser contornado.
- Não houve auditoria de segurança independente.
