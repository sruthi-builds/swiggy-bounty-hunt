import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import {
  handleSwiggyMcpHealth,
  handleSwiggyMcpListTools,
  handleSwiggyMcpToolCall,
  McpToolCallInput,
  McpVertical,
  SwiggyMcpProxyEnv,
} from './server/swiggyMcpProxy';

function readBody(req: NodeJS.ReadableStream): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function swiggyMcpDevProxy(proxyEnv: SwiggyMcpProxyEnv): Plugin {
  return {
    name: 'swiggy-mcp-dev-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        if (!rawUrl.startsWith('/api/swiggy-mcp')) {
          return next();
        }

        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        const url = new URL(rawUrl, 'http://localhost');

        try {
          if (req.method === 'GET' && url.pathname === '/api/swiggy-mcp/health') {
            const out = handleSwiggyMcpHealth(proxyEnv);
            res.statusCode = out.status;
            res.end(JSON.stringify(out.body));
            return;
          }

          if (req.method === 'GET' && url.pathname === '/api/swiggy-mcp/tools') {
            const vertical = (url.searchParams.get('vertical') ?? 'food') as McpVertical;
            const out = await handleSwiggyMcpListTools(vertical, proxyEnv);
            res.statusCode = out.status;
            res.end(JSON.stringify(out.body));
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/swiggy-mcp/call') {
            const raw = await readBody(req);
            const payload = JSON.parse(raw || '{}') as McpToolCallInput;
            const out = await handleSwiggyMcpToolCall(payload, proxyEnv);
            res.statusCode = out.status;
            res.end(JSON.stringify(out.body));
            return;
          }

          res.statusCode = 404;
          res.end(JSON.stringify({ ok: false, code: 'NOT_FOUND', message: 'Unknown MCP proxy route.' }));
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, code: 'BAD_REQUEST', message: 'Invalid JSON request body.' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Load ALL env vars on the server side only (non-VITE_ vars are NEVER bundled into client JS)
  const env = loadEnv(mode, process.cwd(), '');
  const proxyEnv: SwiggyMcpProxyEnv = {
    foodUrl: env.SWIGGY_FOOD_MCP_URL || undefined,
    instamartUrl: env.SWIGGY_IM_MCP_URL || undefined,
    accessToken: env.SWIGGY_MCP_ACCESS_TOKEN || undefined,
    timeoutMs: env.SWIGGY_MCP_TIMEOUT_MS ? Number(env.SWIGGY_MCP_TIMEOUT_MS) : undefined,
  };

  return {
    plugins: [react(), swiggyMcpDevProxy(proxyEnv)],
    server: {
      port: 5173,
      open: false,
    },
  };
});
