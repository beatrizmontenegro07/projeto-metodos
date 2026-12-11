# ADR-0003: Tornar o mecanismo de persistência substituível

- **Status:** aceito; a implementação de usuários está detalhada no [ADR-0006](0006-repositorio-de-usuarios.md) e a fábrica de repositórios no [ADR-0009](0009-fabrica-abstrata-de-repositorios.md)
- **Data:** 2026-10-14 (revisado em 2026-12-10, após a correção da Entrega 1)
- **Requisitos relacionados:** NF-MAN-01, NF-CON-01

## Contexto

Os usuários precisam ficar numa coleção em memória (Sprint 1) e também num mecanismo permanente (Sprint 2), escolhido ao iniciar o sistema, sem reescrever as regras de negócio.

Na Entrega 1 isso não foi feito: o `UserController` usava o Drizzle diretamente e o "modo memória" era o mesmo SQLite com a URL `:memory:`, trocado pela `DATABASE_URL`. A versão anterior deste ADR era o texto do modelo e descrevia o contrário do código. Esta revisão registra a decisão como ela está implementada.

## Decisão

A camada de negócio depende só de interfaces de repositório: `UserRepository`, `PatientRepository` e `AccessRecordRepository`. Cada uma tem duas implementações em `src/infra/`:

| Mecanismo | Implementações | Onde os dados ficam |
|---|---|---|
| `memory` | `InMemoryUserRepository`, `InMemoryPatientRepository`, `InMemoryAccessRecordRepository` | Coleções em RAM; somem quando o processo termina |
| `sqlite` | `SqliteUserRepository`, `SqlitePatientRepository`, `SqliteAccessRecordRepository` | Tabelas no SQLite (arquivo local ou Turso, pela `DATABASE_URL`) |

O mecanismo é escolhido uma única vez, na inicialização, pela variável `STORAGE` (`memory` ou `sqlite`), lida em `readStorageMechanism`; a `RepositoryFactory` correspondente (`InMemoryRepositoryFactory` ou `SqliteRepositoryFactory`) cria todos os repositórios. Falhas do banco são convertidas em exceções de negócio, como `UserPersistenceError`.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Trocar só a `DATABASE_URL` do mesmo SQLite (Entrega 1) | Não há coleção em RAM nem troca de mecanismo, e o controle depende do Drizzle |
| `if (modo == memoria)` espalhado pelos controles | Duplica decisões e mistura regra de negócio com detalhe de infraestrutura |

## Consequências

- Positivas: testes de negócio rodam em memória; trocar o mecanismo não altera os controles; um novo mecanismo é uma nova fábrica e novas classes de repositório.
- Negativas: cada consulta precisa ser implementada nos dois mecanismos (os testes de contrato garantem que se comportem igual); o modo `memory` vale por processo.
