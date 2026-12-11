# Projeto detalhado — pacotes, classes de projeto e padrões

> Não existia no modelo .docx. Aqui fica o **diagrama de classes de projeto**, que evolui a cada sprint, diferente do diagrama de **análise** (`05-analise.md`), que é conceitual e muda pouco.
> Atualize este arquivo em **toda** sprint (ver [cronograma](00-entregas.md)). Os nomes de classes são os do código, em inglês ([ADR-0005](07-arquitetura/adr/0005-ingles-no-codigo-e-i18n.md)).

## 1. Divisão de pacotes

As camadas da disciplina (**ui**, **business** e **infra**) correspondem às pastas do aplicativo Next.js:

```text
src/
├── app/                         ← ui
│   ├── [locale]/
│   │   ├── (auth)/              ← telas sem sessão: /login (TL05) e /setup (TL06), com as Server Actions signIn e createFirstAdministrator
│   │   ├── (app)/               ← telas com sessão: início (TL07), patients (TL03, TL04) e users (TL01, TL02), com suas Server Actions
│   │   └── form-failures.ts     ← erro de domínio → campo e código mostrados no formulário
│   └── api/
│       ├── api-responses.ts     ← sessão, permissão e falhas comuns → { error: { code, message } }
│       ├── auth/                ← POST/DELETE /api/auth/session e POST /api/auth/first-administrator
│       ├── users/               ← GET e POST /api/users
│       └── patients/            ← /api/patients e /api/patients/[id]
├── components/                  ← ui: blocos de tela (menu lateral, cabeçalho, campos) e ui/ (shadcn/ui)
├── modules/                     ← business: uma pasta por capacidade
│   ├── facade/                  ← FacadeSingletonController, o tipo Repositories e commands/ (Command, CommandInvoker, AuthorizedCommand e os comandos concretos)
│   ├── access-records/          ← AccessRecord, AccessRecordRepository e erro de persistência
│   ├── auth/                    ← AuthenticationController, SignInObserver e seus observadores, AccessLogger, permissões por papel e erros de login
│   ├── users/                   ← User, Role, regras, senha, erros, UserRepository e UserController
│   └── patients/                ← Patient, Gender, LegalBasis, regras, erros, PatientRepository, PatientController, o Memento (PatientMemento, PatientUpdateHistory) e as estratégias de busca (PatientSearchStrategy)
├── infra/                       ← infra
│   ├── access-records/          ← repositórios de acessos RAM e SQLite
│   ├── logging/                 ← PinoAccessLogger adapta eventos de autenticação para Pino
│   ├── facade.ts                ← getFacade(): monta a fachada com os repositórios escolhidos por STORAGE
│   ├── repository-factory.ts     ← RepositoryFactory, e seleção por STORAGE
│   ├── process-state.ts         ← dados únicos por processo: coleções em RAM e histórico de desfazer
│   ├── in-memory-repository-factory.ts ← família de coleções RAM
│   ├── sqlite-repository-factory.ts ← família SQLite com conexão compartilhada
│   ├── storage-mechanism.ts     ← lê a variável STORAGE (memory ou sqlite)
│   ├── auth/                    ← sessão: token assinado (session-token.ts) e cookie (session.ts)
│   ├── users/                   ← InMemoryUserRepository e SqliteUserRepository
│   └── patients/                ← InMemoryPatientRepository e SqlitePatientRepository
├── db/                          ← infra: esquema Drizzle (users, patients, access_records), conexão e erros do banco
├── i18n/                        ← ui: idiomas e textos traduzidos (messages/)
└── proxy.ts                     ← escolhe o idioma e manda para /login quem não tem sessão
```

**Regra de dependência:** `ui` → `business` ← `infra`. A camada `business` não importa nada de `ui` nem de `infra`: cada controle recebe a interface do seu repositório, e a fachada recebe os repositórios pela função passada a `getInstance` ([ADR-0006](07-arquitetura/adr/0006-repositorio-de-usuarios.md), [ADR-0007](07-arquitetura/adr/0007-fachada-unica.md)). Telas, Server Actions e rotas de API chamam só a fachada, por `getFacade()`.

## 2. Diagrama de classes de projeto

### Estado atual: Sprint 6

O diagrama está dividido em partes: a visão geral com a fachada (2.1), o módulo de usuários com a autenticação (2.2), o módulo de pacientes (2.3) e os padrões que cruzam módulos (2.4 em diante). Uma classe que aparece em mais de uma parte é a mesma.

#### 2.1 Visão geral: fronteiras, fachada e repositórios

