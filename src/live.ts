/** Живая цена GRAM в долларах: Binance, пара GRAM/USDT. Старше трёх минут не используется. */
import { EXCHANGE } from './config';

const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com'];
let price = 0, at = 0;

async function load() {
  for (const host of HOSTS) {
    try {
      const res = await fetch(`${host}/api/v3/ticker/price?symbol=GRAMUSDT`, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
      const value = Number((await res.json()).price);
      if (res.ok && value > 0) { price = value; at = Date.now(); return; }
    } catch { /* пробуем следующий адрес */ }
  }
}
// Курс GRAM нужен только обмену: в магазине звёзд лишних запросов не делаем.
if (EXCHANGE) { void load(); setInterval(() => void load(), 30_000); }

/** null: свежей цены нет, обмен GRAM закрыт. */
export const gramPrice = (): number | null => (price && Date.now() - at < 180_000 ? price : null);
