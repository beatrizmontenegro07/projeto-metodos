# ADR-0017: Estado único por processo, compartilhado entre telas e API

- **Status:** aceito
- **Data:** 2026-12-10
- **Requisitos relacionados:** RF01, RF07, RF19, NF-MAN-01

## Contexto

O Next.js empacota as telas e as rotas de API separadamente. No mesmo processo, cada lado executa a **própria cópia** de todos os módulos, inclusive da fachada. Isso causava dois erros, que só apareciam na aplicação em execução:

- Cada fachada tinha seu `PatientUpdateHistory`. Uma edição feita pela API não podia ser desfeita pela tela, e desfazer pela tela podia voltar duas edições de uma vez (RF19).
- Os repositórios ficavam em `globalThis` e eram usados pelos dois lados. Um erro como `DuplicatePatientError` era lançado com a classe de uma cópia e testado com `instanceof` na outra: a API respondia 500 em vez de 409.

## Decisão

Só **dados** ficam em `globalThis`, reunidos em `getProcessState()` (`src/infra/process-state.ts`): as coleções em RAM e o histórico de mementos. A conexão com o banco continua compartilhada por `getDatabase()`.

Os objetos que aplicam regras e lançam erros (fachada, controles, fábricas e repositórios) são criados por cada cópia, sobre os mesmos dados. A fachada recebe o histórico pelo `getInstance`.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Guardar a fachada inteira em `globalThis` | Todos os erros de domínio passariam a cruzar as cópias, e cada `instanceof` de telas e rotas deixaria de funcionar |
| Trocar `instanceof` por comparação de códigos | Mudaria dezenas de pontos, perderia a checagem de tipos e não resolveria o histórico separado |
| Histórico em tabela no banco | Resolveria também o caso de várias instâncias do servidor, mas exige migração ([ADR-0013](0013-memento-para-desfazer-atualizacao.md)) |

## Consequências

- Positivas: desfazer funciona igual pela tela e pela API, e os erros chegam ao usuário com a mensagem certa. `src/infra/facade.test.ts` simula as duas cópias.
- O Singleton garante uma instância da fachada por cópia do módulo. O que precisa ser único no processo é o estado, e é ele que é compartilhado.
- Negativas / riscos: guardar em `getProcessState()` um objeto que lance erros de domínio traria o segundo erro de volta.
- Com várias instâncias do servidor, cada processo continua com seu próprio histórico.
