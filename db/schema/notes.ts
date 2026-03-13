export function buildNotesSql(notesTable: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${notesTable} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      model_number VARCHAR(120) NOT NULL,
      description TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_${notesTable}_model_number (model_number),
      KEY idx_${notesTable}_created_at (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;
}
