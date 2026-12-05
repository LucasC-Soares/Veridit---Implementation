# Implementação arquitetural — escopo funcional entregue

Este documento registra o que cada requisito implementado entrega, como a
implementação aplica os ADRs do Veridit e onde os princípios SOLID aparecem.

## Requisitos implementados

São 18 requisitos aceitos (REQ01–REQ15, com dois REQ11, mais REQ16 e REQ17).
Estão implementados **14 de 18 (78%)**:

| Situação | Requisitos |
| --- | --- |
| Implementados | REQ01, REQ02, REQ03, REQ04, REQ05, REQ06, REQ07, REQ08, REQ11 (captura de tela), REQ11 (email da captura), REQ12, REQ13, REQ14, REQ15 |
| Fora desta entrega | REQ09 e REQ10 (vídeo de navegação), REQ16 e REQ17 (organizações) |
| Recusados | REQ18 ([ADR-016](./adr/ADR-016-recusa-isolamento-por-organizacao.md)), REQ19 ([ADR-017](./adr/ADR-017-recusa-implantacao-on-premises.md)) |

Todas as rotas abaixo passam pelo gateway (`http://localhost:4000`), que valida
o access token nas rotas protegidas. As telas seguem os códigos de
[ARQUITETURA.md](./ARQUITETURA.md), seção 10.

## O que cada requisito entrega

- **REQ01 — Cadastrar Usuário:** `POST /auth/register`, com perfil comum ou
  advogado, CPF protegido e validação de OAB para advogado. Tela T01
  (`/register`).
- **REQ02 — Recuperar Senha:** `POST /auth/forgot-password` e
  `POST /auth/reset-password`, com token aleatório, uso único, hash no banco e
  validade de 30 minutos. A resposta de solicitação não revela se o email
  existe. Tela T03 (`/forgot-password` e `/reset-password`).
- **REQ03 — Logar no Sistema:** `POST /auth/login`, senha Argon2id, access
  token JWT de 15 minutos e refresh token persistido, revogável e rotacionado
  em `POST /auth/refresh`. Tela T02 (`/login`).
- **REQ04 — Sair do Sistema:** `POST /auth/logout`, revogando o refresh token.
- **REQ05 — Comprar Créditos:** `GET /credits/packages`,
  `POST /credits/purchases` (compra `AWAITING_PAYMENT` com os dados de
  faturamento) e `GET /credits/balance`. Tela T05 (`/credits` e
  `/credits/billing`).
- **REQ06 — Efetuar Pagamento de Créditos:**
  `POST /credits/purchases/:id/payments` inicia o pagamento por PIX (QR Code e
  código copia-e-cola exibidos na plataforma) ou pelo checkout do Mercado Pago.
  `GET /credits/purchases/:id` informa o status da compra. A confirmação chega
  por `POST /credits/webhooks/:provider`, rota pública com assinatura validada,
  reconsulta do status no provedor e concessão idempotente dos créditos no
  livro-razão. A cada 15 minutos, `PaymentReconciliationJob` reconsulta as
  compras pendentes e expira as cobranças PIX vencidas (30 minutos). Sem
  credenciais do Mercado Pago, o `SandboxPaymentProvider` gera um PIX simulado,
  aprovado por `POST /credits/purchases/:id/sandbox-approval`. Tela T06
  (`/credits/payment`).
- **REQ07 — Confirmar pagamento por email:** a confirmação grava a mensagem
  `email.payment-confirmed` no outbox, na mesma transação da concessão dos
  créditos. O serviço de notificação publica o outbox no RabbitMQ e envia o
  email por SMTP (Mailpit no ambiente local), com retentativas após 1 minuto,
  5 minutos, 30 minutos e 2 horas e fila de mensagens mortas
  `notification.email.dead`. Tela T07 (`/credits/confirmed`).
- **REQ08 — Iniciar Registro de conteúdo:** `POST /captures` recebe o endereço
  do site e o título, valida o destino pela política de egress, debita um
  crédito na mesma transação que cria o registro e abre uma sessão isolada de
  Chromium (Playwright) no serviço de mídia. Tela T08 (`/capture`).
- **REQ11 — Concluir captura de Tela:** `GET /captures/:id/preview` mostra a
  prévia da página aberta, `POST /captures/:id/screenshots` captura a tela e
  grava o PNG no MinIO com hash SHA-256, e `POST /captures/:id/complete`
  encerra a sessão e conclui o registro. Tela T09 (`/capture/:id`).
