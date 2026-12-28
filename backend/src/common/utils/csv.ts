function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(
  headers: string[],
  rows: Array<Record<string, unknown> | unknown[]>
): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => {
    if (Array.isArray(row)) {
      return row.map(escapeCsvCell).join(',');
    }
    return headers.map((h) => escapeCsvCell(row[h])).join(',');
  });
  return [headerLine, ...dataLines].join('\r\n');
}