```mermaid
classDiagram
    direction LR

    namespace ui {
        class pages {
            <<Server Components e Server Actions>>
            login, setup, início, users, patients
        }
        class apiRoutes {
            <<route handlers>>
            api users, api patients, api auth
        }
        class session {
            <<module>>
            +getCurrentUser() Promise~User~
            +requireUser() Promise~User~
            +getRequestUser(request) Promise~User~
            +startSession(user) void
            +endSession() void
        }
    }
    namespace business {
        class FacadeSingletonController {
            <<Facade, Singleton, Client>>
            -Promise~FacadeSingletonController~ instance$
            -CommandInvoker invoker
            -PatientUpdateHistory patientUpdates
            -UserController users
            -AuthenticationController authentication
            -PatientController patients
            -FacadeSingletonController(repositories, logger)
            +getInstance(loadRepositories, logger) Promise~FacadeSingletonController~$
            +generateAccessReport(actor, input, labels) Promise~ReportFile~
            +signIn(credentials) Promise~User~
            +findUser(id) Promise~User~
            +hasUsers() Promise~boolean~
            +createFirstAdministrator(newUser) Promise~User~
            +addUser(actor, newUser) Promise~User~
            +listUsers(actor) Promise~User[]~
            +addPatient(actor, input) Promise~Patient~
            +updatePatient(actor, id, input) Promise~Patient~
            +undoPatientUpdate(actor, id) Promise~Patient~
            +canUndoPatientUpdate(actor, id) Promise~boolean~
            +deactivatePatient(actor, id) Promise~Patient~
            +reactivatePatient(actor, id) Promise~Patient~
            +getPatient(actor, id) Promise~Patient~
            +searchPatients(actor, search) Promise~Patient[]~
            +countRegisteredEntities(actor) Promise~RegisteredEntityCounts~
            -executeAs(actor, permission, command) Promise~Result~
        }
        class Repositories {
            <<type>>
            +UserRepository users
            +PatientRepository patients
            +AccessRecordRepository accesses
        }
        class RegisteredEntityCounts {
            <<type>>
            +number users
            +number patients
        }
        class permissions {
            <<module>>
            +hasPermission(role, permission) boolean
        }
        class Permission {
            <<enumeration>>
            MANAGE_USERS
            MANAGE_PATIENTS
            GENERATE_ACCESS_REPORTS
        }
        class AccessDeniedError {
            <<exception>>
            ACCESS_DENIED
        }
        class UserController
        class AuthenticationController
        class PatientController
        class CommandInvoker {
            <<Invoker>>
        }
        class AuthorizedCommand {
            <<Proxy>>
        }
        class AccessRecordRepository {
            <<interface>>
            +add(record) Promise~void~
            +list() Promise~AccessRecord[]~
        }
        class UserRepository {
            <<interface>>
        }
        class PatientRepository {
            <<interface>>
        }
    }
    namespace infra {
        class facade {
            <<module>>
            +getFacade() Promise~FacadeSingletonController~
        }
        class storageMechanism {
            <<module>>
            +readStorageMechanism(value) StorageMechanism
        }
        class RepositoryFactory {
            <<interface, Abstract Factory>>
            +createUserRepository() UserRepository
            +createPatientRepository() PatientRepository
            +createAccessRecordRepository() AccessRecordRepository
        }
        class InMemoryRepositoryFactory
        class SqliteRepositoryFactory
        class repositoryFactory {
            <<module>>
            +createRepositoryFactory(mechanism) Promise~RepositoryFactory~
            +getRepositories() Promise~Repositories~
        }
        class InMemoryAccessRecordRepository
        class SqliteAccessRecordRepository
        class InMemoryUserRepository
        class SqliteUserRepository
        class InMemoryPatientRepository
        class SqlitePatientRepository
    }

    pages ..> facade : getFacade
    apiRoutes ..> facade : getFacade
    pages ..> session : usuário da sessão
    apiRoutes ..> session : usuário da requisição
    session ..> facade : findUser
    facade ..> FacadeSingletonController : getInstance
    facade ..> repositoryFactory : getRepositories
    repositoryFactory ..> storageMechanism : STORAGE (uma vez)
    repositoryFactory ..> RepositoryFactory : monta a família
    repositoryFactory ..> InMemoryRepositoryFactory : seleciona se memory
    repositoryFactory ..> SqliteRepositoryFactory : seleciona se sqlite
    RepositoryFactory <|.. InMemoryRepositoryFactory
    RepositoryFactory <|.. SqliteRepositoryFactory
    InMemoryRepositoryFactory ..> InMemoryUserRepository : cria
    InMemoryRepositoryFactory ..> InMemoryPatientRepository : cria
    InMemoryRepositoryFactory ..> InMemoryAccessRecordRepository : cria
    SqliteRepositoryFactory ..> SqliteAccessRecordRepository : cria
    AccessRecordRepository <|.. InMemoryAccessRecordRepository
    AccessRecordRepository <|.. SqliteAccessRecordRepository
    AuthenticationController --> AccessRecordRepository : persiste acesso
    SqliteRepositoryFactory ..> SqliteUserRepository : cria
    SqliteRepositoryFactory ..> SqlitePatientRepository : cria
    FacadeSingletonController ..> Repositories : recebe
    FacadeSingletonController --> UserController
    FacadeSingletonController --> AuthenticationController
    FacadeSingletonController --> PatientController
    FacadeSingletonController ..> AuthorizedCommand : protege os comandos (ver 2.6)
    AuthorizedCommand ..> permissions : verifica o papel
    AuthorizedCommand ..> AccessDeniedError : lança
    FacadeSingletonController ..> RegisteredEntityCounts : retorna
    FacadeSingletonController *-- CommandInvoker : executa cada operação (ver 2.4)
    permissions --> Permission
    UserController --> UserRepository
    AuthenticationController --> UserRepository
    PatientController --> PatientRepository
    UserRepository <|.. InMemoryUserRepository
    UserRepository <|.. SqliteUserRepository
    PatientRepository <|.. InMemoryPatientRepository
    PatientRepository <|.. SqlitePatientRepository
```

