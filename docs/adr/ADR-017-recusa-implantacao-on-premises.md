# ADR-017 — Recusa do REQ19: Implantação On-Premises

**Status:** Proposto | **Data:** 01/12/2026 | **Autor(es):** Equipe ___

**Requisitos/restrições relacionados:** REQ19 (implantação on-premises), D5, ADR-001, ADR-002, ADR-003, ADR-004, ADR-005, ADR-007, ADR-008, ADR-012, ADR-013. Restrições: equipe pequena e cronograma curto.

## Contexto

O REQ19 pede que algumas instituições possam rodar o Veridit na própria infraestrutura, operado pela TI local. As evidências geradas lá precisam ter a mesma validade jurídica das geradas no ambiente do Veridit, e não pode haver versões diferentes do software (D5).

A aplicação foi construída para rodar em um único ambiente operado pelo Veridit. A captura, o hash, a retenção com Object Lock e a trilha de auditoria contam com essa custódia (ADR-002, ADR-007, ADR-008). A implantação é Docker Compose em um host (ADR-012). Nesta mesma rodada aceitamos o REQ16 e o REQ17 (ADR-014, ADR-015), que já ocupam o tempo disponível da equipe.

## Decisão

Recusar o REQ19 e a decisão D5. Não há tempo no cronograma, e atender ao requisito exigiria reestruturar a aplicação e a forma como ela é implantada e operada. O Veridit continua rodando só no ambiente operado pela plataforma.

## Alternativas Consideradas

1. **Mesmo código, implantação configurável e um serviço externo que assina os hashes** — é a forma mais completa de atender ao requisito. Rejeitada porque exige a reestruturação descrita na Justificativa.
2. **Uma versão separada (fork) para on-premises** — rejeitada. O próprio requisito proíbe versões diferentes, e a manutenção dobraria.
3. **Instalação local ligada por VPN ao banco central** — rejeitada. O sistema não estaria de fato na infraestrutura do cliente, e a sessão de captura ficaria mais lenta (ADR-005).
4. **Implementar o REQ19 junto com o REQ16 e o REQ17** — rejeitada por falta de tempo.

## Justificativa

- **Prazo:** a equipe é pequena e o cronograma é curto. Priorizamos o REQ16 e o REQ17, que cabem nos serviços que já existem.
- **Reestruturação:** o REQ19 muda partes centrais da aplicação e da operação.
  - Validade da evidência (ADR-002, ADR-007): hoje ela depende de o Veridit guardar captura, hash, retenção e auditoria. Numa instalação do cliente, seria preciso um serviço do Veridit para assinar os hashes e, provavelmente, carimbo do tempo RFC 3161 da ICP-Brasil, que a ADR-002 deixou para depois da v1. Isso teria que entrar no fluxo de captura.
  - Implantação (ADR-012): toda configuração ligada ao ambiente teria que virar parâmetro. Também seriam necessários pacotes de instalação para produção, manuais de operação e uma política de atualização. Hoje só existe o Compose de desenvolvimento.
  - Segurança (ADR-004): o proxy de egress contra SSRF, os segredos e as chaves de criptografia ficariam nas mãos da TI do cliente.
  - Operação (ADR-003, ADR-008, ADR-013): backup, réplica, verificação de hash e alertas passariam a depender de cada cliente, e o Veridit precisaria de um processo de suporte para isso.
  - Distribuição: licenças, ativação de instalações e suporte a várias versões ao mesmo tempo.

## Cenários de Qualidade (medida de resposta)

- **Estímulo:** uma instituição pede para instalar o Veridit na própria infraestrutura. **Resposta:** o pedido não é atendido nesta versão, e o requisito aparece como recusado no documento de requisitos. **Medida:** a equipe não mantém nenhum pacote de instalação para terceiros.

## Consequências

**Positivas:** o prazo fica livre para o REQ16 e o REQ17. A aplicação não precisa ser reestruturada. As evidências continuam sob a custódia do Veridit. Há uma só implantação para operar e atualizar.

**Negativas:** instituições que exigem rodar o sistema na própria infraestrutura ficam de fora nesta versão.

**Mitigações:** a recusa e o motivo ficam registrados no documento de requisitos, para reavaliar o REQ19 quando houver prazo. Se o carimbo do tempo for adotado no futuro, como a ADR-002 recomenda para a v2, parte do trabalho já estará feita.
