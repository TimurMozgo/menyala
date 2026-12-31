/** Telegram ID хозяина. Это не секрет и не защита данных: заявки сервер открывает только по подписи Telegram или по ключу. */
const OWNER = 8147881651;
export const isOwner = () => (window as any).Telegram?.WebApp?.initDataUnsafe?.user?.id === OWNER;
/** Ключ попадает сюда только после того, как сервер его принял. */
export const hasKey = () => { try { return !!sessionStorage.getItem('menyala-key'); } catch { return false; } };