#### 2.2 Usuários e autenticação

```mermaid
classDiagram
    direction LR

    namespace business {
        class User {
            +number id
            +string name
            +string email
            +string login
            +Role role
        }
        class NewUser {
            +string name
            +string email
            +string login
            +string password
            +Role role
        }
        class Role {
            <<enumeration>>
            ADMIN
            RECEPTIONIST
            DOCTOR
            PATIENT
        }
        class UserController {
            -UserRepository repository
            +add(newUser: NewUser) Promise~User~
            +addFirstAdministrator(newUser) Promise~User~
            +hasUsers() Promise~boolean~
            +list() Promise~User[]~
            +findById(id) Promise~User~
            +count() Promise~number~
        }
        class AuthenticationController {
            -UserRepository repository
            -SignInObserver[] observers
            +subscribe(observer) void
            +signIn(credentials: SignInCredentials) Promise~User~
        }
        class UserRepository {
            <<interface>>
            +add(record: NewUserRecord) Promise~User~
            +list() Promise~User[]~
            +findById(id) Promise~User~
            +findCredentials(lookup) Promise~UserCredentials~
            +count() Promise~number~
        }
        class rules {
            <<module>>
            +normalizeEmail(email) string
            +validateRole(role) void
            +validateLogin(login) void
            +validatePassword(password, login, email) void
        }
        class password {
            <<module>>
            +hashPassword(password) Promise~string~
            +verifyPassword(password, hash) Promise~boolean~
        }
        class UserValidationError {
            <<abstract exception>>
            +UserValidationErrorCode code
        }
        class InvalidLoginError {
            <<exception>>
            LOGIN_EMPTY
            LOGIN_TOO_LONG
            LOGIN_HAS_NUMBERS
        }
        class InvalidPasswordError {
            <<exception>>
            PASSWORD_TOO_SHORT
            PASSWORD_TOO_LONG
            PASSWORD_EQUALS_LOGIN
            PASSWORD_EQUALS_EMAIL
            PASSWORD_TOO_FEW_CHARACTER_TYPES
        }
        class InvalidRoleError {
            <<exception>>
            INVALID_ROLE
        }
        class DuplicateUserError {
            <<exception>>
            EMAIL_ALREADY_REGISTERED
            LOGIN_ALREADY_REGISTERED
        }
        class FirstAdministratorExistsError {
            <<exception>>
            FIRST_ADMINISTRATOR_EXISTS
        }
        class SignInError {
            <<abstract exception>>
            +SignInErrorCode code
        }
        class InvalidSignInIdentifierError {
            <<exception>>
            SIGN_IN_IDENTIFIER_EMPTY
        }
        class InvalidSignInPasswordError {
            <<exception>>
            SIGN_IN_PASSWORD_EMPTY
        }
        class IncorrectCredentialsError {
            <<exception>>
            CREDENTIALS_INCORRECT
        }
        class UserPersistenceError {
            <<exception>>
        }
    }
    namespace infra {
        class InMemoryUserRepository {
            -StoredUser[] storedUsers
            -number nextId
        }
        class SqliteUserRepository {
            -Database database
            -accessStorage(operation) T
        }
        class RepositoryFactory {
            <<interface, Abstract Factory>>
            +createUserRepository() UserRepository
        }
        class sessionToken {
            <<module>>
            +createSessionToken(claims, secret) Promise~SessionToken~
            +readSessionToken(token, secret) Promise~SessionClaims~
        }
        class users {
            <<table>>
            id integer PK
            name text
            email text unique
            login text unique
            password_hash text
            role text
        }
    }

    UserController --> UserRepository
    UserController ..> NewUser : recebe
    UserController ..> rules : valida com
    UserController ..> password : gera hash com
    UserController ..> FirstAdministratorExistsError : lança
    AuthenticationController --> UserRepository
    AuthenticationController ..> password : verifica com
    AuthenticationController ..> SignInError : lança
    UserRepository ..> User : retorna
    User --> Role
    UserValidationError <|-- InvalidLoginError
    UserValidationError <|-- InvalidPasswordError
    UserValidationError <|-- InvalidRoleError
    UserValidationError <|-- DuplicateUserError
    SignInError <|-- InvalidSignInIdentifierError
    SignInError <|-- InvalidSignInPasswordError
    SignInError <|-- IncorrectCredentialsError
    UserRepository <|.. InMemoryUserRepository
    UserRepository <|.. SqliteUserRepository
    SqliteUserRepository ..> UserPersistenceError : converte falhas do banco
    SqliteUserRepository ..> users : lê e grava
    RepositoryFactory ..> UserRepository : cria (ver visão geral)
```

