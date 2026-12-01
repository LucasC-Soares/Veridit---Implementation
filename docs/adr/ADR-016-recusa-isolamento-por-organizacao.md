# ADR-016 — Recusa do REQ18: Isolamento de Dados por Organização

**Status:** Proposto | **Data:** 01/12/2026 | **Autor(es):** Equipe ___

**Requisitos/restrições relacionados:** REQ18 (isolamento de dados por organização), D4, ADR-001, ADR-002, ADR-003, ADR-008, ADR-012, ADR-013, ADR-014. Restrições: equipe pequena e cronograma curto.

## Contexto

O REQ18 pede que os dados de cada organização fiquem isolados. Instituições públicas não podem ter dados no mesmo banco que outras organizações. Para usuários individuais e pequenos escritórios, o custo por cliente deve continuar perto do atual (D4).

A aplicação inteira foi construída sobre um único PostgreSQL, com um esquema por serviço (ADR-001, ADR-008), e roda com Docker Compose em um host (ADR-012). Nesta mesma rodada aceitamos o REQ16 e o REQ17 (ADR-014, ADR-015), que já ocupam o tempo disponível da equipe.

## Decisão

Recusar o REQ18 e a decisão D4. Não há tempo no cronograma, e atender ao requisito exigiria reestruturar a camada de dados e a implantação de toda a aplicação. O Veridit continua com um único banco PostgreSQL.

## Alternativas Consideradas

1. **Banco compartilhado com RLS para a maioria e banco dedicado para instituições públicas** — é a única opção que atende às duas partes do requisito. Rejeitada porque exige a reestruturação descrita na Justificativa.
2. **Um banco dedicado para cada organização** — rejeitada. Exige a mesma reestruturação e ainda aumenta o custo dos clientes pequenos, o que o próprio requisito proíbe.
3. **Um esquema PostgreSQL por organização** — rejeitada. Também exige escolher a conexão por organização em todos os serviços, e a instituição pública continuaria no mesmo banco que as outras.
4. **Implementar o REQ18 junto com o REQ16 e o REQ17** — rejeitada por falta de tempo.

## Justificativa

- **Prazo:** a equipe é pequena e o cronograma é curto. Priorizamos o REQ16 e o REQ17, que cabem nos serviços que já existem.
- **Reestruturação:** o REQ18 muda quase todas as partes já construídas.
  - Os cinco serviços de domínio teriam que escolher o banco a cada requisição, em vez de usar a conexão única de hoje.
  - A persistência (ADR-008) precisaria de RLS em todas as tabelas, de um cadastro de clientes e de um processo para criar bancos e buckets novos.
  - As migrações, que hoje rodam uma vez, teriam que rodar em vários bancos e lidar com falhas no meio do caminho. Uma falha dessas afeta o livro-razão de créditos (ADR-002).
  - Backup, réplica, verificação de hash e alertas teriam que existir para cada banco (ADR-003, ADR-013).
  - O Docker Compose em um host não cria bancos sob demanda. Seria preciso adotar orquestração antes do previsto (ADR-012).
- **Estilo arquitetural:** a ADR-001 escolheu o estilo baseado em serviços contando com um banco compartilhado e transações locais. O REQ18 obrigaria a rever essa escolha.

## Cenários de Qualidade (medida de resposta)

- **Estímulo:** uma instituição pública pede um banco exclusivo. **Resposta:** o pedido não é atendido nesta versão, e o requisito aparece como recusado no documento de requisitos. **Medida:** nenhum componente de roteamento por organização na arquitetura.

## Consequências

**Positivas:** o prazo fica livre para o REQ16 e o REQ17. A aplicação não precisa ser reestruturada. Banco, migrações, backup e implantação continuam únicos.

**Negativas:** instituições públicas que exigem banco exclusivo ficam de fora nesta versão. A separação por `org_id` da ADR-014 é controle de acesso na aplicação e não é o isolamento que o REQ18 pede.

**Mitigações:** a recusa e o motivo ficam registrados no documento de requisitos, para reavaliar o REQ18 quando houver prazo para mudar a camada de dados e a implantação.
