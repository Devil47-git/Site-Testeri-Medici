import { SupabaseKV } from './storage/supabase-kv.js';

const REPORT_CONFIG_KEY = 'panel-medici:report-config:v1';
const MAX_INTERVENTIONS = 250;
const MAX_CONFIG_LENGTH = 150000;
const TEXT_FIELDS = ['brandTitle', 'brandSubtitle', 'pageTitle', 'footerDepartment', 'footerNote'];
const reportConfigKV = new SupabaseKV();

function boundedText(value, maxLength, field, { required = false } = {}) {
  if (typeof value !== 'string') throw new Error(`${field} must be text`);
  const text = value.trim();
  if (text.length > maxLength || (required && !text)) throw new Error(`${field} is invalid`);
  return text;
}

export function normalizeReportConfig(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Report configuration is invalid');
  if (!Array.isArray(value.interventions) || value.interventions.length > MAX_INTERVENTIONS) throw new Error('Interventions are invalid');
  if (!value.texts || typeof value.texts !== 'object' || Array.isArray(value.texts)) throw new Error('Report text is invalid');

  const ids = new Set();
  const interventions = value.interventions.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`Intervention ${index + 1} is invalid`);
    const id = boundedText(item.id, 4, `Intervention ${index + 1} ID`, { required: true });
    const category = Number(item.cat);
    if (!/^[1-8]\.\d{2}$/.test(id) || Number(id[0]) !== category || ids.has(id)) {
      throw new Error(`Intervention ${index + 1} ID or category is invalid`);
    }
    ids.add(id);
    if (typeof item.enabled !== 'boolean') throw new Error(`Intervention ${index + 1} enabled flag is invalid`);
    return {
      id,
      cat: category,
      name: boundedText(item.name, 120, `Intervention ${id} name`, { required: true }),
      t: boundedText(item.t, 1000, `Intervention ${id} text`),
      reportText: boundedText(item.reportText || '', 1500, `Intervention ${id} report text`),
      enabled: item.enabled
    };
  });
  if (!interventions.length) throw new Error('At least one intervention is required');

  const texts = Object.fromEntries(TEXT_FIELDS.map(field => [
    field,
    boundedText(value.texts[field], 160, `Report text ${field}`, { required: true })
  ]));
  const normalized = { interventions, texts };
  if (JSON.stringify(normalized).length > MAX_CONFIG_LENGTH) throw new Error('Report configuration is too large');
  return normalized;
}

export async function readReportConfig() {
  if (!reportConfigKV.isConfigured) return null;
  const stored = await reportConfigKV.getJson(REPORT_CONFIG_KEY);
  return stored == null ? null : normalizeReportConfig(stored);
}

export async function writeReportConfig(config) {
  if (!reportConfigKV.isConfigured) throw new Error('Shared report configuration storage is not configured');
  const normalized = normalizeReportConfig(config);
  await reportConfigKV.setJson(REPORT_CONFIG_KEY, normalized);
  return normalized;
}

export function reportConfigStorageAvailable() {
  return reportConfigKV.isConfigured;
}