O login (RF06) procura o usuário pelo login exato ou pelo e-mail normalizado (`findCredentials`) e compara a senha com o hash em tempo constante (`verifyPassword`). Login inexistente e senha errada dão o mesmo erro, `IncorrectCredentialsError`, e um login inexistente também passa pelo scrypt, para que o tempo de resposta não revele quem está cadastrado. A sessão é um JWT assinado num cookie `httpOnly`, com o id e o login do usuário e validade de 8 horas; a cada requisição o usuário é lido de novo pela fachada ([ADR-0008](07-arquitetura/adr/0008-sessao-em-cookie-assinado.md)).

#### 2.3 Pacientes

```mermaid
classDiagram
    direction LR

    namespace business {
        class Patient {
            +number id
            +string name
            +string cpf
            +string birthDate
            +Gender gender
            +string phone
            +string email
            +string address
            +LegalBasis legalBasis
            +boolean active
            +number createdBy
        }
        class PatientInput {
            <<type>>
            textos digitados no formulário
        }
        class PatientSearch {
            <<type>>
            +string text
            +PatientStatusFilter status
        }
        class Gender {
            <<enumeration>>
            MALE
            FEMALE
            OTHER
            UNKNOWN
        }
        class LegalBasis {
            <<enumeration>>
            CONSENT
            HEALTH_PROTECTION
            LEGAL_OBLIGATION
            LIFE_PROTECTION
        }
        class PatientController {
            -PatientRepository repository
            -now() Date
            +add(input, createdBy) Promise~Patient~
            +update(id, input) Promise~Patient~
            +deactivate(id) Promise~Patient~
            +reactivate(id) Promise~Patient~
            +get(id) Promise~Patient~
            +search(search: PatientSearch) Promise~Patient[]~
            +count() Promise~number~
        }
        class PatientRepository {
            <<interface>>
            +add(record: NewPatientRecord) Promise~Patient~
            +update(id, data: PatientData) Promise~Patient~
            +setActive(id, active) Promise~Patient~
            +findById(id) Promise~Patient~
            +list(criteria: PatientCriteria) Promise~Patient[]~
            +count() Promise~number~
        }
        class PatientSearchStrategy {
            <<interface, Strategy>>
        }
        class patientRules {
            <<module>>
            +normalizePatientInput(input, today) PatientData
            +normalizeCpf(cpf) string
            +validateBirthDate(date, today) string
            +normalizePhone(phone) string
            +toSearchKey(text) string
        }
        class PatientValidationError {
            <<abstract exception>>
            +PatientValidationErrorCode code
        }
        class InvalidPatientNameError {
            <<exception>>
            PATIENT_NAME_EMPTY
            PATIENT_NAME_TOO_LONG
        }
        class InvalidCpfError {
            <<exception>>
            CPF_EMPTY
            CPF_WRONG_LENGTH
            CPF_INVALID
        }
        class InvalidBirthDateError {
            <<exception>>
            BIRTH_DATE_EMPTY
            BIRTH_DATE_INVALID
            BIRTH_DATE_IN_FUTURE
        }
        class InvalidGenderError {
            <<exception>>
            GENDER_INVALID
        }
        class InvalidPhoneError {
            <<exception>>
            PHONE_EMPTY
            PHONE_INVALID
        }
        class InvalidPatientEmailError {
            <<exception>>
            PATIENT_EMAIL_INVALID
        }
        class InvalidAddressError {
            <<exception>>
            ADDRESS_TOO_LONG
        }
        class InvalidLegalBasisError {
            <<exception>>
            LEGAL_BASIS_MISSING
            LEGAL_BASIS_INVALID
        }
        class DuplicatePatientError {
            <<exception>>
            CPF_ALREADY_REGISTERED
        }
        class PatientNotFoundError {
            <<exception>>
            PATIENT_NOT_FOUND
        }
        class PatientPersistenceError {
            <<exception>>
        }
        class User
    }
    namespace infra {
        class InMemoryPatientRepository {
            -Patient[] storedPatients
            -number nextId
        }
        class SqlitePatientRepository {
            -Database database
            -accessStorage(operation) T
        }
        class RepositoryFactory {
            <<interface, Abstract Factory>>
            +createPatientRepository() PatientRepository
        }
        class patients {
            <<table>>
            id integer PK
            name text
            search_name text indexed
            cpf text unique
            birth_date text
            gender text
            phone text
            email text null
            address text null
            legal_basis text
            active integer
            created_by integer FK users.id
        }
    }

    PatientController --> PatientRepository
    PatientController ..> PatientInput : recebe
    PatientController ..> patientRules : valida e normaliza com
    PatientController ..> PatientNotFoundError : lança
    PatientController ..> PatientSearchStrategy : busca com (ver 2.7)
    Patient --> Gender
    Patient --> LegalBasis
    Patient "*" --> "1" User : cadastrado por
    patientRules ..> PatientValidationError : lança
    PatientValidationError <|-- InvalidPatientNameError
    PatientValidationError <|-- InvalidCpfError
    PatientValidationError <|-- InvalidBirthDateError
    PatientValidationError <|-- InvalidGenderError
    PatientValidationError <|-- InvalidPhoneError
    PatientValidationError <|-- InvalidPatientEmailError
    PatientValidationError <|-- InvalidAddressError
    PatientValidationError <|-- InvalidLegalBasisError
    PatientValidationError <|-- DuplicatePatientError
    PatientRepository <|.. InMemoryPatientRepository
    PatientRepository <|.. SqlitePatientRepository
    InMemoryPatientRepository ..> DuplicatePatientError : lança
    SqlitePatientRepository ..> DuplicatePatientError : lança
    SqlitePatientRepository ..> PatientPersistenceError : converte falhas do banco
    SqlitePatientRepository ..> patients : lê e grava
    RepositoryFactory ..> PatientRepository : cria (ver visão geral)
```

