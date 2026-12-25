/** Проверки полей. Ловят опечатки, но не знают, чей это кошелёк или карта. */

/** Адрес TON: 48 символов UQ…/EQ…, внутри 34 байта и контрольная сумма CRC16. */
export function tonAddress(s: string): boolean {
  if (!/^(UQ|EQ)[A-Za-z0-9_+/-]{46}$/.test(s)) return false;
  const b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let crc = 0;
  for (let i = 0; i < 34; i++) {
    crc ^= b[i]! << 8;
    for (let k = 0; k < 8; k++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc === ((b[34]! << 8) | b[35]!);
}

/** Карта: ровно 16 цифр и верная контрольная цифра (алгоритм Луна). */
export function cardNumber(s: string): boolean {
  const d = s.replace(/ /g, '');
  if (!/^\d{16}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 16; i++) { const x = Number(d[i]) * (i % 2 ? 1 : 2); sum += x > 9 ? x - 9 : x; }
  return sum % 10 === 0;
}

export const username = (s: string) => /^@?[a-z][a-z0-9_]{4,31}$/i.test(s);

export const maskCard = (s: string) => s.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
export const maskTon = (s: string) => s.replace(/[^A-Za-z0-9_+/-]/g, '').slice(0, 48);

/** Что сказать под полем; пусто, если всё верно или ещё ничего не ввели. */
export function addressHint(sell: boolean, v: string): string {
  if (!v) return '';
  if (sell) {
    const n = v.replace(/ /g, '').length;
    return n < 16 ? `Номер карты: ${n} из 16 цифр.` : cardNumber(v) ? '' : 'Такой карты не бывает, проверьте цифры.';
  }
  if (!/^(U|E|UQ|EQ)/.test(v)) return 'Адрес TON начинается с UQ или EQ.';
  return v.length < 48 ? `Адрес: ${v.length} из 48 символов.` : tonAddress(v) ? '' : 'В адресе ошибка, скопируйте его заново.';
}
