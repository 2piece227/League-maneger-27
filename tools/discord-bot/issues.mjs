// 3) 이슈 기록: 검사를 통과한 항목만 GitHub 이슈로 만든다 (Claude는 GitHub를 직접 만지지 않는다).
//    - 새 버그 · 건의 → 새 이슈 (하루 최대 maxNewPerDay개, 넘치면 요약에 '남은 항목'으로만)
//    - 열린 이슈와 같은 것 → "재제보 +N" 댓글 / 닫힌 이슈와 같은 것 → "다시 생긴 것 같음" 댓글 (다시 열지는 않음)
//    - 본문 · 댓글 끝의 <!-- lm27bot: msgs=… --> 로 같은 메시지를 두 번 기록하지 않는다
//    공개 저장소라 이슈에는 Claude가 정리한 요약만 넣고, 디스코드 닉네임 · 사용자 ID · 원문은 넣지 않는다.

import { cleanForGitHub, gh, ghToken, kstLabel, log, repoName } from './lib.mjs';

const MARK = /<!--\s*lm27bot:\s*msgs=([\d,\s]+?)\s*-->/g;
const markerOf = ids => `<!-- lm27bot: msgs=${ids.join(',')} -->`;
const ISSUE_KINDS = new Set(['bug', 'suggestion', 'balance']);
const PRIORITY = { critical: 0, major: 1, minor: 3 };
const rank = it => (it.kind === 'bug' ? PRIORITY[it.severity] ?? 2 : 2) - (it.dev_promise ? 0.5 : 0);

function markedIds(text, into) {
  for (const m of String(text ?? '').matchAll(MARK)) m[1].split(',').map(s => s.trim()).filter(Boolean).forEach(id => into.add(id));
}

// 기존 discord 이슈(열린 것 + 최근 닫힌 것)와 이미 기록한 메시지 ID
export async function loadIssues(cfg) {
  const index = new Map(), handled = new Set();
  if (!ghToken()) { log('GH_TOKEN 없음 → 기존 이슈 없이 진행'); return { index, handled, available: false }; }
  const repo = repoName(cfg);
  const cutoff = Date.now() - (cfg.issues?.lookbackDaysClosed ?? 60) * 86400e3;
  for (let page = 1; page <= 5; page++) {
    const list = await gh(`/repos/${repo}/issues?labels=discord&state=all&sort=updated&direction=desc&per_page=100&page=${page}`);
    for (const i of list) {
      if (i.pull_request) continue;
      markedIds(i.body, handled);
      if (i.state === 'closed' && Date.parse(i.closed_at) < cutoff) continue;
      const oneline = String(i.body ?? '').replace(MARK, '').split('\n')
        .map(s => s.trim()).find(s => s && !s.startsWith('#') && !s.startsWith('|') && !s.startsWith('>')) ?? '';
      index.set(i.number, {
        number: i.number,
        title: i.title,
        state: i.state,
        labels: i.labels.map(l => (typeof l === 'string' ? l : l.name)),
        oneline: oneline.slice(0, 140),
      });
    }
    if (list.length < 100) break;
  }
  // 봇이 단 댓글의 표시 (최근 것만 보면 충분하다)
  const since = new Date(Date.now() - 45 * 86400e3).toISOString();
  for (let page = 1; page <= 10; page++) {
    const list = await gh(`/repos/${repo}/issues/comments?since=${since}&per_page=100&page=${page}`);
    for (const c of list) markedIds(c.body, handled);
    if (list.length < 100) break;
  }
  log(`기존 이슈: ${index.size}개 (열림 ${[...index.values()].filter(i => i.state === 'open').length}) · 기록된 메시지 ${handled.size}개`);
  return { index, handled, available: true };
}

// 무엇을 만들고 어디에 댓글을 달지 정한다 (쓰기는 하지 않음)
export function planIssues(items, { index, handled }, cfg) {
  const plan = { create: [], comment: [], overflow: [], already: 0 };
  const fresh = [];
  for (const it of items) {
    if (!ISSUE_KINDS.has(it.kind)) continue;
    const ids = it.message_ids.filter(id => !handled.has(id));
    if (!ids.length) { plan.already++; continue; }
    const newReporters = new Set(ids.map(id => it.authorOf?.get(id)).filter(Boolean)).size;
    fresh.push({ ...it, newIds: ids, newReporters });
  }
  for (const it of fresh.filter(i => i.existing_issue != null)) {
    plan.comment.push({ item: it, number: it.existing_issue, kind: it.regression ? 'regression' : 're-report', title: index.get(it.existing_issue)?.title ?? it.title });
  }
  const news = fresh.filter(i => i.existing_issue == null).sort((a, b) => rank(a) - rank(b));
  const max = cfg.issues?.maxNewPerDay ?? 10;
  plan.create = news.slice(0, max).map(item => ({ item, labels: labelsFor(item), title: cleanForGitHub(item.title) }));
  plan.overflow = news.slice(max);
  return plan;
}

