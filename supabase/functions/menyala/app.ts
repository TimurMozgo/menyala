import type postgres from 'npm:postgres@3.4.5';
import { tonAddress } from './ton.ts';

type Status = 'wait' | 'check' | 'payout' | 'done' | 'closed' | 'dispute' | 'refund';
type Who = 'client' | 'operator' | 'server';
export interface Deps { sql: postgres.Sql; key: string; notify(text: string): Promise<void> }

/** Что разрешено оператору. «Выплата» ставится до покупки звёзд, чтобы одну заявку не выдали дважды. */
const MOVES: Record<Status, Status[]> = {
  wait: ['check'], check: ['payout', 'dispute'], payout: ['done', 'dispute'],
  dispute: ['payout', 'refund'], closed: ['dispute'], done: [], refund: [],
};
const HEAD = {
  'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...HEAD, 'Content-Type': 'application/json' } });
class Refuse extends Error { constructor(public status: number, message: string) { super(message); } }

const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}
// deno-lint-ignore no-explicit-any
const view = (o: any) => ({
  id: o.id, no: Number(o.no), username: o.username, stars: o.stars, amount: String(o.amount), wallet: o.wallet,
  status: o.status as Status, created: +new Date(o.created_at), deadline: +new Date(o.deadline),
});

export function app({ sql, key, notify }: Deps) {
  const expire = () => sql`
    with gone as (update menyala.orders set status = 'closed', updated_at = now() where status = 'wait' and deadline < now() returning id)
    insert into menyala.events (order_id, who, was, became, note) select id, 'server', 'wait', 'closed', 'время вышло' from gone`;

  /** Меняет статус, только если он всё ещё прежний, и в той же операции пишет журнал. */
  async function move(id: string, was: Status, became: Status, who: Who, note = '') {
    const [o] = await sql`
      with moved as (update menyala.orders set status = ${became}, updated_at = now() where id = ${id} and status = ${was} returning *),
      log as (insert into menyala.events (order_id, who, was, became, note) select id, ${who}, ${was}, ${became}, ${note} from moved)
      select * from moved`;
    if (!o) throw new Refuse(409, 'Заявка уже изменилась, обновите страницу.');
    return view(o);
  }
  async function find(id: string) {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Refuse(404, 'Заявка не найдена.');
    await expire();
    const [o] = await sql`select * from menyala.orders where id = ${id}`;
    if (!o) throw new Refuse(404, 'Заявка не найдена.');
    return view(o);
  }
  async function settings() {
    const [s] = await sql`select * from menyala.settings`;
    return { starUsd: Number(s!.star_usd), wallet: s!.wallet as string, operator: s!.operator as boolean, minutes: s!.minutes as number };
  }
  async function login(req: Request, source: string) {
    if (key.length < 16) throw new Refuse(503, 'Ключ оператора ещё не задан на сервере.');
    const [bad] = await sql`select count(*)::int as n from menyala.bad_logins where source = ${source} and at > now() - interval '15 minutes'`;
    if (bad!.n >= 10) throw new Refuse(429, 'Слишком много попыток, подождите 15 минут.');
    const given = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    if (await same(given, key)) return;
    await sql`insert into menyala.bad_logins (source) values (${source})`;
    throw new Refuse(401, 'Неверный ключ.');
  }
  async function create(body: Record<string, unknown>, source: string) {
    const username = String(body.username ?? '').trim().replace(/^@/, ''), stars = Number(body.stars);
    if (!/^[a-z][a-z0-9_]{4,31}$/i.test(username)) throw new Refuse(400, 'Проверьте @username.');
    if (!Number.isInteger(stars) || stars < 50 || stars > 999_999) throw new Refuse(400, 'Минимум 50 звёзд.');
    const s = await settings();
    if (!s.operator || !tonAddress(s.wallet)) throw new Refuse(409, 'Оператор отошёл, заявки пока не принимаем.');
    await expire();
    const [n] = await sql`select count(*) filter (where source = ${source} and created_at > now() - interval '1 hour')::int as mine,
      count(*) filter (where status = 'wait')::int as waiting from menyala.orders`;
    if (n!.mine >= 10 || n!.waiting >= 300) throw new Refuse(429, 'Слишком много заявок подряд, попробуйте позже.');
    // Сумма округляется вверх до цента, а сотые доли цента свои у каждой живой заявки.
    const cents = Math.ceil(Math.round(stars * s.starUsd * 1e6) / 1e4);
    for (let i = 0; i < 40; i++) {
      const tail = 1 + crypto.getRandomValues(new Uint32Array(1))[0]! % 99;
      const amount = ((cents * 100 + tail) / 1e4).toFixed(4);
      const [o] = await sql`
        with made as (insert into menyala.orders (username, stars, star_usd, amount, wallet, source, deadline)
          values (${username}, ${stars}, ${s.starUsd}, ${amount}, ${s.wallet}, ${source}, now() + make_interval(mins => ${s.minutes}))
          on conflict (amount) where status in ('wait','check','dispute') do nothing returning *),
        log as (insert into menyala.events (order_id, who, became) select id, 'client', 'wait' from made)
        select * from made`;
      if (o) return view(o);
    }
    throw new Refuse(429, 'Слишком много одинаковых заявок, попробуйте через пару минут.');
  }

  async function route(req: Request): Promise<Response> {
    // Путь после имени функции: /menyala/orders/… и /functions/v1/menyala/orders/… читаются одинаково.
    const path = new URL(req.url).pathname.replace(/^.*?\/menyala(?=\/|$)/, '').split('/').filter(Boolean);
    const source = hex(await hash((req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? '').split(',')[0]!.trim())).slice(0, 24);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) ?? {} : {};
    const at = `${req.method} ${path[0] ?? ''}`;

    if (at === 'GET config') { const { starUsd, operator, wallet, minutes } = await settings(); return json({ starUsd, minutes, operator: operator && tonAddress(wallet) }); }
    if (at === 'POST orders' && path.length === 1) return json(await create(body, source), 201);
    if (at === 'GET orders' && path.length === 2) return json(await find(path[1]!));
    if (at === 'POST orders' && path.length === 3) {
      const o = await find(path[1]!);
      if (path[2] === 'cancel' && o.status === 'wait') return json(await move(o.id, 'wait', 'closed', 'client', 'отменил клиент'));
      if (path[2] === 'paid') {
        if (o.status !== 'wait' && o.status !== 'closed') return json(o); // повторное нажатие ничего не меняет
        const late = o.status === 'closed';
        // Пока заявка была закрыта, её сумму могла занять другая. Спор важнее: пробуем и честно говорим, если не вышло.
        const next = await move(o.id, o.status, late ? 'dispute' : 'check', 'client', late ? 'перевёл после закрытия' : '').catch((e) => {
          if (e?.code === '23505') throw new Refuse(409, `Напишите оператору номер заявки ${o.no}: сумма совпала с другой заявкой.`);
          throw e;
        });
        await notify(`${late ? 'Спор' : 'Проверить'}: заявка №${o.no}, ${o.amount} USDT, ${o.stars} звёзд для @${o.username}`).catch(() => {});
        return json(next);
      }
      throw new Refuse(409, 'С этой заявкой так уже нельзя.');
    }
    if (path[0] === 'operator') {
      await login(req, source);
      if (req.method === 'GET' && path.length === 1) {
        await expire();
        const list = await sql`select * from menyala.orders order by (status in ('check','payout','dispute')) desc, created_at desc limit 100`;
        return json({ settings: await settings(), orders: list.map(view) });
      }
      if (at === 'POST operator' && path[1] === 'settings') {
        const starUsd = Number(body.starUsd), minutes = Number(body.minutes), wallet = String(body.wallet ?? '').trim(), operator = body.operator === true;
        if (!(starUsd > 0 && starUsd < 10)) throw new Refuse(400, 'Проверьте цену звезды.');
        if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new Refuse(400, 'Время на оплату: от 5 до 120 минут.');
        if (wallet && !tonAddress(wallet)) throw new Refuse(400, 'В адресе кошелька ошибка.');
        if (operator && !wallet) throw new Refuse(400, 'Сначала укажите кошелёк.');
        await sql`update menyala.settings set star_usd = ${starUsd}, minutes = ${minutes}, wallet = ${wallet}, operator = ${operator}`;
        return json(await settings());
      }
      if (at === 'POST operator' && path[1] === 'orders' && path.length === 3) {
        const o = await find(path[2]!), became = body.status as Status;
        if (body.was !== o.status) throw new Refuse(409, 'Заявка уже изменилась, обновите страницу.');
        if (!MOVES[o.status].includes(became)) throw new Refuse(409, 'Такой переход запрещён.');
        return json(await move(o.id, o.status, became, 'operator', String(body.note ?? '').slice(0, 300)));
      }
    }
    throw new Refuse(404, 'Нет такого адреса.');
  }
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEAD });
    try { return await route(req); } catch (e) {
      if (e instanceof Refuse) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Сервер споткнулся, попробуйте ещё раз.' }, 500);
    }
  };
}
