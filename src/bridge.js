// 跟卡说话。游戏开在卡里的一个小窗口（iframe）里，两边用窗口消息来回递。
// 卡 → 游戏  open（开局的数据）、ok（战报收到了）
// 游戏 → 卡  ready（好了，可以递数据了）、done（战报）、save（只换了装备）、close（玩家想关掉）
export const CHANNEL = 'honeycomb-td/1';

export function connect({ onOpen, onOk }) {
  const host = window.parent !== window ? window.parent : window.opener;
  if (!host) return null;
  const key = new URLSearchParams(location.hash.slice(1)).get('k') ?? '';
  let origin = null;                                  // 第一次正经说上话的那一家，之后只认它
  const send = (type, data) => host.postMessage({ channel: CHANNEL, key, type, data }, origin && origin !== 'null' ? origin : '*');
  addEventListener('message', e => {
    const m = e.data;
    if (e.source !== host || m?.channel !== CHANNEL || (m.key ?? '') !== key) return;
    if (origin !== null && e.origin !== origin) return;
    origin = e.origin;
    if (m.type === 'open') onOpen(m.data);
    if (m.type === 'ok') onOk?.(m.data);
  });
  send('ready');
  return { send, get linked() { return origin !== null; } };
}
