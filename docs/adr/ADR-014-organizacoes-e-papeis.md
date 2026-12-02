# ADR-014 — Organizações e Papéis Organizacionais

**Status:** Proposto | **Data:** 01/12/2026 | **Autor(es):** Equipe ___

**Requisitos/restrições relacionados:** REQ16 (papéis organizacionais), REQ17 (compartilhamento, ver ADR-015), D1, D3, Apêndice A (Organização, Membro da organização), ADR-001, ADR-004, ADR-008. Restrições: equipe pequena e cronograma curto.

## Contexto

Hoje cada usuário se cadastra, compra créditos e faz registros em nome próprio (REQ01–REQ15). A autorização verifica se o usuário é dono do recurso (ADR-004).

O REQ16 cria organizações com dois tipos de membro. O registrador faz registros. O consultor só consulta registros e evidências. Quem atribui os papéis é o administrador da organização (D3).

Precisamos decidir onde a organização fica na arquitetura, quais papéis existem e como o papel entra na autorização atual, sem mudar nada para quem usa o sistema sozinho.

## Decisão

- **Onde fica:** organizações, membros e papéis ficam no Serviço de Acesso (ADR-001). Usuários sem organização continuam funcionando como hoje.
- **Vínculo:** a tabela `membro_organizacao` guarda usuário, organização, papel e data de ingresso. Cada membro tem um papel. Na v1, um usuário participa de no máximo uma organização.
- **Papéis:**
  - Administrador: gerencia membros e papéis, compra créditos, faz e consulta registros.
  - Registrador: faz registros e consulta os registros da organização.
  - Consultor: só consulta registros, relatórios e evidências da organização.
- **Token:** no login, o Serviço de Acesso coloca `org_id` e o papel no JWT (ADR-004). Uma mudança de papel vale a partir do próximo refresh, em até 15 minutos. Quando um membro é removido, as sessões dele são revogadas.
- **Autorização:** o gateway verifica, nesta ordem, o token, o papel e a propriedade do recurso. Para membros, o recurso precisa ter o mesmo `org_id` do token. Para usuários individuais, o mesmo `user_id`. Essas verificações ficam no guard `OrgOrOwnerGuard`.

| Ação | Administrador | Registrador | Consultor | Usuário individual |
|------|:---:|:---:|:---:|:---:|
| Gerenciar membros e papéis | Sim | Não | Não | N/A |
| Comprar créditos | Sim | Não | Não | Sim (próprio) |
| Iniciar registro | Sim | Sim | Não | Sim (próprio) |
| Ver registros da organização | Sim | Sim | Sim | N/A |
| Gerar relatório e baixar ZIP | Sim | Sim | Sim | Sim (próprio) |
| Ver saldo de créditos | Sim | Sim | Sim | Sim (próprio) |

## Alternativas Consideradas

1. **Permissões por registro (ACL)** — rejeitada. O REQ16 pede só dois perfis além do administrador.
2. **Um papel só para todos os membros** — rejeitada. Não atende ao consultor somente leitura.
3. **Papéis configuráveis por organização** — rejeitada na v1. Exigiria uma tela de edição de permissões que ninguém pediu.
4. **Um serviço novo só para organizações** — rejeitada. Organização e membros são dados de identidade, do mesmo domínio do Serviço de Acesso.
5. **Buscar o papel no banco a cada requisição** — rejeitada. O papel no JWT evita uma consulta por requisição, e a espera de até 15 minutos para valer uma mudança é aceitável.

## Justificativa

- Três papéis fixos cobrem o REQ16. Se surgir outro papel, basta acrescentar uma linha na tabela de permissões.
- A autorização continua no gateway, como na ADR-004. A mudança é aceitar a organização como dona do recurso.
- Usuários individuais não precisam migrar nada (D1).

## Cenários de Qualidade (medida de resposta)

- **Estímulo:** um consultor tenta iniciar um registro. **Resposta:** HTTP 403 e nenhum crédito debitado. **Medida:** 100% bloqueado em teste automatizado.
- **Estímulo:** um membro da organização A troca o id na URL para abrir um registro da organização B. **Resposta:** acesso negado e evento auditado. **Medida:** 100% bloqueado em teste automatizado.
- **Estímulo:** o administrador remove um membro. **Resposta:** as sessões do membro são revogadas. **Medida:** o membro perde o acesso em até 15 minutos.

## Consequências

**Positivas:** cada membro tem uma função definida. A autorização continua centralizada e testável. Usuários individuais não são afetados.

**Negativas:** o `org_id` opcional cria dois caminhos na verificação de propriedade. Uma mudança de papel leva até 15 minutos para valer. É preciso criar a tela de gestão de membros (T14).

**Mitigações:** um único `OrgOrOwnerGuard` usado em todas as rotas, testes para cada combinação de papel e ação, revogação de sessões na remoção de membro e registro das mudanças de papel na trilha de auditoria (ADR-002).