O paciente guarda o CPF e o telefone só com os dígitos, e a coluna `search_name` guarda o nome em minúsculas e sem acentos (`toSearchKey`), usada na busca e na ordem alfabética (RF14). O repositório em RAM usa a mesma função, então os dois mecanismos devolvem a mesma lista. `Gender` segue o `AdministrativeGender` do FHIR R4 e `LegalBasis`, as bases legais da LGPD para dados de saúde (NF-PRI-01). A edição troca os dados, mas não muda a situação nem o autor (`createdBy`); a inativação só muda `active`, e não há exclusão (RF13).

#### 2.4 Command e Memento (Sprint 5)

Cada método da fachada cria um comando concreto, ligado ao seu receptor, e o executa pelo `CommandInvoker` ([ADR-0012](07-arquitetura/adr/0012-fachada-com-command.md)). A edição de paciente guarda um Memento antes de alterar os dados, e o desfazer o restaura ([ADR-0013](07-arquitetura/adr/0013-memento-para-desfazer-atualizacao.md)). A versão colorida por padrão está em [Diagrama de classes final (C4) e padrões](09-padroes-c4.md).

```mermaid
classDiagram
    direction LR

    namespace business {
        class FacadeSingletonController {
            <<Facade, Singleton, Client>>
            -CommandInvoker invoker
            -PatientUpdateHistory patientUpdates
            +updatePatient(actor, id, input) Promise~Patient~
            +undoPatientUpdate(actor, id) Promise~Patient~
            +canUndoPatientUpdate(actor, id) Promise~boolean~
        }
        class Command~Result~ {
            <<interface, Command>>
            +execute() Promise~Result~
        }
        class CommandInvoker {
            <<Invoker>>
            +execute(command) Promise~Result~
        }
        class UpdatePatientCommand {
            <<ConcreteCommand>>
            -number id
            -PatientInput input
            +execute() Promise~Patient~
        }
        class UndoPatientUpdateCommand {
            <<ConcreteCommand>>
            -number id
            +execute() Promise~Patient~
        }
        class CanUndoPatientUpdateCommand {
            <<ConcreteCommand>>
            +execute() Promise~boolean~
        }
        class OtherCommands {
            <<ConcreteCommand>>
            SignIn, FindUser, HasUsers, CreateFirstAdministrator
            AddUser, ListUsers, AddPatient, GetPatient, SearchPatients
            DeactivatePatient, ReactivatePatient
            GenerateAccessReport, CountRegisteredEntities
        }
        class PatientController {
            <<Receiver, Originator>>
            +update(id, input) Promise~Patient~
            +createMemento(id) Promise~PatientMemento~
            +restore(memento) Promise~Patient~
        }
        class PatientMemento {
            <<Memento>>
            +number patientId
            -Readonly~PatientData~ state
            +getState() Readonly~PatientData~
        }
        class PatientUpdateHistory {
            <<Caretaker>>
            -Map~number, PatientMemento[]~ stacks
            +push(memento) void
            +peek(patientId) PatientMemento
            +pop(patientId) PatientMemento
            +has(patientId) boolean
        }
        class NoUpdateToUndoError {
            <<exception>>
            NO_UPDATE_TO_UNDO
        }
    }

    FacadeSingletonController *-- CommandInvoker
    FacadeSingletonController *-- PatientUpdateHistory
    FacadeSingletonController ..> Command : cria
    CommandInvoker ..> Command : execute
    Command <|.. UpdatePatientCommand
    Command <|.. UndoPatientUpdateCommand
    Command <|.. CanUndoPatientUpdateCommand
    Command <|.. OtherCommands
    UpdatePatientCommand --> PatientController : createMemento e update
    UpdatePatientCommand --> PatientUpdateHistory : push após sucesso
    UndoPatientUpdateCommand --> PatientController : restore
    UndoPatientUpdateCommand --> PatientUpdateHistory : peek e pop
    UndoPatientUpdateCommand ..> NoUpdateToUndoError : lança
    CanUndoPatientUpdateCommand --> PatientUpdateHistory : has
    OtherCommands --> PatientController : Receiver
    PatientController ..> PatientMemento : cria e lê
    PatientUpdateHistory o-- PatientMemento
```

