const standardColumns = ['rt', 'stimulus', 'response', 'trial_type', 'trial_index', 'time_elapsed', 'internal_node_id'];

function cell(value) {
  let text = '';
  if (value !== undefined && value !== null) {
    text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  }
  // Spreadsheet apps can interpret free-text answers as formulas.
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function encodeCsv(rows) {
  const fields = new Set(rows.flatMap(Object.keys));
  const extraFields = [...fields].filter(field => !standardColumns.includes(field)).sort();
  const columns = [...standardColumns, ...extraFields];
  const lines = [
    columns.map(cell).join(','),
    ...rows.map(row => columns.map(column => cell(Object.hasOwn(row, column) ? row[column] : undefined)).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
