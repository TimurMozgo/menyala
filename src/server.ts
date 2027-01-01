import type { BoxConfig, Prize } from './config';
/** Адрес сервера заявок: функция Supabase или веб-приложение Google Таблицы. */
const API: string = 'https://script.google.com/macros/s/AKfycbx9H0ttSFzj64wC-KBSfdSPMTSfLa1Ex_1qheL_nB1WzbGvHcolbs1fUSLQu_8UJCQb-Q/exec';

export type Status = 'wait' | 'check' | 'payout' | 'done' | 'closed' | 'dispute' | 'refund' | 'rejected';
export interface StarOrder { id: string; no: number; username: string; stars: number; amount: string; wallet: string; status: Status; created: number; deadline: number; reason?: string }
export interface Shop { starUsd: number; minutes: number; operator: boolean }
export interface OperSettings extends Shop { wallet: string }
export const STATUS: Record<Status, string> = { wait: 'Ждёт оплату', check: 'На рассмотрении', payout: 'Одобрено', done: 'Готово', closed: 'Закрыта', dispute: 'Разбираемся', refund: 'Возврат', rejected: 'Отклонено' };
/** Цвет плашки заявки в кабинете. */
export const TONE: Record<Status, string> = { wait: '', check: 'st-orange', payout: 'st-green', done: 'st-green', closed: '', dispute: 'st-orange', refund: 'st-red', rejected: 'st-red' };
/** Куда оператор может перевести заявку. На сервере стоит то же правило, здесь только кнопки. */
export const MOVES: Record<Status, [Status, string][]> = {
  wait: [['check', 'Деньги вижу']], check: [['payout', 'USDT пришли, покупаю звёзды'], ['dispute', 'Не сходится']],
  payout: [['done', 'Звёзды выданы'], ['dispute', 'Не получилось выдать']],
  dispute: [['payout', 'Решено, покупаю звёзды'], ['refund', 'Вернул деньги']], closed: [['dispute', 'Клиент всё-таки перевёл']], done: [], refund: [], rejected: [['dispute', 'Пересмотреть']],
};

async function call<T>(path: string, body?: unknown, key?: string): Promise<T> {
  let res: Response;
  // Google Таблица принимает только POST с простым текстом: путь и ключ идут внутри него.
  const table = API.includes('script.google.com');
  try {
    res = table ? await fetch(API, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(30_000), headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ path, body, key }) })
    : await fetch(API + path, { method: body ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(15_000),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { Authorization: `Bearer ${key}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error('Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(data.error ?? 'Сервер не ответил, попробуйте ещё раз.');
  return data as T;
}

export const getShop = (): Promise<Shop> => call('/config');
const webApp = () => (window as any).Telegram?.WebApp;
/** Бот может писать клиенту о заявке только с его разрешения: один раз спрашиваем окном Telegram. */
async function allowBot(): Promise<void> {
  const wa = webApp(), user = wa?.initDataUnsafe?.user;
  if (!user || user.allows_write_to_pm || !wa.isVersionAtLeast?.('6.9')) return;
  await new Promise<void>((done) => {
    const timer = setTimeout(done, 20_000);
    try { wa.requestWriteAccess(() => { clearTimeout(timer); done(); }); } catch { clearTimeout(timer); done(); }
  });
}
export const createOrder = async (username: string, stars: number): Promise<StarOrder> => {
  await allowBot();
  return call('/orders', { username, stars, initData: webApp()?.initData });
};
export const getOrder = (id: string): Promise<StarOrder> => call(`/orders/${id}`);
/** receipt: сжатый скрин оплаты (JPEG в base64), бот пересылает его админу. */
export const paidOrder = (id: string, receipt = ''): Promise<StarOrder> => {
  const u = (window as any).Telegram?.WebApp?.initDataUnsafe?.user;
  return call(`/orders/${id}/paid`, { receipt, from: { id: u?.id, username: u?.username } });
};
export const cancelOrder = (id: string): Promise<StarOrder> => call(`/orders/${id}/cancel`, {});
export const operList = (key: string): Promise<{ settings: OperSettings; orders: StarOrder[] }> => call('/operator', { initData: webApp()?.initData }, key);
export const operMove = (key: string, o: StarOrder, status: Status): Promise<StarOrder> => call(`/operator/orders/${o.id}`, { was: o.status, status, initData: webApp()?.initData }, key);
export const operSave = (key: string, s: OperSettings): Promise<OperSettings> => call('/operator/settings', { ...s, initData: webApp()?.initData }, key);
/** Решение админа из кнопки бота: сервер проверяет подпись Telegram, ключ не нужен. */
export const decideOrder = (id: string, decision?: 'approve' | 'reject' | 'done', reason?: string): Promise<StarOrder> =>
  call(`/admin/orders/${id}`, { initData: webApp()?.initData, decision, reason });
export interface Friends { link: string; friends: { name: string; username: string; when: number }[] }
/** Ссылка на бота и те, кто по ней пришёл. Кто спрашивает, сервер узнаёт по подписи Telegram. */
export const getFriends = (): Promise<Friends> => call('/friends', { initData: webApp()?.initData });

export interface Game { boxes: BoxConfig[]; alfaPerStar: number; minWithdraw: number }
export interface Out { id: string; no: number; created: number; who: string; username: string; stars: number; status: 'wait' | 'done' | 'rejected' }
export const OUT_STATUS = { wait: 'Ждёт отправки', done: 'Отправлено', rejected: 'Отклонено' } as const;
export const OUT_TONE = { wait: 'st-orange', done: 'st-green', rejected: 'st-red' } as const;
export interface Purse extends Game { outs?: Out[]; alfa: number; stars: number; readyAt: number; turnover: number }
const signed = (more?: object) => ({ initData: webApp()?.initData, ...more });
export const getWallet = (): Promise<Purse> => call('/wallet', signed());
export const openBox = (box: number): Promise<{ prize: Prize; wallet: Purse }> => call('/wallet/open', signed({ box }));
export const exchangeStars = (): Promise<Purse> => call('/wallet/exchange', signed());
export const getGame = (): Promise<Game> => call('/game', {});
export const saveGame = (g: Game, key: string): Promise<Game> => call('/game', signed(g), key);
/** Отмечает, что приложение открывали: сервер сам проверит, кто это. */
export const sendVisit = (): Promise<unknown> => call('/visit', signed());
export interface Stats { total: number; today: number; week: number; buyers: number; people: { who: string; last: number; visits: number; bought: number }[] }
export const getStats = (key: string): Promise<Stats> => call('/stats', signed(), key);
export interface Client { id: string; who: string; first: number; invitedBy: string; bought: number; paid: number; cashback: number; bonus: number; spent: number; alfa: number; wonStars: number; swapped: number; out: number; stars: number }
export const getClients = (key: string): Promise<Client[]> => call('/clients', signed(), key);
export const getMine = (ids: string[]): Promise<StarOrder[]> => call('/mine', { ids });
export const withdrawStars = async (username: string): Promise<Purse> => {
  await allowBot();
  return call('/wallet/withdraw', signed({ username }));
};
export const getOuts = (key: string): Promise<Out[]> => call('/admin/outs', signed(), key);
export const decideOut = (key: string, id: string, decision: 'done' | 'reject'): Promise<Out[]> => call(`/admin/outs/${id}`, signed({ decision }), key);
