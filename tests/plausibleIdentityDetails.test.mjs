import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const scriptSource = readFileSync(join(here, '..', 'script.js'), 'utf8');

function extract(name) {
  const start = scriptSource.indexOf(`function ${name}(`);
  if (start === -1) throw new Error(`function ${name} not found`);
  let depth = 0;
  let i = scriptSource.indexOf('{', start);
  for (; i < scriptSource.length; i += 1) {
    if (scriptSource[i] === '{') depth += 1;
    else if (scriptSource[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  return scriptSource.slice(start, i + 1);
}

const plausibleIdentityDetails = new Function(`${extract('plausibleIdentityDetails')}\nreturn plausibleIdentityDetails;`)();

function test(details, expected) {
  const result = plausibleIdentityDetails(details);
  assert.deepStrictEqual(result, expected);
}

// Valid hyphenated name should be kept
test({ firstName: 'Ana-Maria', lastName: 'Popescu' }, { firstName: 'Ana-Maria', lastName: 'Popescu' });

// Too short first name should be cleared
test({ firstName: 'An', lastName: 'Popescu' }, { firstName: '', lastName: 'Popescu' });

// Valid two-word first name should be kept (e.g. Ana Maria)
test({ firstName: 'Ana Maria', lastName: 'Popescu' }, { firstName: 'Ana Maria', lastName: 'Popescu' });

// More than two words should be cleared (e.g. Ana Maria Elena)
test({ firstName: 'Ana Maria Elena', lastName: 'Popescu' }, { firstName: '', lastName: 'Popescu' });

// Name with digits should be cleared
test({ firstName: 'Ana1', lastName: 'Popescu' }, { firstName: '', lastName: 'Popescu' });

console.log('All plausibleIdentityDetails tests passed');
