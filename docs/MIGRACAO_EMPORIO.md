# Migração para o empório

A migração `0008_emporio_digital` cria as tabelas novas e converte os dados. Ela não usa `DROP`, `TRUNCATE` nem `DELETE`.

> **Atenção:** o contêiner roda as migrações ao iniciar. Publicar esta versão em produção **já migra o banco de produção**. Faça os passos 1 a 3 antes.

## O que muda nos dados

| Antes                                        | Depois                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Produtos do empório                          | Mesmos IDs. Preço e estoque vão para uma variação padrão                                   |
| Categoria em texto livre                     | Categorias reais, criadas a partir dos textos                                              |
| Cardápio, kits e objetivos                   | Continuam no banco, sem uso pela loja                                                      |
| Categorias de refeições                      | Arquivadas                                                                                 |
| Pedidos, clientes, pontos, cupons, auditoria | Sem alteração                                                                              |
| Textos e banners que falam de refeições      | Trocados ou desativados. O original fica em `site_content`, chave `arquivo-refeicoes-0008` |
| Política de privacidade e termos             | Sem alteração. O painel avisa se ainda falarem de refeições                                |
| Taxa de entrega fixa de R$ 15 em Manaus      | Vira uma região editável com a mesma taxa                                                  |
| Prazo de entrega                             | Mantido em 3 dias para lojas existentes, editável em **Regiões, taxas e prazos**           |
| Limite diário                                | Passa a contar **pedidos** (80 por dia), não itens                                         |

O campo antigo "frete grátis a partir de" nunca foi aplicado no checkout. Para não mudar cobranças sem aviso, ele não foi ativado. Para oferecer frete grátis, edite a região.

## 1. Ensaio em homologação

1. Crie uma cópia do banco de produção (no Neon, um _branch_).
2. Aponte `DATABASE_URL` para a cópia, com chaves `sk_test_` da Stripe.
3. Rode:

```bash
npm ci
npm run db:migrate
npm run build
npm start
```

4. Faça as validações do passo 4 e uma compra de teste completa.

## 2. Backup

```bash
pg_dump --format=custom --no-owner --file=ago-antes-do-emporio.dump "$DATABASE_URL"
```

Confirme que o arquivo abre:

```bash
pg_restore --list ago-antes-do-emporio.dump
```

## 3. Produção

1. Escolha um horário de pouco movimento e espere os pagamentos em aberto terminarem.
2. Na Stripe, acrescente ao webhook os eventos novos: `checkout.session.expired`, `refund.created`, `refund.updated` e `charge.refunded`.
3. Publique a versão. O banco é migrado na inicialização.
4. Confira `/api/health`.

## 4. Validação

Compare com a contagem feita antes da migração. Os três primeiros números não podem mudar:

```sql
select
  (select count(*) from shop_orders) as pedidos,
  (select sum(total_cents) from shop_orders) as valor_dos_pedidos,
  (select count(*) from customer_users) as clientes,
  (select count(*) from emporium_products) as produtos,
  (select count(*) from emporium_products p
    where not exists (select 1 from product_variants v where v.product_id = p.id)) as sem_variacao,
  (select count(*) from emporium_products where category_id is null) as sem_categoria;
```

`sem_variacao` precisa ser zero. Depois, no painel:

1. **Dashboard:** veja "Textos que ainda falam de refeições" e revise cada item.
2. **Página inicial:** escolha a foto do banner. A antiga, de marmitas, foi retirada.
3. **Categorias e produtos:** confira nomes, fotos, preços e estoque.
4. **Regiões, taxas e prazos:** confira prazo, taxa e limite diário.
5. **Usuários:** todos os administradores existentes viram proprietários, com acesso total. Reduza o acesso de quem não precisa.
6. **Assinaturas antigas:** siga [DESCONTINUACAO_ASSINATURAS.md](./DESCONTINUACAO_ASSINATURAS.md).

## 5. Voltar atrás

### Sem pedidos novos desde a migração

Restaure o backup em um banco novo e publique a versão anterior apontando para ele.

### Com pedidos novos

Restaurar o backup perderia esses pedidos. Use a conversão, que preserva tudo:

1. Tire a loja do ar e espere 15 minutos, para as reservas sem pagamento expirarem.
2. Faça um backup novo.
3. Rode, com o nome do banco na confirmação:

```bash
node scripts/rollback-0008.mjs --confirmar=NOME_DO_BANCO
```

4. Publique a versão anterior.

A conversão devolve preço, estoque, categorias, textos, banners e favoritos ao formato antigo. Pedidos em separação, embalados ou enviados recebem a situação equivalente de antes, e o histórico guarda a original. Combos e produtos com mais de uma variação ficam desativados, porque a versão anterior só conhece um preço por produto.

**Limite:** depois da conversão, a migração 0008 consta como aplicada e não roda de novo. Para voltar ao empório, é preciso uma migração nova que leve os preços e estoques atualizados para as variações.

A conversão foi testada em uma cópia local: a versão anterior abriu a loja, o painel e os pedidos, e publicou conteúdo.
