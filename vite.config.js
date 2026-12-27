import { readFileSync } from 'node:fs';

const { repoUrl = '' } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default {
  base: './',
  define: { __REPO_URL__: JSON.stringify(repoUrl) },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome120',
    // Game chạy thành trang riêng trong iframe được khai ở đây.
    rollupOptions: {
      input: {
        main: 'index.html',
        dungeon: 'games/dungeon/web/index.html',
        dungeonSettings: 'games/dungeon/web/settings.html',
      },
    },
  },
  server: {
    port: 5174,
    strictPort: true,
  },
};
