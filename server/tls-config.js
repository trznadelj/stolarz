'use strict';

const path = require('path');
const fs = require('fs');

// Wybór trybu serwera: HTTPS gdy istnieją key+cert (env HTTPS_KEY/HTTPS_CERT lub .certs/*.pem), inaczej HTTP.
function resolveTlsConfig(options) {
  const opts = options || {};
  const root = opts.root || process.cwd();
  const env = opts.env || process.env;
  const exists = typeof opts.exists === 'function' ? opts.exists : fs.existsSync;
  const keyPath = env.HTTPS_KEY ? path.resolve(root, env.HTTPS_KEY) : path.join(root, '.certs', 'key.pem');
  const certPath = env.HTTPS_CERT ? path.resolve(root, env.HTTPS_CERT) : path.join(root, '.certs', 'cert.pem');
  const forceOff = env.HTTPS === '0' || env.HTTPS === 'false';
  const keyExists = !!exists(keyPath);
  const certExists = !!exists(certPath);
  return { enabled: !forceOff && keyExists && certExists, keyPath, certPath, keyExists, certExists };
}

function hostnameFromHostHeader(hostHeader) {
  const h = String(hostHeader || '').trim();
  if (!h) return 'localhost';
  if (h.startsWith('[')) {
    const end = h.indexOf(']');
    return end >= 0 ? h.slice(0, end + 1) : h;
  }
  const colon = h.indexOf(':');
  return colon >= 0 ? h.slice(0, colon) : h;
}

function buildHttpsRedirect(urlPath, hostHeader, httpsPort) {
  const host = hostnameFromHostHeader(hostHeader);
  const port = Number(httpsPort) || 3000;
  let p = String(urlPath || '/');
  if (!p.startsWith('/')) p = '/' + p;
  return 'https://' + host + ':' + port + p;
}

module.exports = { resolveTlsConfig, hostnameFromHostHeader, buildHttpsRedirect };
