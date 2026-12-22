// 새 any 막기. 지금 남은 any는 eslint-suppressions.json에 파일별 개수로 적혀 있고, 그보다 늘면 실패한다
//   any를 줄였으면 npm run lint:prune으로 적힌 개수도 줄인다 (늘리지 않는다)
import tseslint from 'typescript-eslint';
export default [{
  files: ['src/**/*.{ts,tsx}'],
  languageOptions: { parser: tseslint.parser },
  linterOptions: { reportUnusedDisableDirectives: 'off' },
  plugins: { '@typescript-eslint': tseslint.plugin },
  rules: { '@typescript-eslint/no-explicit-any': 'error' },
}];
