import { useEffect, useRef, useState } from 'react';
import box1 from './art/cut1.webp';
import box2 from './art/cut2.webp';
import coins from './art/tile_coins.webp';
import star from './art/tile_star.webp';
import { Banner, CFG } from './config';

/** Пока своя картинка не загружена, справа стоит картинка из проекта. */
const ART = [box1, coins, star, coins, box2];

/** Только веб-ссылки и ссылки Telegram: в поле админки не должно попасть исполняемое. */
export function safeLink(raw: string): string {
  const s = raw.trim();
  if (/^(https?:\/\/|tg:\/\/)\S+$/i.test(s)) return s;
  return /^t\.me\/\S+$/i.test(s) ? `https://${s}` : '';
}
function follow(raw: string) {
  const url = safeLink(raw);
  if (!url) return;
  const app = (window as any).Telegram?.WebApp;
  if (app?.initData) (url.startsWith('https://t.me/') ? app.openTelegramLink : app.openLink)(url);
  else window.open(url, '_blank', 'noopener');
}
const TINT = ['#5a3d0c', '#14503c', '#6a480c', '#2c2260', '#4f1a14'];
export function Slide({ banner, index }: { banner: Banner; index: number }) {
  return (<span className="slidein" style={{ background: `radial-gradient(70% 120% at 76% 45%, ${TINT[index % 5]}, transparent), linear-gradient(120deg, #2c2016, #15110d)` }}>
    {banner.image ? <img src={banner.image} alt="" draggable={false} /> : <img className={ART[index % 5] === star ? 'art hand' : 'art'} src={ART[index % 5]} alt="" draggable={false} />}
    {(banner.title || banner.text) && <span className="btext"><b>{banner.title}</b><em>{banner.text}</em></span>}
  </span>);
}
export function Carousel() {
  const list = CFG.banners.map((banner, index) => ({ banner, index })).filter((x) => x.banner.on);
  const [at, setAt] = useState(0);
  const downX = useRef<number | null>(null);
  const swiped = useRef(false);
  const n = list.length, cur = n ? at % n : 0;
  useEffect(() => {
    if (n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setAt((a) => (a + 1) % n), 5000);
    return () => clearTimeout(t);
  }, [at, n]);
  if (!n) return null;
  return (
    <section className="carousel" aria-label="Реклама">
      <div className="slides"
        onPointerDown={(e) => { downX.current = e.clientX; swiped.current = false; }}
        onPointerUp={(e) => { const dx = downX.current === null ? 0 : e.clientX - downX.current; downX.current = null; if (Math.abs(dx) > 40 && n > 1) { swiped.current = true; setAt((cur + (dx < 0 ? 1 : n - 1)) % n); } }}>
        {list.map(({ banner, index }, i) => (
          <button key={index} className="slide" aria-hidden={i !== cur} tabIndex={i === cur ? 0 : -1} aria-label={banner.title || `Реклама ${index + 1}`} onClick={() => { if (!swiped.current) follow(banner.link); }}>
            <Slide banner={banner} index={index} />
          </button>))}
      </div>
      {n > 1 && <div className="dots">{list.map((x, i) => <button key={x.index} aria-label={`Баннер ${i + 1}`} aria-current={i === cur} onClick={() => setAt(i)} />)}</div>}
    </section>
  );
}
