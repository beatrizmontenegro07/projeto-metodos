# ADR-0014: Observer para as reações à autenticação

- **Status:** aceito
- **Data:** 2026-12-10
- **Requisitos relacionados:** RF06, RF17, NF-SEG-04

## Contexto

Depois de conferir a senha, `AuthenticationController` gravava o acesso (RF17) e emitia o log operacional (NF-SEG-04). O controle conhecia o repositório de acessos e o logger, embora nenhum dos dois seja necessário para decidir se as credenciais são válidas. Cada nova reação ao login exigiria outra dependência no construtor e outra linha em `signIn`.

## Decisão

O controle passa a avisar que houve uma autenticação, sem saber quem reage a ela:

| Papel no Observer | Participante |
|---|---|
| Subject (concreto) | `AuthenticationController`, com `subscribe(observer)` |
| Observer | `SignInObserver`, com `onSignIn(event)` |
| ConcreteObserver | `AccessRecordObserver` (grava o acesso), `AccessLogObserver` (emite o log pelo Target `AccessLogger`) |
| Evento | `SignInEvent`: ID do usuário e horário UTC, sem credenciais |

`FacadeSingletonController` inscreve os observadores na montagem. As regras do RF17 definem como a notificação funciona:

- Os observadores são avisados **um de cada vez, na ordem de inscrição**: o acesso é gravado antes do log.
- Um erro de observador **interrompe a notificação e recusa o login**. Por isso uma falha ao gravar o acesso não gera log nem sessão.
- Um observador de melhor esforço trata o próprio erro: `AccessLogObserver` ignora a falha do log.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Manter as chamadas diretas no controle | Mistura a conferência da senha com as reações a ela |
| Notificar todos em paralelo, ignorando erros | Violaria o RF17: o login poderia ser aceito sem o acesso gravado |
| `EventEmitter` do Node.js | Não espera observadores assíncronos, então a falha de gravação não chegaria ao controle |

## Consequências

- Positivas: uma nova reação ao login é uma nova classe e uma inscrição, sem mudar o controle; cada reação é testada isoladamente. O comportamento visível não mudou.
- Negativas / riscos: a ordem de inscrição tem significado e fica na fachada. Um teste da autenticação e um da fachada cobrem essa montagem.
- O `AccessLogger` do [ADR-0010](0010-adapter-de-log-de-acessos.md) continua igual; seu cliente agora é `AccessLogObserver`.
- Não há `unsubscribe`: os observadores valem por todo o processo e nada no sistema precisa removê-los.
