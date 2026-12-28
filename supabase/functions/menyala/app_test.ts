// Запуск: TEST_DB=postgres://… deno test -A supabase/functions/menyala  (нужна пустая база с применённой миграцией)
import postgres from 'npm:postgres@3.4.5';
import { app } from './app.ts';

const KEY = 'test-key-0123456789abcdef', WALLET = 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs';
const eq = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} вместо ${JSON.stringify(b)}`); };

Deno.test('путь заявки', async (t) => {
  const sql = postgres(Deno.env.get('TEST_DB')!, { prepare: false });
  const told: string[] = [];
  const run = app({ sql, key: KEY, notify: (x) => { told.push(x); return Promise.resolve(); } });
  let ip = '1.1.1.1';
  // deno-lint-ignore no-explicit-any
  const call = async (method: string, path: string, body?: unknown, key = ''): Promise<[number, any]> => {
    const r = await run(new Request(`http://x/menyala${path}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'x-forwarded-for': ip, authorization: `Bearer ${key}` } }));
    return [r.status, await r.json()];
  };
  const op = (id: string, was: string, status: string) => call('POST', `/operator/orders/${id}`, { was, status }, KEY);
  const make = async (stars = 100) => (await call('POST', '/orders', { username: '@bratok_1', stars }))[1];
  await sql`truncate menyala.orders, menyala.events, menyala.bad_logins`;
  await sql`update menyala.settings set wallet = '', operator = false, star_usd = 0.018`;

  await t.step('без оператора заявки закрыты', async () => eq((await call('POST', '/orders', { username: 'bratok_1', stars: 100 }))[0], 409, 'код'));
  await t.step('настройки только по ключу', async () => {
    const s = { starUsd: 0.018, minutes: 15, wallet: WALLET, operator: true };
    eq((await call('POST', '/operator/settings', s))[0], 401, 'без ключа');
    eq((await call('POST', '/operator/settings', { ...s, wallet: WALLET.replace('E6', 'E7') }, KEY))[0], 400, 'битый кошелёк');
    eq((await call('POST', '/operator/settings', s, KEY))[0], 200, 'с ключом');
    eq(JSON.stringify((await call('GET', '/config'))[1]).includes(WALLET), false, 'кошелёк виден только в заявке');
  });
  await t.step('плохие данные', async () => {
    eq((await call('POST', '/orders', { username: 'bratok_1', stars: 49 }))[0], 400, '49 звёзд');
    eq((await call('POST', '/orders', { username: '1bad', stars: 50 }))[0], 400, 'username');
    eq((await call('GET', '/orders/00000000-0000-0000-0000-000000000000'))[0], 404, 'чужая заявка');
  });
  await t.step('обычный путь и защита от двойной выдачи', async () => {
    const o = await make();
    eq([o.status, Number(o.amount) > 1.8 && Number(o.amount) < 1.81], ['wait', true], 'новая');
    eq((await call('POST', `/orders/${o.id}/paid`))[1].status, 'check', 'я занёс');
    await call('POST', `/orders/${o.id}/paid`);
    eq(told.length, 1, 'оператору пишем один раз');
    eq((await op(o.id, 'check', 'done'))[0], 409, 'готово без выплаты');
    const two = await Promise.all([op(o.id, 'check', 'payout'), op(o.id, 'check', 'payout')]);
    eq(two.map((x) => x[0]).sort(), [200, 409], 'два клика разом');
    eq((await op(o.id, 'payout', 'done'))[1].status, 'done', 'готово');
    eq((await op(o.id, 'done', 'refund'))[0], 409, 'готовую не вернуть');
    eq((await sql`select became from menyala.events where order_id = ${o.id} order by id`).map((e) => e.became), ['wait', 'check', 'payout', 'done'], 'журнал');
  });
  await t.step('время вышло, потом «уже перевёл»', async () => {
    const o = await make();
    await sql`update menyala.orders set deadline = now() - interval '1 second' where id = ${o.id}`;
    eq((await call('GET', `/orders/${o.id}`))[1].status, 'closed', 'закрыта');
    eq((await call('POST', `/orders/${o.id}/paid`))[1].status, 'dispute', 'спор');
    eq((await op(o.id, 'dispute', 'refund'))[1].status, 'refund', 'возврат');
  });
  await t.step('суммы живых заявок разные', async () => {
    const all = [];
    for (let i = 0; i < 30; i++) { ip = `2.2.2.${i}`; all.push((await make()).amount); }
    eq(new Set(all).size, 30, 'разных сумм');
  });
  await t.step('ограничения частоты', async () => {
    ip = '3.3.3.3';
    for (let i = 0; i < 10; i++) await make(200);
    eq((await call('POST', '/orders', { username: 'bratok_1', stars: 200 }))[0], 429, '11-я заявка');
    ip = '4.4.4.4';
    for (let i = 0; i < 10; i++) await call('GET', '/operator', undefined, 'nope');
    eq((await call('GET', '/operator', undefined, KEY))[0], 429, 'подбор ключа');
  });
  await sql.end();
});
