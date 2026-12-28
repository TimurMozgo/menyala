/** Адрес TON: 48 символов UQ…/EQ…, внутри 34 байта и контрольная сумма CRC16. То же правило, что в src/check.ts. */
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
