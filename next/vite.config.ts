import { defineConfig } from 'vite';
// 개발 빌드: 결과는 next/dist (커밋하지 않음). 관리자 빌드에 올리는 방법은 docs/v3-rebuild-plan.md '배포' 참고
export default defineConfig({
  base: './',
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
  test: { globals: true, include: ['test/**/*.test.ts'] },
});
