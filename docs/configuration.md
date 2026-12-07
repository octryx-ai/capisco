# Configuration

Capisco is configured with environment variables (or the same `KEY=value` lines in `backend/.env` when the
backend starts from the `backend` directory; real environment variables win). The tables list every variable
that `application.yml` reads, by area, with the Spring property it sets and its default. Any other Spring
property can be set the same way (`APP_FOO_BAR` for `app.foo-bar`). Generated from `application.yml`; do not
edit by hand.

The security-relevant settings are explained in [Security model](security.md); a first installation is in
[Getting started](getting-started.md).

54 variables.

## `spring.datasource`

| Variable | Property | Default |
| --- | --- | --- |
| `SPRING_DATASOURCE_URL` | `spring.datasource.url` | `jdbc:postgresql://localhost:5432/capisco` |
| `SPRING_DATASOURCE_USERNAME` | `spring.datasource.username` | `capisco` |
| `SPRING_DATASOURCE_PASSWORD` | `spring.datasource.password` | (empty) |
| `DB_POOL_MAX` | `spring.datasource.hikari.maximum-pool-size` | `30` |
| `DB_POOL_MIN` | `spring.datasource.hikari.minimum-idle` | `5` |

## `spring.kafka`

| Variable | Property | Default |
| --- | --- | --- |
| `SPRING_KAFKA_BOOTSTRAP_SERVERS` | `spring.kafka.bootstrap-servers` | `localhost:9092` |

## `spring.mail`

| Variable | Property | Default |
| --- | --- | --- |
| `SPRING_MAIL_PORT` | `spring.mail.port` | `587` |
| `SPRING_MAIL_USERNAME` | `spring.mail.username` | (empty) |
| `SPRING_MAIL_PASSWORD` | `spring.mail.password` | (empty) |
| `SPRING_MAIL_SMTP_AUTH` | `spring.mail.properties.mail.smtp.auth` | `true` |
| `SPRING_MAIL_STARTTLS` | `spring.mail.properties.mail.smtp.starttls.enable` | `true` |

## `spring.mvc`

| Variable | Property | Default |
| --- | --- | --- |
| `CORS_ALLOWED_ORIGINS` | `spring.mvc.cors.allowed-origins` | `http://localhost:3000,http://127.0.0.1:3000` |

## `app.default-time-zone`

| Variable | Property | Default |
| --- | --- | --- |
| `APP_DEFAULT_TIME_ZONE` | `app.default-time-zone` | `UTC` |

## `app.workflow`

| Variable | Property | Default |
| --- | --- | --- |
| `WORKFLOW_KAFKA_TRIGGERS_ENABLED` | `app.workflow.queue-triggers.kafka.enabled` | `false` |
| `WORKFLOW_KAFKA_TRIGGERS_GROUP` | `app.workflow.queue-triggers.kafka.group-id` | `capisco-workflow-triggers` |
| `WORKFLOW_KAFKA_TRIGGER_MAPPINGS` | `app.workflow.queue-triggers.kafka.mappings` | (empty) |
| `WORKFLOW_ACTIVEMQ_TRIGGER_ENABLED` | `app.workflow.queue-triggers.activemq.enabled` | `false` |
| `WORKFLOW_ACTIVEMQ_TRIGGER_QUEUE` | `app.workflow.queue-triggers.activemq.queue` | `workflow-in` |
| `WORKFLOW_ACTIVEMQ_TRIGGER_WORKFLOW` | `app.workflow.queue-triggers.activemq.workflow` | (empty) |

## `app.notifications`

| Variable | Property | Default |
| --- | --- | --- |
| `NOTIFY_MAX_RETRIES` | `app.notifications.max-retries` | `3` |
| `NOTIFY_EMAIL_ENABLED` | `app.notifications.email.enabled` | `false` |
| `NOTIFY_EMAIL_FROM` | `app.notifications.email.from` | `noreply@capisco.local` |
| `NOTIFY_SLACK_ENABLED` | `app.notifications.slack.enabled` | `false` |
| `NOTIFY_SLACK_WEBHOOK_URL` | `app.notifications.slack.webhook-url` | (empty) |
| `NOTIFY_WEBHOOK_ENABLED` | `app.notifications.webhook.enabled` | `true` |
| `NOTIFY_WEBHOOK_DEFAULT_URL` | `app.notifications.webhook.default-url` | (empty) |
| `NOTIFY_SMS_ENABLED` | `app.notifications.sms.enabled` | `false` |
| `NOTIFY_SMS_URL` | `app.notifications.sms.url` | (empty) |

