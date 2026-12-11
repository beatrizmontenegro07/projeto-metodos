# ADR-0015: Proxy de proteção para autorizar os comandos

- **Status:** aceito
- **Data:** 2026-12-10
- **Requisitos relacionados:** NF-SEG-02

## Contexto

Cada operação da fachada feita em nome de um usuário começava com a mesma chamada, `this.authorize(actor, permissão)`, repetida em 11 métodos. Esquecer essa linha num caso de uso novo deixaria a operação aberta a qualquer papel, sem nenhum erro. Desde o [ADR-0012](0012-fachada-com-command.md), toda operação já é um objeto `Command`, que pode ser protegido por outro objeto com a mesma interface.

## Decisão

Aplicar Proxy, na variação de proteção, sobre os comandos:

| Papel no Proxy | Participante |
|---|---|
| Subject | `Command<Result>` |
| RealSubject | os comandos concretos executados em nome de um usuário (`AddPatientCommand`, `ListUsersCommand`, ...) |
| Proxy | `AuthorizedCommand`, que guarda o comando real, o usuário e a permissão exigida |
| Client | `CommandInvoker`, que executa o proxy como qualquer outro comando |

`AuthorizedCommand.execute()` consulta `hasPermission`; sem a permissão, lança `AccessDeniedError` e o comando real não é executado. A fachada monta o proxy num só lugar, o método privado `executeAs(actor, permissão, comando)`.

Ficam sem proxy as operações que não dependem de permissão: `signIn`, `findUser`, `hasUsers` e `createFirstAdministrator`. `countRegisteredEntities` também fica, porque não recusa ninguém: ele mostra a cada papel só os totais permitidos (RF15).

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Manter `authorize` em cada método | Regra de segurança repetida e fácil de esquecer |
| Verificar o papel no `CommandInvoker` | Todo comando teria de declarar usuário e permissão, inclusive os que não têm ([ADR-0012](0012-fachada-com-command.md)) |
| Decorator | A estrutura é parecida, mas a intenção aqui é controlar o acesso ao comando, e não acrescentar comportamento ao resultado |

## Consequências

- Positivas: a autorização é uma classe testada isoladamente, e os métodos da fachada ficam com uma linha. As assinaturas e os erros vistos pelas telas e rotas não mudaram.
- Negativas / riscos: o comando real passa a ser criado antes da verificação. Isso é seguro porque os construtores dos comandos só guardam argumentos; eles não devem ganhar efeitos.
- `src/proxy.ts` **não** faz parte deste padrão: é o interceptador de requisições do Next.js, que cuida do idioma e da sessão.
