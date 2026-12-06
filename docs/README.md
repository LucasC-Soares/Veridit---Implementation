# Veridit — Requisitos do Sistema

Documento de requisitos funcionais e atributos de qualidade do projeto **Veridit** (RiSE Labs).

## Sumário

- [1. Introdução](#1-introdução)
- [2. Requisitos Funcionais](#2-requisitos-funcionais)
- [3. Atributos de Qualidade](#3-atributos-de-qualidade)
- [4. Decisões](#4-decisões)
- [Apêndice A — Campos das Entidades](#apêndice-a--campos-das-entidades)

## 1. Introdução

Este documento apresenta os requisitos funcionais e os atributos de qualidade definidos para o projeto.

## 2. Requisitos Funcionais

A prioridade de cada requisito é classificada como:

- **Alta**: crucial para o produto.
- **Média**: importante para o produto.
- **Baixa**: desejável, mas a aplicação pode existir sem o requisito.

### Resumo

| ID | Requisito | Prioridade | Decisões | Situação | Implementação |
|----|-----------|------------|----------|----------|---------------|
| REQ 01 | Cadastrar Usuário | Alta | D1 | Aceito | Implementado |
| REQ 02 | Recuperar Senha | Média | — | Aceito | Implementado |
| REQ 03 | Logar no Sistema | Alta | — | Aceito | Implementado |
| REQ 04 | Sair do Sistema | Alta | — | Aceito | Implementado |
| REQ 05 | Comprar Créditos | Alta | D2 | Aceito | Implementado |
| REQ 06 | Efetuar Pagamento de Créditos | Alta | — | Aceito | Implementado |
| REQ 07 | Confirmar pagamento por email | Alta | — | Aceito | Implementado |
| REQ 08 | Iniciar Registro de conteúdo | Alta | — | Aceito | Implementado |
| REQ 09 | Concluir gravação de conteúdo | Alta | — | Aceito | Fora desta entrega |
| REQ 10 | Confirmar gravação de conteúdo por email | Alta | — | Aceito | Fora desta entrega |
| REQ 11 | Concluir captura de Tela | Alta | — | Aceito | Implementado |
| REQ 11 | Confirmar captura de tela por email | Alta | — | Aceito | Implementado |
| REQ 12 | Listar Registros realizados | Alta | — | Aceito | Implementado |
| REQ 13 | Visualizar Detalhes dos Registros realizados | Alta | — | Aceito | Implementado |
| REQ 14 | Gerar Relatório do Registro realizado | Alta | — | Aceito | Implementado |
| REQ 15 | Gerar Arquivo zip do Registro realizado | Alta | — | Aceito | Implementado |
| REQ 16 | Papéis organizacionais | Alta | D3 | Aceito | Fora desta entrega |
| REQ 17 | Compartilhamento de créditos e evidências | Alta | D3 | Aceito | Fora desta entrega |
| REQ 18 | Isolamento de dados por organização | Alta | D4 | Recusado | Recusado |
| REQ 19 | Implantação on-premises | Alta | D5 | Recusado | Recusado |

> **Nota:** o documento original possui dois requisitos numerados como REQ 11. A numeração foi mantida como no original.
>
> **Situação:** REQ 01–REQ 15 são os requisitos originais (aceitos). Dos requisitos adicionados posteriormente, REQ 16 e REQ 17 foram aceitos ([ADR-014](adr/ADR-014-organizacoes-e-papeis.md), [ADR-015](adr/ADR-015-compartilhamento-creditos-evidencias.md)). REQ 18 e REQ 19 foram recusados ([ADR-016](adr/ADR-016-recusa-isolamento-por-organizacao.md), [ADR-017](adr/ADR-017-recusa-implantacao-on-premises.md)).
>
> **Implementação:** 14 dos 18 requisitos aceitos estão implementados (78%): REQ 01–REQ 08, os dois REQ 11 e REQ 12–REQ 15. Ficaram fora desta entrega REQ 09 e REQ 10 (vídeo de navegação) e REQ 16 e REQ 17 (organizações). O que cada requisito entrega está em [IMPLEMENTATION.md](./IMPLEMENTATION.md).

### Detalhamento

#### REQ 01 – Cadastrar Usuário

O sistema deve permitir o cadastro de usuários para acesso ao sistema com base nos campos definidos no [Apêndice A](#apêndice-a--campos-das-entidades).

- **Decisões registradas:** D1
- **Prioridade:** Alta

#### REQ 02 – Recuperar Senha

O sistema deve permitir que o usuário possa recuperar a senha de acesso ao sistema.

- **Prioridade:** Média

#### REQ 03 – Logar no Sistema

O sistema deve permitir que o usuário efetue log-in no sistema.

- **Prioridade:** Alta

#### REQ 04 – Sair do Sistema

O sistema deve permitir que o usuário efetue log-out no sistema.

- **Prioridade:** Alta

#### REQ 05 – Comprar Créditos

O sistema deve permitir que o usuário possa comprar créditos para realizar o registro de ocorrências com base em diferentes pacotes definidos no Apêndice A. A realização da compra de créditos envolve os passos de selecionar o pacote de créditos, informar os dados de faturamento e realizar o pagamento.

- **Decisões registradas:** D2
- **Prioridade:** Alta

#### REQ 06 – Efetuar Pagamento de Créditos

O sistema deve permitir que o usuário realize o pagamento dos créditos através do Mercado Pago ou pela plataforma do Veridit. Ao solicitar o pagamento pela plataforma do Veridit, o sistema deve gerar o QR Code ou o número do Pix para pagamento.

- **Prioridade:** Alta

#### REQ 07 – Confirmar pagamento por email

O sistema deve informar o usuário por email da compra dos créditos realizada.

- **Prioridade:** Alta

#### REQ 08 – Iniciar Registro de conteúdo

O sistema deve permitir que o usuário realize a captura de conteúdo através de um site da internet com base nos campos definidos no Apêndice A. O conteúdo pode ser uma tela de um site ou vídeo de navegação.

- **Prioridade:** Alta

#### REQ 09 – Concluir gravação de conteúdo

O sistema deve permitir a conclusão da gravação de conteúdo.

- **Prioridade:** Alta

#### REQ 10 – Confirmar gravação de conteúdo por email

O sistema deve informar ao usuário por email da conclusão da gravação do conteúdo.

- **Prioridade:** Alta

#### REQ 11 – Concluir captura de Tela

O sistema deve permitir a conclusão da captura de tela do conteúdo.

- **Prioridade:** Alta

#### REQ 11 – Confirmar captura de tela por email

O sistema deve informar ao usuário por email da conclusão da captura de tela realizada.

- **Prioridade:** Alta

#### REQ 12 – Listar Registros realizados

O sistema deve listar os registros realizados pelo usuário com base nos campos definidos no Apêndice A.

- **Prioridade:** Alta

#### REQ 13 – Visualizar Detalhes dos Registros realizados

O sistema deve disponibilizar os dados do registro selecionado pelo usuário com base nos campos definidos no Apêndice A.

- **Prioridade:** Alta

#### REQ 14 – Gerar Relatório do Registro realizado

O sistema deve gerar um relatório do registro selecionado pelo usuário apresentando as informações com base nos campos definidos no Apêndice A.

- **Prioridade:** Alta

#### REQ 15 – Gerar Arquivo zip do Registro realizado

O sistema deve gerar um arquivo zip para download com os arquivos capturados durante o registro.

- **Prioridade:** Alta

#### REQ 16 – Papéis organizacionais

O sistema deve permitir que cada organização possua múltiplos papéis: membro registrador (realiza registros de conteúdo) e membro consultor (acesso apenas para consulta de registros e evidências). A atribuição de papéis é gerenciada pelo administrador da organização.

- **Decisões registradas:** D3
- **Prioridade:** Alta
- **Situação:** Aceito. Ver [ADR-014](adr/ADR-014-organizacoes-e-papeis.md)

#### REQ 17 – Compartilhamento de créditos e evidências

O sistema deve permitir que créditos adquiridos e evidências registradas sejam compartilhados entre os usuários de uma mesma organização, respeitando os papéis definidos (REQ16).

- **Decisões registradas:** D3
- **Prioridade:** Alta
- **Situação:** Aceito. Ver [ADR-015](adr/ADR-015-compartilhamento-creditos-evidencias.md)

#### REQ 18 – Isolamento de dados por organização

Os dados de cada organização devem permanecer isolados dos dados das demais organizações. Instituições públicas exigem que seus dados não fiquem no mesmo banco de dados de outras organizações. Para usuários individuais e pequenos escritórios, o custo de operação por cliente deve permanecer próximo do custo atual.

- **Decisões registradas:** D4
- **Prioridade:** Alta
- **Situação:** Recusado por falta de tempo e porque exigiria reestruturar toda a aplicação. A camada de dados dos serviços, as migrações, o backup e a implantação foram feitos para um único banco compartilhado. Ver [ADR-016](adr/ADR-016-recusa-isolamento-por-organizacao.md).

#### REQ 19 – Implantação on-premises

Algumas instituições exigirão que o sistema rode em sua própria infraestrutura, operado pela equipe de TI local. As evidências geradas nessas instalações devem ter a mesma validade jurídica das geradas no ambiente do Veridit, e não deve ser necessário manter versões distintas do software.

- **Decisões registradas:** D5
- **Prioridade:** Alta
- **Situação:** Recusado por falta de tempo e porque exigiria reestruturar a aplicação. Configuração, implantação, operação e a garantia de validade das evidências foram feitas para um único ambiente operado pelo Veridit. Ver [ADR-017](adr/ADR-017-recusa-implantacao-on-premises.md).

## 3. Atributos de Qualidade

- **Segurança:** o sistema deve permitir o acesso apenas por usuários cadastrados.

## 4. Decisões

Principais decisões consideradas com base nos requisitos do produto.

- **D1.** O sistema deve permitir o cadastro de advogados, usuários comuns e empresas. Na primeira versão do sistema, apenas advogados e usuários comuns serão cadastrados.
- **D2.** O sistema deve permitir a escolha do pacote de créditos pelo usuário. Na primeira versão do sistema, os pacotes básico, médio e premium são oferecidos.
- **D3.** O sistema deve suportar organizações com múltiplos membros e papéis (registrador e consultor). Créditos e evidências pertencem à organização e podem ser acessados por seus membros conforme o papel atribuído.
- **D4.** O sistema deve isolar os dados de cada organização. Instituições públicas exigem banco de dados dedicado. Usuários individuais e pequenos escritórios podem compartilhar infraestrutura com isolamento lógico para manter custos baixos. *(Recusada junto com o REQ 18, ver ADR-016.)*
- **D5.** O sistema deve suportar implantação on-premises na infraestrutura do cliente, com a mesma base de código e a mesma validade jurídica das evidências produzidas no ambiente gerenciado pelo Veridit. *(Recusada junto com o REQ 19, ver ADR-017.)*

## Apêndice A — Campos das Entidades

| Entidade | Campos |
|----------|--------|
| Advogado | Nome completo, email, senha, CPF e número da OAB |
| Usuário comum | Nome completo, email, senha, CPF |
| Pacote de créditos | Nome, quantidade de créditos, valor por crédito, descrição dos benefícios |
| Dados da compra do pacote de créditos | Nome completo, email, telefone, CPF, CEP, endereço, número, complemento, bairro, cidade, estado |
| Registro de conteúdo | Endereço do site, título do registro do conteúdo |
| Registros realizados | Título, data/hora início, data/hora fim, detalhes, status |
| Detalhes dos registros | id gerado pelo sistema, título, data/hora início, data/hora fim, tipos de dados registrados, informações dos dados (número de imagens e vídeos), usuário responsável pelo registro |
| Relatório do registro de conteúdo | Título, id gerado pelo sistema, usuário, CPF, id do registro gerado pelo sistema, data/hora início, data/hora fim, duração, imagens capturadas, site da imagem, URL do site navegado, nome do arquivo gerado pelo sistema, tamanho do arquivo |
| Organização | Nome, CNPJ, tipo (pública, privada, escritório), administrador responsável |
| Membro da organização | Usuário vinculado, organização, papel (registrador, consultor), data de ingresso |

## Implementação

O escopo implementado dos 14 requisitos, o mapeamento dos ADRs e a aplicação
dos princípios SOLID estão documentados em
[IMPLEMENTATION.md](./IMPLEMENTATION.md).

Para executar o ambiente local, copie `.env.example` para `.env`, substitua os
segredos de exemplo por valores aleatórios e execute `docker compose up`.

### Métricas do gateway

Com o ambiente em execução, as métricas básicas do gateway podem ser
consultadas em:

```text
http://localhost:4000/gateway/metrics
```

Exemplo:

```bash
curl http://localhost:4000/gateway/metrics
```

O endpoint retorna texto no formato compatível com Prometheus, incluindo o
número total de requisições e o número de rejeições por autenticação inválida.
O endpoint de disponibilidade do gateway é
`http://localhost:4000/gateway/health`.