export function labelsFor(it) {
  const l = ['discord', it.kind === 'bug' ? 'bug' : 'suggestion'];
  if (it.kind === 'bug' && it.severity) l.push(it.severity);
  if (it.dev_promise) l.push('promised');
  return l;
}

const KIND_KO = { bug: '버그', suggestion: '건의', balance: '밸런스 의견' };
const AREA_KO = { career: '커리어', fantasy: '판타지', online: '온라인', 'login-save': '로그인·세이브', site: '사이트', other: '기타' };

export function issueBody(it, day) {
  const lines = ['## 요약', '', cleanForGitHub(it.summary) || '(요약 없음)', ''];
  if (it.repro.length) lines.push('## 재현 순서', '', ...it.repro.map((s, i) => `${i + 1}. ${cleanForGitHub(s)}`), '');
  if (it.error_hint) lines.push('## 단서', '', '```', cleanForGitHub(it.error_hint).replace(/```/g, "'''"), '```', '');
  lines.push(
    '| 항목 | 값 |', '|---|---|',
    `| 종류 | ${KIND_KO[it.kind]}${it.severity ? ` · ${it.severity}${it.promoted ? ' (제보 많아 올림)' : ''}` : ''} |`,
    `| 영역 | ${AREA_KO[it.area] ?? it.area} |`,
    `| 제보 | ${it.reporters}명 · 디스코드 (${day}) |`,
    `| 개발자 답변 | ${it.dev_promise ? '고치겠다고 답함' : '—'} |`,
    '',
    '> 디스코드 제보를 봇이 요약한 내용입니다. 검증되지 않은 제보이니 직접 재현해 본 뒤 고쳐 주세요.',
    '',
    markerOf(it.newIds),
  );
  return lines.join('\n');
}

export function commentBody(c, day) {
  const it = c.item;
  const head = c.kind === 'regression'
    ? `**다시 생긴 것 같음** — 닫힌 뒤 같은 증상 제보 ${Math.max(it.newReporters, 1)}명 (${day}, 디스코드)`
    : `**재제보 +${Math.max(it.newReporters, 1)}** (${day}, 디스코드)`;
  return [head, '', cleanForGitHub(it.summary), it.error_hint ? `\n단서: \`${cleanForGitHub(it.error_hint).replace(/`/g, "'")}\`` : '', '', markerOf(it.newIds)].join('\n');
}

async function ensureLabels(cfg) {
  const repo = repoName(cfg);
  const have = new Set((await gh(`/repos/${repo}/labels?per_page=100`)).map(l => l.name));
  for (const [name, color] of Object.entries(cfg.labels ?? {})) {
    if (have.has(name)) continue;
    await gh(`/repos/${repo}/labels`, { method: 'POST', body: { name, color } });
    log(`라벨 만듦: ${name}`);
  }
}

// mode: 'on'이면 실제로 쓰고, 'dry-run'이면 plan만 돌려준다. 결과는 요약에 쓰인다.
export async function applyIssues(plan, cfg, mode, window) {
  const day = kstLabel(window.start, false);   // 창이 시작한 날 (전날)
  const result = { mode, created: [], commented: [], failed: 0 };
  if (mode !== 'on') return result;
  const repo = repoName(cfg);
  await ensureLabels(cfg);
  for (const c of plan.create) {
    try {
      const r = await gh(`/repos/${repo}/issues`, { method: 'POST', body: { title: c.title, body: issueBody(c.item, day), labels: c.labels } });
      c.number = r.number;
      result.created.push(r.number);
    } catch (e) { result.failed++; log(`이슈 만들기 실패 (${e.status ?? '?'})`); }
  }
  for (const c of plan.comment) {
    try {
      await gh(`/repos/${repo}/issues/${c.number}/comments`, { method: 'POST', body: { body: commentBody(c, day) } });
      result.commented.push(c.number);
    } catch (e) { result.failed++; log(`댓글 실패 #${c.number} (${e.status ?? '?'})`); }
  }
  log(`이슈: 새로 ${result.created.length}개 [${result.created.join(', ')}] · 댓글 ${result.commented.length}개 [${result.commented.join(', ')}] · 실패 ${result.failed}`);
  return result;
}