- **REQ11 — Confirmar captura de tela por email:** a conclusão grava no outbox
  a mensagem `email.capture-completed`, com os hashes das capturas. Quando a
  sessão se encerra por tempo ou inatividade, o registro é concluído se tiver
  capturas; sem capturas, falha, o crédito é estornado e a mensagem é
  `email.capture-failed`. O envio usa a mesma retentativa do REQ07.
- **REQ12 — Listar Registros realizados:** `GET /captures?page=&limit=`,
  paginado (20 por página, no máximo 50), só com os registros do usuário.
  Telas T04 (`/dashboard`) e `/records`.
- **REQ13 — Visualizar Detalhes dos Registros realizados:**
  `GET /captures/:id`, com os campos do Apêndice A, os metadados da sessão de
  captura e os artefatos com hash. Registro de outro usuário responde 404.
  Tela T10 (`/records/:id`).
- **REQ14 — Gerar Relatório do Registro realizado:** a conclusão publica
  `capture.completed`, e o serviço de mídia gera o relatório PDF com os campos
  do Apêndice A e o grava no MinIO. `GET /captures/:id/report` entrega o PDF
  depois de conferir o hash SHA-256 do objeto. Tela T11, pelo download em
  `/records/:id`.
- **REQ15 — Gerar Arquivo zip do Registro realizado:** o serviço de mídia gera
  o ZIP com as capturas, o relatório, `registro.json` e o manifesto
  `SHA256SUMS.txt`, e publica `media.record-processed`. `GET /captures/:id/zip`
  entrega o ZIP depois de conferir o hash. Tela T12, pelo download em
  `/records/:id`.

A tela T13 (`/profile`) mostra os dados do usuário. As telas T14 e T15 são do
REQ16 e do REQ17 e não foram implementadas.

## Componentes arquiteturais

A estrutura segue os componentes definidos em [ARQUITETURA.md](./ARQUITETURA.md):

- `gateway/`: entrada única, validação do access token nas rotas protegidas,
  propagação de correlation-id, roteamento por domínio (`/auth`, `/credits`,
  `/captures`) e rate limiting de borda. As rotas `/internal/*` não são
  roteadas pelo gateway.
- `acesso/`: cadastro, login, logout, refresh e recuperação de senha
  (REQ01–REQ04) e `GET /internal/users/:id`, que entrega os dados do titular
  aos outros serviços.
- `creditos/`: pacotes, compras, pagamento, webhook, reconciliação e
  livro-razão (REQ05–REQ07).
- `captura/`: registros de conteúdo, débito do crédito, orquestração da sessão
  de captura, listagem, detalhes e downloads (REQ08, REQ11–REQ15).
- `midia/`: sessões de Playwright, capturas de tela, armazenamento no MinIO,
  relatório PDF e ZIP (REQ08, REQ11, REQ14, REQ15), com rotas internas
  `/internal/sessions` e `/internal/records/:recordId/artifacts`.
- `notificacao/`: relay do outbox para o RabbitMQ e envio dos emails
  (REQ02, REQ07, REQ11).
- `frontend/`: Next.js com as telas listadas acima.
- `docker-compose.yml`: PostgreSQL, RabbitMQ, MinIO, Mailpit, gateway, acesso,
  créditos, captura, mídia, notificação e frontend. Cada serviço possui seu
  próprio `Dockerfile` e pode ser escalado separadamente.
- O ambiente local usa `cgr.dev/chainguard/minio` com digest fixado porque
  `minio/minio:latest` não estava disponível para pull no Docker Hub em
  16/11/2026. Essa dependência é temporária e deve ser reavaliada antes de
  produção; a decisão está registrada na ADR-008.

Cada serviço tem sua cópia de `src/shared/` com a mensageria
(`MessageBroker`), o armazenamento de objetos (`ObjectStorage`), a
observabilidade e o rate limiting.

### Acesso às métricas

O gateway expõe as métricas básicas em `GET /gateway/metrics`. Durante a
execução local, consulte `http://localhost:4000/gateway/metrics`, por exemplo:

```bash
curl http://localhost:4000/gateway/metrics
```

A resposta usa o formato de texto do Prometheus e contém as métricas
`veridit_gateway_requests_total` e
`veridit_gateway_authentication_rejections_total`. O endpoint
`GET /gateway/health` pode ser usado para verificar a disponibilidade do
gateway. A coleta por Prometheus, dashboards Grafana e alertas não fazem parte
desta entrega.

