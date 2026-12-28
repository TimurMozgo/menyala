import { ReactNode, useRef, useState } from 'react';

export function Top({ title, back, tap }: { title: string; back?(): void; tap?(): void }) {
  return <header className="top">{back ? <button className="ic" aria-label="Назад" onClick={back}>‹</button> : <span className="ic" />}<strong onClick={tap}>{title}</strong><span className="ic" /></header>;
}
/** Окно снизу. Закрывается с тем же плавным ходом, что и открывается. locked: закрыть нельзя, нужен ответ. */
export function Sheet({ title, onClose, locked, children }: { title: string; onClose(): void; locked?: boolean; children: ReactNode }) {
  const [closing, setClosing] = useState(false);
  const timer = useRef(0);
  const close = () => { if (locked || timer.current) return; setClosing(true); timer.current = window.setTimeout(() => { timer.current = 0; setClosing(false); onClose(); }, 220); };
  return (<div className={`backdrop ${closing ? 'closing' : ''}`} onClick={close}><section className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
    <header className="row"><h2>{title}</h2>{!locked && <button className="ic" aria-label="Закрыть" onClick={close}>✕</button>}</header>{children}</section></div>);
}
/** Картинки разбираются заранее, чтобы экран не появлялся по кускам. */
export function preload(list: string[]) {
  for (const src of list) { const img = new Image(); img.src = src; void img.decode?.().catch(() => {}); }
}
