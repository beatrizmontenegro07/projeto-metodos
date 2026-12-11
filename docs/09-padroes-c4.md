# Diagrama de classes final (C4) e padrões de projeto

> Entrega da Sprint 6. O [modelo C4](https://c4model.com/) descreve o sistema em quatro níveis de zoom; o diagrama de classes é o nível 4 (código).
> Os nomes das classes são os do código, em inglês ([ADR-0005](07-arquitetura/adr/0005-ingles-no-codigo-e-i18n.md)). Os detalhes de cada módulo (membros, erros e tabelas) estão no [projeto detalhado](08-projeto.md).

## 1. Os quatro níveis

| Nível | O que mostra | Onde |
|---|---|---|
| 1. Contexto | Quem usa o CliniCore e com quais sistemas ele conversa | [Arquitetura §9.1](07-arquitetura/README.md) |
| 2. Contêineres | O aplicativo web e o banco de dados | [Arquitetura §9.2](07-arquitetura/README.md) |
| 3. Componentes | Os módulos do aplicativo, nas camadas ui, business e infra | [Arquitetura §9.2](07-arquitetura/README.md) |
| 4. Código | As classes de cada componente e os padrões que elas formam | Seção 2 deste documento |

## 2. Classes do aplicativo web (C4 nível 4)

![Diagrama de classes do CliniCore, com uma cor para cada um dos 11 padrões de projeto](relatorio/images/classes-de-projeto.png)

Como ler o diagrama:

- Os retângulos tracejados são as camadas e os componentes do nível 3.
- A **cor da classe** indica seu padrão principal. `FacadeSingletonController` tem duas cores porque é, ao mesmo tempo, Facade e Singleton.
- As **etiquetas** dentro da classe mostram todos os padrões de que ela participa e o papel em cada um.
- As classes brancas não participam de nenhum padrão. As classes de erro e os módulos de regras ficam só no projeto detalhado.

A fonte é [`classes-de-projeto.puml`](relatorio/codigos/classes-de-projeto.puml), e a paleta de cores fica em [`padroes.iuml`](relatorio/codigos/padroes.iuml).

### Recortes com atributos e métodos

Cada recorte amplia uma parte do diagrama e mostra os membros que importam para os padrões. As cores e as etiquetas são as mesmas.

**Singleton, Facade, Command, Proxy e Memento**

![Recorte da fachada, dos comandos, do proxy de autorização e do memento](relatorio/images/c4-4-fachada-e-comandos.png)

**Observer e Adapter**

![Recorte da autenticação, dos observadores e do adapter de log](relatorio/images/c4-4-autenticacao.png)

**Strategy e Template Method**

![Recorte das estratégias de busca de pacientes e dos relatórios de acesso](relatorio/images/c4-4-busca-e-relatorios.png)

**Repository e Abstract Factory**

![Recorte dos repositórios e das fábricas](relatorio/images/c4-4-persistencia.png)

## 3. Padrões implementados

| Padrão | Cor | Sprint | Padrão | Cor | Sprint |
|---|---|---|---|---|---|
| [Singleton](#31-singleton) | Rosa | 3 | [Command](#37-command) | Ciano | 5 |
| [Facade](#32-facade) | Amarelo | 3 | [Memento](#38-memento) | Marrom | 5 |
| [Repository](#33-repository) | Azul | 4 | [Observer](#39-observer) | Verde-limão | 6 |
| [Abstract Factory](#34-abstract-factory) | Roxo | 4 | [Proxy](#310-proxy) | Vermelho | 6 |
| [Adapter](#35-adapter) | Laranja | 4 | [Strategy](#311-strategy) | Verde-azulado | 6 |
| [Template Method](#36-template-method) | Verde | 4 | | | |

### 3.1 Singleton

**Objetivo no projeto:** garantir que os controles e os repositórios sejam montados uma única vez e reutilizados em todas as requisições. O Next.js executa uma cópia dos módulos para as telas e outra para a API, cada uma com sua instância; as duas trabalham sobre os mesmos dados e o mesmo histórico de desfazer.

**Classes:**
- `FacadeSingletonController`: instância única, com construtor privado, campo estático `instance` e método `getInstance`.

**Decisão:** [ADR-0007](07-arquitetura/adr/0007-fachada-unica.md) e [ADR-0017](07-arquitetura/adr/0017-estado-unico-por-processo.md)

### 3.2 Facade

**Objetivo no projeto:** dar às telas e às rotas de API um só ponto de entrada na camada de negócio, com um método por caso de uso, sem que elas conheçam os controles.

**Classes:**
- `FacadeSingletonController`: fachada.
- `UserController`, `AuthenticationController` e `PatientController`: subsistema.

**Decisão:** [ADR-0007](07-arquitetura/adr/0007-fachada-unica.md)

### 3.3 Repository

**Objetivo no projeto:** isolar as regras de negócio do armazenamento. Os controles dependem só dos contratos, e os dados podem ficar em memória ou em SQLite (NF-MAN-01).

**Classes:**
- `UserRepository`, `PatientRepository` e `AccessRecordRepository`: contratos.
- `InMemoryUserRepository`, `InMemoryPatientRepository` e `InMemoryAccessRecordRepository`: implementações em memória.
- `SqliteUserRepository`, `SqlitePatientRepository` e `SqliteAccessRecordRepository`: implementações em SQLite.

**Decisão:** [ADR-0006](07-arquitetura/adr/0006-repositorio-de-usuarios.md) e [ADR-0009](07-arquitetura/adr/0009-fabrica-abstrata-de-repositorios.md)

### 3.4 Abstract Factory

**Objetivo no projeto:** criar os três repositórios sempre do mesmo tipo, conforme a variável `STORAGE`. Assim, um paciente em SQLite nunca se refere a um usuário que só existe em memória.

**Classes:**
- `RepositoryFactory`: fábrica abstrata.
- `InMemoryRepositoryFactory` e `SqliteRepositoryFactory`: fábricas concretas.
- `UserRepository`, `PatientRepository` e `AccessRecordRepository`: produtos abstratos. As seis implementações da seção 3.3 são os produtos concretos.
- `getRepositories` (função de `infra/repository-factory.ts`): cliente.

**Decisão:** [ADR-0009](07-arquitetura/adr/0009-fabrica-abstrata-de-repositorios.md)

### 3.5 Adapter

**Objetivo no projeto:** registrar os logins com a biblioteca Pino sem que a camada de negócio dependa dela (NF-SEG-04). O adapter converte `recordSignIn(userId)` na chamada `info` do Pino.

**Classes:**
- `AccessLogger`: interface esperada pela camada de negócio (target).
- `PinoAccessLogger`: adapter.
- `Logger`, da biblioteca Pino: classe adaptada (adaptee).
- `AccessLogObserver`: cliente.

**Decisão:** [ADR-0010](07-arquitetura/adr/0010-adapter-de-log-de-acessos.md)

### 3.6 Template Method

**Objetivo no projeto:** gerar o relatório de acessos em mais de um formato com as mesmas estatísticas (RF18). A validação do período, o filtro e os totais ficam num só algoritmo, e cada formato define apenas como escrever o resultado. O mapa `REPORT_BY_FORMAT` liga cada formato à sua classe.

**Classes:**
- `AccessReportTemplate`: classe abstrata, com o algoritmo em `generate` e a operação abstrata `render`.
- `HtmlAccessReport` e `CsvAccessReport`: classes concretas.

**Decisão:** [ADR-0011](07-arquitetura/adr/0011-template-method-de-relatorios.md)

### 3.7 Command

**Objetivo no projeto:** representar cada operação da fachada como um objeto, executado sempre da mesma forma. Isso permite combinar a edição de paciente com o histórico de desfazer e proteger as operações com o Proxy.

**Classes:**
- `Command`: interface do comando.
- `CommandInvoker`: invoker.
- `FacadeSingletonController`: cliente, que cria os comandos.
- Comandos concretos de pacientes: `AddPatientCommand`, `UpdatePatientCommand`, `UndoPatientUpdateCommand`, `CanUndoPatientUpdateCommand`, `DeactivatePatientCommand`, `ReactivatePatientCommand`, `GetPatientCommand` e `SearchPatientsCommand`.
- Comandos concretos de usuários e login: `AddUserCommand`, `ListUsersCommand`, `FindUserCommand`, `HasUsersCommand`, `CreateFirstAdministratorCommand` e `SignInCommand`.
- Comandos concretos de relatórios e totais: `GenerateAccessReportCommand` e `CountRegisteredEntitiesCommand`.
- `UserController`, `AuthenticationController`, `PatientController` e `AccessReportTemplate`: receptores.

**Decisão:** [ADR-0012](07-arquitetura/adr/0012-fachada-com-command.md)

### 3.8 Memento

**Objetivo no projeto:** desfazer a última alteração de um paciente (RF19) sem expor os dados guardados para o resto do sistema.

**Classes:**
- `PatientController`: originator, que cria e restaura o memento.
- `PatientMemento`: memento, uma cópia imutável dos dados.
- `PatientUpdateHistory`: caretaker, com uma pilha de mementos por paciente.

**Decisão:** [ADR-0013](07-arquitetura/adr/0013-memento-para-desfazer-atualizacao.md)

### 3.9 Observer

**Objetivo no projeto:** gravar o acesso (RF17) e emitir o log (NF-SEG-04) depois de um login aceito, sem que a autenticação conheça quem reage a ele. Uma nova reação é uma nova classe.

**Classes:**
- `AuthenticationController`: sujeito, que avisa os observadores na ordem de inscrição.
- `SignInObserver`: interface do observador.
- `AccessRecordObserver` e `AccessLogObserver`: observadores concretos.

**Decisão:** [ADR-0014](07-arquitetura/adr/0014-observer-de-autenticacao.md)

### 3.10 Proxy

**Objetivo no projeto:** só executar uma operação se o papel do usuário tiver a permissão (NF-SEG-02), com a verificação numa única classe. É um proxy de proteção, sem relação com o arquivo `src/proxy.ts` do Next.js.

**Classes:**
- `Command`: interface comum ao proxy e aos comandos (sujeito).
- `AuthorizedCommand`: proxy.
- Os oito comandos de pacientes, `AddUserCommand`, `ListUsersCommand` e `GenerateAccessReportCommand`: sujeitos reais.
- `CommandInvoker`: cliente.

**Decisão:** [ADR-0015](07-arquitetura/adr/0015-proxy-de-autorizacao.md)

### 3.11 Strategy

**Objetivo no projeto:** escolher como buscar pacientes pelo texto digitado (RF14): vazio lista todos, dígitos procuram um CPF e qualquer outro texto procura um nome.

**Classes:**
- `PatientController`: contexto.
- `PatientSearchStrategy`: interface da estratégia.
- `AllPatientsSearch`, `CpfPatientSearch` e `NamePatientSearch`: estratégias concretas.

**Decisão:** [ADR-0016](07-arquitetura/adr/0016-strategy-de-busca-de-pacientes.md)
