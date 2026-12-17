# Agô Store: plano de reestruturação para empório digital

Branch: `feat/emporio-digital`. Base auditada: `c0b9bd1`.

## 1. O que existia

### Páginas públicas

`/`, `/cardapio`, `/categoria/$slug`, `/objetivo/$slug`, `/produto/$slug`, `/kit/$slug`, `/emporio`, `/checkout`, `/pedido/confirmado`, `/login`, `/cadastro`, `/minha-conta`, `/esqueci-senha`, `/redefinir-senha`, `/entregas`, `/privacidade`, `/termos`.

### Painel (`/central-agons-92x`)

Visão geral, página inicial, refeições, empório, categorias, objetivos, kits, pedidos, calendário, logística, produção, clientes, relatórios, banners, cupons, textos, aparência, login e recuperação de senha.

### APIs

`admin-session`, `admin-state`, `admin-operations`, `admin-emails-retry`, `checkout`, `checkout-session/$id`, `stripe-webhook`, `customer-*`, `delivery-calendar`, `emporio`, `emporio/$id`, `media`, `media/$id`, `orders`, `password-reset`, `health`.

### Banco (Drizzle, migrations 0000 a 0007)

- Conteúdo: `site_content` (documento JSON), `site_settings`, `site_banners`, `site_coupons`, `media_assets`.
- Catálogo de refeições: `catalog_products`, `catalog_kits`, `catalog_objectives`, `catalog_categories` (todos com a coluna `data` em JSON).
- Catálogo do empório: `emporium_products` (relacional, categoria em texto livre, estoque inteiro).
- Venda: `shop_orders` (itens em JSON), `order_status_history`, `stripe_events`, `delivery_calendar_days`, `email_deliveries`.
- Pessoas: `admin_users`, `admin_sessions`, `customer_*`, `loyalty_transactions`, `audit_logs`.

### Integrações

Stripe Checkout com webhook assinado, Resend, PostgreSQL (Neon), hospedagem Render via Docker. O contêiner **executa as migrations ao iniciar**, então publicar a branch em produção já migra o banco.

### Problemas encontrados na auditoria

| #   | Problema                                                                               | Consequência                           | Tratamento                                                                                             |
| --- | -------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1   | Dois catálogos independentes                                                           | Duplicidade de regras e telas          | Fonte única em `emporium_products`                                                                     |
| 2   | Estoque nunca era baixado após a venda                                                 | Venda acima do disponível              | Reserva e baixa transacionais                                                                          |
| 3   | Cupons não chegavam ao navegador do cliente, mas a validação era feita nele            | Nenhum cliente conseguia aplicar cupom | Cotação no servidor (`/api/cart/quote`)                                                                |
| 4   | Uso de cupom contado só na tela de confirmação, no navegador                           | Limite de uso sem efeito               | Contagem no servidor ao criar o pedido, devolvida se não houver pagamento                              |
| 5   | `freeShippingMin` configurável e ignorado                                              | Frete grátis nunca valia               | Frete grátis virou regra por região, aplicada na cotação e no checkout. O valor antigo não foi ativado |
| 6   | Painel regravava o catálogo inteiro a cada tecla e apagava o que não estivesse na tela | Perda de dados com dois operadores     | CRUD por registro; o salvamento automático fica só para conteúdo                                       |
| 7   | A loja baixava todo o conteúdo a cada 2,5 s                                            | Não escala para 10.000 produtos        | Catálogo paginado no servidor                                                                          |
| 8   | Rotas de produto e categoria sem metadados próprios                                    | SEO fraco                              | `head` por rota, dados estruturados, sitemap                                                           |
| 9   | Pagamento confirmado para pedido já cancelado era descartado                           | Dinheiro recebido sem registro         | Registrado e sinalizado para reembolso                                                                 |
| 10  | Todo administrador tinha acesso total                                                  | Sem separação de funções               | Permissões por área                                                                                    |

## 2. Decisões de arquitetura

