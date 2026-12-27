const DEFAULT_ERROR = 'Không kiểm tra hoặc tải được bản cập nhật';

export function createUpdater({ autoUpdater, isPackaged, currentVersion, send, overrideUrl = '', beforeInstall = () => {} }) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.allowPrerelease = false;

  if (overrideUrl) {
    try {
      const parsed = new URL(overrideUrl);
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        autoUpdater.setFeedURL({ provider: 'generic', url: overrideUrl });
      }
    } catch {}
  }

  let status = {
    state: isPackaged ? 'idle' : 'disabled',
    current: currentVersion,
    version: '',
    percent: 0,
    error: '',
  };
  let installStarted = false;

  const publish = (patch) => {
    status = { ...status, ...patch };
    send({ ...status });
  };

  const fail = (err) => {
    console.error('Lỗi cập nhật:', err);
    publish({ state: 'error', error: DEFAULT_ERROR });
  };

  autoUpdater.on('checking-for-update', () => {
    publish({ state: 'checking', percent: 0, error: '' });
  });

  autoUpdater.on('update-available', (info) => {
    publish({ state: 'available', version: info?.version ?? '', percent: 0, error: '' });
  });

  autoUpdater.on('update-not-available', () => {
    publish({ state: 'none', version: '', percent: 0, error: '' });
  });

  autoUpdater.on('download-progress', (progress) => {
    const raw = Number(progress?.percent);
    const percent = Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : 0;
    publish({ state: 'downloading', percent, error: '' });
  });

  autoUpdater.on('update-downloaded', (info) => {
    publish({ state: 'ready', version: info?.version ?? status.version, percent: 100, error: '' });
  });

  autoUpdater.on('error', fail);

  return {
    getState() {
      return { ...status };
    },
    async check() {
      if (!isPackaged) return { ...status };
      if (status.state === 'checking' || status.state === 'downloading' || status.state === 'ready') {
        return { ...status };
      }
      publish({ state: 'checking', percent: 0, error: '' });
      try {
        await autoUpdater.checkForUpdates();
      } catch (err) {
        fail(err);
      }
      return { ...status };
    },
    async download() {
      if (!isPackaged) return { ...status };
      if (status.state !== 'available') return { ...status };
      publish({ state: 'downloading', percent: 0, error: '' });
      try {
        await autoUpdater.downloadUpdate();
      } catch (err) {
        fail(err);
      }
      return { ...status };
    },
    async install() {
      if (!isPackaged || status.state !== 'ready' || installStarted) return { ...status };
      installStarted = true;
      try {
        await beforeInstall();
      } catch {}
      autoUpdater.quitAndInstall(false, true);
      return { ...status };
    },
  };
}
