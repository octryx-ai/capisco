# Getting started

From an empty checkout to a first page with data and a button that runs a workflow. Capisco ships empty: no data
sources, pages or workflows of its own.

## 1. Run it

You need Docker, Java 25 and Node.js 22 or newer.

```bash
git clone https://github.com/octryx-ai/capisco.git && cd capisco

# Database: PostgreSQL 16 on 127.0.0.1:5432 (CAPISCO_DB_PORT for another port)
docker compose up -d db

# Backend on http://localhost:8081
cd backend
cp .env.example .env
# fill in .env:
#   JWT_SECRET=<output of: openssl rand -base64 64 | tr -d '\n'>
#   JASYPT_ENCRYPTOR_PASSWORD=<output of: openssl rand -hex 16>   (keep it: it decrypts stored secrets)
#   SPRING_DATASOURCE_PASSWORD=capisco
./gradlew bootRun

# Frontend on http://localhost:3000 (second terminal)
cd frontend
npm ci --legacy-peer-deps
REACT_APP_BACKEND_URL=http://localhost:8081 npm run dev
```

The backend reads `backend/.env` when started from the `backend` directory; environment variables of the same name
win. Every variable is listed in [Configuration](configuration.md).

Until the start-up work is done (administrator, module tables, module registration) the API answers 503 "still
starting"; the readiness probe turns ready at the same moment.

## 2. First sign-in

On the first start the backend creates the administrator `admin` with a random password and prints it once to the
log ("Default administrator 'admin' created with a generated initial password"); `APP_ADMIN_INITIAL_PASSWORD` set
before the first start chooses it. Open <http://localhost:3000>, sign in as `admin`, and set a new password of at
least 12 characters - Capisco asks before anything else opens.

## 3. A data source

Data Management → Datasources (`/data-management/datasources`): add your database (JDBC URL, user, password) and
**Test Connection**. Use a database user that may only read unless workflows are meant to write through this source;
pages and datasets read on a read-only connection anyway, but the user is the boundary that does not depend on
Capisco. See [Security model](security.md#data-sources).

![The data sources of an installation](images/getting-started/datasources.webp)

## 4. A dataset

Data Management → Datasets (`/data-management/datasets`): a dataset is a named query (or table) on a data source,
with its columns, types and metrics. Pages and the ontology read through datasets; access lists on a dataset decide
which groups may read it.

## 5. A page

App Builder (`/appbuilder`): create an application and a page in it. In the page editor:

1. Add a **page query** on your dataset (SQL, with `${param.x}` page parameters and `${filter.x}` filter values as
   escaped values; see [Page queries](page-queries.md)).
2. Drop a widget - a table, a chart, a KPI tile - and bind it to the query.
3. **Publish** the page. Viewers see the published version; the draft stays yours until then.

## 6. A workflow behind a button

Workflows → **Create** (`/workflows/create`): a start node, an SQL node on a data source that may write, and a
response node. Publish it and switch it active. Back on the page, add a **button** whose action runs the workflow; it
can ask for values first and pass page parameters. Buttons never run code of their own: every action is a workflow.
See [Workflows](workflows.md).

## 7. A workspace

A workspace owns what a team builds: applications, pages, workflows, datasets, its ontology, snippets and service
targets. Create one, add owners and builders, and move your application into it; everyone else sees only what is
shared with them. See [Workspaces](workspaces.md).

## Next

- Full examples to install and study: the demo packs (a plant control room, retail analysis, a digital-banking back
  office) in
  [capisco-demo-packs](https://github.com/octryx-ai/capisco-demo-packs), each with a page-by-page tour.
- [Ontology](ontology.md): business objects on top of your datasets, with object pages and record fields.
- [Staging](staging.md): move what you built to another installation.
