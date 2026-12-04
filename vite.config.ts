import { defineConfig } from 'vite';

export default defineConfig({
  // 既定のままだと、Viteが端末の表示を消して、Rust側のエラーが読めなくなる
  clearScreen: false,
  server: {
    // Tauriは決まったポートを開くので、ふさがっていたら別のポートに逃げずに失敗させる
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  build: {
    rolldownOptions: {
      input: ['index.html', 'settings.html'],
    },
  },
});
