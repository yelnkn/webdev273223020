// Session cookie settings (review finding R2).
// - httpOnly: page scripts cannot read the cookie.
// - sameSite 'lax': the browser does not send it with a form posted from another site.
// - secure in production: only sent over HTTPS. Render ends HTTPS at its proxy, so the app
//   must trust that one proxy (trustProxy) to know the request was HTTPS; otherwise
//   express-session would refuse to set a Secure cookie at all.

function sessionCookie(env = process.env) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production'
  };
}

function trustProxy(env = process.env) {
  return env.NODE_ENV === 'production' ? 1 : false;
}

module.exports = { sessionCookie, trustProxy };
