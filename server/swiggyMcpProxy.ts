/**
 * Modular Swiggy MCP Server Proxy (framework-agnostic).
 *
 * Designed to run inside:
 *  1. Vite dev server middleware (`vite.config.ts`) for local development.
 *  2. Firebase Cloud Functions v2 HTTP endpoint (`onRequest`) in production.
 *
 * Official Swiggy Builders Club MCP endpoints (Streamable HTTP, JSON-RPC 2.0, OAuth 2.1 PKCE):
 *  - Food:      https://mcp.swiggy.com/food
 *  - Instamart: https://mcp.swiggy.com/im
 *
 * SECURITY:
 *  - Access token is read ONLY from server-side environment variables (`SWIGGY_MCP_ACCESS_TOKEN`).
 *  - Never import this file from `src/` or expose non-VITE_ env vars to the browser bundle.
 *  - Strict READ-ONLY tool allow-list prevents accidental cart mutations, order placement, or payments.
 */

export type McpVertical = 'food' | 'instamart';

export interface SwiggyMcpProxyEnv {
  foodUrl?: string;
  instamartUrl?: string;
  accessToken?: string;
  timeoutMs?: number;
}

export interface McpToolCallInput {
  vertical: McpVertical;
  toolName: string;
  arguments?: Record<string, unknown>;
}

export interface McpProxyResult {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Verified read-only tool allow-list based on official Swiggy MCP docs.
 * Irreversible/mutating tools (`place_food_order`, `update_food_cart`, `apply_food_coupon`,
 * `update_cart`, `clear_cart`, `checkout`, `confirm_order`, `create_address`, `delete_address`)
 * are intentionally blocked.
 */
export const ALLOWED_READONLY_TOOLS: Record<McpVertical, readonly string[]> = {
  food: [
    'get_addresses',
    'search_restaurants',
    'get_restaurant_menu',
    'search_menu',
    'get_food_cart',
    'track_food_order',
  ],
  instamart: [
    'get_addresses',
    'search_products',
    'your_go_to_items',
    'get_cart',
    'get_orders',
    'get_order_details',
  ],
};

function resolveEndpoint(vertical: McpVertical, env: SwiggyMcpProxyEnv): string {
  if (vertical === 'food') return env.foodUrl || 'https://mcp.swiggy.com/food';
  return env.instamartUrl || 'https://mcp.swiggy.com/im';
}

function getTimeoutMs(env: SwiggyMcpProxyEnv): number {
  const n = Number(env.timeoutMs);
  return Number.isFinite(n) && n >= 1000 && n <= 30_000 ? n : 8000;
}

function parseJsonRpcResponse(rawText: string): { result?: unknown; error?: { code?: number; message?: string } } {
  const trimmed = rawText.trim();
  if (!trimmed) return {};
  // Streamable HTTP may reply with either plain JSON or SSE `data: {...}` frames
  if (trimmed.startsWith('data:') || trimmed.includes('\ndata:')) {
    const lines = trimmed
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter(Boolean);
    const lastPayload = lines[lines.length - 1];
    if (lastPayload) {
      return JSON.parse(lastPayload) as { result?: unknown; error?: { code?: number; message?: string } };
    }
  }
  return JSON.parse(trimmed) as { result?: unknown; error?: { code?: number; message?: string } };
}

function mapHttpOrRpcError(httpStatus: number, rpcCode?: number, fallbackMessage?: string) {
  if (httpStatus === 429 || rpcCode === -32000) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: fallbackMessage || 'Swiggy MCP rate limit reached. Retry after backoff.',
    };
  }
  if (httpStatus === 401 || rpcCode === -32001) {
    return {
      status: 401,
      code: 'AUTH_REQUIRED',
      message: fallbackMessage || 'Swiggy MCP OAuth 2.1 access token missing, invalid, or expired.',
    };
  }
  if (httpStatus === 403 || rpcCode === -32003) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: fallbackMessage || 'Swiggy MCP token lacks permission for this tool or scope.',
    };
  }
  return {
    status: httpStatus >= 400 ? httpStatus : 502,
    code: 'UPSTREAM_ERROR',
    message: fallbackMessage || 'Upstream Swiggy MCP request failed.',
  };
}

