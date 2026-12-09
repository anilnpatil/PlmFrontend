export function parsePastedCells(value: string): string[][] {
  if (!value) {
    return [];
  }

  const rows: string[][] = [[]];
  let cell = '';
  let inQuotes = false;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === '"') {
      if (inQuotes && value[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (inQuotes
        && (index === value.length - 1 || value[index + 1] === '\t'
          || value[index + 1] === '\n' || value[index + 1] === '\r')) {
        inQuotes = !inQuotes;
      } else if (!inQuotes && cell.length === 0) {
        inQuotes = true;
      } else {
        cell += character;
      }
    } else if (!inQuotes && character === '\t') {
      rows[rows.length - 1].push(cell);
      cell = '';
    } else if (!inQuotes && (character === '\n' || character === '\r')) {
      rows[rows.length - 1].push(cell);
      rows.push([]);
      cell = '';
      if (character === '\r' && value[index + 1] === '\n') {
        index += 1;
      }
    } else {
      cell += character;
    }
  }

  rows[rows.length - 1].push(cell);
  const endsWithLineBreak = value.endsWith('\n') || value.endsWith('\r');
  if (endsWithLineBreak && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') {
    rows.pop();
  }
  return rows;
}
