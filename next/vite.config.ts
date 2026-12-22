import { defineConfig } from 'vite';
// 게임 묶음: src/game/index.ts → game.js 하나 (전역 __GAME). 옛 스크립트가 읽는 순서대로 바로 써야 해서 모듈이 아니라 iife로 만든다
//   next.html까지 만드는 것은 tools/next-build.js (npm run build) — 이 설정으로 Vite를 부른다
export default defineConfig({
  define: { 'process.env.NODE_ENV': '"production"' },
  esbuild: { jsx: 'automatic', legalComments: 'none' },
  build: {
    target: 'es2020', minify: 'esbuild', copyPublicDir: false,
    lib: { entry: 'src/game/index.ts', name: '__GAME', formats: ['iife'], fileName: () => 'game.js' },
  },
  test: { globals: true, include: ['test/**/*.test.ts'] },
});
