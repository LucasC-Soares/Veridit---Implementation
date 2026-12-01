# ADR-015 — Compartilhamento de Créditos e Evidências na Organização

**Status:** Proposto | **Data:** 01/12/2026 | **Autor(es):** Equipe ___

**Requisitos/restrições relacionados:** REQ17 (compartilhamento de créditos e evidências), REQ16 (papéis, ver ADR-014), REQ05–REQ08, REQ10–REQ15, D3, ADR-002, ADR-003, ADR-004, ADR-008, ADR-010, ADR-014.

## Contexto

O REQ17 pede que os créditos comprados e as evidências registradas sejam compartilhados entre os membros de uma organização, de acordo com os papéis do REQ16 (ADR-014).

Hoje o livro-razão de créditos (ADR-002) e os registros (ADR-008) pertencem a um usuário. Precisamos definir quem é dono dos créditos e das evidências quando o usuário faz parte de uma organização, sem mexer nas garantias do livro-razão.

## Decisão

Os créditos e as evidências dos membros passam a pertencer à organização. O sistema sempre guarda qual membro fez cada ação.

- **Livro-razão:** ganha a coluna `org_id`, opcional. Se ela estiver preenchida, o saldo é da organização. Se não, é do usuário. Cada lançamento guarda o `user_id` de quem o gerou.
- **Compra (REQ05–REQ07):** só o administrador compra para a organização. Os créditos entram no saldo da organização quando o provedor confirma o pagamento (ADR-010).
- **Débito (REQ08):** ao iniciar um registro, o crédito sai do saldo da organização, na mesma transação que cria o registro (ADR-002). A linha do saldo fica bloqueada durante o débito, para que dois membros não consumam o último crédito ao mesmo tempo.
- **Estorno (ADR-003):** se a captura falhar, o crédito volta para o mesmo saldo de onde saiu.
- **Registros:** cada registro guarda o `org_id` e o `user_id` do membro responsável, que é o campo "usuário responsável pelo registro" do Apêndice A.
- **Acesso às evidências:** todos os membros veem a lista e os detalhes dos registros da organização (REQ12–REQ13). Relatório e ZIP (REQ14–REQ15) seguem a tabela da ADR-014. O download continua por URL pré-assinada (ADR-008), emitida depois da verificação do `OrgOrOwnerGuard`.
- **Auditoria:** a trilha da ADR-002 registra qual membro acessou ou baixou cada evidência.
- **Emails:** a confirmação de conclusão (REQ10, REQ11) vai para o membro que iniciou o registro.
- **Usuários individuais:** continuam com saldo próprio. Na v1 não há transferência de créditos entre usuário e organização.

## Alternativas Consideradas

1. **Créditos por membro, com transferência entre eles** — rejeitada. Exigiria lançamentos e telas de transferência que o REQ17 não pede.
2. **Saldo da organização numa tabela separada** — rejeitada. Duplicaria a lógica de concessão, débito e estorno e criaria duas fontes para o saldo.
3. **Evidência visível só para o autor, com compartilhamento manual** — rejeitada. Não atende ao REQ17.
4. **Cota de créditos por membro** — rejeitada na v1. Não foi pedida.

## Justificativa

- Usar o mesmo livro-razão, mudando só o titular, mantém o que a ADR-002 garante: lançamentos imutáveis, saldo calculado e débito no mesmo commit do registro.
- Guardar o `user_id` em tudo permite saber qual pessoa fez cada registro e cada acesso, o que importa para o valor da evidência.
- O compartilhamento das evidências decorre de a organização ser a dona do recurso (ADR-014). O armazenamento dos arquivos não muda.

## Cenários de Qualidade (medida de resposta)

- **Estímulo:** dois registradores iniciam registros ao mesmo tempo e a organização tem 1 crédito. **Resposta:** um débito é aceito e o outro recebe "saldo insuficiente". **Medida:** o saldo nunca fica negativo no teste de concorrência.
- **Estímulo:** a captura de um registrador falha. **Resposta:** o registro fica com status "falhou" e o crédito volta para a organização. **Medida:** estorno em 100% dos casos.
- **Estímulo:** um consultor baixa o ZIP de um registro da organização. **Resposta:** o download é liberado e fica na trilha com o `user_id` do consultor. **Medida:** 100% dos downloads registrados.

## Consequências

**Positivas:** atende ao REQ17 sem transferências. O livro-razão continua com as mesmas garantias. Cada ação tem um responsável identificado.

**Negativas:** as consultas de saldo e de listagem ganham dois caminhos, organização ou usuário. Débitos simultâneos disputam o mesmo saldo. Quem sai da organização não leva créditos nem registros.

**Mitigações:** índices em `org_id`, transações curtas, a regra de saída escrita nos termos de uso e testes de integração para os dois tipos de titular.
