/** Реферальная ссылка: у каждого браузера свой код, а код пригласившего уходит вместе с заявкой. */
const MINE = 'menyala-ref-code', FROM = 'menyala-ref-from';
const ok = (s: string) => /^[a-z0-9]{8}$/.test(s);
const read = (key: string) => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
const write = (key: string, v: string) => { try { localStorage.setItem(key, v); } catch { /* приватный режим */ } };

let mine = read(MINE);
if (!ok(mine)) {
  mine = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => (x % 36).toString(36)).join('');
  write(MINE, mine);
}
// Засчитывается первый, кто пригласил; своя ссылка не считается.
const came = new URLSearchParams(location.search).get('ref') ?? '';
if (ok(came) && came !== mine && !read(FROM)) write(FROM, came);

export const invitedBy = () => read(FROM);
export const refLink = () => `${location.origin}${location.pathname}?ref=${mine}`;
