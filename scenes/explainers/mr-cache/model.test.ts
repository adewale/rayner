import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { AFTER_CODE, BEFORE_CODE, readCount } from './code.ts';

test('the displayed functions incur the reads on each route and only fill KV on a miss', async () => {
  // Run only the two checked-in snippets. The local stores record actual operations.
  const execute = (code: string[]) => runInNewContext(`(${code.join('\n')})`, { SQL: 'query' });
  const before = execute(BEFORE_CODE), after = execute(AFTER_CODE);
  const calls: string[] = [];
  const ada = { id: 7, name: 'Ada' };
  let cached: string | null = null, row: typeof ada | null = ada;
  const env = {
    KV: {
      get(key: string, format: string) {
        assert.equal(key, 'user:7');
        assert.equal(format, 'json');
        calls.push('get');
        return cached === null ? null : JSON.parse(cached);
      },
      put(key: string, json: string, options: { expirationTtl: number }) {
        assert.equal(key, 'user:7');
        assert.equal(options.expirationTtl, 300);
        calls.push('put');
        cached = json;
      },
    },
    DB: {
      prepare(sql: string) {
        assert.equal(sql, 'query');
        return { bind(id: number) {
          assert.equal(id, 7);
          return { first() { calls.push('D1'); return row; } };
        } };
      },
    },
  };
  assert.deepEqual(await before(7, env), row);
  assert.deepEqual(calls.splice(0), ['D1']);
  for (const request of ['miss', 'hit'] as const) {
    const result = await after(7, env);
    assert.deepEqual(result, ada);
    assert.equal(cached, JSON.stringify(ada), 'the first lookup stores Ada under user:7 for the second');
    if (request === 'hit') assert.notEqual(result, ada, 'the second lookup returns the parsed KV copy');
    assert.equal(readCount(request), calls.filter(op => op === 'D1').length);
    assert.deepEqual(calls.splice(0), request === 'miss' ? ['get', 'D1', 'put'] : ['get']);
  }
  // A saved JSON null is falsy, so even the second lookup has to read D1.
  row = cached = null;
  for (let i = 0; i < 2; i++) {
    assert.equal(await after(7, env), null);
    assert.deepEqual(calls.splice(0), ['get', 'D1', 'put']);
  }
});