## Design das telas

O design foi alinhado ao arquivo `Veridit - Design.html`: fundo papel `#F2F3EE`,
texto tinta `#131B18`, régua `#C9CEC6`, verdete `#0B5E50`, carimbo vermelho
`#B83A26`, navegação horizontal, campos sublinhados, tabelas sem cartões
arredondados e valores técnicos em fonte monoespaçada.

## Organização em camadas

Cada módulo, em `src/modules/<módulo>/`, segue o padrão:

- `domain/`: entidades, portas (`*.port.ts`) e contratos de repositório, cada
  um com seu token `Symbol`, sem dependência de framework ou banco.
- `application/`: casos de uso (um por rota), services com a regra
  reutilizável e consumidores de fila, dependentes apenas das portas.
- `infrastructure/`: controllers, repositórios Drizzle, clientes HTTP de outros
  serviços e adaptadores (pagamento, armazenamento, email, egress).
- `<módulo>.module.ts`: escolhe a implementação de cada porta.

Os dados persistidos ficam nos schemas PostgreSQL `access`, `credits`,
`capture`, `media`, `notification` e `audit`. Dados de outro serviço chegam por
rota interna HTTP, protegida pelo token interno, ou por mensagem (outbox e
RabbitMQ).

## Aplicação dos ADRs

| ADR | Aplicação nesta entrega |
| --- | --- |
| [ADR-001](./adr/ADR-001-estilo-arquitetural.md) | Serviços implantados separadamente (`acesso`, `creditos`, `captura`, `midia`, `notificacao`) atrás de um gateway, sobre um PostgreSQL compartilhado com um schema por serviço; microkernel interno nos adaptadores de pagamento. |
| [ADR-002](./adr/ADR-002-integridade.md) | Créditos como lançamentos no `credit_ledger`, com idempotência pelo id do pagamento no provedor; débito do crédito na mesma transação que cria o registro; hash SHA-256 de cada artefato calculado no upload e conferido no download; manifesto `SHA256SUMS.txt` no ZIP; trilha de auditoria encadeada por hash. |
| [ADR-003](./adr/ADR-003-confiabilidade.md) | Outbox transacional, reconciliação dos pagamentos pendentes, retentativa exponencial dos emails com fila de mensagens mortas e consumidores idempotentes. |
| [ADR-004](./adr/ADR-004-seguranca.md) | Argon2id, JWT curto, refresh revogável, resposta uniforme na recuperação, validação no gateway e nos serviços, assinatura do webhook, token interno entre serviços, 404 para registro de outro usuário e política de egress que bloqueia redes privadas na captura. |
| [ADR-005](./adr/ADR-005-desempenho.md) | Listagem paginada, limite de sessões de captura simultâneas (`MAX_CAPTURE_SESSIONS`), encerramento por inatividade e relatório e ZIP gerados fora da requisição, por mensagem. |
| [ADR-006](./adr/ADR-006-linguagem-e-stack.md) | NestJS, TypeScript, PostgreSQL e Drizzle nos serviços; Next.js no frontend. |
| [ADR-007](./adr/ADR-007-captura-de-conteudo.md) | Captura de tela por Chromium do Playwright no serviço de mídia, com contexto isolado por registro. A sessão não é interativa: o sistema abre o site, mostra uma prévia e captura a tela quando o usuário pede; vídeo de navegação e HAR (REQ09, REQ10) não foram implementados. |
| [ADR-008](./adr/ADR-008-persistencia-e-armazenamento.md) | PostgreSQL para dados transacionais; artefatos no MinIO pela API S3, com retenção aplicada ao objeto, e `evidence_artifacts` guardando só a chave, o tamanho e o hash. |
| [ADR-009](./adr/ADR-009-mensageria.md) | `outbox_messages` gravado na mesma transação da mudança de estado e publicado no RabbitMQ pelo relay do serviço de notificação; tópicos `email.*`, `capture.completed`, `media.record-processed` e `media.session-closed`. |
| [ADR-010](./adr/ADR-010-integracao-de-pagamento.md) | Porta `PaymentProvider` (criar cobrança, consultar status, validar notificação) com os adaptadores Mercado Pago e simulado; webhook com assinatura validada e reconsulta do status; reconciliação a cada 15 minutos e expiração do PIX. |
| [ADR-011](./adr/ADR-011-emails-transacionais.md) | Emails de recuperação de senha, confirmação de pagamento e conclusão ou falha da captura, com templates versionados, enviados por SMTP ao Mailpit no ambiente local. |
| [ADR-012](./adr/ADR-012-implantacao-docker-compose.md) | Docker Compose, `.env.example`, redes `edge`, `internal` e `egress`, healthchecks e migrações Drizzle na inicialização. |
| [ADR-013](./adr/ADR-013-observabilidade.md) | Correlation-id propagado pelo gateway, logs JSON estruturados, health checks e métricas Prometheus básicas; agregação, dashboards e alertas ficam como evolução. |
| [ADR-014](./adr/ADR-014-organizacoes-e-papeis.md) e [ADR-015](./adr/ADR-015-compartilhamento-creditos-evidencias.md) | Não implementados nesta entrega (REQ16 e REQ17). |
| [ADR-016](./adr/ADR-016-recusa-isolamento-por-organizacao.md) e [ADR-017](./adr/ADR-017-recusa-implantacao-on-premises.md) | Recusa do REQ18 e do REQ19. |

