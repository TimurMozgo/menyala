import { useEffect, useState } from 'react';
import { username } from './check';

/**
 * Фото по нику с открытой страницы Telegram. Пустая картинка 1×1 значит, что такого ника нет
 * или фото скрыто: тогда остаётся первая буква и подсказка перепроверить ник.
 */
export function UserPic({ name, big }: { name: string; big?: boolean }) {
  const nick = name.replace('@', '');
  const valid = username(nick);
  const [shown, setShown] = useState<{ nick: string; ok: boolean }>();
  useEffect(() => {
    if (!valid) return;
    let dead = false;
    // Ждём, пока перестанут печатать, чтобы не спрашивать про каждую букву.
    const t = setTimeout(() => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => { if (!dead) setShown({ nick, ok: img.naturalWidth > 1 }); };
      img.onerror = () => { if (!dead) setShown({ nick, ok: false }); };
      img.src = url(nick);
    }, 600);
    return () => { dead = true; clearTimeout(t); };
  }, [nick, valid]);
  if (!valid) return null;
  const done = shown?.nick === nick;
  return (<span className={`userpic ${big ? 'big' : ''}`}>
    {done && shown.ok ? <img src={url(nick)} alt={`Фото @${nick}`} referrerPolicy="no-referrer" /> : <i aria-hidden="true">{done ? nick[0]!.toUpperCase() : '…'}</i>}
    {big && <small className={done && !shown.ok ? 'warn' : 'dim'}>{!done ? 'Ищу фото…' : shown.ok ? 'Тот самый?' : 'Фото не видно, перепроверь ник'}</small>}
  </span>);
}
const url = (nick: string) => `https://t.me/i/userpic/320/${encodeURIComponent(nick)}.jpg`;
