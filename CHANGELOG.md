# Changelog

## v0.0.1

First public release: an empty Capisco - the framework without any pages, data sources or workflows of its own.

- App Builder: pages from widgets (tables, charts, forms, maps, graphs, timelines and more), page queries, page
  parameters, windows over a page, versions with draft and publish.
- Workflows: visual editor, versions, test runs, approvals, schedules and queue triggers.
- Data: data sources (JDBC, key-value, queues), datasets with columns and metrics, schema modelling, a read-only
  workbench and a query monitor.
- Administration: users, groups, roles, tenants, row-level access, applications and navigation, workspaces,
  languages and translations, banners, help pages, instance design, environment values, business calendars.
- Staging: move a configuration between installations as a reviewed ZIP.
- Assistant: an optional chat assistant through an OpenAI-compatible gateway, shown only when the gateway answers.
- Modules: applications and connector types come from module jars built against `capisco-module-api`
  (`ConnectorProvider` via `ServiceLoader`); ready-made connectors live in the separate modules repository.
- English only: labels of providers, actions and connectors are English text or i18n keys resolved through the
  translation store; dates and numbers follow the UI language through Intl.