## SOLID

### Responsabilidade única (SRP)

- **Casos de uso:** cada rota tem a sua classe, com um único `execute`:
  `StartPurchasePaymentUseCase`, `HandlePaymentNotificationUseCase` e
  `ApproveSandboxPaymentUseCase` em `creditos/src/modules/credits/application/use-cases/`;
  `StartCaptureUseCase`, `CaptureScreenshotUseCase`, `CompleteCaptureUseCase`,
  `ListCapturesUseCase`, `GetCaptureDetailsUseCase` e
  `DownloadCaptureArtifactUseCase` em
  `captura/src/modules/capture/application/use-cases/`; `RegisterUseCase` e
  `LoginUseCase` em `acesso/src/modules/access/application/use-cases/`. **Por
  quê:** a mudança de uma rota fica num arquivo só, e o controller apenas
  recebe a requisição e chama o caso de uso.
- **`CaptureSessionManager`**
  (`midia/src/modules/media/application/capture-session.manager.ts`): só cuida
  do ciclo de vida das sessões de navegador (abrir, capturar, encerrar por
  duração ou inatividade e limitar as sessões simultâneas). Gravar o arquivo e
  registrar o artefato ficam no `MediaService`, o relatório no
  `RecordReportService` e o ZIP no `RecordArchiveService`. **Por quê:** a
  política de sessões muda sem tocar no armazenamento nem no pós-processamento.
- **Confirmação e reconciliação do pagamento:** `PaymentConfirmationService`
  confirma um pagamento aprovado; `PaymentReconciliationJob` só agenda a
  reconsulta e a expiração. **Por quê:** o webhook e a reconciliação usam a
  mesma confirmação, sem duplicar a regra.

### Aberto/fechado (OCP) e substituição de Liskov (LSP)

- **`PaymentProvider`** (`creditos/src/modules/credits/domain/payment-provider.port.ts`),
  implementado por `SandboxPaymentProvider` e `MercadoPagoPaymentProvider`
  (`creditos/src/modules/credits/infrastructure/payment/`). O `CreditsModule`
  escolhe o adaptador pela presença de `MERCADO_PAGO_ACCESS_TOKEN`. **Por
  quê:** é o microkernel da ADR-010: um novo meio de pagamento é um novo
  adaptador, sem alterar `CreditsService` nem `PaymentConfirmationService`
  (OCP). Os dois adaptadores cumprem o mesmo contrato (cobrança, status e
  notificação), e os casos de uso funcionam igual com qualquer um deles (LSP).
- **`ObjectStorage`** (`midia/src/shared/infrastructure/storage/object-storage.port.ts`),
  implementado por `LocalObjectStorage` e `S3ObjectStorage`. O `StorageModule`
  escolhe o S3 quando `S3_ENDPOINT` está configurado. **Por quê:** os dois
  devolvem a chave, o tamanho e o hash SHA-256 do objeto gravado, e o
  `MediaService`, o `RecordReportService` e o `RecordArchiveService` não mudam
  ao trocar o disco local pelo MinIO.
