import '../lib/config.js';
import { authenticatedDiscordId, clearAuthCookie } from '../lib/auth-session.js';
import { sameOrigin } from '../lib/http.js';
import { publicUserForDiscordId } from '../lib/public-user.js';
import { readTestDefinitions, writeTestDefinitions } from '../lib/test-definitions-store.js';

function json(res, status, body) {
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'PUT') {
    return json(res, 405, { error: 'Method not allowed' });
  }

  const discordId = authenticatedDiscordId(req);
  if (!discordId) return json(res, 401, { error: 'Autentificare necesară' });

  let user;
  try {
    user = await publicUserForDiscordId(discordId);
  } catch (error) {
    console.error('Test definition authorization failed:', error);
    return json(res, 503, { error: 'Verificarea accesului nu este disponibilă momentan.' });
  }

  if (!user) {
    clearAuthCookie(res);
    return json(res, 401, { error: 'Autentificare necesară' });
  }

  if (req.method === 'GET') {
    const definitions = await readTestDefinitions();
    if (!definitions) return json(res, 500, { error: 'Nu am putut citi definițiile testelor' });
    const allowed = user.isLeadership
      ? Object.keys(definitions)
      : [...new Set([...(user.allowedTests || []), ...(user.eligibleSpecializations || []), ...(user.grantedTests || [])])];
    const filtered = Object.fromEntries(Object.entries(definitions).filter(([name]) => allowed.includes(name)));
    return json(res, 200, { definitions: filtered });
  }

  if (!sameOrigin(req)) return json(res, 403, { error: 'Cerere respinsă' });
  if (!user.isLeadership) return json(res, 403, { error: 'Doar conducerea poate edita testele' });

  const payload = req.body;
  if (!payload || typeof payload.definitions !== 'object' || Array.isArray(payload.definitions) || !payload.definitions) {
    return json(res, 400, { error: 'Câmpul definitions lipsește' });
  }

  try {
    await writeTestDefinitions(payload.definitions);
    return json(res, 200, { success: true });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Salvarea a eșuat' });
  }
}