Os outros receptores de `OtherCommands` são `UserController`, `AuthenticationController` e `createAccessReport` (Template Method). A fachada envolve o comando num `AuthorizedCommand`, que verifica o papel antes de executá-lo (seção 2.6). A tela `/patients/<id>` mostra "Desfazer última alteração" quando `canUndoPatientUpdate` é verdadeiro e chama a Server Action `undoPatientUpdate`; a API é `POST /api/patients/<id>/undo`.

#### 2.5 Observer na autenticação (Sprint 6)

O controle de autenticação confere a senha e avisa os observadores inscritos pela fachada, um de cada vez e na ordem de inscrição ([ADR-0014](07-arquitetura/adr/0014-observer-de-autenticacao.md)).

```mermaid
classDiagram
    direction LR

    namespace business {
        class FacadeSingletonController {
            <<Client>>
        }
        class AuthenticationController {
            <<Subject>>
            -SignInObserver[] observers
            +subscribe(observer) void
            +signIn(credentials) Promise~User~
            -notify(event) Promise~void~
        }
        class SignInObserver {
            <<interface, Observer>>
            +onSignIn(event) Promise~void~
        }
        class SignInEvent {
            <<type>>
            +number userId
            +string occurredAt
        }
        class AccessRecordObserver {
            <<ConcreteObserver>>
            +onSignIn(event) Promise~void~
        }
        class AccessLogObserver {
            <<ConcreteObserver>>
            +onSignIn(event) Promise~void~
        }
        class AccessRecordRepository {
            <<interface>>
        }
        class AccessLogger {
            <<interface, Target>>
        }
    }

    FacadeSingletonController ..> AuthenticationController : subscribe
    FacadeSingletonController ..> AccessRecordObserver : 1º a ser inscrito
    FacadeSingletonController ..> AccessLogObserver : 2º a ser inscrito
    AuthenticationController o-- SignInObserver : notifica em ordem
    AuthenticationController ..> SignInEvent : cria
    SignInObserver <|.. AccessRecordObserver
    SignInObserver <|.. AccessLogObserver
    AccessRecordObserver --> AccessRecordRepository : grava (falha recusa o login)
    AccessLogObserver --> AccessLogger : registra (falha é ignorada)
```

#### 2.6 Proxy de autorização (Sprint 6)

Os comandos executados em nome de um usuário chegam ao `CommandInvoker` dentro de um `AuthorizedCommand`, que só executa o comando real se o papel tiver a permissão ([ADR-0015](07-arquitetura/adr/0015-proxy-de-autorizacao.md)). Este Proxy não tem relação com `src/proxy.ts`, o interceptador de requisições do Next.js.

```mermaid
classDiagram
    direction LR

    namespace business {
        class FacadeSingletonController {
            -executeAs(actor, permission, command) Promise~Result~
        }
        class CommandInvoker {
            <<Client>>
            +execute(command) Promise~Result~
        }
        class Command~Result~ {
            <<interface, Subject>>
            +execute() Promise~Result~
        }
        class AuthorizedCommand~Result~ {
            <<Proxy>>
            -Command~Result~ command
            -User actor
            -Permission permission
            +execute() Promise~Result~
        }
        class ConcreteCommands {
            <<RealSubject>>
            AddUser, ListUsers, AddPatient, UpdatePatient
            UndoPatientUpdate, CanUndoPatientUpdate
            DeactivatePatient, ReactivatePatient
            GetPatient, SearchPatients, GenerateAccessReport
            +execute() Promise~Result~
        }
        class permissions {
            <<module>>
            +hasPermission(role, permission) boolean
        }
        class AccessDeniedError {
            <<exception>>
            ACCESS_DENIED
        }
    }

    FacadeSingletonController ..> AuthorizedCommand : cria em executeAs
    FacadeSingletonController *-- CommandInvoker
    CommandInvoker ..> Command : execute
    Command <|.. AuthorizedCommand
    Command <|.. ConcreteCommands
    AuthorizedCommand o-- Command : comando real
    AuthorizedCommand ..> permissions : verifica o papel
    AuthorizedCommand ..> AccessDeniedError : lança sem executar o comando
```

#### 2.7 Strategy na busca de pacientes (Sprint 6)

O texto digitado decide a estratégia de busca (RF14): vazio lista todos, dígitos procuram um CPF e o restante procura um nome ([ADR-0016](07-arquitetura/adr/0016-strategy-de-busca-de-pacientes.md)).

