# Capisco documentation

Capisco is an open-source framework for internal applications: pages from widgets on top of your own databases,
visual workflows for the work behind them, and users, roles, tenants and row-level access around it. It is
self-hosted and ships empty - you bring the data and build the applications. This is the documentation; every page
renders on GitHub as it is and works as a wiki page.

Capisco is an alpha (0.0.x): expect breaking changes, and do not run it with production data.

## Start here

- [Getting started](getting-started.md) - run it, sign in, a first data source, dataset, page, workflow and workspace
- [Glossary](glossary.md)

## Build

- [Workspaces](workspaces.md) - who owns what, members, Global objects
- [App Builder](app-builder.md) - applications, pages, versions, layout, filters, cross-filter, actions
- [Page queries, buttons and scripts](page-queries.md) - how pages read data and start workflows
- [Widgets](widgets.md) - every widget by family with all its properties: [basic](widgets-basic.md),
  [layout](widgets-layout.md), [navigation](widgets-navigation.md), [input](widgets-input.md), [data](widgets-data.md),
  [analytics](widgets-analytics.md)
- [Design](design.md) - the one visual style of Capisco and its widgets
- [Workflows](workflows.md) and the [workflow node catalogue](workflow-nodes.md)
- [Ontology](ontology.md) - business objects, relations, taxonomies, object pages, record fields; the
  [ontology file](ontology-file.md)
- [Connectors](connectors.md) - calling other services, egress policy, audit
- [Telemetry and monitoring](telemetry.md) - logs, traces and metrics on pages: search, time series, service map

## Team work

- [Team work](team-work.md) - overview of the blocks below
- [Conversations](conversations.md), the [conversation widget](conversation-widget.md), [attachments](attachments.md),
  the [outbox](outbox.md)
- [Mail setup](mail-setup.md) - mailboxes, identities and signatures (mail module)
- [Service targets](service-targets.md) - working-time clocks, policies, breaches

## Operate

- [Administration](administration.md) - people, access and the pages of the installation
- [Data](data.md) - data sources, datasets, workbench, query monitor, schema modelling, housekeeping
- [Staging](staging.md) - move a configuration between installations
- [Configuration](configuration.md) - every environment variable
- [Security model](security.md) - roles, tenants, sign-in, egress, trust model, audit
- [REST API](rest-api.md) - every endpoint and who may call it
- [Module guide](modules.md) - writing modules; the modules live in
  [capisco-modules](https://github.com/octryx-ai/capisco-modules)

Examples to install and study: [capisco-demo-packs](https://github.com/octryx-ai/capisco-demo-packs).
