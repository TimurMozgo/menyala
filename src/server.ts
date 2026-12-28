import { tonAddress, username as validName } from './check';

/** Адрес сервера заявок. Пусто: демо-режим, заявки живут только в этом браузере и ничего не продаётся. */
const API: string = 'https://kvkjjokkpjbwsvttsapz.supabase.co/functions/v1/menyala';
export const DEMO = !API;

export type Status = 'wait' | 'check' | 'payout' | 'done' | 'closed' | 'dispute' | 'refund';
export interface StarOrder { id: string; no: number; username: string; stars: number; amount: string; wallet: string; status: Status; created: number; deadline: number }
export interface Shop { starUsd: number; minutes: number; operator: boolean }
export interface OperSettings extends Shop { wallet: string }
export const STATUS: Record<Status, string> = { wait: 'Ждёт оплату', check: 'Проверка', payout: 'Выдаём звёзды', done: 'Готово', closed: 'Закрыта', dispute: 'Разбираемся', refund: 'Возврат' };
/** Куда оператор может перевести заявку. На сервере стоит то же правило, здесь только кнопки. */
export const MOVES: Record<Status, [Status, string][]> = {
  wait: [['check', 'Деньги вижу']], check: [['payout', 'USDT пришли, покупаю звёзды'], ['dispute', 'Не сходится']],
  payout: [['done', 'Звёзды выданы'], ['dispute', 'Не получилось выдать']],
  dispute: [['payout', 'Решено, покупаю звёзды'], ['refund', 'Вернул деньги']], closed: [['dispute', 'Клиент всё-таки перевёл']], done: [], refund: [],
};

async function call<T>(path: string, body?: unknown, key?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API + path, { method: body ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(15_000),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { Authorization: `Bearer ${key}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error('Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Сервер не ответил, попробуйте ещё раз.');
  return data as T;
}

/** Замена сервера для пробы: те же ответы, но всё в памяти этого браузера. */
interface Local { shop: OperSettings; orders: StarOrder[] }
const KEY = 'menyala-demo-stars';
let local: Local = { shop: { starUsd: 0.018, minutes: 15, operator: true, wallet: '' }, orders: [] };
try { local = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? local; } catch { /* приватный режим */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(local)); } catch { /* живёт до перезагрузки */ } };
const demoFind = (id: string) => {
  const o = local.orders.find((x) => x.id === id);
  if (!o) throw new Error('Заявка не найдена.');
  // Заявка, созданная до того, как указали кошелёк, получает нынешний.
  if (!o.wallet && local.shop.wallet) { o.wallet = local.shop.wallet; keep(); }
  if (o.status === 'wait' && o.deadline < Date.now()) { o.status = 'closed'; keep(); }
  return o;
};
const demoSet = (id: string, status: Status) => { const o = demoFind(id); o.status = status; keep(); return { ...o }; };

export const getShop = async (): Promise<Shop> => (DEMO ? { ...local.shop } : call<Shop>('/config'));
export async function createOrder(username: string, stars: number): Promise<StarOrder> {
  if (!DEMO) return call('/orders', { username, stars });
  if (!validName(username) || stars < 50) throw new Error('Проверьте @username и число звёзд.');
  if (!local.shop.operator) throw new Error('Оператор отошёл, заявки пока не принимаем.');
  const cents = Math.ceil(Math.round(stars * local.shop.starUsd * 1e6) / 1e4);
  const o: StarOrder = { id: `demo-${Date.now()}`, no: 1048 + local.orders.length, username: username.replace('@', ''), stars, amount: ((cents * 100 + 1 + Math.floor(Math.random() * 99)) / 1e4).toFixed(4), wallet: local.shop.wallet, status: 'wait', created: Date.now(), deadline: Date.now() + local.shop.minutes * 60_000 };
  local.orders.unshift(o); keep();
  return { ...o };
}
export const getOrder = async (id: string): Promise<StarOrder> => (DEMO ? { ...demoFind(id) } : call(`/orders/${id}`));
export async function paidOrder(id: string): Promise<StarOrder> {
  if (!DEMO) return call(`/orders/${id}/paid`, {});
  const o = demoFind(id);
  return o.status === 'wait' ? demoSet(id, 'check') : o.status === 'closed' ? demoSet(id, 'dispute') : { ...o };
}
export async function cancelOrder(id: string): Promise<StarOrder> {
  if (!DEMO) return call(`/orders/${id}/cancel`, {});
  if (demoFind(id).status !== 'wait') throw new Error('С этой заявкой так уже нельзя.');
  return demoSet(id, 'closed');
}
export async function operList(key: string): Promise<{ settings: OperSettings; orders: StarOrder[] }> {
  if (!DEMO) return call('/operator', undefined, key);
  local.orders.forEach((o) => demoFind(o.id));
  return structuredClone({ settings: local.shop, orders: local.orders });
}
export async function operMove(key: string, o: StarOrder, status: Status): Promise<StarOrder> {
  return DEMO ? demoSet(o.id, status) : call(`/operator/orders/${o.id}`, { was: o.status, status }, key);
}
export async function operSave(key: string, s: OperSettings): Promise<OperSettings> {
  if (!DEMO) return call('/operator/settings', s, key);
  if (!(s.starUsd > 0)) throw new Error('Проверьте цену звезды.');
  if (s.wallet && !tonAddress(s.wallet)) throw new Error('В адресе кошелька ошибка.');
  local.shop = { ...s }; keep();
  return { ...s };
}