```mermaid
classDiagram
    direction LR

    namespace business {
        class PatientController {
            <<Context>>
            +search(search) Promise~Patient[]~
        }
        class selectPatientSearch {
            <<function>>
            +selectPatientSearch(text) PatientSearchStrategy
        }
        class PatientSearchStrategy {
            <<interface, Strategy>>
            +accepts(text) boolean
            +toFilter(text) PatientFilter
        }
        class AllPatientsSearch {
            <<ConcreteStrategy>>
            sem filtro
        }
        class CpfPatientSearch {
            <<ConcreteStrategy>>
            cpfContains
        }
        class NamePatientSearch {
            <<ConcreteStrategy, padrão>>
            nameContains
        }
        class PatientRepository {
            <<interface>>
            +list(criteria) Promise~Patient[]~
        }
    }

    PatientController ..> selectPatientSearch : escolhe pelo texto
    PatientController ..> PatientSearchStrategy : toFilter
    PatientController --> PatientRepository : list com filtro e situação
    selectPatientSearch ..> PatientSearchStrategy : devolve
    PatientSearchStrategy <|.. AllPatientsSearch
    PatientSearchStrategy <|.. CpfPatientSearch
    PatientSearchStrategy <|.. NamePatientSearch
```

### Os dois mecanismos de persistência

Os controles dependem só das interfaces `UserRepository`, `PatientRepository` e `AccessRecordRepository`. A variável `STORAGE`, lida uma única vez por `getRepositories`, seleciona uma implementação de `RepositoryFactory`: `InMemoryRepositoryFactory` ou `SqliteRepositoryFactory`. Essa Abstract Factory cria os três produtos da mesma família. As coleções em RAM e o histórico de desfazer ficam em `globalThis` (`getProcessState`), porque o Next.js executa uma cópia dos módulos para as telas e outra para a API ([ADR-0017](07-arquitetura/adr/0017-estado-unico-por-processo.md)); a fábrica SQLite recebe uma conexão compartilhada pelos três repositórios (NF-MAN-01, [ADR-0009](07-arquitetura/adr/0009-fabrica-abstrata-de-repositorios.md)):

| `STORAGE` | Implementações | Comportamento |
|---|---|---|
| `memory` | `InMemoryUserRepository`, `InMemoryPatientRepository`, `InMemoryAccessRecordRepository` | Coleções em RAM; os dados somem quando o processo termina |
| `sqlite` | `SqliteUserRepository`, `SqlitePatientRepository`, `SqliteAccessRecordRepository` | Tabelas `users`, `patients` e `access_records` no banco da `DATABASE_URL` (arquivo local ou Turso); os dados sobrevivem ao reinício |

As implementações de cada entidade passam pelos mesmos testes de contrato (`user-repository.contract.test.ts`, `patient-repository.contract.test.ts`). Falhas do banco são capturadas em `accessStorage` e convertidas em `UserPersistenceError` ou `PatientPersistenceError` (NF-CON-01). E-mail, login e CPF repetidos são barrados pelos índices únicos, inclusive em cadastros simultâneos. As regras lançam uma exceção por campo, e cada caso tem um código próprio; a interface mostra a mensagem desse código no idioma do usuário (`<capacidade>.errors.<código>` em `messages/`).

## 3. Padrões de projeto utilizados

O diagrama final com todos os padrões, identificados por cores, e a descrição de cada um estão em [Diagrama de classes final (C4) e padrões](09-padroes-c4.md). Esta tabela é o resumo; cada padrão também tem um ADR.

