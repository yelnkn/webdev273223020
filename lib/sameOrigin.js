// Cross-site request forgery guard (review finding R3).
// A request that changes something (anything but GET, HEAD or OPTIONS) is refused when the
// browser says it came from another site:
// - Sec-Fetch-Site: cross-site, which modern browsers send with every request; or
// - an Origin header whose host is not this site's host.
// Requests with neither header (curl, the tests, older browsers) are let through; the
// SameSite=Lax session cookie (R2) already keeps the cookie off cross-site posts there.

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originHost(origin) {
  try {
    return new URL(origin).host;
  } catch {
    return null; // "null" or garbage: treat as another site
  }
}

function sameOriginOnly(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const fetchSite = req.get('sec-fetch-site');
  const origin = req.get('origin');
  const ownHost = req.get('x-forwarded-host') || req.get('host');

  const crossSite = fetchSite === 'cross-site' || (origin !== undefined && originHost(origin) !== ownHost);
  if (crossSite) {
    return res.status(403).json({ error: 'Requests from other sites are not allowed' });
  }
  return next();
}

module.exports = { sameOriginOnly };
