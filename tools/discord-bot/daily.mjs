// 하루 한 번 전체 실행: 수집 → 기존 이슈 읽기 → Claude 분류 → 검사 → 이슈(dry-run/실제) → 운영 채널에 요약
//
//   node tools/discord-bot/daily.mjs                 config.json의 issues.mode대로 (기본 dry-run)
//   node tools/discord-bot/daily.mjs --dry-run       이슈는 만들 목록만 요약에 보여 줌
//   node tools/discord-bot/daily.mjs --issues=on     이슈를 실제로 만듦 (on | dry-run | off)
//   node tools/discord-bot/daily.mjs --no-post       디스코드에 올리지 않음 (로컬 시험용)
//   node tools/discord-bot/daily.mjs --preview       요약을 tools/discord-bot/out/summary.txt에 저장 (로컬 전용, Actions에선 쓰지 말 것)
//
// 필요한 환경변수: DISCORD_BOT_TOKEN, CLAUDE_CODE_OAUTH_TOKEN(구독) 또는 ANTHROPIC_API_KEY, GH_TOKEN(이슈) — 값은 어디에도 출력하지 않는다.
// 로그에는 개수와 ID만 남긴다 (공개 저장소의 Actions 로그는 누구나 볼 수 있음).

import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { configProblems, HERE, loadConfig, log } from './lib.mjs';
import { collect } from './collect.mjs';
import { triage, validate, TriageError } from './triage.mjs';
import { applyIssues, loadIssues, planIssues } from './issues.mjs';
import { buildSummary, post } from './post.mjs';

const args = process.argv.slice(2);
const flag = name => args.includes(`--${name}`);
const opt = name => args.find(a => a.startsWith(`--${name}=`))?.split('=')[1];

async function main() {
  const cfg = await loadConfig();
  const doPost = !flag('no-post');
  const modeIn = flag('dry-run') ? 'dry-run' : opt('issues') || process.env.ISSUES_MODE || cfg.issues?.mode || 'dry-run';
  const mode = ['on', 'dry-run', 'off'].includes(modeIn) ? modeIn : 'dry-run';

  const problems = configProblems(cfg, { needPost: doPost });
  if (problems.length) {
    console.error('config.json을 먼저 채워 주세요:\n- ' + problems.join('\n- '));
    process.exit(2);
  }
  log(`시작: 이슈 ${mode} · 모델 ${cfg.claude.model} · 올리기 ${doPost ? '예' : '아니오'}`);

  const col = await collect(cfg);
  const result = { items: [], needsCheck: [], plan: null, issueResult: null, usage: null, error: null };
  let failed = false;

  try {
    const issueState = await loadIssues(cfg).catch(e => {
      log(`기존 이슈 읽기 실패 (${e.status ?? '?'}) → 이슈 없이 진행, 이슈 쓰기는 하지 않음`);
      return { index: new Map(), handled: new Set(), available: false };
    });
    if (col.messages.length) {
      const { data, usage } = await triage(cfg, col.messages, issueState.index);
      result.usage = usage;
      Object.assign(result, validate(data, col.messages, issueState.index, cfg));
    }
    if (mode !== 'off') {
      result.plan = planIssues(result.items, issueState, cfg);
      // 기존 이슈를 못 읽었으면 중복이 생길 수 있으니 쓰지 않는다
      const writeMode = issueState.available ? mode : 'dry-run';
      result.issueResult = await applyIssues(result.plan, cfg, writeMode, col.window);
    }
  } catch (e) {
    failed = true;
    result.usage ??= e.usage ?? null;
    result.error = e instanceof TriageError ? e.message
      : e?.status ? `${e.constructor?.name ?? 'Error'} ${e.status}` : (e?.message?.split('\n')[0] ?? '알 수 없는 오류');
    log(`실패: ${result.error}`);
  }

  const text = buildSummary(col, result, { priceTable: cfg.claude.priceUSDPerMTok });
  if (flag('preview')) {
    const out = path.join(HERE, 'out');
    await mkdir(out, { recursive: true });
    await writeFile(path.join(out, 'summary.txt'), text);
    log('미리보기 저장: tools/discord-bot/out/summary.txt');
  }
  if (doPost) await post(cfg, text);

  // Actions 실행 요약 (공개) — 개수만
  if (process.env.GITHUB_STEP_SUMMARY) {
    const p = result.plan;
    await appendFile(process.env.GITHUB_STEP_SUMMARY, [
      '### Discord daily',
      `- 메시지 ${col.messages.length}개 · 스레드 ${col.threadsRead}개`,
      `- 항목 ${result.items.length}개 · 확인 필요 ${result.needsCheck.length}개`,
      p ? `- 이슈(${result.issueResult?.mode}): 새로 ${p.create.length} · 댓글 ${p.comment.length} · 남은 ${p.overflow.length}` : '- 이슈: 끔',
      result.usage ? `- 토큰: 입력 ${result.usage.input} · 출력 ${result.usage.output} (${result.usage.model})` : '',
      failed ? '- **실패** (운영 채널 메시지 참고)' : '',
      '',
    ].filter(Boolean).join('\n'));
  }
  if (failed) process.exit(1);
}

main().catch(e => {
  // 메시지 본문이 섞이지 않게 첫 줄만
  console.error(`중단: ${e?.message?.split('\n')[0] ?? e}`);
  process.exit(1);
});
