import { plausibleIdentityDetails } from '../script.js';
import assert from 'node:assert/strict';

function test(details, expected) {
  const result = plausibleIdentityDetails(details);
  assert.deepStrictEqual(result, expected);
}

// Valid hyphenated name should be kept
test({ firstName: 'Ana-Maria', lastName: 'Popescu' }, { firstName: 'Ana-Maria', lastName: 'Popescu' });

// Too short first name should be cleared
test({ firstName: 'An', lastName: 'Popescu' }, { firstName: '', lastName: 'Popescu' });

// More than two words should be cleared
test({ firstName: 'Ana Maria', lastName: 'Popescu' }, { firstName: '', lastName: 'Popescu' });

// Name with digits should be cleared
test({ firstName: 'Ana1', lastName: 'Popescu' }, { firstName: '', lastName: 'Popescu' });

console.log('All plausibleIdentityDetails tests passed');
