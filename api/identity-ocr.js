import '../lib/config.js';
import { authenticatedDiscordId } from '../lib/auth-session.js';
import { sameOrigin, setNoStoreHeaders } from '../lib/http.js';

export default async function handler(req, res) {
  setNoStoreHeaders(res);
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Cerere respinsă' });
  if (!authenticatedDiscordId(req)) return res.status(401).json({ error: 'Autentificare necesară' });

  const apiKey = String(process.env.OCRSPACE_API_KEY || '').trim();
  if (!apiKey) return res.status(503).json({ error: 'Serviciul OCR nu este configurat.' });

  const base64 = String(req.body?.image || '');
  if (!base64 || base64.length > 10e6) return res.status(400).json({ error: 'Imaginea este prea mare.' });

  const form = new FormData();
  form.append('base64Image', `data:image/jpeg;base64,${base64}`);
  form.append('apikey', apiKey);
  form.append('language', 'eng');
  form.append('isOverlayRequired', 'false');
  form.append('OCREngine', '2');
  form.append('scale', 'true');

  const upstream = await fetch('https://api.ocr.space/parse/image', { method: 'POST', body: form });
  const data = await upstream.json().catch(() => null);
  if (!upstream.ok) {
    return res.status(upstream.status === 429 ? 429 : 502).json({ error: data?.ErrorMessage || 'OCR.space a refuzat cererea.' });
  }
  if (data?.IsErroredOnProcessing) {
    return res.status(502).json({ error: data.ErrorMessage?.[0] || 'OCR.space nu a putut citi imaginea.' });
  }
  return res.status(200).json({ text: String(data?.ParsedResults?.[0]?.ParsedText || '') });
}