1. **Fonte única do catálogo.** `emporium_products` é adaptada (mesmos IDs) e passa a ser a tabela de produtos. `catalog_categories` é adaptada e ganha hierarquia. As tabelas de refeições ficam como arquivo histórico, sem leitura pela aplicação.
2. **Toda venda é de uma variação.** Todo produto tem ao menos uma variação, e preço, SKU e estoque vivem só nela. Um produto simples tem uma variação única, que o cliente não vê. Assim existe um só caminho de estoque.
3. **Combos são produtos** (`type = combo`) com componentes em `product_bundle_items`. O estoque do combo é calculado a partir dos componentes, e a reserva é feita neles.
4. **Atributos por categoria, herdados pelas subcategorias.** Obrigatoriedade, exibição e filtro são definidos no vínculo com a categoria.
5. **Estoque com saldo e reserva.** `stock_on_hand` e `stock_reserved` na variação, com `CHECK` no banco impedindo saldo negativo e reserva maior que o saldo. `inventory_movements` é o histórico.
6. **Página inicial em tabela.** `home_sections` define ordem, visibilidade e origem de cada seção. Os textos institucionais continuam no CMS atual.
7. **Colunas antigas não são removidas.** `emporium_products.category`, `price_cents` e `stock` deixam de ser usadas, mas permanecem para permitir rollback.

## 3. Modelo de dados novo

| Entidade                                 | Tabela                                                            | Origem   |
| ---------------------------------------- | ----------------------------------------------------------------- | -------- |
| Categories                               | `catalog_categories`                                              | adaptada |
| Products                                 | `emporium_products`                                               | adaptada |
| Brands                                   | `brands`                                                          | nova     |
| ProductCategories                        | `product_categories`                                              | nova     |
| ProductVariants                          | `product_variants`                                                | nova     |
| Attributes / CategoryAttributes          | `attributes`, `category_attributes`                               | novas    |
| ProductAttributeValues                   | `product_attribute_values`                                        | nova     |
| ProductImages                            | `product_images`                                                  | nova     |
| Combo                                    | `product_bundle_items`                                            | nova     |
| InventoryMovements / Lots / Reservations | `inventory_movements`, `inventory_lots`, `inventory_reservations` | novas    |
| Collections / CollectionProducts         | `collections`, `collection_products`                              | novas    |
| HomeSections                             | `home_sections`                                                   | nova     |
| RelatedProducts                          | `related_products`                                                | nova     |
| Regiões de entrega                       | `delivery_regions`                                                | nova     |

## 4. Política de estoque

| Evento                                                | Efeito                                                                                        |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Checkout criado                                       | Reserva das unidades, na mesma transação do pedido, com as variações bloqueadas em ordem fixa |
| Pagamento confirmado                                  | Reserva vira baixa; movimento `venda` com chave única por pedido e variação                   |
| 15 minutos sem pagamento                              | Sessão Stripe é expirada, pedido cancelado e reserva liberada na mesma transação              |
| Boleto emitido (sessão concluída, pagamento pendente) | Reserva mantida até a Stripe confirmar ou recusar                                             |
| Pagamento recusado                                    | Reserva liberada                                                                              |
| Cancelamento ou reembolso antes do envio              | Unidades voltam ao saldo, movimento `devolucao`                                               |
| Reembolso depois do envio                             | Saldo não muda até alguém registrar a devolução física (`devolvido`)                          |
| Pagamento de pedido já cancelado                      | Registrado como pago, pedido continua cancelado e aparece para reembolso                      |

## 5. Fluxo do pedido

`aguardando-pagamento` → `recebido` (pagamento confirmado) → `em-separacao` → `embalado` → `pronto-retirada` ou `enviado` → `entregue` ou `retirado`.

Saídas: `cancelado`, `pagamento-falhou`, `reembolsado`, `devolvido`. Os status antigos (`em-preparacao`, `pronto`, `saiu-para-entrega`) continuam legíveis e podem avançar no fluxo novo; o histórico não é reescrito.

## 6. Mapa de funcionalidades

**Removidas:** cardápio, objetivos, metas nutricionais, planos e assinaturas para novas compras, montagem de kits de refeições, mapa de produção, capacidade de cozinha, selos fit e do chef, filtros de calorias e proteína, script de semente do cardápio.

**Adaptadas:** categorias, produtos, kits (viram combos), pedidos, logística, calendário (limite de pedidos por dia), página inicial, banners, e-mails, relatórios, conta do cliente. Privacidade e termos não foram alterados; o painel avisa se ainda falam de refeições.

**Mantidas:** login, recuperação de senha, endereços, favoritos, fidelidade, cupons, Stripe, webhooks, reembolsos, reenvio de e-mails, exportação CSV, aparência, mídia, auditoria, cabeçalhos de segurança, Docker e Render.

**Novas:** marcas, atributos, variações, coleções, lotes e validade, movimentações, reservas, separação de pedidos, regiões de entrega, promoções, usuários e permissões, SEO por página, sitemap.

