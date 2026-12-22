import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  ALLOWED_READONLY_TOOLS,
  handleSwiggyMcpHealth,
  handleSwiggyMcpListTools,
  handleSwiggyMcpToolCall,
} = require('../functions/lib/swiggyMcpProxy.js');

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('Swiggy MCP Read-Only Proxy', () => {
  it('reports health cleanly without ever leaking token values', () => {
    const unconfigured = handleSwiggyMcpHealth({});
    assert.equal(unconfigured.status, 200);
    assert.equal(unconfigured.body.configured, false);

    const secret = 'super-secret-oauth-jwt-token';
    const configured = handleSwiggyMcpHealth({ accessToken: secret });
    assert.equal(configured.status, 200);
    assert.equal(configured.body.configured, true);
    assert.equal(JSON.stringify(configured.body).includes(secret), false);
  });

  it('blocks every mutating or irreversible Swiggy tool with 403', async () => {
    const blockedFood = ['place_food_order', 'update_food_cart', 'apply_food_coupon', 'create_address', 'delete_address'];
    const blockedIm = ['update_cart', 'clear_cart', 'checkout', 'confirm_order', 'create_address', 'delete_address'];

    for (const toolName of blockedFood) {
      const res = await handleSwiggyMcpToolCall({ vertical: 'food', toolName }, { accessToken: 'tok' });
      assert.equal(res.status, 403, `Expected 403 for food.${toolName}`);
      assert.equal(res.body.code, 'TOOL_NOT_ALLOWED');
    }
    for (const toolName of blockedIm) {
      const res = await handleSwiggyMcpToolCall({ vertical: 'instamart', toolName }, { accessToken: 'tok' });
      assert.equal(res.status, 403, `Expected 403 for instamart.${toolName}`);
      assert.equal(res.body.code, 'TOOL_NOT_ALLOWED');
    }
  });

  it('rejects unsupported verticals with 400 and missing tokens with 401', async () => {
    const badVert = await handleSwiggyMcpToolCall({ vertical: 'dineout', toolName: 'get_restaurants' }, { accessToken: 'tok' });
    assert.equal(badVert.status, 400);
    assert.equal(badVert.body.code, 'INVALID_VERTICAL');

    const noTok = await handleSwiggyMcpToolCall(
      { vertical: 'food', toolName: 'search_restaurants', arguments: { addressId: 'a1' } },
      {},
    );
    assert.equal(noTok.status, 401);
    assert.equal(noTok.body.code, 'AUTH_REQUIRED');

    const listNoTok = await handleSwiggyMcpListTools('food', {});
    assert.equal(listNoTok.status, 401);
  });

  it('exposes only verified read-only tool allow-lists', () => {
    assert.ok(ALLOWED_READONLY_TOOLS.food.includes('search_restaurants'));
    assert.ok(ALLOWED_READONLY_TOOLS.food.includes('get_restaurant_menu'));
    assert.ok(ALLOWED_READONLY_TOOLS.food.includes('get_food_cart'));
    assert.ok(ALLOWED_READONLY_TOOLS.food.includes('track_food_order'));
    assert.ok(ALLOWED_READONLY_TOOLS.instamart.includes('get_cart'));
    assert.ok(ALLOWED_READONLY_TOOLS.instamart.includes('search_products'));
  });

  it('parses standard JSON-RPC and SSE Streamable HTTP live responses', async () => {
    globalThis.fetch = async () =>
      new Response(
        'event: message\ndata: {"jsonrpc":"2.0","id":"1","result":{"content":[{"type":"text","text":"{\\"restaurants\\":[]}"}]}}\n\n',
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      );

    const res = await handleSwiggyMcpToolCall(
      { vertical: 'food', toolName: 'search_restaurants', arguments: { addressId: 'snuc-1' } },
      { accessToken: 'fake-test-token' },
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.source, 'mcp_live');
  });

  it('maps 429 rate limits, -32001 auth errors, -32003 forbidden, and timeouts', async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { code: -32000, message: 'Slow down' } }), {
        status: 429,
        headers: { 'Retry-After': '15' },
      });
    const r429 = await handleSwiggyMcpToolCall(
      { vertical: 'food', toolName: 'get_food_cart' },
      { accessToken: 'tok' },
    );
    assert.equal(r429.status, 429);
    assert.equal(r429.body.code, 'RATE_LIMITED');
    assert.equal(r429.body.retryAfter, '15');

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { code: -32001, message: 'Expired' } }), { status: 200 });
    const r401 = await handleSwiggyMcpToolCall(
      { vertical: 'food', toolName: 'get_food_cart' },
      { accessToken: 'tok' },
    );
    assert.equal(r401.status, 401);
    assert.equal(r401.body.code, 'AUTH_REQUIRED');

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { code: -32003, message: 'Denied' } }), { status: 200 });
    const r403 = await handleSwiggyMcpToolCall(
      { vertical: 'food', toolName: 'get_food_cart' },
      { accessToken: 'tok' },
    );
    assert.equal(r403.status, 403);
    assert.equal(r403.body.code, 'PERMISSION_DENIED');

    globalThis.fetch = async () => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    };
    const r504 = await handleSwiggyMcpToolCall(
      { vertical: 'food', toolName: 'get_food_cart' },
      { accessToken: 'tok', timeoutMs: 1000 },
    );
    assert.equal(r504.status, 504);
    assert.equal(r504.body.code, 'TIMEOUT');
  });
});