## `app.jwt`

| Variable | Property | Default |
| --- | --- | --- |
| `JWT_SECRET` | `app.jwt.secret` | (empty) |
| `JWT_EXPIRATION_MS` | `app.jwt.expirationMs` | `28800000` |

## `app.auth`

| Variable | Property | Default |
| --- | --- | --- |
| `LOGIN_RATE_LIMIT_PER_IP` | `app.auth.login-rate-limit.per-ip` | `30` |
| `LOGIN_RATE_LIMIT_WINDOW_MINUTES` | `app.auth.login-rate-limit.window-minutes` | `5` |

## `app.mcp`

| Variable | Property | Default |
| --- | --- | --- |
| `MCP_REGISTRATIONS_PER_IP_PER_HOUR` | `app.mcp.registrations-per-ip-per-hour` | `10` |
| `MCP_MAX_CLIENTS` | `app.mcp.max-clients` | `500` |

## `app.oauth`

| Variable | Property | Default |
| --- | --- | --- |
| `OAUTH_ADMIN_GROUPS` | `app.oauth.admin-groups` | (empty) |

## `app.audit`

| Variable | Property | Default |
| --- | --- | --- |
| `AUDIT_ENABLED` | `app.audit.enabled` | `true` |
| `AUDIT_LOG_FILE` | `app.audit.log-file` | `./logs/audit.log` |
| `ACCESS_LOG_RETENTION_DAYS` | `app.audit.access-log.retention-days` | `90` |
| `ACCESS_LOG_RETENTION_CRON` | `app.audit.access-log.retention-cron` | `0 17 3 * * *` |

## `app.connectors`

| Variable | Property | Default |
| --- | --- | --- |
| `CONNECTOR_POLICY_JSON` | `app.connectors.policy-json` | (empty) |
| `CONNECTOR_TIMEOUT_MS` | `app.connectors.timeout-ms` | `10000` |
| `CONNECTOR_MAX_RESPONSE_BYTES` | `app.connectors.max-response-bytes` | `2097152` |
| `CONNECTOR_READ_AUDIT` | `app.connectors.read-audit` | `sampled` |
| `CONNECTOR_READ_AUDIT_INTERVAL_SECONDS` | `app.connectors.read-audit-interval-seconds` | `300` |

## `app.datasource`

| Variable | Property | Default |
| --- | --- | --- |
| `APP_DATASOURCE_SESSION_TIME_ZONE` | `app.datasource.session-time-zone` | `UTC` |

## `app.staging`

| Variable | Property | Default |
| --- | --- | --- |
| `APP_STAGING_FOLDER_BASE` | `app.staging.folder-base` | (empty) |

## `app.datasources`

| Variable | Property | Default |
| --- | --- | --- |
| `APP_TRINO_TOKEN_DIRECTORY` | `app.datasources.trino-token-directory` | (empty) |

## `jasypt.encryptor`

| Variable | Property | Default |
| --- | --- | --- |
| `JASYPT_ENCRYPTOR_PASSWORD` | `jasypt.encryptor.password` | (empty) |

## `capisco.reports`

| Variable | Property | Default |
| --- | --- | --- |
| `CAPISCO_REPORTS_RENDERER_URL` | `capisco.reports.renderer.url` | (empty) |
| `CAPISCO_REPORTS_RENDER_APP_URL` | `capisco.reports.render.app-url` | (empty) |
| `CAPISCO_REPORTS_RENDER_PORT` | `capisco.reports.render.port` | `0` |
| `CAPISCO_REPORTS_RENDER_TIMEOUT` | `capisco.reports.render.timeout` | `90s` |
| `CAPISCO_REPORTS_RENDER_MAX_BYTES` | `capisco.reports.render.max-bytes` | `52428800` |
| `CAPISCO_REPORTS_RENDER_MAX_CONCURRENT` | `capisco.reports.render.max-concurrent` | `2` |

## Related

- [Security model](security.md)
- [Getting started](getting-started.md)
