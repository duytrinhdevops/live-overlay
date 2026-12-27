// Plugin Live Overlay cho Đi chùa online: trang Chánh Điện chạy trong iframe.
import { createFrameGame } from '../_shared/frameGame.js';

const chat = (text) => () => ({ type: 'chat', text });
const gift = (giftName, coins) => () => ({ type: 'gift', giftName, coins });

const SIM_ACTIONS = [
  { id: 'incense', label: 'Thắp hương', weight: 12, build: chat('thắp hương cầu bình an') },
  { id: 'prayer', label: 'Cầu nguyện', weight: 6, build: chat('cầu nguyện cho gia đình mạnh khỏe') },
  { id: 'fortune', label: 'Xin xăm', weight: 4, build: chat('xin xăm đầu năm') },
  { id: 'like', label: 'Thả tim', weight: 24, build: () => ({ type: 'like', likeCount: 15 }) },
  { id: 'share', label: 'Chia sẻ', weight: 3, build: () => ({ type: 'share' }) },
  { id: 'gift1', label: 'Quà 1 xu', weight: 10, build: gift('Rose', 1) },
  { id: 'gift10', label: 'Quà 10 xu', weight: 5, build: gift('Perfume', 10) },
  { id: 'gift100', label: 'Quà 100 xu', weight: 2, build: gift('Cap', 100) },
];

export async function mount(host, ctx) {
  return createFrameGame(host, ctx, {
    src: './games/temple/web/index.html?room=local',
    actions: SIM_ACTIONS,
    menu: {
      titleTop: 'ĐI CHÙA',
      titleAccent: 'ONLINE',
      subtitle: 'Thắp hương, gieo quẻ và dâng lễ cùng người xem',
      accent: '#f4c150',
    },
  });
}
