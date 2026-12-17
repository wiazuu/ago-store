# Segurança e preparação para pentest

## Controles implementados

- Senhas administrativas com Argon2id no PostgreSQL.
- Sessões aleatórias, armazenadas apenas como hash, cookie `HttpOnly`, `SameSite=Strict`, `Secure` e prefixo `__Host-` em produção; expiração de 8 horas e logout revogável.
- Token CSRF por sessão e validação de origem nas operações administrativas e checkout.
- Bloqueio de login do painel após cinco tentativas em quinze minutos, contadas no banco antes de conferir a senha, com limite adicional por IP e tempo de resposta igual para usuário inexistente.
- Limite de requisições em checkout, cotação, consulta de pagamento, cadastro, login e recuperação de senha.
- Permissões por área para cada usuário do painel, conferidas no servidor a cada ação. Só proprietários administram usuários.
- Corpo de requisição limitado a 1,5 MB em todas as rotas.
- Preço, desconto, frete e estoque sempre recalculados no servidor. Reserva e cupom usam transações com bloqueio de linha.
- Pedidos feitos como visitante só entram em uma conta depois que o e-mail é confirmado **por quem está logado nela**.
- Consultas parametrizadas pelo Drizzle ORM, validação Zod nas novas APIs e limites de tamanho.
- CSP, HSTS, proteção contra framing, MIME sniffing e restrição de recursos do navegador.
- Webhook Stripe validado por assinatura e eventos processados de forma idempotente.
- Recuperação de senha com resposta genérica, token aleatório armazenado apenas como hash, validade de 30 minutos, uso único, rate limit e revogação de todas as sessões após a troca.
- Contas, sessões e tokens de recuperação dos clientes são isolados das credenciais administrativas.
- Registro idempotente dos e-mails enviados, sem colocar tokens de recuperação nos logs.
- Auditoria de login e de toda gravação feita pelo painel, com responsável e horário.
- Produção recusa gerar links e assinaturas sem `AUTH_PEPPER` e `PUBLIC_SITE_URL`.
- Segredos exclusivamente por variáveis de ambiente; `.env*` fora da imagem e do Git.

## Limites conhecidos

- **IP do visitante:** vem dos cabeçalhos do proxy. Só é confiável se o servidor aceitar tráfego apenas do proxy da hospedagem. Com acesso direto, dá para falsificar o IP e contornar os limites por IP. O bloqueio de login do painel também depende dele.
- **Limites por IP** ficam na memória de cada processo. Com mais de uma instância, mova para Redis.
- **Reserva sem pagamento:** cada IP pode abrir até 8 pagamentos a cada 15 minutos, e cada um segura o estoque por 15 minutos. Em caso de abuso, use um bloqueio no proxy.
- **`zod` 3:** a auditoria do npm aponta consumo de memória com entradas muito grandes. O limite de 1,5 MB reduz o risco. A correção definitiva exige migrar para o `zod` 4.

## Revisão de dezembro de 2026

Uma revisão do código do servidor encontrou 11 pontos, nenhum crítico. Os 11 foram tratados, e a maioria tem teste em `tests/integration/security.test.ts`. O mais grave permitia que alguém criasse uma conta com o e-mail de outra pessoa e recebesse os pedidos dela, caso a vítima clicasse na confirmação.

As dependências com falhas conhecidas caíram de 15 para 1 (o `zod`, acima).

## Antes do pentest/produção

“Pronto para pentest” significa possuir uma base testável, não garantir ausência de falhas. Antes de aceitar pagamentos reais:

1. Contrate um pentest independente em ambiente de homologação e corrija os achados.
2. Faça varredura SAST/dependências no CI, execute DAST e confirme que nenhum segredo entrou no histórico Git.
3. Confirme os limites conhecidos listados acima na hospedagem escolhida.
4. Restrinja acesso ao banco, habilite alertas, backups e rotação periódica de segredos.
5. Revise LGPD, política de privacidade, retenção de dados, acesso de operadores e processo de incidente.
6. Remova contas administrativas inativas e troque a senha inicial.
7. Após estabilizar o frontend, substitua `unsafe-inline` da CSP por nonces por requisição para endurecimento adicional.

Não exponha chaves `sk_`, `whsec_`, URLs externas do banco, senhas ou conteúdo de `.env.local` em tickets, prints ou logs.
