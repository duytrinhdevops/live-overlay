// Plugin Live Overlay cho Vượt ngục: game Three.js chạy thành trang riêng trong iframe.
import { createFrameGame } from '../_shared/frameGame.js';

const SIM_ACTIONS = [
  { id: 'chat', label: 'Bình luận', weight: 10, build: () => ({ type: 'chat', text: 'cố lên' }) },
  { id: 'like', label: 'Thả tim', weight: 30, build: () => ({ type: 'like', likeCount: 15 }) },
  { id: 'follow', label: 'Follow', weight: 4, build: () => ({ type: 'follow' }) },
  { id: 'share', label: 'Chia sẻ', weight: 3, build: () => ({ type: 'share' }) },
  { id: 'gift1', label: 'Quà 1 xu', weight: 12, build: () => ({ type: 'gift', giftName: 'Rose', coins: 1 }) },
  { id: 'gift30', label: 'Quà 30 xu', weight: 5, build: () => ({ type: 'gift', giftName: 'Perfume', coins: 30 }) },
  { id: 'gift100', label: 'Quà 100 xu', weight: 3, build: () => ({ type: 'gift', giftName: 'Cap', coins: 100 }) },
  { id: 'gift500', label: 'Quà 500 xu', weight: 1, build: () => ({ type: 'gift', giftName: 'Galaxy', coins: 500 }) },
];

export async function mount(host, ctx) {
  return createFrameGame(host, ctx, {
    // Đường dẫn tính từ trang gốc của app (dist/index.html).
    src: './games/dungeon/web/index.html',
    settingsSrc: './games/dungeon/web/settings.html',
    actions: SIM_ACTIONS,
    menu: {
      titleTop: 'HẦM CỔ',
      titleAccent: '3D',
      subtitle: 'Quà và tim của người xem biến thành nhân vật, thiên thạch và bùa lợi',
      accent: '#ffb020',
    },
  });
}
