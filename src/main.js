import './ui/shell.css';
import './ui/launcher.css';
import './ui/hubSettings.css';
import './ui/updatePanel.css';

import { createHubApp } from './hub/app.js';

import { bindBackButton } from './ui/backButton.js';

bindBackButton(document.getElementById('game-back'), window);

const launcherRoot = document.getElementById('launcher');
const gameRoot = document.getElementById('game-host');
const errorEl = document.getElementById('hub-error');

const brand = { name: 'Live Overlay', logoUrl: '', repoUrl: typeof __REPO_URL__ === 'string' ? __REPO_URL__ : '' };

function trimMessage(value) {
  return String(value ?? 'Lỗi không xác định').replace(/\s+/g, ' ').trim().slice(0, 200);
}

function showError(error) {
  const message = error && error.message ? error.message : error;
  if (errorEl) errorEl.textContent = 'Lỗi: ' + trimMessage(message);
}

const app = createHubApp({
  launcherRoot,
  gameRoot,
  errorEl,
  api: window.liveapp || null,
  brand,
  doc: document,
  startGameId: new URLSearchParams(window.location.search).get('game') || '',
});

app.start().catch((error) => {
  showError(error);
});

window.addEventListener('error', (event) => {
  showError(event.error || event.message);
});
