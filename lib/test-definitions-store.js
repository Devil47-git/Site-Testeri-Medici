import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { SupabaseKV } from './storage/supabase-kv.js';

const FILE = fileURLToPath(new URL('./test-definitions-bundle.js', import.meta.url));
const MARKER = 'const MEDICAL_TESTS = ';
const TEST_DEFINITIONS_KEY = 'panel-medici:test-definitions:v1';
const kv = new SupabaseKV();

async function readBundledTestDefinitions() {
  try {
    const source = await fs.readFile(FILE, 'utf8');
    const start = source.indexOf(MARKER);
    if (start === -1) return null;
    let i = start + MARKER.length;
    while (i < source.length && /\s/.test(source[i])) i++;
    if (source[i] !== '{') return null;
    const begin = i;
    let depth = 0, inString = false, quote = '', escaped = false;
    for (; i < source.length; i++) {
      const ch = source[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === quote) inString = false;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') { inString = true; quote = ch; continue; }
      if (ch === '{' || ch === '[' || ch === '(') depth++;
      else if (ch === '}' || ch === ']' || ch === ')') {
        depth--;
        if (depth === 0) {
          const literal = source.slice(begin, i + 1);
          try { return Function(`"use strict"; return (${literal});`)(); }
          catch { return null; }
        }
      }
    }
    return null;
  } catch { return null; }
}

export function applyBundledParachutismRequirements(definitions, bundled) {
  const testName = 'Test parașutiști';
  const current = definitions?.[testName];
  const updated = bundled?.[testName];
  if (!current || typeof current !== 'object' || !updated) return definitions;
  return {
    ...definitions,
    [testName]: {
      ...current,
      instructions: updated.instructions,
      eligibilityCriteria: updated.eligibilityCriteria,
      testerInformation: updated.testerInformation
    }
  };
}

/**
 * Reads persisted test definitions from Supabase KV when available,
 * falling back to the server-only test bundle.
 */
export async function readTestDefinitions() {
  const bundled = await readBundledTestDefinitions();
  if (kv.isConfigured) {
    try {
      const stored = await kv.getJson(TEST_DEFINITIONS_KEY);
      if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
        return applyBundledParachutismRequirements(stored, bundled);
      }
    } catch (error) {
      console.error('Test definitions KV read failed:', error);
    }
  }
  return bundled;
}

/**
 * Persists test definitions to Supabase KV and the server-only bundle when writable.
 */
export async function writeTestDefinitions(definitions) {
  let savedToKv = false;
  if (kv.isConfigured) {
    await kv.setJson(TEST_DEFINITIONS_KEY, definitions);
    savedToKv = true;
  } else if (process.env.VERCEL) {
    throw new Error('Shared test-definition storage is not configured');
  }
  try {
    const body = JSON.stringify(definitions, null, 2);
    await fs.writeFile(FILE, `${MARKER}${body};\n`, 'utf8');
  } catch (error) {
    if (!savedToKv) throw error;
  }
  return definitions;
}