- **`MessageBroker`** (`src/shared/infrastructure/messaging/message-broker.port.ts`
  em cada serviço), implementado por `InMemoryMessageBroker` e
  `RabbitMqMessageBroker`. O `MessagingModule` escolhe o RabbitMQ quando
  `RABBITMQ_URL` está configurado. **Por quê:** o `OutboxRelay` publica e
  consumidores como `PostprocessingConsumer`, `RecordProcessedConsumer` e
  `EmailConsumer` assinam os tópicos sem conhecer o broker.
- **`EmailTemplate`** (`notificacao/src/modules/notification/domain/email-template.port.ts`),
  implementado por `PaymentConfirmedTemplate`, `CaptureCompletedTemplate` e
  `CaptureFailedTemplate`. **Por quê:** um novo email é um novo template
  registrado no `NotificationModule`, sem alterar o `EmailConsumer`.

### Segregação de interfaces (ISP)

- **`UsersDirectory`**: cada serviço declara só o que usa do titular. Em
  `captura/src/modules/capture/domain/users-directory.port.ts`, `findName` e
  `findEmail`; em `midia/src/modules/media/domain/users-directory.port.ts`,
  `findHolder` (nome e CPF para o relatório). As duas são implementadas pelo
  `UsersDirectoryClient` de cada serviço, que chama `GET /internal/users/:id`.
- **`MediaSessions`** (`captura/src/modules/capture/domain/media-sessions.port.ts`):
  só as operações que a captura pede à mídia (abrir, capturar, prévia,
  encerrar e listar artefatos), implementadas por `MediaSessionsClient`.
- **`AuditTrail`** (`creditos/src/modules/credits/domain/audit-trail.port.ts`
  e `captura/src/modules/capture/domain/audit-trail.port.ts`): um único método
  `record`, implementado por `AuditTrailRepositoryImpl`.
- **Portas de um método no caso de uso:** `DownloadCaptureArtifactUseCase`
  depende de `MediaArtifactContents` (`fetchVerifiedContent`) e de
  `ArtifactDownloadAudit` (`recordArtifactDownload`), e não do cliente da mídia
  nem do repositório inteiros; o `CaptureModule` as liga a `MEDIA_SESSIONS` e
  a `CAPTURE_REPOSITORY` com `useExisting`. Da mesma forma,
  `RecordArchiveService` depende de `RecordArchiveArtifacts`, ligada ao
  `EVIDENCE_ARTIFACTS_REPOSITORY`.

**Por quê:** cada cliente vê só os métodos que chama. Uma mudança no que a
mídia precisa do titular não afeta a captura, e os dublês dos testes
implementam só o necessário.

### Inversão de dependência (DIP)

- **Tokens injetados:** as classes de aplicação recebem portas pelos tokens
  `Symbol` declarados no domínio, como `PAYMENT_PROVIDER`, `CREDITS_REPOSITORY`,
  `AUDIT_TRAIL`, `CAPTURE_REPOSITORY`, `MEDIA_SESSIONS`, `USERS_DIRECTORY`,
  `OBJECT_STORAGE`, `MESSAGE_BROKER`, `EVIDENCE_ARTIFACTS_REPOSITORY`, `MAILER`
  e `EMAIL_TEMPLATES`. Os módulos (`CreditsModule`, `CaptureModule`,
  `MediaModule`, `NotificationModule`) ligam cada token à implementação com
  `useClass`, `useExisting` ou `useFactory`.
- **Só a infraestrutura importa Drizzle, SDKs e HTTP:** Drizzle aparece apenas
  nos repositórios `*.repository.impl.ts` da infraestrutura e em
  `src/database/`; o AWS SDK só no `S3ObjectStorage`;
  a API HTTP do Mercado Pago só no `MercadoPagoPaymentProvider`; o `amqplib`
  só no `RabbitMqMessageBroker`; o Nodemailer só no `SmtpMailer`; e as
  chamadas entre serviços só nos clientes de `infrastructure/http/`. A exceção
  é o Playwright, importado pelo `CaptureSessionManager` e pelo
  `RecordReportService`, na aplicação do serviço de mídia. As camadas são
  conferidas pelo ESLint (`eslint-plugin-boundaries`).

**Por quê:** a regra de negócio não depende de banco, provedor de pagamento,
broker ou armazenamento. Trocar uma implementação muda só o módulo, e os
testes substituem cada porta por um dublê.

## Limites conscientes

Não foram implementados o vídeo de navegação e o HAR (REQ09 e REQ10), as
organizações, os papéis e o compartilhamento de créditos e evidências (REQ16 e
REQ17), nem a coleta de métricas por Prometheus, dashboards e alertas.
