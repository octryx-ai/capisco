# REST API

Every endpoint of the core, grouped by area. **Who** is the check on the endpoint itself: `ADMIN` or `USER`
roles, *workspace builder* (owners and builders of the workspace in question), *signed in* (any authenticated
user; the endpoint may still check more, such as tenant rows or workspace access), *anyone* (no sign-in). Most
endpoints check more inside: tenants, workspace membership and record access. Module endpoints are not listed.

648 endpoints in 35 areas. Generated from the controllers; do not edit by hand.

[appbuilder](#appbuilder) · [application](#application) · [assistant](#assistant) · [audit](#audit) · [auth](#auth) · [banner](#banner) · [blob](#blob) · [connector](#connector) · [conversation](#conversation) · [datamanagement](#datamanagement) · [design](#design) · [environment](#environment) · [group](#group) · [help](#help) · [housekeeping](#housekeeping) · [i18n](#i18n) · [instance](#instance) · [listmanager](#listmanager) · [mcp](#mcp) · [menu](#menu) · [messaging](#messaging) · [notification](#notification) · [ontology](#ontology) · [outbox](#outbox) · [privacy](#privacy) · [querymonitor](#querymonitor) · [reports](#reports) · [role](#role) · [script](#script) · [servicetarget](#servicetarget) · [staging](#staging) · [tenant](#tenant) · [user](#user) · [workflow](#workflow) · [workspace](#workspace)

## appbuilder

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/appbuilder/custom-widgets` | signed in |
| POST | `/api/appbuilder/custom-widgets` | ADMIN |
| GET | `/api/appbuilder/custom-widgets/all` | ADMIN |
| DELETE | `/api/appbuilder/custom-widgets/{id}` | ADMIN |
| PUT | `/api/appbuilder/custom-widgets/{id}` | ADMIN |
| GET | `/api/appbuilder/dialogs` | ADMIN, USER |
| POST | `/api/appbuilder/dialogs` | ADMIN |
| DELETE | `/api/appbuilder/dialogs/{id}` | ADMIN |
| GET | `/api/appbuilder/dialogs/{id}` | ADMIN, USER |
| PUT | `/api/appbuilder/dialogs/{id}` | ADMIN |
| POST | `/api/appbuilder/generate/propose` | ADMIN, USER |
| GET | `/api/appbuilder/generate/status` | ADMIN, USER |
| GET | `/api/appbuilder/icons` | ADMIN, USER |
| DELETE | `/api/appbuilder/icons/{key}` | ADMIN |
| PUT | `/api/appbuilder/icons/{key}` | ADMIN |
| PUT | `/api/appbuilder/iconsmultipart/form-data` | ADMIN |
| GET | `/api/appbuilder/mapping-lists` | workspace reader or builder |
| POST | `/api/appbuilder/mapping-lists` | workspace builder |
| GET | `/api/appbuilder/mapping-lists/batch` | ADMIN, USER |
| GET | `/api/appbuilder/mapping-lists/exists/{name}` | ADMIN, USER |
| GET | `/api/appbuilder/mapping-lists/type/{type}` | ADMIN, USER |
| DELETE | `/api/appbuilder/mapping-lists/{id}` | workspace builder |
| GET | `/api/appbuilder/mapping-lists/{id}` | ADMIN, USER |
| PUT | `/api/appbuilder/mapping-lists/{id}` | workspace builder |
| GET | `/api/appbuilder/query-library` | ADMIN, USER |
| POST | `/api/appbuilder/query-library` | ADMIN |
| DELETE | `/api/appbuilder/query-library/{id}` | ADMIN |
| PUT | `/api/appbuilder/query-library/{id}` | ADMIN |
| GET | `/api/appbuilder/templates` | signed in |
| POST | `/api/appbuilder/templates` | signed in |
| DELETE | `/api/appbuilder/templates/{id}` | signed in |
| GET | `/api/appbuilder/theme/active` | signed in |
| GET | `/api/appbuilder/themes` | signed in |
| POST | `/api/appbuilder/themes` | ADMIN |
| DELETE | `/api/appbuilder/themes/{id}` | ADMIN |
| PUT | `/api/appbuilder/themes/{id}` | ADMIN |
| GET | `/api/appbuilder/v2/applications/{applicationId}/pages` | ADMIN, USER |
| GET | `/api/appbuilder/v2/chart/datasets/{id}/fields` | ADMIN, USER |
| POST | `/api/appbuilder/v2/chart/explain` | ADMIN |
| POST | `/api/appbuilder/v2/chart/preview` | ADMIN, USER |
| POST | `/api/appbuilder/v2/chart/preview/drill` | ADMIN, USER |
| GET | `/api/appbuilder/v2/design/{designId}/pages` | ADMIN, USER |
| POST | `/api/appbuilder/v2/design/{designId}/pages` | workspace builder |
| GET | `/api/appbuilder/v2/pages/editable` | ADMIN, USER |
| DELETE | `/api/appbuilder/v2/pages/{id}` | ADMIN, USER |
| PUT | `/api/appbuilder/v2/pages/{id}` | ADMIN, USER |
| POST | `/api/appbuilder/v2/pages/{id}/activate/{version}` | ADMIN, USER |
| POST | `/api/appbuilder/v2/pages/{id}/chart` | ADMIN, USER |
| POST | `/api/appbuilder/v2/pages/{id}/chart/drill` | ADMIN, USER |
| GET | `/api/appbuilder/v2/pages/{id}/check` | ADMIN, USER |
| GET | `/api/appbuilder/v2/pages/{id}/diff` | ADMIN, USER |
| GET | `/api/appbuilder/v2/pages/{id}/layout` | ADMIN, USER |
| POST | `/api/appbuilder/v2/pages/{id}/layout` | ADMIN, USER |
| POST | `/api/appbuilder/v2/pages/{id}/publish` | ADMIN, USER |
| POST | `/api/appbuilder/v2/pages/{id}/restore/{major}/{minor}` | ADMIN, USER |
| GET | `/api/appbuilder/v2/pages/{id}/revisions` | ADMIN, USER |
| POST | `/api/appbuilder/v2/pages/{id}/run` | ADMIN, USER |
| GET | `/api/appbuilder/v2/pages/{id}/versions` | ADMIN, USER |
| POST | `/api/appbuilder/v2/pages/{pageId}/check/query` | ADMIN, USER |
| GET | `/api/appbuilder/v2/pages/{pageId}/permissions` | ADMIN, USER |
| PUT | `/api/appbuilder/v2/pages/{pageId}/permissions` | ADMIN, USER |
| GET | `/api/appbuilder/v2/pages/{pageId}/permissions/mine` | ADMIN, USER |
| GET | `/api/appbuilder/v2/permission-subjects` | ADMIN, USER |
| POST | `/api/appbuilder/v2application/json` | ADMIN, USER |
| GET | `/api/approval-policies` | ADMIN |
| POST | `/api/approval-policies` | ADMIN |
| DELETE | `/api/approval-policies/{id}` | ADMIN |
| GET | `/api/approvals` | ADMIN, USER |
| POST | `/api/approvals` | ADMIN, USER |
| GET | `/api/approvals/pending-counts` | ADMIN, USER |
| GET | `/api/approvals/{id}` | ADMIN, USER |
| POST | `/api/approvals/{id}/approve` | ADMIN, USER |
| POST | `/api/approvals/{id}/cancel` | ADMIN, USER |
| POST | `/api/approvals/{id}/reject` | ADMIN, USER |
| GET | `/api/attachments` | ADMIN, USER |
| POST | `/api/attachments` | ADMIN, USER |
| DELETE | `/api/attachments/{id}` | ADMIN, USER |
| GET | `/api/attachments/{id}/content` | ADMIN, USER |
| GET | `/api/notes` | ADMIN, USER |
| POST | `/api/notes` | ADMIN, USER |
| DELETE | `/api/notes/{id}` | ADMIN, USER |
| GET | `/api/page-actions` | ADMIN, USER |
| POST | `/api/page-actions/{actionId}/execute` | ADMIN, USER |
| GET | `/api/page-providers` | ADMIN, USER |
| POST | `/api/page-providers/{providerId}/query` | ADMIN, USER |
| GET | `/api/user-settings/all` | ADMIN, USER |
| GET | `/api/user-settings/filters` | ADMIN, USER |
| POST | `/api/user-settings/filters` | ADMIN, USER |
| DELETE | `/api/user-settings/filters/{settingName}` | ADMIN, USER |
| PUT | `/api/user-settings/filters/{settingName}` | ADMIN, USER |
| GET | `/api/user-settings/table` | ADMIN, USER |
| POST | `/api/user-settings/table` | ADMIN, USER |
| PUT | `/api/user-settings/table/{settingName}` | ADMIN, USER |
| GET | `/api/user-settings/{settingType}` | ADMIN, USER |
| POST | `/api/user-settings/{settingType}` | ADMIN, USER |
| GET | `/api/user-settings/{settingType}/default` | ADMIN, USER |
| DELETE | `/api/user-settings/{settingType}/{settingName}` | ADMIN, USER |
| PUT | `/api/user-settings/{settingType}/{settingName}` | ADMIN, USER |
| POST | `/api/user-settings/{settingType}/{settingName}/set-default` | ADMIN, USER |

## application

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/applications` | workspace builder |
| POST | `/api/applications` | workspace builder |
| GET | `/api/applications/mine` | signed in |
| GET | `/api/applications/sections` | ADMIN |
| DELETE | `/api/applications/{id}` | workspace builder |
| PUT | `/api/applications/{id}` | workspace builder |
| PUT | `/api/applications/{id}/sections` | ADMIN |
| GET | `/api/module-datasources` | ADMIN |
| DELETE | `/api/module-datasources/{needKey}` | ADMIN |
| PUT | `/api/module-datasources/{needKey}` | ADMIN |
| GET | `/api/modules` | signed in |

## assistant

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/assistant/admin/policy` | ADMIN |
| PUT | `/api/assistant/admin/policy` | ADMIN |
| GET | `/api/assistant/capabilities` | ADMIN, USER |
| GET | `/api/assistant/conversations` | ADMIN, USER |
| POST | `/api/assistant/conversations` | ADMIN, USER |
| DELETE | `/api/assistant/conversations/{id}` | ADMIN, USER |
| GET | `/api/assistant/conversations/{id}` | ADMIN, USER |
| POST | `/api/assistant/conversations/{id}/messages` | ADMIN, USER |
| POST | `/api/assistant/conversations/{id}/proposals/{proposalId}/accept` | ADMIN, USER |
| GET | `/api/assistant/runs/{id}` | ADMIN, USER |
| POST | `/api/assistant/runs/{id}/cancel` | ADMIN, USER |

## audit

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/access-log` | ADMIN |
| GET | `/api/access-log/action/{action}` | ADMIN |
| GET | `/api/access-log/daterange` | ADMIN |
| GET | `/api/access-log/endpoint` | ADMIN |
| GET | `/api/access-log/search` | ADMIN |
| GET | `/api/access-log/session/{sessionId}` | ADMIN |
| GET | `/api/access-log/status` | ADMIN |
| GET | `/api/access-log/user/{username}` | ADMIN |
| GET | `/api/access-log/{id}` | ADMIN |
| GET | `/api/audit-logs` | ADMIN |
| GET | `/api/audit-logs/verify` | ADMIN |

## auth

| Method | Path | Who |
| --- | --- | --- |
| POST | `/api/auth/change-password` | signed in |
| POST | `/api/auth/login` | anyone |
| POST | `/api/auth/logout` | signed in |
| GET | `/api/auth/me` | signed in |
| POST | `/api/auth/prepare-oauth-login/{providerId}` | anyone |
| GET | `/api/auth/providers` | ADMIN |
| POST | `/api/auth/providers` | ADMIN |
| DELETE | `/api/auth/providers/{id}` | ADMIN |
| PUT | `/api/auth/providers/{id}` | ADMIN |
| POST | `/api/auth/providers/{id}/test` | ADMIN |
| GET | `/api/auth/public/login-options` | anyone |
| GET | `/api/auth/public/providers` | anyone |
| POST | `/api/auth/register` | ADMIN |
| GET | `/api/auth/settings` | ADMIN |
| POST | `/api/auth/settings` | ADMIN |
| POST | `/api/auth/trusted-session` | anyone |
| GET | `/oauth2/authorize` | anyone |

## banner

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/admin/banners` | ADMIN |
| POST | `/api/admin/banners` | ADMIN |
| DELETE | `/api/admin/banners/{uuid}` | ADMIN |
| GET | `/api/admin/banners/{uuid}` | ADMIN |
| PUT | `/api/admin/banners/{uuid}` | ADMIN |
| POST | `/api/admin/banners/{uuid}/reset-dismissals` | ADMIN |
| GET | `/api/banners/active` | signed in |
| POST | `/api/banners/{uuid}/dismiss` | signed in |

## blob

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/blobs` | signed in |
| POST | `/api/blobs` | signed in |
| GET | `/api/blobs/download` | anyone |
| DELETE | `/api/blobs/{blobUid}` | signed in |
| POST | `/api/blobs/{blobUid}/link` | signed in |
| PUT | `/api/blobs/{blobUid}/scan-status` | ADMIN |

## connector

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/connectors` | ADMIN |
| GET | `/api/connectors/definitions` | ADMIN |
| DELETE | `/api/connectors/definitions/{targetRef}` | ADMIN |
| GET | `/api/connectors/definitions/{targetRef}` | ADMIN |
| PUT | `/api/connectors/definitions/{targetRef}` | ADMIN |
| POST | `/api/connectors/openapi/preview` | ADMIN |
| POST | `/api/connectors/test` | ADMIN |

## conversation

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/conversation-snippets` | signed in |
| POST | `/api/conversation-snippets` | signed in |
| DELETE | `/api/conversation-snippets/{id}` | signed in |
| PUT | `/api/conversation-snippets/{id}` | signed in |
| POST | `/api/conversation-snippets/{id}/render` | signed in |
| GET | `/api/conversation-snippets/{id}/versions` | signed in |
| GET | `/api/conversations` | signed in |
| POST | `/api/conversations` | signed in |
| GET | `/api/conversations/{reference}` | signed in |
| GET | `/api/conversations/{reference}/entries` | signed in |
| POST | `/api/conversations/{reference}/entries` | signed in |
| POST | `/api/conversations/{reference}/merge` | signed in |
| POST | `/api/conversations/{reference}/participants` | signed in |
| POST | `/api/conversations/{reference}/split` | signed in |

## datamanagement

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/cloud-accounts` | ADMIN |
| POST | `/api/cloud-accounts` | ADMIN |
| DELETE | `/api/cloud-accounts/{id}` | ADMIN |
| PUT | `/api/cloud-accounts/{id}` | ADMIN |
| GET | `/api/data-undo` | ADMIN |
| POST | `/api/database-metadata/datasources/common-tables` | signed in |
| POST | `/api/database-metadata/datasources/merged-columns` | signed in |
| POST | `/api/database-metadata/datasources/{id}/query/columns` | signed in |
| POST | `/api/database-metadata/datasources/{id}/query/validate` | signed in |
| POST | `/api/database-metadata/datasources/{id}/tables` | signed in |
| POST | `/api/database-metadata/datasources/{id}/tables/{tableName}/columns` | signed in |
| POST | `/api/database-metadata/datasources/{id}/tenant-column-candidates` | signed in |
| GET | `/api/datasets` | workspace reader or builder |
| POST | `/api/datasets` | workspace builder |
| POST | `/api/datasets/acl-test/test-rls` | ADMIN, USER |
| GET | `/api/datasets/acl-test/user-context` | ADMIN, USER |
| POST | `/api/datasets/acl-test/validate-rls` | ADMIN |
| GET | `/api/datasets/{datasetId}/acl` | ADMIN |
| POST | `/api/datasets/{datasetId}/acl` | ADMIN |
| DELETE | `/api/datasets/{datasetId}/acl/{aclId}` | ADMIN |
| PUT | `/api/datasets/{datasetId}/acl/{aclId}` | ADMIN |
| DELETE | `/api/datasets/{id}` | workspace builder |
| GET | `/api/datasets/{id}` | workspace reader or builder |
| PUT | `/api/datasets/{id}` | workspace builder |
| PATCH | `/api/datasets/{id}/columns` | ADMIN |
| GET | `/api/datasets/{id}/columns/active` | ADMIN, USER |
| POST | `/api/datasets/{id}/metrics` | ADMIN |
| POST | `/api/datasets/{id}/query` | ADMIN |
| GET | `/api/datasets/{id}/semantics` | ADMIN |
| PUT | `/api/datasets/{id}/semantics` | ADMIN |
| POST | `/api/datasets/{id}/semantics/discover` | ADMIN |
| POST | `/api/datasets/{id}/semantics/metrics/validate` | ADMIN |
| DELETE | `/api/datasets/{id}/semantics/metrics/{name}` | ADMIN |
| GET | `/api/datasets/{id}/semantics/metrics/{name}/usage` | ADMIN |
| GET | `/api/datasets/{id}/semantics/privacy` | ADMIN |
| POST | `/api/datasets/{id}/write` | ADMIN, USER |
| GET | `/api/datasources` | ADMIN |
| POST | `/api/datasources` | ADMIN |
| POST | `/api/datasources/test-connection` | ADMIN |
| DELETE | `/api/datasources/{id}` | ADMIN |
| GET | `/api/datasources/{id}` | ADMIN |
| PUT | `/api/datasources/{id}` | ADMIN |
| GET | `/api/datasources/{id}/kv/ping` | ADMIN |
| POST | `/api/datasources/{id}/kv/read` | ADMIN |
| POST | `/api/datasources/{id}/kv/write` | ADMIN |
| GET | `/api/datasources/{id}/queue/ping` | ADMIN |
| POST | `/api/datasources/{id}/queue/receive` | ADMIN |
| POST | `/api/datasources/{id}/queue/send` | ADMIN |
| POST | `/api/datasources/{id}/test-connection` | ADMIN |
| POST | `/api/query-advisor/log/{queryLogId}` | ADMIN |
| POST | `/api/query-advisor/{dataSourceId}` | ADMIN |
| GET | `/api/query-logs` | signed in |
| GET | `/api/query-logs/datasource/{dataSourceId}` | signed in |
| GET | `/api/query-logs/datasource/{dataSourceId}/daterange` | signed in |
| GET | `/api/query-logs/recent` | signed in |
| GET | `/api/query-logs/user/{username}` | signed in |
| GET | `/api/schema-models` | ADMIN |
| POST | `/api/schema-models/adopt/{dataSourceId}` | ADMIN |
| GET | `/api/schema-models/compare` | ADMIN |
| GET | `/api/schema-models/fingerprint/{dataSourceId}` | ADMIN |
| POST | `/api/schema-models/partitions/maintain` | ADMIN |
| GET | `/api/schema-models/plans/{planUuid}` | ADMIN |
| POST | `/api/schema-models/plans/{planUuid}/apply` | ADMIN |
| POST | `/api/schema-models/plans/{planUuid}/approve` | ADMIN |
| GET | `/api/schema-models/plans/{planUuid}/progress` | ADMIN |
| POST | `/api/schema-models/plans/{planUuid}/reject` | ADMIN |
| GET | `/api/schema-models/plans/{planUuid}/reverse` | ADMIN |
| GET | `/api/schema-models/read/{dataSourceId}` | ADMIN |
| GET | `/api/schema-models/{uuid}` | ADMIN |
| PUT | `/api/schema-models/{uuid}` | ADMIN |
| POST | `/api/schema-models/{uuid}/acknowledge` | ADMIN |
| GET | `/api/schema-models/{uuid}/drift` | ADMIN |
| POST | `/api/schema-models/{uuid}/indexes` | ADMIN |
| GET | `/api/schema-models/{uuid}/plan` | ADMIN |
| POST | `/api/schema-models/{uuid}/plan` | ADMIN |
| GET | `/api/schema-models/{uuid}/plans` | ADMIN |
| POST | `/api/schema-models/{uuid}/preview-plan` | ADMIN |
| GET | `/api/service-connections` | ADMIN, USER |
| POST | `/api/service-connections` | ADMIN |
| DELETE | `/api/service-connections/{id}` | ADMIN |
| PUT | `/api/service-connections/{id}` | ADMIN |
| GET | `/api/workbench/pools` | ADMIN |
| GET | `/api/workbench/{dataSourceId}/columns` | ADMIN |
| GET | `/api/workbench/{dataSourceId}/engine` | ADMIN |
| POST | `/api/workbench/{dataSourceId}/explain` | ADMIN |
| POST | `/api/workbench/{dataSourceId}/kv` | ADMIN |
| POST | `/api/workbench/{dataSourceId}/query` | ADMIN |
| POST | `/api/workbench/{dataSourceId}/save-as-dataset` | ADMIN |
| GET | `/api/workbench/{dataSourceId}/tables` | ADMIN |

## design

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/instance-design` | signed in |
| PUT | `/api/instance-design` | ADMIN |

## environment

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/environment-variables` | ADMIN |
| POST | `/api/environment-variables` | ADMIN |
| DELETE | `/api/environment-variables/{id}` | ADMIN |

## group

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/groups` | ADMIN, USER |
| POST | `/api/groups` | ADMIN |
| GET | `/api/groups/form-data` | ADMIN |
| POST | `/api/groups/validate-rls` | ADMIN |
| DELETE | `/api/groups/{id}` | ADMIN |
| GET | `/api/groups/{id}` | ADMIN |
| PUT | `/api/groups/{id}` | ADMIN |

## help

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/admin/help/pages` | ADMIN |
| POST | `/api/admin/help/pages` | ADMIN |
| DELETE | `/api/admin/help/pages/{uuid}` | ADMIN |
| GET | `/api/admin/help/pages/{uuid}` | ADMIN |
| PUT | `/api/admin/help/pages/{uuid}` | ADMIN |
| POST | `/api/admin/help/pages/{uuid}/assets` | ADMIN |
| GET | `/api/admin/help/pages/{uuid}/preview` | ADMIN |
| POST | `/api/admin/help/pages/{uuid}/publish` | ADMIN |
| GET | `/api/admin/help/pages/{uuid}/translate` | ADMIN |
| POST | `/api/admin/help/pages/{uuid}/translate` | ADMIN |
| GET | `/api/admin/help/pages/{uuid}/translation-status` | ADMIN |
| GET | `/api/admin/help/targets` | ADMIN |
| POST | `/api/admin/helpmultipart/form-data` | ADMIN |
| GET | `/api/help/assets/{uuid}` | signed in |
| GET | `/api/help/pages` | signed in |
| GET | `/api/help/pages/{slugOrUuid}` | signed in |
| GET | `/api/help/resolve` | signed in |

## housekeeping

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/housekeeping/dataset-rules` | ADMIN |
| POST | `/api/housekeeping/dataset-rules` | ADMIN |
| DELETE | `/api/housekeeping/dataset-rules/{uuid}` | ADMIN |
| GET | `/api/housekeeping/rules` | ADMIN |
| POST | `/api/housekeeping/rules/{id}` | ADMIN |
| GET | `/api/housekeeping/rules/{id}/preview` | ADMIN |
| POST | `/api/housekeeping/rules/{id}/run` | ADMIN |
| POST | `/api/housekeeping/run` | ADMIN |
| GET | `/api/housekeeping/runs` | ADMIN |

## i18n

| Method | Path | Who |
| --- | --- | --- |
| POST | `/api/i18n/content/translate` | ADMIN, USER |
| GET | `/api/i18n/entries` | ADMIN |
| PUT | `/api/i18n/entries/{code}` | ADMIN |
| POST | `/api/i18n/entries/{code}/release` | ADMIN |
| GET | `/api/i18n/glossary` | ADMIN |
| POST | `/api/i18n/glossary` | ADMIN |
| DELETE | `/api/i18n/glossary/{id}` | ADMIN |
| GET | `/api/i18n/languages/{code}/stats` | ADMIN |
| GET | `/api/i18n/languages/{code}/sync` | ADMIN |
| POST | `/api/i18n/languages/{code}/sync` | ADMIN |
| GET | `/api/i18n/translator` | ADMIN, USER |
| GET | `/api/languages` | signed in |
| POST | `/api/languages` | ADMIN |
| GET | `/api/languages/active` | signed in |
| GET | `/api/languages/code/{code}` | signed in |
| GET | `/api/languages/default` | signed in |
| POST | `/api/languages/init` | ADMIN |
| DELETE | `/api/languages/{id}` | ADMIN |
| GET | `/api/languages/{id}` | signed in |
| PUT | `/api/languages/{id}` | ADMIN |
| GET | `/api/namespaces` | signed in |
| POST | `/api/namespaces` | ADMIN |
| GET | `/api/namespaces/active` | signed in |
| GET | `/api/namespaces/authenticated` | signed in |
| POST | `/api/namespaces/fix-visibility` | ADMIN |
| POST | `/api/namespaces/init` | ADMIN |
| GET | `/api/namespaces/key/{key}` | signed in |
| GET | `/api/namespaces/public` | signed in |
| DELETE | `/api/namespaces/{id}` | ADMIN |
| GET | `/api/namespaces/{id}` | signed in |
| PUT | `/api/namespaces/{id}` | ADMIN |
| GET | `/api/translations/export/{languageCode}` | signed in |
| POST | `/api/translations/import` | ADMIN |
| POST | `/api/translations/init` | ADMIN |
| GET | `/api/translations/keys/{namespace}` | signed in |
| GET | `/api/translations/languages` | signed in |
| GET | `/api/translations/namespaces` | signed in |
| GET | `/api/translations/{languageCode}` | signed in |
| GET | `/api/translations/{languageCode}/{namespace}` | signed in |
| POST | `/api/translations/{languageCode}/{namespace}` | ADMIN |
| DELETE | `/api/translations/{languageCode}/{namespace}/{key}` | ADMIN |
| GET | `/api/translations/{languageCode}/{namespace}/{key}` | signed in |
| POST | `/api/translations/{languageCode}/{namespace}/{key}` | ADMIN |

## instance

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/instance` | ADMIN |
| GET | `/api/instance/jobs` | ADMIN |

## listmanager

| Method | Path | Who |
| --- | --- | --- |
| DELETE | `/api/list-manager/columns/{id}` | ADMIN |
| PUT | `/api/list-manager/columns/{id}` | ADMIN |
| GET | `/api/list-manager/definitions` | ADMIN, USER |
| POST | `/api/list-manager/definitions` | ADMIN |
| DELETE | `/api/list-manager/definitions/{id}` | ADMIN |
| GET | `/api/list-manager/definitions/{id}` | ADMIN, USER |
| PUT | `/api/list-manager/definitions/{id}` | ADMIN |
| DELETE | `/api/list-manager/definitions/{id}/releases` | ADMIN |
| GET | `/api/list-manager/definitions/{id}/releases` | ADMIN |
| POST | `/api/list-manager/definitions/{id}/releases` | ADMIN |
| GET | `/api/list-manager/definitions/{listDefinitionId}/columns` | ADMIN, USER |
| POST | `/api/list-manager/definitions/{listDefinitionId}/columns` | ADMIN |
| GET | `/api/list-manager/definitions/{listDefinitionId}/entries` | ADMIN, USER |
| POST | `/api/list-manager/entries` | ADMIN, USER |
| DELETE | `/api/list-manager/entries/{id}` | ADMIN, USER |
| GET | `/api/list-manager/entries/{id}` | ADMIN, USER |
| PUT | `/api/list-manager/entries/{id}` | ADMIN, USER |
| POST | `/api/list-manager/lookup` | ADMIN, USER |
| POST | `/api/list-manager/lookup/{listName}` | ADMIN, USER |
| GET | `/api/list-manager/tenants` | ADMIN, USER |

## mcp

| Method | Path | Who |
| --- | --- | --- |
| POST | `/api/mcp` | ADMIN |
| GET | `/api/oauth/authorize/check` | signed in |
| POST | `/api/oauth/authorize/decision` | signed in |
| GET | `/api/oauth/grants` | signed in |
| DELETE | `/api/oauth/grants/{familyId}` | signed in |

## menu

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/menu` | signed in |
| GET | `/api/menu/admin` | ADMIN |
| POST | `/api/menu/admin` | ADMIN |
| GET | `/api/menu/admin/structure` | ADMIN |
| DELETE | `/api/menu/admin/{id}` | ADMIN |
| GET | `/api/menu/admin/{id}` | ADMIN |
| PUT | `/api/menu/admin/{id}` | ADMIN |
| POST | `/api/menu/admin/{id}/reorder` | ADMIN |
| GET | `/api/menu/available-roles` | signed in |

## messaging

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/messaging/accounts` | ADMIN |
| POST | `/api/messaging/accounts` | ADMIN |
| DELETE | `/api/messaging/accounts/{id}` | ADMIN |
| PUT | `/api/messaging/accounts/{id}` | ADMIN |
| POST | `/api/messaging/accounts/{id}/start` | ADMIN |
| POST | `/api/messaging/accounts/{id}/stop` | ADMIN |
| POST | `/api/messaging/accounts/{id}/test` | ADMIN |
| GET | `/api/messaging/adapters` | ADMIN |
| GET | `/api/messaging/channels` | ADMIN |
| GET | `/api/messaging/subscriptions` | ADMIN |
| POST | `/api/messaging/subscriptions` | ADMIN |
| DELETE | `/api/messaging/subscriptions/{id}` | ADMIN |
| GET | `/api/messaging/trigger-types` | ADMIN |
| GET | `/api/module-sections` | signed in |
| POST | `/api/module-sections/{id}/actions/{action}` | signed in |
| POST | `/api/module-sections/{id}/records` | signed in |
| DELETE | `/api/module-sections/{id}/records/{recordId}` | signed in |
| PUT | `/api/module-sections/{id}/records/{recordId}` | signed in |
| GET | `/api/module-sections/{id}/rows` | signed in |

## notification

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/notifications` | ADMIN, USER |
| GET | `/api/notifications/unread-count` | ADMIN, USER |
| POST | `/api/notifications/{id}/read` | ADMIN, USER |

## ontology

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/ontology/admin/detections/{id}` | workspace builder |
| POST | `/api/ontology/admin/detections/{id}/cancel` | workspace builder |
| GET | `/api/ontology/admin/global/assignments` | ADMIN |
| PUT | `/api/ontology/admin/global/assignments` | ADMIN |
| GET | `/api/ontology/admin/scopes` | workspace builder |
| PUT | `/api/ontology/admin/sources/{id}/settings` | ADMIN |
| GET | `/api/ontology/admin/workspaces/{workspace}` | workspace builder |
| GET | `/api/ontology/admin/workspaces/{workspace}/classification/{type}/{column}` | workspace builder |
| POST | `/api/ontology/admin/workspaces/{workspace}/detections` | workspace builder |
| GET | `/api/ontology/admin/workspaces/{workspace}/detections/latest` | workspace builder |
| DELETE | `/api/ontology/admin/workspaces/{workspace}/draft` | workspace builder |
| POST | `/api/ontology/admin/workspaces/{workspace}/draft` | workspace builder |
| PUT | `/api/ontology/admin/workspaces/{workspace}/draft` | workspace builder |
| POST | `/api/ontology/admin/workspaces/{workspace}/draft/decisions` | workspace builder |
| GET | `/api/ontology/admin/workspaces/{workspace}/navigation` | workspace builder |
| POST | `/api/ontology/admin/workspaces/{workspace}/navigation` | workspace builder |
| POST | `/api/ontology/admin/workspaces/{workspace}/publish` | workspace builder |
| GET | `/api/ontology/admin/workspaces/{workspace}/sources` | workspace builder |
| GET | `/api/ontology/admin/workspaces/{workspace}/versions/{from}/diff/{to}` | workspace builder |
| GET | `/api/ontology/admin/workspaces/{workspace}/versions/{number}` | workspace builder |
| POST | `/api/ontology/admin/workspaces/{workspace}/versions/{number}/activate` | workspace builder |
| GET | `/api/ontology/admin/workspaces/{workspace}/workflows` | workspace builder |
| DELETE | `/api/ontology/runtime/explorer-layouts/{type}/{id}` | signed in |
| GET | `/api/ontology/runtime/explorer-layouts/{type}/{id}` | signed in |
| PUT | `/api/ontology/runtime/explorer-layouts/{type}/{id}` | signed in |
| GET | `/api/ontology/runtime/facets` | signed in |
| GET | `/api/ontology/runtime/links` | signed in |
| GET | `/api/ontology/runtime/objects/{type}/{id}` | signed in |
| POST | `/api/ontology/runtime/objects/{type}/{id}/actions/{action}` | signed in |
| GET | `/api/ontology/runtime/objects/{type}/{id}/fields` | signed in |
| POST | `/api/ontology/runtime/objects/{type}/{id}/fields` | signed in |
| GET | `/api/ontology/runtime/objects/{type}/{id}/fields/history` | signed in |
| GET | `/api/ontology/runtime/objects/{type}/{id}/relations/{relation}` | signed in |
| GET | `/api/ontology/runtime/search` | signed in |
| GET | `/api/ontology/runtime/taxonomies` | signed in |
| GET | `/api/ontology/runtime/taxonomies/{taxonomy}` | signed in |
| GET | `/api/ontology/runtime/types` | signed in |

## outbox

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/outbox` | ADMIN |
| GET | `/api/outbox/{id}` | ADMIN |
| POST | `/api/outbox/{id}/decision` | ADMIN |

## privacy

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/privacy/catalogue` | ADMIN, USER |
| GET | `/api/privacy/fields` | ADMIN |
| PUT | `/api/privacy/fields` | ADMIN |
| POST | `/api/privacy/fields/review` | ADMIN |
| DELETE | `/api/privacy/fields/{id}` | ADMIN |
| GET | `/api/privacy/me` | ADMIN, USER |
| PUT | `/api/privacy/me` | ADMIN, USER |
| GET | `/api/privacy/pages/{pageId}/check` | ADMIN, USER |
| POST | `/api/privacy/pages/{pageId}/check` | ADMIN, USER |
| GET | `/api/privacy/policies` | ADMIN |
| PUT | `/api/privacy/policies` | ADMIN |
| DELETE | `/api/privacy/policies/{id}` | ADMIN |

## querymonitor

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/query-monitor/grouped` | ADMIN |
| GET | `/api/query-monitor/log` | ADMIN |
| GET | `/api/query-monitor/log/{id}` | ADMIN |
| POST | `/api/query-monitor/log/{id}/explain` | ADMIN |
| POST | `/api/query-monitor/log/{id}/rerun` | ADMIN |
| GET | `/api/query-monitor/overview` | ADMIN |
| GET | `/api/query-monitor/running` | ADMIN |
| GET | `/api/query-monitor/running/everywhere` | ADMIN |
| POST | `/api/query-monitor/running/everywhere/cancel` | ADMIN |
| POST | `/api/query-monitor/running/{id}/cancel` | ADMIN |
| GET | `/api/query-monitor/trace` | ADMIN |
| POST | `/api/query-monitor/trace/clear` | ADMIN |
| POST | `/api/query-monitor/trace/toggle` | ADMIN |

## reports

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/reports` | ADMIN, USER |
| GET | `/api/reports/brand-assets/{uuid}` | signed in |
| GET | `/api/reports/brands` | ADMIN |
| POST | `/api/reports/brands` | ADMIN |
| GET | `/api/reports/brands/effective` | signed in |
| GET | `/api/reports/brands/fonts` | signed in |
| DELETE | `/api/reports/brands/{uuid}` | ADMIN |
| GET | `/api/reports/brands/{uuid}` | ADMIN |
| PUT | `/api/reports/brands/{uuid}` | ADMIN |
| DELETE | `/api/reports/brands/{uuid}/logo` | ADMIN |
| POST | `/api/reports/brands/{uuid}/logo` | ADMIN |
| GET | `/api/reports/render/context` | signed in |
| POST | `/api/reports/render/session` | signed in |
| POST | `/api/reports/render/status` | signed in |
| GET | `/api/reports/{pageId}/check` | ADMIN, USER |
| POST | `/api/reports/{pageId}/check` | ADMIN, USER |
| POST | `/api/reports/{pageId}/parameters/resolve` | ADMIN, USER |
| POST | `/api/reports/{pageId}/pdf` | ADMIN, USER |

## role

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/app-roles` | ADMIN |
| POST | `/api/app-roles` | ADMIN |
| DELETE | `/api/app-roles/{id}` | ADMIN |
| GET | `/api/app-roles/{id}` | ADMIN |
| PUT | `/api/app-roles/{id}` | ADMIN |
| GET | `/api/roles` | ADMIN, USER |

## script

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/scripts` | ADMIN, USER |
| POST | `/api/scripts` | ADMIN |
| POST | `/api/scripts/execute` | ADMIN |
| POST | `/api/scripts/execute/{scriptId}` | ADMIN |
| POST | `/api/scripts/execute/{scriptId}/draft` | ADMIN |
| POST | `/api/scripts/execute/{scriptId}/{versionNumber}` | ADMIN |
| GET | `/api/scripts/folders` | ADMIN, USER |
| POST | `/api/scripts/folders` | ADMIN |
| GET | `/api/scripts/folders/root` | ADMIN, USER |
| DELETE | `/api/scripts/folders/{id}` | ADMIN |
| PUT | `/api/scripts/folders/{id}` | ADMIN |
| GET | `/api/scripts/folders/{parentId}/children` | ADMIN, USER |
| DELETE | `/api/scripts/{id}` | ADMIN |
| GET | `/api/scripts/{id}` | ADMIN, USER |
| PUT | `/api/scripts/{id}` | ADMIN |
| POST | `/api/scripts/{scriptId}/test` | ADMIN |
| GET | `/api/scripts/{scriptId}/versions` | ADMIN, USER |
| POST | `/api/scripts/{scriptId}/versions` | ADMIN |
| GET | `/api/scripts/{scriptId}/versions/active` | ADMIN, USER |
| GET | `/api/scripts/{scriptId}/versions/compare` | ADMIN, USER |
| GET | `/api/scripts/{scriptId}/versions/draft` | ADMIN, USER |
| POST | `/api/scripts/{scriptId}/versions/publish` | ADMIN |
| GET | `/api/scripts/{scriptId}/versions/{versionId}` | ADMIN, USER |
| POST | `/api/scripts/{scriptId}/versions/{versionNumber}/activate` | ADMIN |

## servicetarget

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/ontology/runtime/objects/{type}/{id}/targets` | signed in |
| GET | `/api/service-targets/policies` | signed in |
| DELETE | `/api/service-targets/policies/{name}` | signed in |
| PUT | `/api/service-targets/policies/{name}` | signed in |
| GET | `/api/service-targets/policies/{name}/versions` | signed in |

## staging

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/staging/export` | workspace owner or ADMIN |
| POST | `/api/staging/import` | workspace owner or ADMIN |
| POST | `/api/staging/import/preview` | workspace owner or ADMIN |
| GET | `/api/staging/needs-attention` | ADMIN |
| GET | `/api/staging/preview` | ADMIN |
| GET | `/api/staging/targets` | ADMIN |
| POST | `/api/staging/targets` | ADMIN |
| DELETE | `/api/staging/targets/{id}` | ADMIN |
| PUT | `/api/staging/targets/{id}` | ADMIN |
| GET | `/api/staging/targets/{id}/diff` | ADMIN |
| POST | `/api/staging/targets/{id}/pull` | ADMIN |
| POST | `/api/staging/targets/{id}/push` | ADMIN |

## tenant

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/datasources/{datasourceId}/tenant-table-rules` | ADMIN |
| POST | `/api/datasources/{datasourceId}/tenant-table-rules` | ADMIN |
| GET | `/api/datasources/{datasourceId}/tenant-table-rules/global-row-candidates` | ADMIN |
| GET | `/api/datasources/{datasourceId}/tenant-table-rules/open` | ADMIN |
| DELETE | `/api/datasources/{datasourceId}/tenant-table-rules/{id}` | ADMIN |
| GET | `/api/tenant-aliases` | ADMIN |
| GET | `/api/tenant-aliases/by-tenant/{tenantId}` | ADMIN |
| POST | `/api/tenant-aliases/by-tenant/{tenantId}` | ADMIN |
| DELETE | `/api/tenant-aliases/{id}` | ADMIN |
| PUT | `/api/tenant-aliases/{id}` | ADMIN |
| GET | `/api/tenant-properties` | ADMIN |
| POST | `/api/tenant-properties` | ADMIN |
| DELETE | `/api/tenant-properties/{id}` | ADMIN |
| GET | `/api/tenant-properties/{id}` | ADMIN |
| PUT | `/api/tenant-properties/{id}` | ADMIN |
| POST | `/api/tenant-properties/{id}/move` | ADMIN |
| GET | `/api/tenants` | ADMIN |
| POST | `/api/tenants` | ADMIN |
| GET | `/api/tenants/form-data` | ADMIN |
| GET | `/api/tenants/my-tree` | ADMIN, USER |
| GET | `/api/tenants/visible` | ADMIN, USER |
| DELETE | `/api/tenants/{id}` | ADMIN |
| GET | `/api/tenants/{id}` | ADMIN |
| PUT | `/api/tenants/{id}` | ADMIN |
| GET | `/api/tenants/{id}/resolved-values` | ADMIN |

## user

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/users` | signed in |
| POST | `/api/users` | signed in |
| DELETE | `/api/users/{id}` | signed in |
| PUT | `/api/users/{id}` | signed in |
| POST | `/api/users/{id}/reset-password` | signed in |
| PATCH | `/api/users/{id}/status` | signed in |

## workflow

| Method | Path | Who |
| --- | --- | --- |
| GET | `/api/business-calendars` | ADMIN, USER |
| POST | `/api/business-calendars` | ADMIN |
| DELETE | `/api/business-calendars/{id}` | ADMIN |
| PUT | `/api/business-calendars/{id}` | ADMIN |
| POST | `/api/workflow-events` | ADMIN |
| GET | `/api/workflow-events/waiting` | ADMIN |
| POST | `/api/workflow-events/waiting/{waitId}/cancel` | ADMIN |
| GET | `/api/workflow-extensions/nodes` | workspace builder |
| GET | `/api/workflow-extensions/triggers` | workspace builder |
| GET | `/api/workflow-instances` | ADMIN |
| POST | `/api/workflow-instances/{instanceId}/migrate` | ADMIN |
| GET | `/api/workflow-monitor/overview` | ADMIN |
| GET | `/api/workflow-monitor/runs` | ADMIN |
| GET | `/api/workflow-monitor/runs/{executionId}` | ADMIN |
| POST | `/api/workflow-monitor/runs/{executionId}/retry` | ADMIN |
| GET | `/api/workflow/action-buttons` | ADMIN |
| POST | `/api/workflow/action-buttons` | ADMIN |
| GET | `/api/workflow/action-buttons/available` | signed in |
| DELETE | `/api/workflow/action-buttons/{id}` | ADMIN |
| GET | `/api/workflow/action-buttons/{id}` | signed in |
| PUT | `/api/workflow/action-buttons/{id}` | ADMIN |
| POST | `/api/workflow/action-buttons/{id}/execute` | signed in |
| GET | `/api/workflow/approvals/actionable` | signed in |
| GET | `/api/workflow/approvals/my-requests` | signed in |
| GET | `/api/workflow/approvals/pending` | signed in |
| GET | `/api/workflow/approvals/stats` | signed in |
| GET | `/api/workflow/approvals/{approvalId}` | signed in |
| POST | `/api/workflow/approvals/{approvalId}/approve` | signed in |
| POST | `/api/workflow/approvals/{approvalId}/reject` | signed in |
| GET | `/api/workflow/executions` | ADMIN |
| GET | `/api/workflow/executions/workflow/{workflowId}` | ADMIN |
| GET | `/api/workflow/executions/{executionId}` | ADMIN |
| GET | `/api/workflow/jobs/stats` | ADMIN |
| GET | `/api/workflow/jobs/workflow/{workflowId}` | ADMIN |
| GET | `/api/workflow/jobs/{jobId}` | ADMIN |
| POST | `/api/workflow/jobs/{jobId}/cancel` | ADMIN |
| POST | `/api/workflow/node-test` | signed in |
| GET | `/api/workflows` | workspace reader or builder |
| POST | `/api/workflows` | workspace builder |
| DELETE | `/api/workflows/{id}` | workspace builder |
| GET | `/api/workflows/{id}` | workspace builder |
| PUT | `/api/workflows/{id}` | workspace builder |
| POST | `/api/workflows/{id}/execute` | ADMIN, USER |
| POST | `/api/workflows/{id}/publish` | workspace builder |
| POST | `/api/workflows/{id}/test` | workspace builder |
| POST | `/api/workflows/{id}/test-draft` | workspace builder |
| POST | `/api/workflows/{id}/test/{version}` | workspace builder |
| PUT | `/api/workflows/{id}/toggle-status` | workspace builder |
| GET | `/api/workflows/{id}/version/current` | workspace builder |
| GET | `/api/workflows/{id}/version/draft` | workspace builder |
| GET | `/api/workflows/{id}/version/{version}` | workspace builder |
| GET | `/api/workflows/{id}/versions` | workspace builder |
| POST | `/internal/workflow/execute/{workflowName}` | signed in |
| POST | `/internal/workflow/execute/{workflowName}/with-user` | signed in |

## workspace

| Method | Path | Who |
| --- | --- | --- |
| POST | `/api/workspace-ownership/applications/{id}/copy` | workspace builder |
| GET | `/api/workspace-ownership/migration-report` | ADMIN |
| GET | `/api/workspace-ownership/workspaces` | workspace builder |
| GET | `/api/workspace-ownership/{kind}` | ADMIN |
| POST | `/api/workspace-ownership/{kind}/{id}/move-to-global` | ADMIN |
| POST | `/api/workspace-ownership/{kind}/{id}/move-to-workspace` | ADMIN |
| GET | `/api/workspace-ownership/{kind}/{ref}` | workspace builder |
| PUT | `/api/workspace-ownership/{kind}/{ref}/assignments` | ADMIN |
| GET | `/api/workspace-settings/{key}` | signed in |
| GET | `/api/workspace-settings/{key}/content` | signed in |
| GET | `/api/workspace-settings/{key}/data-sources` | signed in |
| PUT | `/api/workspace-settings/{key}/general` | signed in |
| GET | `/api/workspace-settings/{key}/globals` | signed in |
| PUT | `/api/workspace-settings/{key}/members` | signed in |
| GET | `/api/workspace-settings/{key}/people` | signed in |
| PUT | `/api/workspace-settings/{key}/theme` | signed in |
| GET | `/api/workspaces` | ADMIN |
| POST | `/api/workspaces` | ADMIN |
| GET | `/api/workspaces/mine` | signed in |
| DELETE | `/api/workspaces/{id}` | ADMIN |
| PUT | `/api/workspaces/{id}` | ADMIN |

## Related

- [Security model](security.md)
- [Configuration](configuration.md)
