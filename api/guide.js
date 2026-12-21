import '../lib/config.js';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
let sanitizeHtml = null;
try {
  sanitizeHtml = (await import('sanitize-html')).default;
} catch (error) {
  console.error('Guide sanitizer could not be loaded:', error);
}
import { callsignNumber, LEADERSHIP_MAX } from '../lib/access/shared.js';
import { SupabaseKV } from '../lib/storage/supabase-kv.js';
import { authenticatedDiscordId } from '../lib/auth-session.js';
import { sameOrigin } from '../lib/http.js';
import { CERTIFICATE_TRUSA_CONTENT } from '../lib/medical-materials.js';
import { departmentMemberSheetRange } from '../lib/department-sheet.js';

const SHEET_ID = process.env.GOOGLE_SHEETS_ID || '1uaXnzKcNeOOXrQB2TU2aGrq9ZTie4AeFlAUX_FhH06M';
const MEMBER_RANGE = departmentMemberSheetRange();
const GUIDE_OVERRIDE_KEY = 'panel-medici:guide:overrides';
const MDT_GUIDE_SECTIONS = new Set([
  'introducere', 'acces-mdt', 'dashboard', 'dispecerat', 'harta-live',
  'cautare', 'fise-interventie', 'certificate', 'consult-farmacie',
  'personal-pontaj', 'explicatii-foto'
]);
const MAX_GUIDE_SECTION_LENGTH = 1000000;
const guideRedis = new SupabaseKV();
const safeStyleValue = /^(?!.*(?:url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding)).*$/i;
const allowedStyleProperties = [
  'align-items', 'background', 'background-color', 'border', 'border-radius', 'box-shadow',
  'border-bottom', 'border-collapse', 'border-spacing', 'border-top', 'color', 'cursor',
  'display', 'flex', 'flex-direction', 'flex-wrap', 'font-family', 'font-size', 'font-style',
  'font-weight', 'gap', 'grid-template-columns', 'height', 'justify-content', 'letter-spacing',
  'line-height', 'list-style', 'margin', 'margin-left', 'margin-top', 'max-height', 'max-width',
  'min-height', 'min-width', 'object-fit', 'overflow', 'overflow-x', 'padding', 'padding-left',
  'text-align', 'text-decoration', 'text-shadow', 'text-transform', 'white-space', 'width'
];
const guideSanitizerOptions = {
  allowedTags: [...new Set([...sanitizeHtml.defaults.allowedTags, 'button', 'figure', 'figcaption', 'img', 'video', 'source'])],
  allowedAttributes: {
    '*': ['class', 'id', 'title', 'style', 'role', 'aria-label', 'aria-hidden', 'data-jaf', 'data-jaf-tab', 'data-guide-target', 'data-guide-jaf-open'],
    a: ['href', 'target', 'rel'],
    button: ['type'],
    img: ['src', 'alt', 'width', 'height', 'loading'],
    video: ['src', 'poster', 'controls', 'width', 'height'],
    source: ['src', 'type']
  },
  allowedStyles: {
    '*': Object.fromEntries(allowedStyleProperties.map(property => [property, [safeStyleValue]]))
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false
};

function json(res, status, body) { return res.status(status).json(body); }
export function sanitizeGuideSection(content) {
  const source = String(content || '');
  if (!sanitizeHtml) {
    return source
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
      .replace(/\s(?:on[a-z]+)\s*=\s*(["']).*?\1/gi, '')
      .replace(/\b(?:href|src)\s*=\s*(["']?)\s*(?:javascript|data):[^"'\s>]*\1/gi, '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
      .replace(/\sstyle\s*=\s*(["']).*?\1/gi, '');
  }
  return sanitizeHtml(source, guideSanitizerOptions);
}
function guideSectionIds(html) {
  const ids = new Set();
  for (const match of html.matchAll(/<([a-z][\w:-]*)\b([^>]*)>/gi)) {
    const attributes = match[2];
    if (!/\bclass\s*=\s*(['"])[^'"]*\bsection\b[^'"]*\1/i.test(attributes)) continue;
    const id = attributes.match(/\bid\s*=\s*(['"])([^'"]+)\1/i)?.[2];
    if (id) ids.add(id);
  }
  return ids;
}
async function readGuideSource() {
  const sourcePath = fileURLToPath(new URL('../lib/guide-index.html', import.meta.url));
  return fs.readFile(sourcePath, 'utf8');
}
function removeRepartitionSystem(html) {
  return html.replace(
    /<div id="repartizare-zone" class="section">[\s\S]*?(?=<div id="ghid-jaf" class="section">)/i,
    '<div id="repartizare-zone" class="section">\n<div style="max-width:1100px;margin:0 auto;padding:24px;border-radius:24px;background:#f3f7ff"><h2 style="margin:0 0 16px;text-align:center;color:#245ab1">Repartizare Zone</h2><img src="img_repartizare_noua.png" alt="Harta de repartizare a zonelor medicale" style="display:block;width:100%;height:auto;max-height:78vh;object-fit:contain;margin:0 auto;border-radius:16px"></div>\n</div>\n                '
  );
}
function googleSheetsLookupError(cause) {
  const error = new Error('Google Sheets member lookup failed', { cause });
  error.statusCode = 502;
  return error;
}
async function readPublicMembers() {
  const key = process.env.GOOGLE_API_KEY;
  if (!key) {
    const error = new Error('Google Sheets member lookup is not configured');
    error.statusCode = 503;
    throw error;
  }
  let response;
  try {
    response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(MEMBER_RANGE)}?key=${encodeURIComponent(key)}`);
  } catch (error) {
    throw googleSheetsLookupError(error);
  }
  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw googleSheetsLookupError(error);
  }
  if (!response.ok || !Array.isArray(data.values)) {
    throw googleSheetsLookupError();
  }
  return data.values.slice(1).filter(Array.isArray);
}
async function authorizedDepartmentMember(req) {
  const discordId = authenticatedDiscordId(req);
  if (!discordId) return { errorStatus: 401, error: 'Authentication required' };
  const members = await readPublicMembers();
  const member = members.find(row => String(row[20] || '').trim() === discordId);
  const memberCallsign = callsignNumber(member?.[2]);
  if (!memberCallsign || memberCallsign > 650) {
    return { errorStatus: 403, error: 'Requester is not a department member with callsign 001-650' };
  }
  return { member };
}
async function readGuideOverrides() {
  if (!guideRedis.isConfigured) return {};
  const result = await guideRedis.command('HGETALL', GUIDE_OVERRIDE_KEY);
  if (!Array.isArray(result)) return {};
  const overrides = {};
  for (let index = 0; index + 1 < result.length; index += 2) {
    overrides[String(result[index])] = String(result[index + 1]);
  }
  return overrides;
}
function insertGuideOverrides(html, overrides, validSections) {
  const templates = Object.entries(overrides)
    .filter(([section, content]) => validSections.has(section) && typeof content === 'string')
    .map(([section, content]) => `<template data-guide-override="${section}">${sanitizeGuideSection(content)}</template>`)
    .join('');
  return html.replace(/<\/head\s*>/i, `${templates}</head>`);
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });

  try {
    const html = removeRepartitionSystem(await readGuideSource());
    const validSections = guideSectionIds(html);
    if (req.method === 'GET') {
      const access = await authorizedDepartmentMember(req);
      if (access.errorStatus) return json(res, access.errorStatus, { error: access.error });
      if (req.query?.section === 'certifica-trusa') {
        if (callsignNumber(access.member[2]) > LEADERSHIP_MAX) {
          return json(res, 403, { error: 'Doar conducerea poate accesa materialul Certificat Prim Ajutor.' });
        }
        return json(res, 200, { content: CERTIFICATE_TRUSA_CONTENT });
      }
      if (req.query?.section === 'mdt-overrides') {
        let overrides = {};
        try {
          const allOverrides = await readGuideOverrides();
          overrides = Object.fromEntries(
            Object.entries(allOverrides)
              .filter(([key]) => key.startsWith('mdt:') && MDT_GUIDE_SECTIONS.has(key.slice(4)))
              .map(([key, value]) => [key.slice(4), value])
          );
        } catch (error) {
          console.error('MDT guide overrides could not be loaded:', error);
        }
        return json(res, 200, { overrides });
      }
      let overrides = {};
      try {
        overrides = await readGuideOverrides();
      } catch (error) {
        console.error('Guide overrides could not be loaded; serving the bundled guide:', error);
        res.setHeader('X-Guide-Overrides-Status', 'unavailable');
      }
      const bundledGuide = html
        .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
        .replace(/<link\b[^>]*>/gi, tag => /\bhref\s*=\s*(['"])https?:/i.test(tag) ? '' : tag)
        .replace(/(href|src)=(['"])(?!https?:|data:|#|\/)([^'"]+)\2/gi, (_, attribute, quote, resource) => `${attribute}=${quote}/assets/guide/${resource.split('/').map(encodeURIComponent).join('/').replace(/%2F/gi, '/').replace(/%20/gi, '%20')}${quote}`);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(insertGuideOverrides(bundledGuide, overrides, validSections));
    }

    if (!sameOrigin(req)) return json(res, 403, { error: 'Cross-origin request rejected' });
    const access = await authorizedDepartmentMember(req);
    if (access.errorStatus) return json(res, access.errorStatus, { error: access.error });
    const section = typeof req.body?.section === 'string' ? req.body.section.trim() : '';
    const content = req.body?.content;
    const isMdtSection = section.startsWith('mdt:') && MDT_GUIDE_SECTIONS.has(section.slice(4));
    if (!validSections.has(section) && !isMdtSection) return json(res, 400, { error: 'Invalid guide section' });
    if (typeof content !== 'string' || content.length > MAX_GUIDE_SECTION_LENGTH) {
      return json(res, 413, { error: 'Guide section content is invalid or too large' });
    }
    if (!guideRedis.isConfigured) return json(res, 503, { error: 'Guide editing storage is not configured' });

    const requesterCallsign = callsignNumber(access.member[2]);
    if (requesterCallsign < 1 || requesterCallsign > LEADERSHIP_MAX) {
      return json(res, 403, { error: 'Only leadership can edit the hospital guide' });
    }

    const sanitizedContent = sanitizeGuideSection(content);
    await guideRedis.command('HSET', GUIDE_OVERRIDE_KEY, section, sanitizedContent);
    return json(res, 200, { success: true, section, content: sanitizedContent, savedAt: new Date().toISOString() });
  } catch (error) {
    console.error('Guide request failed:', error);
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
    return json(res, status, {
      error: status === 503
        ? 'Lista membrilor nu este configurată pe server.'
        : status === 502
          ? 'Lista membrilor nu a putut fi accesată momentan.'
          : 'The hospital guide could not be loaded or saved.'
    });
  }
}
