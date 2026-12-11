# ADR-0016: Strategy para a busca de pacientes

- **Status:** aceito
- **Data:** 2026-12-10
- **Requisitos relacionados:** RF14, NF-DES-01

## Contexto

A busca de pacientes tem um só campo de texto, e o conteúdo digitado decide o que procurar: vazio lista todos, dígitos procuram um CPF e qualquer outro texto procura um nome (RF14). Essa decisão e a preparação de cada filtro ficavam em condicionais dentro de `PatientController`, junto do cadastro e da edição.

## Decisão

Cada forma de buscar vira uma estratégia:

| Papel no Strategy | Participante |
|---|---|
| Context | `PatientController.search` |
| Strategy | `PatientSearchStrategy`, com `accepts(text)` e `toFilter(text)` |
| ConcreteStrategy | `AllPatientsSearch` (sem filtro), `CpfPatientSearch` (só os dígitos), `NamePatientSearch` (sem acentos nem maiúsculas) |

`selectPatientSearch(text)` devolve a primeira estratégia específica que aceita o texto; se nenhuma aceitar, usa a busca por nome. O controle junta o filtro à situação (ativos, inativos ou todos) e chama o repositório, que continua filtrando numa só consulta (NF-DES-01).

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Manter as condicionais no controle | Cada nova forma de buscar aumentaria o controle e só poderia ser testada por ele |
| A tela escolher a estratégia, com um seletor "nome/CPF" | Mais um campo para preencher, e o RF14 prevê uma só caixa de busca |
| Estratégias consultando o repositório diretamente | Repetiria o filtro de situação em cada uma |

## Consequências

- Positivas: cada forma de buscar é testada isoladamente, e o controle não conhece as regras do texto. O resultado das buscas não mudou.
- Negativas / riscos: a ordem das estratégias específicas importa se duas aceitarem o mesmo texto. Hoje isso não acontece.
- Uma busca por um campo novo, como o telefone, exige uma estratégia e também o critério correspondente em `PatientCriteria` e nos dois repositórios.
