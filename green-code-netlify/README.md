# GREEN CODE — edição Netlify

Esta edição usa:
- Frontend estático em `public/`
- Backend Express como Netlify Function
- PostgreSQL persistente
- Avaliação real de projetos via API de IA, quando configurada
- Migração SQL versionada para Netlify Database

## Escolha do banco

**Netlify Database:** integrado à Netlify, mas disponível somente em planos baseados em créditos. Ao instalar `@netlify/database`, a Netlify pode provisionar o banco e disponibilizar `NETLIFY_DB_URL`. A migração em `netlify/database/migrations/` cria as tabelas automaticamente durante o deploy.

**PostgreSQL externo:** se seu plano não oferecer Netlify Database, use qualquer serviço PostgreSQL gerenciado. Crie as tabelas executando `database/schema.sql` no painel SQL do provedor e configure `DATABASE_URL` na Netlify. O código usa `NETLIFY_DB_URL` primeiro e `DATABASE_URL` como alternativa.

## 1. Preparar o projeto no computador

Requisitos: Node.js 20.12.2 ou superior.

```bash
npm install
```

Para desenvolvimento local, crie `.env` a partir de `.env.example` e configure `DATABASE_URL`. Depois:

```bash
npx netlify dev
```

O Netlify CLI mostra o endereço local. Não use o servidor estático simples: o comando `netlify dev` também encaminha `/api/*` para a Function.

## 2. Deploy pela Netlify

1. Extraia o ZIP.
2. Crie um repositório no GitHub e envie os arquivos.
3. Na Netlify, escolha **Add new site → Import an existing project**.
4. Conecte o repositório.
5. Configure:
   - Build command: `npm install`
   - Publish directory: `public`
   - Functions directory: `netlify/functions` (já configurado em `netlify.toml`)
6. Faça o deploy.

## 3. Configurar banco persistente

### Opção A — Netlify Database

1. Confirme que seu plano da Netlify oferece Database (planos baseados em créditos).
2. Na pasta do projeto, execute `npx netlify database init` para instalar a integração e concluir o provisionamento guiado. Esse comando adiciona a dependência necessária ao projeto.
3. Confirme no painel em **Data & Storage → Database** que o banco está ativo.
4. A Netlify disponibiliza `NETLIFY_DB_URL` para as Functions.
5. O arquivo `netlify/database/migrations/0001_create_green_code_tables.sql` define as tabelas. Não edite uma migração depois de aplicada; crie outra para alterações futuras.

### Opção B — PostgreSQL externo

1. Crie um banco PostgreSQL gerenciado em um provedor de sua escolha.
2. Abra o editor SQL desse banco e execute o conteúdo de `database/schema.sql` uma única vez.
3. Na Netlify, abra **Site configuration → Environment variables**.
4. Adicione `DATABASE_URL` com a URL de conexão PostgreSQL fornecida pelo provedor.
5. Salve e faça um novo deploy.

A URL do banco é secreta. Nunca a coloque no frontend, em `public/`, nem no GitHub.

## 4. Configurar avaliação por IA (opcional)

Na Netlify, em **Site configuration → Environment variables**, adicione:
- `OPENAI_API_KEY`: sua chave secreta
- `OPENAI_MODEL`: `gpt-4o-mini` (ou um modelo habilitado para sua chave)

A chave é lida somente pelo backend. Não cole a chave em `public/app.js`.

## 5. Testar a publicação

Depois do deploy, abra:
- `/api/health` — deve responder `{"ok":true,"database":"connected"}`.
- `/api/dashboard` — deve retornar metas, registros e projetos.

Teste: registrar um dia, atualizar a página e confirmar que o registro continua salvo; editar a meta; criar, editar e excluir um projeto. A avaliação por IA depende da chave configurada.

## Estrutura

```text
green-code-netlify/
├── public/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── netlify/
│   ├── functions/api.js
│   └── database/migrations/0001_create_green_code_tables.sql
├── database/schema.sql
├── netlify.toml
├── package.json
├── .env.example
└── README.md
```

## Notas

- As Functions são executadas sob demanda; não dependem de um servidor Node permanentemente ligado.
- O banco PostgreSQL mantém os dados fora do armazenamento temporário das Functions.
- A sequência de estudos e os totais são calculados com base nos registros salvos.
- Faça backups periódicos do banco.
