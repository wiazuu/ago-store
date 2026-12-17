# Loja agô

Empório digital em TanStack Start, React e PostgreSQL. Categorias, atributos, produtos, página inicial, entregas e textos são administrados pelo painel, sem alterar código.

## Rodar no computador

1. Copie `.env.example` para `.env.local` e preencha os valores. Não envie esse arquivo ao Git.
2. Instale e suba um banco local:

```bash
npm install
npm run db:local
```

O comando mostra o endereço do banco. Use-o em `DATABASE_URL` e deixe esse terminal aberto. Se preferir, use um PostgreSQL seu.

3. Em outro terminal, com `DATABASE_URL` definida, crie as tabelas e abra a loja:

```bash
npm run db:migrate
npm run dev
```

A loja abre em `http://localhost:8080` e o painel em `/central-agons-92x/entrar`.

Para começar com um catálogo de exemplo, rode `npm run db:demo` com a loja aberta. Ele só aceita endereço local, recusa produção e nunca é necessário.

## O que o painel administra

| Área          | Conteúdo                                                                          |
| ------------- | --------------------------------------------------------------------------------- |
| Catálogo      | Produtos, variações, categorias em níveis, marcas, atributos, coleções e combos   |
| Estoque       | Saldo, reservas, entradas, saídas, contagens, lotes e validade                    |
| Comercial     | Pedidos, separação, clientes, fidelidade, cupons, promoções e assinaturas antigas |
| Logística     | Agenda, regiões, taxas e prazos                                                   |
| Marketing     | Seções da página inicial, banners e textos                                        |
| Configurações | Aparência, contato, usuários, permissões e auditoria                              |

## Regras que valem saber

- Preço, SKU e estoque ficam na **variação**. Todo produto tem pelo menos uma.
- O estoque é reservado ao abrir o pagamento e baixado quando a Stripe confirma. Sem pagamento em 15 minutos, volta para a loja.
- Desativar uma categoria a esconde do menu. Os produtos dela continuam à venda.
- Arquivar não apaga. Pedidos antigos mantêm nome, preço e foto do momento da compra.
- Reembolso antes do envio devolve o estoque. Depois do envio, só ao registrar a devolução.

## E-mails automáticos

Boas-vindas, recuperação de senha, pagamento confirmado ou recusado, pedido em separação, pronto para retirada, enviado, entregue, cancelado e reembolsado. A operação recebe aviso de pedido novo, estoque baixo e pagamento que chegou depois do cancelamento. O mesmo evento nunca gera dois e-mails.

## Comandos

| Comando                              | Para quê                                                                |
| ------------------------------------ | ----------------------------------------------------------------------- |
| `npm run dev`                        | Loja em desenvolvimento                                                 |
| `npm run build` e `npm start`        | Versão de produção                                                      |
| `npm run typecheck` e `npm run lint` | Verificação de código                                                   |
| `npm test`                           | Regras e integração com banco (exige `npm run db:local` aberto)         |
| `npm run test:e2e`                   | Navegador de ponta a ponta (exige `npm run build` e `npm run db:local`) |
| `npm run db:generate`                | Cria uma migração após mudar o schema                                   |
| `npm run db:migrate`                 | Aplica as migrações no banco configurado                                |
| `npm run db:demo`                    | Catálogo de exemplo, só local                                           |

Na primeira vez, os testes de navegador precisam de `npx playwright install chromium`.

## Documentação

- [Migração para o empório](./docs/MIGRACAO_EMPORIO.md): backup, validação e volta
- [Encerramento das assinaturas](./docs/DESCONTINUACAO_ASSINATURAS.md)
- [Plano e decisões da reestruturação](./docs/EMPORIUM_REFACTOR_PLAN.md)
- [Publicação](./DEPLOY.md), [Stripe](./STRIPE_SETUP.md) e [Segurança](./SECURITY.md)