export function handleSwiggyMcpHealth(env: SwiggyMcpProxyEnv): McpProxyResult {
  const tokenConfigured = Boolean(env.accessToken && env.accessToken.trim().length > 0);
  return {
    status: 200,
    body: {
      ok: true,
      proxy: 'swiggy-mcp-proxy',
      configured: tokenConfigured,
      authScheme: 'OAuth 2.1 + PKCE (S256) Bearer JWT',
      endpoints: {
        food: resolveEndpoint('food', env),
        instamart: resolveEndpoint('instamart', env),
      },
      allowedReadOnlyTools: ALLOWED_READONLY_TOOLS,
      note: tokenConfigured
        ? 'Server-side Swiggy MCP token is configured (value never exposed to client).'
        : 'SWIGGY_MCP_ACCESS_TOKEN is not set on server. Live calls will return AUTH_REQUIRED so Auto mode falls back to mock data.',
    },
  };
}

async function sendJsonRpc(
  vertical: McpVertical,
  method: string,
  params: Record<string, unknown>,
  env: SwiggyMcpProxyEnv,
): Promise<McpProxyResult> {
  const token = env.accessToken?.trim();
  if (!token) {
    return {
      status: 401,
      body: {
        ok: false,
        code: 'AUTH_REQUIRED',
        vertical,
        message: 'SWIGGY_MCP_ACCESS_TOKEN is not configured on the proxy server.',
      },
    };
  }

  const endpoint = resolveEndpoint(vertical, env);
  const timeoutMs = getTimeoutMs(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `bounty-${Date.now()}`,
        method,
        params,
      }),
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: { result?: unknown; error?: { code?: number; message?: string } } = {};
    try {
      parsed = parseJsonRpcResponse(rawText);
    } catch {
      if (!response.ok) {
        const mapped = mapHttpOrRpcError(response.status);
        return { status: mapped.status, body: { ok: false, vertical, ...mapped } };
      }
      return {
        status: 502,
        body: {
          ok: false,
          vertical,
          code: 'INVALID_UPSTREAM_RESPONSE',
          message: 'Swiggy MCP returned a non-JSON response.',
        },
      };
    }

    if (!response.ok || parsed.error) {
      const mapped = mapHttpOrRpcError(
        response.status,
        parsed.error?.code,
        parsed.error?.message,
      );
      const retryAfter = response.headers.get('retry-after');
      return {
        status: mapped.status,
        body: {
          ok: false,
          vertical,
          ...mapped,
          ...(retryAfter ? { retryAfter } : {}),
        },
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        vertical,
        source: 'mcp_live',
        result: parsed.result,
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      status: isAbort ? 504 : 502,
      body: {
        ok: false,
        vertical,
        code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
        message: isAbort
          ? `Swiggy MCP timed out after ${timeoutMs}ms.`
          : 'Unable to reach Swiggy MCP endpoint.',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function handleSwiggyMcpListTools(
  vertical: McpVertical,
  env: SwiggyMcpProxyEnv,
): Promise<McpProxyResult> {
  if (vertical !== 'food' && vertical !== 'instamart') {
    return {
      status: 400,
      body: { ok: false, code: 'INVALID_VERTICAL', message: 'Vertical must be "food" or "instamart".' },
    };
  }
  return sendJsonRpc(vertical, 'tools/list', {}, env);
}

export async function handleSwiggyMcpToolCall(
  input: McpToolCallInput,
  env: SwiggyMcpProxyEnv,
): Promise<McpProxyResult> {
  const { vertical, toolName, arguments: args = {} } = input;
  if (vertical !== 'food' && vertical !== 'instamart') {
    return {
      status: 400,
      body: { ok: false, code: 'INVALID_VERTICAL', message: 'Vertical must be "food" or "instamart".' },
    };
  }

  const allowed = ALLOWED_READONLY_TOOLS[vertical];
  if (!allowed.includes(toolName)) {
    return {
      status: 403,
      body: {
        ok: false,
        code: 'TOOL_NOT_ALLOWED',
        vertical,
        message: `Tool "${toolName}" is blocked by the read-only Swiggy MCP proxy policy.`,
        allowedTools: allowed,
      },
    };
  }

  return sendJsonRpc(
    vertical,
    'tools/call',
    { name: toolName, arguments: args },
    env,
  );
}
