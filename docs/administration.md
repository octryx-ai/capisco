# Administration

What administrators (role `ADMIN`) set up for an installation. A fresh Capisco has three menu sections for them -
**Development**, **System** and **Data Management**; **Menu management** (`/menu-management`) changes the
navigation, and any other page below can be added to it.

## People and access

| Page | Route | What |
| --- | --- | --- |
| Users | `/users` | accounts: roles, groups, tenants; set or reset a password (the user must change it at the next sign-in) |
| Groups | `/groups` | groups of users; dataset access lists grant reading to groups |
| Roles | `/roles` | the roles `ADMIN` and `USER` and the installation's app roles |
| ACL | `/acl-management` | dataset access lists, and a test of what rows a user would see |
| Tenants | `/tenants` | the tenant tree and its properties; rows are limited to a user's tenants |
| Authentication | `/auth-settings` | session length, lockout, registration, single sign-on providers (OpenID Connect) |

Sign-in rules, single sign-on and the sign-in proxy are explained in [Security model](security.md).

![Users, their roles and tenants](images/administration/users.webp)

## Building blocks of the installation

| Page | Route | What |
| --- | --- | --- |
| Applications | `/applications-management` | applications: start page, roles, active, order |
| App Builder | `/appbuilder` | applications' pages, custom widgets (`/appbuilder/custom-widgets`), forms (`/appbuilder/forms`), dialogs, the query library |
| Workflows | `/workflows` | workflows, action buttons (`/workflows/actions`), approvals (`/workflows/approvals`), the monitor (`/workflows/monitor`); see [Workflows](workflows.md) |
| Scripts | `/scripts` | registered scripts that workflow script nodes run |
| List Manager | `/list-manager` | reference lists and their entries per tenant |
| Business calendars | `/business-calendars` | working days, holidays, time zone and working hours; see [Service targets](service-targets.md) |
| Service connections | `/service-connections` | connections other services are called through; see [Connectors](connectors.md) |
| Environment values | `/environment-values` | `${NAME}` values that data sources and connections use in this installation |
| Messaging | `/system/messaging` | channels, mailboxes and triggers of modules; see [Mail setup](mail-setup.md) |
| Languages | `/language-management` | languages and translations of all texts |

## Data

Datasources, datasets, the workbench, the query monitor, schema modelling and housekeeping: see [Data](data.md).
The ontology of a workspace is edited from the workspace settings; see [Ontology](ontology.md).

## Operating

| Page | Route | What |
| --- | --- | --- |
| Staging | `/staging` | export and import of configurations, git targets; see [Staging](staging.md) |
| Audit log | `/audit-log` | who did what; see [Security model](security.md#audit) |
| Settings | `/settings` | each user's own language and time zone |
| Help | `/help` | help pages shown to users |

Settings of the server itself (database, secrets, egress policy, single sign-on details) are environment variables:
see [Configuration](configuration.md).

## Related

- [Workspaces](workspaces.md) - owners and builders administer their own workspace
- [Security model](security.md)
- [REST API](rest-api.md)
