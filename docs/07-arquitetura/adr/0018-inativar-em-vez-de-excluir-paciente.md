# ADR-0018: Inativar o paciente em vez de excluir

- **Status:** aceito
- **Data:** 2026-12-10 (registra a decisão aplicada desde a Sprint 3, na change `crud-paciente`)
- **Requisitos relacionados:** RF13, NF-PRI-01, UC08

## Contexto

O CRUD da Sprint 3 pede a operação de remover a entidade principal. No CliniCore ela é o paciente, e apagar seu cadastro traz dois problemas:

- **Histórico de saúde:** atendimentos, consultas e comunicações, planejados para as próximas versões, dependem do cadastro para identificar a pessoa. No Brasil, a Lei nº 13.787/2018 exige guardar o prontuário por pelo menos 20 anos depois do último registro.
- **LGPD:** a lei dá ao titular o direito de pedir a eliminação dos dados tratados com consentimento, mas permite conservá-los para cumprir obrigação legal (Lei nº 13.709/2018, art. 16 e 18).

## Decisão

"Remover" um paciente é **inativá-lo**. `DeactivatePatientCommand` muda só o campo `active`; os dados, o autor do cadastro e o CPF são mantidos. `ReactivatePatientCommand` desfaz a inativação. Nem a fachada, nem o contrato `PatientRepository`, nem a API oferecem exclusão definitiva.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Excluir a linha do banco | Perderia o histórico e deixaria sem identificação os registros ligados ao paciente |
| Mover para uma tabela de arquivo | Exigiria verificar o CPF em dois lugares e mover os dados de volta ao reativar, sem ganho no volume atual |
| Anonimizar ao remover | Impediria reativar o paciente; é o caminho indicado para um pedido de eliminação (ver abaixo) |

## Consequências

- Positivas: um engano se corrige reativando o paciente, e o CPF continua único mesmo entre inativos (RF13).
- O paciente inativo continua na busca, que pode ser filtrada pela situação (RF14), e no total da página inicial (RF15).
- Negativas / riscos: inativar **não** atende a um pedido de eliminação de dados pelo titular. Quando isso entrar no escopo, será preciso uma operação própria, que anonimize o que a lei não obriga a guardar.
