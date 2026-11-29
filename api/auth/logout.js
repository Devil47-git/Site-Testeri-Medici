import { clearAuthCookie } from '../../lib/auth-session.js';
import { sameOrigin, setNoStoreHeaders } from '../../lib/http.js';

export default async function handler(req, res) {
  setNoStoreHeaders(res);
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Cerere respinsă' });
  clearAuthCookie(res);
  return res.status(200).json({ success: true });
}
