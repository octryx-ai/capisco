package ai.octryx.capisco.moduleapi.connector;

/** READ operations return rows (data providers); WRITE operations change something (page actions, workflow nodes). */
public enum OperationKind { READ, WRITE }