| Padrão | Sprint | Classes participantes (papel no padrão) | Problema que resolve no projeto | ADR |
|---|---|---|---|---|
| Singleton | S3 | `FacadeSingletonController` (singleton: construtor privado, campo estático `instance`, `getInstance`) | Os controles e os repositórios são montados uma única vez por cópia do módulo; telas e API compartilham os mesmos dados | [ADR-0007](07-arquitetura/adr/0007-fachada-unica.md), [ADR-0017](07-arquitetura/adr/0017-estado-unico-por-processo.md) |
| Facade | S3 | `FacadeSingletonController` (fachada); `UserController`, `AuthenticationController`, `PatientController` (subsistema); páginas, Server Actions e rotas de API (clientes) | As fronteiras chamam um só objeto, com um método por caso de uso, e a verificação do papel (NF-SEG-02) fica num só lugar; `countRegisteredEntities` informa quantas entidades estão cadastradas | [ADR-0007](07-arquitetura/adr/0007-fachada-unica.md) |
| Repository | S4 | `UserRepository`, `PatientRepository`, `AccessRecordRepository` (contratos); `InMemoryUserRepository`, `SqliteUserRepository`, `InMemoryPatientRepository`, `SqlitePatientRepository`, `InMemoryAccessRecordRepository`, `SqliteAccessRecordRepository` (implementações) | Os controles dependem dos contratos de negócio, sem conhecer o armazenamento | [ADR-0006](07-arquitetura/adr/0006-repositorio-de-usuarios.md), [ADR-0009](07-arquitetura/adr/0009-fabrica-abstrata-de-repositorios.md) |
| Abstract Factory | S4 | `RepositoryFactory` (fábrica abstrata); `InMemoryRepositoryFactory`, `SqliteRepositoryFactory` (fábricas concretas); `UserRepository`, `PatientRepository`, `AccessRecordRepository` (produtos abstratos) | Cria uma família de repositórios compatíveis, selecionada uma vez por `STORAGE` | [ADR-0009](07-arquitetura/adr/0009-fabrica-abstrata-de-repositorios.md) |
| Adapter | S4 | `AccessLogObserver` (cliente); `AccessLogger` (Target); `PinoAccessLogger` (Adapter); `Logger` do Pino (Adaptee) | Traduz eventos de autenticação para log JSON sem acoplar business à biblioteca | [ADR-0010](07-arquitetura/adr/0010-adapter-de-log-de-acessos.md) |
| Template Method | S4 | `AccessReportTemplate.generate` (Template Method), `render` (operação abstrata), `HtmlAccessReport` e `CsvAccessReport` (subclasses) | Reutiliza validação, filtragem e agregação de acessos em formatos diferentes | [ADR-0011](07-arquitetura/adr/0011-template-method-de-relatorios.md) |
| Command | S5 | `Command<Result>` (Command); `UpdatePatientCommand`, `UndoPatientUpdateCommand` e um comando por operação da fachada (ConcreteCommand); `CommandInvoker` (Invoker); `UserController`, `AuthenticationController`, `PatientController`, `createAccessReport` (Receiver); `FacadeSingletonController` (Client) | Cada operação da fachada vira um objeto executado de forma uniforme por um Invoker, e a edição de paciente pode guardar o estado para o desfazer | [ADR-0012](07-arquitetura/adr/0012-fachada-com-command.md) |
| Memento | S5 | `PatientController` (Originator); `PatientMemento` (Memento); `PatientUpdateHistory` (Caretaker) | Desfazer a última alteração do paciente (RF19) sem expor o estado fora do Originator | [ADR-0013](07-arquitetura/adr/0013-memento-para-desfazer-atualizacao.md) |
| Observer | S6 | `AuthenticationController` (Subject); `SignInObserver` (Observer); `AccessRecordObserver`, `AccessLogObserver` (ConcreteObserver); `SignInEvent` (evento) | Gravar o acesso (RF17) e emitir o log (NF-SEG-04) após o login, sem que a autenticação conheça quem reage a ela | [ADR-0014](07-arquitetura/adr/0014-observer-de-autenticacao.md) |
| Proxy | S6 | `Command<Result>` (Subject); `AuthorizedCommand` (Proxy de proteção); os comandos executados em nome de um usuário (RealSubject); `CommandInvoker` (Client) | Só executar a operação se o papel do usuário tiver a permissão (NF-SEG-02), sem repetir a verificação em cada método da fachada | [ADR-0015](07-arquitetura/adr/0015-proxy-de-autorizacao.md) |
| Strategy | S6 | `PatientController` (Context); `PatientSearchStrategy` (Strategy); `AllPatientsSearch`, `CpfPatientSearch`, `NamePatientSearch` (ConcreteStrategy) | Escolher como buscar pacientes pelo texto digitado (RF14), sem condicionais no controle | [ADR-0016](07-arquitetura/adr/0016-strategy-de-busca-de-pacientes.md) |

### Adapter de log de autenticação

```mermaid
classDiagram
    namespace business {
        class AccessLogObserver
        class AccessLogger {
            <<interface, Target>>
            +recordSignIn(userId) void
        }
    }
    namespace infra {
        class PinoAccessLogger {
            <<Adapter>>
            -Logger logger
            +recordSignIn(userId) void
        }
    }
    namespace pino {
        class Logger {
            <<Adaptee>>
            +info(object) void
        }
    }
    AccessLogObserver --> AccessLogger : usa após o acesso ser gravado
    AccessLogger <|.. PinoAccessLogger
    PinoAccessLogger --> Logger : adapta para info
```

A montagem em `infra/facade.ts` injeta o Adapter pela fachada, que o entrega a `AccessLogObserver` (seção 2.5). O observador transmite somente o ID do usuário; o Adapter produz `USER_SIGNED_IN` e Pino acrescenta o horário. O log vai para stdout e não garante persistência para relatórios. Falhas síncronas de emissão não recusam credenciais válidas (NF-SEG-04, [ADR-0010](07-arquitetura/adr/0010-adapter-de-log-de-acessos.md)).

## Relatórios de acesso — Template Method

`modules/access-reports/` contém o algoritmo comum e os formatos HTML/CSV. A fachada recebe período, formato e textos traduzidos e autoriza `GENERATE_ACCESS_REPORTS` apenas para ADMIN. O intervalo UTC é `[início, fim)`; datas `YYYY-MM-DD` representam meia-noite UTC e timestamps aceitos terminam em `Z`. Repetições contam separadamente, usuários sem acessos no período não aparecem, e o último acesso é o máximo cronológico. O algoritmo consulta somente os registros de acesso, sem credenciais ou dados de pacientes. A tela `/access-reports` possui campos de início/fim UTC e formato, exibidos apenas ao Administrador. A API `GET /api/access-reports` chama exclusivamente a fachada e resolve o idioma com `resolveRequestLocale` por `translatorFor`. O anexo usa MIME do formato, nome fixo, `Cache-Control: private, no-store` e textos traduzidos. Falhas são JSON `{ error: { code, message } }`, com status 400/401/403/503.
