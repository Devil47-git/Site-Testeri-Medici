import './config.js';

export function departmentMemberSheetRange(requiredColumn = 'U') {
  const range = process.env.GOOGLE_SHEETS_RANGE || process.env.GOOGLE_SHEET_RANGE || 'LISTA DEPARTAMENT!A1:U400';
  const match = /^(.*!)([A-Z]+)(\d*):([A-Z]+)(\d*)$/.exec(range);
  if (!match) return range;
  const columnNumber = column => [...column].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0);
  if (columnNumber(match[4]) >= columnNumber(requiredColumn)) return range;
  return `${match[1]}${match[2]}${match[3]}:${requiredColumn}${match[5]}`;
}
