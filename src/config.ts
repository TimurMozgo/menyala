/** Всё, что меняет админка. В макете хранится в этом браузере, на сервере будет в базе. */
/** Обмен гривны, USDT и GRAM скрыт, код на месте. true возвращает его на экран. */
export const EXCHANGE: boolean = false;
/** Кэшбэк: за каждую купленную звезду столько ALFA. ALFA тратятся только в боксах. */
export const ALFA_PER_BOUGHT_STAR = 5;
export type PrizeKind = 'ALFA' | 'STAR' | 'GRAM';
export interface Prize { kind: PrizeKind; amount: number; chance: number }
export interface BoxConfig { on: boolean; price: number; prizes: Prize[] }
export interface Banner { on: boolean; title: string; text: string; image: string; link: string }
export interface Config {
  usdSell: number; usdBuy: number; gramUsd: number; starPrice: number;
  cashback: number; referral: number; alfaPerStar: number; minWithdraw: number; topUpLimit: number;
  operator: boolean; card: string; wallet: string;
  boxes: BoxConfig[];
  banners: Banner[];
  ads: number;
  /** Номер набора картинок: по нему один раз убираются устаревшие загруженные баннеры. */
  art: number;
  /** Номер правил боксов: при смене сохранённые в браузере шансы заменяются новыми, остальное остаётся. */
  rules?: number;
}
const p = (kind: PrizeKind, amount: number, chance: number): Prize => ({ kind, amount, chance });
/** Бокс в среднем возвращает k звёзд за k*100 ALFA, то есть 5 звёзд с каждых 100 купленных. ALFA внутри приза считается по той же цене. */
const paid = (price: number, k: number): BoxConfig => ({ on: true, price, prizes: [p('ALFA', 20 * k, 50), p('STAR', k, 40), p('STAR', 5 * k, 10)] });
const banner = (on: boolean, title = '', text = ''): Banner => ({ on, title, text, image: '', link: '' });

export const DEFAULTS: Config = {
  usdSell: 45.9, usdBuy: 44.1, gramUsd: 0.92, starPrice: 0.82,
  cashback: 2, referral: 0.5, alfaPerStar: 8.2, minWithdraw: 15, topUpLimit: 500,
  operator: true, card: '', wallet: '',
  boxes: [
    { on: true, price: 0, prizes: [p('ALFA', 1, 60), p('ALFA', 5, 30), p('ALFA', 10, 10)] },
    paid(100, 1), paid(500, 5), paid(2500, 25), paid(10000, 100),
  ],
  banners: [banner(true, 'Кэшбэк в ALFA', 'За каждую звезду'), { ...banner(true, 'Игра «Братва»', 'Играть в Telegram'), link: 'https://t.me/BratvaGameBot' }, banner(true, 'TinellHub', 'Наш проект'), banner(true, 'Барахолка', 'Наш проект'), banner(true, 'Ваша реклама', 'Место свободно')],
  ads: 2,
  art: 2,
  rules: 2,
};

const KEY = 'menyala-config-v1';
/** Раньше был один курс доллара и две наценки: переводим сохранённое в два курса, цены не меняются. */
function upgrade(saved: Config & { usd?: number; buyMarkup?: number; sellMarkup?: number }): Config {
  const { usd, buyMarkup = 0, sellMarkup = 0, ...rest } = saved;
  if (!usd || rest.usdSell) return rest;
  const round = (n: number) => Math.round(n * 100) / 100;
  return { ...rest, usdSell: round(usd * (1 + buyMarkup / 100)), usdBuy: round(usd * (1 - sellMarkup / 100)) };
}
function load(): Config {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Config | null;
    if (saved?.boxes?.length === DEFAULTS.boxes.length) {
      const next = { ...structuredClone(DEFAULTS), ...upgrade(saved) };
      if (saved.rules !== DEFAULTS.rules) { next.boxes = structuredClone(DEFAULTS.boxes); next.rules = DEFAULTS.rules; }
      // Набор баннеров сменился: старый, сохранённый в браузере, заменяем.
      if (saved.ads !== DEFAULTS.ads) { next.banners = structuredClone(DEFAULTS.banners); next.ads = DEFAULTS.ads; }
      // Старая картинка крипты с серым фоном, загруженная через админку, закрывала новую.
      if (saved.art !== DEFAULTS.art && next.banners[1]) { next.banners[1].image = ''; next.art = DEFAULTS.art; localStorage.setItem(KEY, JSON.stringify(next)); }
      return next;
    }
  } catch { /* нет доступа к памяти браузера или запись повреждена */ }
  return structuredClone(DEFAULTS);
}
export const CFG: Config = load();
/** false — браузер не дал сохранить: настройки живут до перезагрузки. */
export function saveConfig(next: Config): boolean {
  Object.assign(CFG, structuredClone(next));
  try { localStorage.setItem(KEY, JSON.stringify(CFG)); return true; } catch { return false; }
}
