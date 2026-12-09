import { describe, expect, it } from 'vitest';

import { parsePastedCells } from './io-list-grid';

describe('parsePastedCells', () => {
  it('splits copied spreadsheet rows and columns', () => {
    expect(parsePastedCells('Tag\tSignal\r\nP-101\tDI\nP-102\tDO')).toEqual([
      ['Tag', 'Signal'],
      ['P-101', 'DI'],
      ['P-102', 'DO'],
    ]);
  });

  it('preserves quoted tabs and newlines inside a cell', () => {
    expect(parsePastedCells('"Tag\t1"\t"Line one\nLine two"')).toEqual([
      ['Tag\t1', 'Line one\nLine two'],
    ]);
  });

  it('does not add an extra row for a final line break', () => {
    expect(parsePastedCells('A\tB\n')).toEqual([['A', 'B']]);
  });

  it('keeps literal quote characters in unquoted cells', () => {
    expect(parsePastedCells('Say "hello"\tOK')).toEqual([['Say "hello"', 'OK']]);
  });
});
