export function setNoStoreHeaders(res) {
  res.setHeader('Cache-Control', 'no-store');
}

export function requestPath(req) {
  try { return new URL(req.url || '/', 'http://localhost').pathname; } catch { return '/'; }
}

export function sameOrigin(req) {
  const site = req.headers?.['sec-fetch-site'];
  if (site) return site === 'same-origin' || site === 'none';
  const origin = req.headers?.origin;
  if (origin) {
    try { return new URL(origin).host === req.headers?.host; } catch { return false; }
  }
  return true;
}

export function clientIp(req) {
  return String(req.socket?.remoteAddress || req.headers?.['x-forwarded-for']?.split(',')?.[0]?.trim() || 'unknown');
}

const rateBuckets = new Map();

export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const bucket = (rateBuckets.get(key) || []).filter(ts => ts > now - windowMs);
  if (bucket.length >= limit) return false;
  bucket.push(now);
  rateBuckets.set(key, bucket);
  return true;
}

export function sweepRateBuckets(maxAgeMs = 24 * 60 * 60 * 1000) {
  const now = Date.now();
  for (const [key, stamps] of rateBuckets) {
    if (!stamps.some(ts => ts > now - maxAgeMs)) rateBuckets.delete(key);
  }
}

export function applyRateLimit(req, res, action, limit, windowMs, onReject) {
  const retrySeconds = Math.ceil(windowMs / 1000);
  const allowed = rateLimit(`${action}:${clientIp(req)}`, limit, windowMs);
  if (!allowed) {
    if (typeof onReject === 'function') {
      onReject(retrySeconds);
    } else {
      res.setHeader('Retry-After', String(retrySeconds));
      if (typeof res.status === 'function' && typeof res.json === 'function') {
        res.status(429).json({ error: 'Prea multe cereri. Încearcă din nou în curând.' });
      } else {
        res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ error: 'Prea multe cereri. Încearcă din nou în curând.' }));
      }
    }
    return false;
  }
  return true;
}

export function wrapExpressResponse(res) {
  res.status = code => {
    res.statusCode = code;
    return res;
  };
  res.json = data => {
    if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data));
    return res;
  };
  return res;
}
