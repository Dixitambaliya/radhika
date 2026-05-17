export interface DbConnection {
  query<T = any>(sql: string, params?: any[]): Promise<[T, any]>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
}

export interface DbInterface {
  query<T = any>(sql: string, params?: any[]): Promise<[T, any]>;
  getConnection(): Promise<DbConnection>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
}
