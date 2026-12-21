import '../lib/config.js';
import { authenticatedDiscordId, clearAuthCookie } from '../lib/auth-session.js';
import { sameOrigin } from '../lib/http.js';
import { publicUserForDiscordId } from '../lib/public-user.js';
import { normalizeReportConfig, readReportConfig, reportConfigStorageAvailable, writeReportConfig } from '../lib/report-config-store.js';

function json(res, status, body) {
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'PUT') return json(res, 405, { error: 'Method not allowed' });

  const discordId = authenticatedDiscordId(req);
  if (!discordId) return json(res, 401, { error: 'Autentificare necesară' });

  let user;
  try {
    user = await publicUserForDiscordId(discordId);
  } catch (error) {
    console.error('Report configuration authorization failed:', error);
    return json(res, 503, { error: 'Verificarea accesului nu este disponibilă momentan.' });
  }
  if (!user) {
    clearAuthCookie(res);
    return json(res, 401, { error: 'Autentificare necesară' });
  }
  if (!user.csNum || user.csNum > 650) return json(res, 403, { error: 'Acces permis doar membrilor departamentului.' });

  if (req.method === 'GET') {
    try {
      const config = await readReportConfig();
      return json(res, 200, { config, canEdit: Boolean(user.isLeadership), storageAvailable: reportConfigStorageAvailable() });
    } catch (error) {
      console.error('Report configuration load failed:', error);
      return json(res, 503, { error: 'Structura rapoartelor nu a putut fi încărcată.' });
    }
  }

  if (!sameOrigin(req)) return json(res, 403, { error: 'Cerere respinsă' });
  if (!user.isLeadership) return json(res, 403, { error: 'Doar conducerea poate edita structura rapoartelor.' });
  let config;
  try {
    config = normalizeReportConfig(req.body?.config);
  } catch (error) {
    return json(res, 400, { error: error.message || 'Structura rapoartelor este invalidă.' });
  }
  if (!reportConfigStorageAvailable()) return json(res, 503, { error: 'Stocarea comună a rapoartelor nu este configurată.' });
  try {
    const savedConfig = await writeReportConfig(config);
    return json(res, 200, { success: true, config: savedConfig });
  } catch (error) {
    console.error('Report configuration storage failed:', error);
    return json(res, 503, { error: 'Structura rapoartelor nu a putut fi salvată în stocarea comună.' });
  }
}
