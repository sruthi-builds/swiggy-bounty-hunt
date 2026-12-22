/**
 * Swiggy Builders Club — OAuth 2.1 + PKCE (S256) Helper (zero external deps).
 *
 * Uses RFC 8414 metadata discovery at `https://mcp.swiggy.com/.well-known/oauth-authorization-server`
 * to exchange an authorization code for a signed JWT Bearer token scoped to `mcp:tools`.
 *
 * Usage:
 *   set SWIGGY_OAUTH_CLIENT_ID=<your-client-id>
 *   node scripts/swiggyOAuthPkce.mjs
 *
 * Optional env vars:
 *   SWIGGY_OAUTH_ISSUER=https://mcp.swiggy.com
 *   SWIGGY_OAUTH_REDIRECT_URI=http://127.0.0.1:8787/callback
 *   SWIGGY_OAUTH_SCOPE=mcp:tools
 *
 * SECURITY:
 *  - Prints only a masked prefix/suffix of the returned token — never dumps raw tokens to logs.
 *  - Pass `--write-env` to store `SWIGGY_MCP_ACCESS_TOKEN` directly into gitignored `.env.local`.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const issuer = (process.env.SWIGGY_OAUTH_ISSUER || 'https://mcp.swiggy.com').replace(/\/$/, '');
const clientId = process.env.SWIGGY_OAUTH_CLIENT_ID || '';
const redirectUri = process.env.SWIGGY_OAUTH_REDIRECT_URI || 'http://127.0.0.1:8787/callback';
const scope = process.env.SWIGGY_OAUTH_SCOPE || 'mcp:tools';
const writeEnv = process.argv.includes('--write-env');

function base64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function discoverMetadata() {
  const metaUrl = `${issuer}/.well-known/oauth-authorization-server`;
  const res = await fetch(metaUrl);
  if (!res.ok) {
    throw new Error(`Discovery failed (${res.status}) at ${metaUrl}`);
  }
  return res.json();
}

function updateEnvLocal(token) {
  const envPath = path.resolve(process.cwd(), '.env.local');
  const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  const line = `SWIGGY_MCP_ACCESS_TOKEN=${token}`;
  const updated = /^SWIGGY_MCP_ACCESS_TOKEN=.*/m.test(existing)
    ? existing.replace(/^SWIGGY_MCP_ACCESS_TOKEN=.*/m, line)
    : `${existing.trimEnd()}\n${line}\n`;
  fs.writeFileSync(envPath, updated, 'utf8');
  console.log(`Updated SWIGGY_MCP_ACCESS_TOKEN in .env.local (gitignored).`);
}

async function main() {
  if (!clientId) {
    console.log('Swiggy MCP OAuth 2.1 + PKCE helper ready.');
    console.log('Set SWIGGY_OAUTH_CLIENT_ID from your Swiggy Builders Club app, then re-run:');
    console.log('  $env:SWIGGY_OAUTH_CLIENT_ID="<your-client-id>"');
    console.log('  node scripts/swiggyOAuthPkce.mjs --write-env');
    console.log('Checking OAuth discovery endpoint availability...');
    try {
      const meta = await discoverMetadata();
      console.log('Discovery OK:', {
        authorization_endpoint: meta.authorization_endpoint,
        token_endpoint: meta.token_endpoint,
        code_challenge_methods_supported: meta.code_challenge_methods_supported,
      });
    } catch (err) {
      console.log('Discovery probe note:', err.message);
    }
    return;
  }

  const meta = await discoverMetadata();
  const codeVerifier = base64Url(crypto.randomBytes(32));
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());
  const state = base64Url(crypto.randomBytes(16));

  const authUrl = new URL(meta.authorization_endpoint);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', scope);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  const parsedRedirect = new URL(redirectUri);
  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', redirectUri);
    if (reqUrl.pathname !== parsedRedirect.pathname) {
      res.writeHead(404).end('Not found');
      return;
    }

    const code = reqUrl.searchParams.get('code');
    const returnedState = reqUrl.searchParams.get('state');
    if (!code || returnedState !== state) {
      res.writeHead(400).end('Invalid OAuth callback state or missing code.');
      server.close();
      return;
    }

    try {
      const tokenRes = await fetch(meta.token_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          client_id: clientId,
          code_verifier: codeVerifier,
        }),
      });
      const tokenJson = await tokenRes.json();
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error_description || tokenJson.error || `HTTP ${tokenRes.status}`);
      }
      const token = String(tokenJson.access_token);
      const masked = `${token.slice(0, 6)}...${token.slice(-4)}`;
      console.log(`OAuth 2.1 PKCE token exchange succeeded (${masked}).`);
      if (writeEnv) {
        updateEnvLocal(token);
      } else {
        console.log('Re-run with --write-env to save into .env.local (never commit tokens).');
      }
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('Swiggy MCP authorization complete. You may close this tab.');
    } catch (err) {
      console.error('Token exchange failed:', err.message);
      res.writeHead(500).end('Token exchange failed. Check terminal output.');
    } finally {
      server.close();
    }
  });

  server.listen(Number(parsedRedirect.port || 8787), parsedRedirect.hostname, () => {
    console.log('\nOpen this URL in your browser to authorize Swiggy MCP (OAuth 2.1 + PKCE):\n');
    console.log(authUrl.toString());
    console.log(`\nWaiting for callback on ${redirectUri} ...`);
  });
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
