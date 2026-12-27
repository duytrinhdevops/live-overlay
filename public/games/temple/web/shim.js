// Thay socket.io và server của bản gốc: luật chạy ngay trong trang, sự kiện đến từ khung cha.
(() => {
  'use strict';
  const ROOM = 'local';
  const handlers = new Map();
  const fire = (name, payload) => (handlers.get(name) || []).forEach((fn) => fn(payload));
  const { createTempleService, normalizeTempleConfig } = window.TempleLogic;
  const config = normalizeTempleConfig({ enabled: true, scene: 'chanh-dien', ttsEnabled: true });
  const service = createTempleService({
    emit: (_room, event, payload) => {
      if (event !== 'speak') fire(event, payload);
      else if (config.ttsEnabled) fire('ttsSpeak', { source: 'temple', text: payload.text, lang: 'vi', volume: 80, rate: 100 });
    },
  });
  const sendSnapshot = () => {
    const snapshot = service.snapshot(ROOM, config);
    fire('templeConfig', snapshot.view);
    fire('templeSnapshot', snapshot);
  };

  const socket = {
    connected: false,
    on(name, fn) {
      if (!handlers.has(name)) handlers.set(name, []);
      handlers.get(name).push(fn);
      return socket;
    },
    emit(name) {
      if (name === 'joinRoom' || name === 'templeResync') setTimeout(sendSnapshot, 0);
    },
  };
  window.io = () => socket;

  function handle(e) {
    const name = String(e.nickname || 'Ẩn danh');
    const user = { uid: String(e.userId || name.toLowerCase()), name, avatar: '' };
    if (e.type === 'chat') service.onChat(ROOM, config, user, String(e.text || ''));
    else if (e.type === 'like') service.onLike(ROOM, config, user, Number(e.likeCount) || 1);
    else if (e.type === 'follow' || e.type === 'share') service.onSocial(ROOM, config, user, e.type);
    else if (e.type === 'join') service.onJoin(ROOM, config, user);
    else if (e.type === 'gift') {
      service.onGift(ROOM, config, user, { giftId: String(e.giftId || ''), giftName: String(e.giftName || 'quà'), count: 1, diamonds: Number(e.coins) || 1 });
    }
  }

  window.addEventListener('message', (msg) => {
    if (msg.source === window.parent && msg.data?.dt === 'event' && msg.data.event) handle(msg.data.event);
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') window.parent.postMessage({ dt: 'escape' }, '*');
  });
  window.addEventListener('load', () => {
    socket.connected = true;
    fire('connect');
  });

  // Đọc lời bằng giọng tiếng Việt có sẵn của máy; không có thì im lặng, không gọi mạng.
  window.createLocalVoice = (url) => {
    const text = new URLSearchParams(String(url).split('?')[1] || '').get('text') || '';
    const player = {
      volume: 1,
      playbackRate: 1,
      onended: null,
      onerror: null,
      play() {
        const voice = window.speechSynthesis?.getVoices().find((v) => v.lang.toLowerCase().startsWith('vi'));
        if (!voice) return Promise.reject(new Error('Máy không có giọng tiếng Việt'));
        const speech = new SpeechSynthesisUtterance(text);
        speech.voice = voice;
        speech.volume = player.volume;
        speech.rate = player.playbackRate;
        speech.onend = speech.onerror = () => player.onended?.();
        window.speechSynthesis.speak(speech);
        return Promise.resolve();
      },
      pause() { window.speechSynthesis?.cancel(); },
      removeAttribute() {},
      load() {},
    };
    return player;
  };
  window.speechSynthesis?.getVoices();
})();