## 7. Assinaturas de refeições ativas

Nada é cancelado automaticamente na Stripe. Ver [DESCONTINUACAO_ASSINATURAS.md](./DESCONTINUACAO_ASSINATURAS.md).

## 8. Fases

1. Auditoria, skills e plano. 2. Schema e migration. 3. Catálogo unificado. 4. Categorias, atributos, marcas, variações. 5. Estoque e painel. 6. Loja pública. 7. Checkout, pedidos e logística. 8. Marketing e SEO. 9. Testes e segurança. 10. Documentação.

## 9. Migração, validação e rollback

Ver [MIGRACAO_EMPORIO.md](./MIGRACAO_EMPORIO.md). Nenhuma migration usa `DROP`, `TRUNCATE` ou `DELETE`.

## 10. Skills avaliadas

Pesquisa com `npx skills find` em 19 termos. As candidatas foram clonadas em pasta temporária e lidas antes do uso; **nenhuma foi instalada** no projeto nem no usuário, para não adicionar código de terceiros sem necessidade.

| Skill                                | Fonte                              | Decisão                                                                                |
| ------------------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------- |
| `stripe-best-practices`              | `stripe/ai`                        | Usada: confirmação só por webhook ou consulta à Stripe, sem `payment_method_types`     |
| `postgresql-table-design`            | `wshobson/agents`                  | Usada: índices em FKs, `timestamptz`, `CHECK`, índices parciais                        |
| `react-best-practices`               | `vercel-labs/agent-skills`         | Usada: sem cascata de requisições, `localStorage` versionado                           |
| `security-review`                    | `getsentry/skills`                 | Método usado na revisão final: só achados com caminho de ataque comprovado             |
| `playwright-best-practices`          | `currents-dev`                     | Usada nos testes de ponta a ponta                                                      |
| `accessibility`, `seo`               | `addyosmani/web-quality-skills`    | Usadas: medição com axe, navegação por teclado e metatags conferidas na página servida |
| `tanstack-*`                         | `deckardger/tanstack-agent-skills` | Consultadas como lista de conferência                                                  |
| `drizzle-orm`                        | `drizzle-sql-pro.surge.sh`         | Recusada: domínio de hospedagem gratuita, sem mantenedor identificável                 |
| `playwright-stealth-verify`          | `liarjsdev`                        | Recusada: fora do propósito                                                            |
| `cross-border-ecommerce` e similares | `nexscope-ai`                      | Recusadas: conteúdo de marketing, não de engenharia                                    |

Também foram usadas as skills já instaladas `find-skills` e `ui-ux-behaves`.

## 11. Resultados dos testes

Executados em 17/12/2026, em banco local e com a Stripe **simulada**.

| Verificação                                     | Resultado                                        |
| ----------------------------------------------- | ------------------------------------------------ |
| Tipos, lint e build                             | Sem erros. O lint tinha 403 erros antes          |
| Regras e integração (`npm test`)                | 53 de 53                                         |
| Navegador de ponta a ponta (`npm run test:e2e`) | 13 de 13                                         |
| Acessibilidade (axe, WCAG 2.2 AA)               | Nenhuma falha séria ou crítica nas telas medidas |
| Migração em cópia do formato antigo             | Pedidos, valores e clientes preservados          |
| Volta à versão anterior                         | Loja, painel e publicação funcionando na cópia   |

Não foram testados: a Stripe real em modo de teste, o envio real de e-mails pelo Resend, a imagem Docker e o banco de produção.

### Desempenho

Medido no computador local, com 10.000 produtos, 20.000 variações, 300 categorias e 80 marcas.

| Tela                       | Tempo           |
| -------------------------- | --------------- |
| Página inicial             | 5 ms            |
| Todos os produtos          | 41 ms           |
| Página 200 da listagem     | 63 ms           |
| Busca                      | 14 ms           |
| Categoria                  | 17 ms           |
| Filtro por atributo        | 14 ms           |
| Produto                    | 13 ms           |
| 50 requisições simultâneas | 1,29 s no total |

## 12. Comparação visual

As imagens estão em [screenshots/antes](./screenshots/antes) e [screenshots/depois](./screenshots/depois). As de mesmo nome usam os mesmos dados, antes e depois da migração. As que começam com `exemplo-` usam o catálogo de demonstração.

Três tons foram levemente escurecidos para atingir o contraste mínimo de leitura: texto secundário, laranja de links e item ativo do menu do painel. O resto da paleta não mudou.
