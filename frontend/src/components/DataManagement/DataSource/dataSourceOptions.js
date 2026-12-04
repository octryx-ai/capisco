import { Boxes, Cloud, Server, Zap } from 'lucide-react';

export const INITIAL_DATA_SOURCE = {
  name: '',
  sourceType: 'DATABASE', // DATABASE, EXTERNAL_DATABASE, REDIS or DYNAMODB
  driverClass: '',
  host: '',
  port: '',
  database: '',
  schema: '',
  username: '',
  password: '',
  connectionUrl: '',
  useCustomUrl: false,
  additionalParameters: {},
  apiKey: '',
  apiSecret: '',
  baseUrl: '',
  authType: '',
  externalDatabaseName: '', // Name of external database like 'postgresql'
  externalApiCategory: 'SQL', // SQL or KEY_VALUE for EXTERNAL_DATABASE
  // The backend queries every source directly - the only connection mode there is
  connectionMode: 'DIRECT',
  // The column carrying the tenant in this source; empty = no separation
  tenantColumn: '',
  // Empty = data id, PROPERTY = the tenant property named below, NO_TENANT = no tenant data
  tenantKeyKind: '',
  tenantKeyProperty: '',
  // Never exported by the staging; mirrored environments then drop it.
  localOnly: false,
  // Trino: JWT file instead of user/password, and asking as the signed-in user
  tokenFile: '',
  impersonateUser: false
};

export const COMMON_DRIVERS = [
  { name: 'MySQL', value: 'com.mysql.cj.jdbc.Driver' },
  { name: 'PostgreSQL', value: 'org.postgresql.Driver' },
  { name: 'Microsoft SQL Server', value: 'com.microsoft.sqlserver.jdbc.SQLServerDriver' },
  { name: 'Oracle', value: 'oracle.jdbc.OracleDriver' },
  { name: 'MariaDB', value: 'org.mariadb.jdbc.Driver' },
  { name: 'H2 Database', value: 'org.h2.Driver' },
  { name: 'Trino (database field = catalogue, empty password without TLS)', value: 'io.trino.jdbc.TrinoDriver' },
  { name: 'ClickHouse (HTTP; TLS: port 8443 + parameters ssl=true, sslmode, sslrootcert)', value: 'com.clickhouse.jdbc.ClickHouseDriver' },
  { name: 'SQLite', value: 'org.sqlite.JDBC' }
];

export const AUTH_TYPES = [
  { name: 'API Key', value: 'API_KEY' },
  { name: 'Bearer Token', value: 'BEARER_TOKEN' },
  { name: 'OAuth2', value: 'OAUTH2' },
  { name: 'Basic Auth', value: 'BASIC_AUTH' }
];

export const SOURCE_TYPES = [
  { value: 'DATABASE', id: 'sourceType-database', Icon: Server, title: 'Internal Database', help: 'Direct JDBC connection to database' },
  { value: 'EXTERNAL_DATABASE', id: 'sourceType-external', Icon: Cloud, title: 'External Database', help: 'The backend connects to it directly' },
  { value: 'REDIS', id: 'sourceType-redis', Icon: Zap, title: 'Redis', help: 'Key-Value (direkt)' },
  { value: 'DYNAMODB', id: 'sourceType-dynamodb', Icon: Boxes, title: 'DynamoDB', help: 'Key-Value (AWS / lokal)' },
];

/** The usual port of a JDBC driver, or '' when there is none worth suggesting. */
export function getDefaultPort(driverClass) {
  if (!driverClass) return '';

  const driver = driverClass.toLowerCase();
  if (driver.includes('mysql') || driver.includes('mariadb')) return 3306;
  if (driver.includes('postgresql')) return 5432;
  if (driver.includes('sqlserver')) return 1433;
  if (driver.includes('oracle')) return 1521;
  if (driver.includes('db2')) return 50000;
  if (driver.includes('h2')) return 9092;

  return '';
}
