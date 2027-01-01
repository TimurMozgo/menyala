import cut1 from './art/cut1.webp';
import cut2 from './art/cut2.webp';
import cut3 from './art/cut3.webp';
import cut4 from './art/cut4.webp';
import cut5 from './art/cut5.webp';
import box1 from './art/box1.webp';
import box2 from './art/box2.webp';
import box3 from './art/box3.webp';
import box4 from './art/box4.webp';
import box5 from './art/box5.webp';
import poster1 from './art/poster1.jpg';
import poster2 from './art/poster2.jpg';
import poster3 from './art/poster3.jpg';
import poster4 from './art/poster4.jpg';
import poster5 from './art/poster5.jpg';
import { CFG, Prize, PrizeKind } from './config';
import { gramPrice } from './live';

/** Пять боксов: предмет на витрине, браток и его ролик внутри. */
export const BOXES = [
  { name: 'Барсетка', who: 'Малой', doing: 'Малой заглядывает в барсетку', color: '#2e9e8f', art: box1, cut: cut1, poster: poster1, video: 'video/box1.mp4' },
  { name: 'Баул', who: 'Пацан', doing: 'Пацан рвёт молнию', color: '#8b5cd6', art: box2, cut: cut2, poster: poster2, video: 'video/box2.mp4' },
  { name: 'Дипломат', who: 'Бригадир', doing: 'Бригадир вскрывает дипломат', color: '#c9992e', art: box3, cut: cut3, poster: poster3, video: 'video/box3.mp4' },
  { name: 'Сейф', who: 'Здоровяк', doing: 'Здоровяк берётся за кувалду', color: '#d97b29', art: box4, cut: cut4, poster: poster4, video: 'video/box4.mp4' },
  { name: 'Багажник', who: 'Авторитет', doing: 'Авторитет щёлкает пальцами', color: '#c2303a', art: box5, cut: cut5, poster: poster5, video: 'video/box5.mp4' },
];
export const COINS = ['USDT', 'GRAM'] as const;
export type Coin = (typeof COINS)[number];
export const KIND: Record<PrizeKind, string> = { ALFA: 'ALFA', STAR: '★', GRAM: 'GRAM' };

const round = (n: number) => Math.round(n * 100) / 100;
export function rate(coin: Coin, sell: boolean) {
  // sell: клиент продаёт нам, значит берём курс, по которому доллар покупаем мы.
  const usd = sell ? CFG.usdBuy : CFG.usdSell;
  return round(coin === 'USDT' ? usd : (gramPrice() ?? NaN) * usd);
}
/** 1 ₴ покупки даёт cashback% в гривнах, 1 ₴ кэшбэка = 10 ALFA. */
export const alfaPerUah = () => CFG.cashback / 10;
export function draw(prizes: Prize[]): Prize {
  const r = (crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * 100;
  let sum = 0;
  return prizes.find((x) => r < (sum += x.chance)) ?? prizes[prizes.length - 1]!;
}
/** Номиналы подарков Telegram: набор на наибольшую сумму, из равных — где подарков меньше. */
export function giftSet(stars: number): number[] {
  const best: (number[] | undefined)[] = [[]];
  let top: number[] = [];
  for (let sum = 1; sum <= Math.floor(stars); sum++) {
    for (const g of [100, 50, 25, 15]) {
      const prev = best[sum - g];
      if (prev && (!best[sum] || prev.length + 1 < best[sum]!.length)) best[sum] = [...prev, g];
    }
    top = best[sum] ?? top;
  }
  return top.sort((a, b) => b - a);
}
/** «—», когда считать не из чего (нет курса). */
export const num = (n: number, d = 2) => (Number.isFinite(n) ? n.toLocaleString('ru-RU', { maximumFractionDigits: d }) : '—');
/** Уровень в кабинете растёт с суммой обменов (пока только для вида). */
export const LEVELS = [0, 5000, 20000, 100000, 500000, 2500000, 10000000];
/** В магазине звёзд уровень растёт с числом купленных звёзд. */
export const STAR_LEVELS = [0, 500, 2000, 10000, 50000, 250000, 1000000];
