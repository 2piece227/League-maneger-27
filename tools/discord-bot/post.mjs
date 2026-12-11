// 4) 요약 올리기: 비공개 운영 채널에 한 메시지로 (2000자를 넘으면 줄 단위로 나눠 이어 올린다).
//    순서: 심각한 버그(+다시 생긴 것) → 새 건의 → 재제보 → (3단계) 잊은 것 같은 수정. 그 아래 나머지 · 이슈 계획 · usage 한 줄.
//    allowed_mentions {parse: []} 로 @everyone이나 사람 이름이 알림을 보내지 않게 한다.

import { discord, kstLabel, log } from './lib.mjs';

const LIMIT = 1900;
const SUPPRESS_EMBEDS = 1 << 2;

const link = (ctx, m) => (ctx.guildId && m ? ` <https://discord.com/channels/${ctx.guildId}/${m.channelId}/${m.id}>` : '');
const sevTag = it => (it.kind === 'bug' ? `[${it.severity}${it.promoted ? '↑' : ''}]` : '');
const AREA = { career: '커리어', fantasy: '판타지', online: '온라인', 'login-save': '로그인·세이브', site: '사이트', other: '기타' };

function line(ctx, it, { withIssue = true } = {}) {
  const first = ctx.byId.get(it.message_ids.find(id => !ctx.byId.get(id)?.operator) ?? it.message_ids[0]);
  const parts = [
    `• ${sevTag(it)} **${it.title}**`.replace('•  ', '• '),
    it.summary ? ` — ${it.summary}` : '',
    ` (${AREA[it.area] ?? it.area} · ${it.reporters}명)`,
    withIssue && it.existing_issue ? ` #${it.existing_issue}` : '',
    it.dev_promise ? ' 🙋약속함' : '',
    link(ctx, first),
  ];
  return parts.join('');
}

export function buildSummary({ window, messages, threadsRead, guildId }, result, ctxExtra = {}) {
  const ctx = { guildId, byId: new Map(messages.map(m => [m.id, m])) };
  const { items = [], needsCheck = [], plan = null, issueResult = null, usage = null, error = null } = result;
  const L = [];
  const imgs = messages.reduce((n, m) => n + m.images.filter(i => i.data).length, 0);
  L.push(`**LM27 디스코드 요약** · ${kstLabel(window.start)} ~ ${kstLabel(window.end)} (KST)`);
  L.push(`메시지 ${messages.length}개 · 스레드 ${threadsRead}개 · 스크린샷 ${imgs}장`);
  if (error) {
    L.push('', `⚠️ 오늘 요약을 만들지 못했어요: ${error}`, '자세한 내용은 Actions 실행 기록을 확인해 주세요 (로그에는 개수와 ID만 남아요).');
    return finish(L, usage, ctxExtra);
  }
  if (!messages.length) { L.push('', '어제는 읽을 새 메시지가 없었어요.'); return finish(L, usage, ctxExtra); }

  const bugs = items.filter(i => i.kind === 'bug');
  const critical = bugs.filter(i => i.severity === 'critical' && !i.regression);
  const regressions = items.filter(i => i.regression);
  const fresh = items.filter(i => i.existing_issue == null);
  const newSugg = fresh.filter(i => i.kind === 'suggestion' || i.kind === 'balance');
  const rereports = items.filter(i => i.existing_issue != null && !i.regression);
  const major = fresh.filter(i => i.kind === 'bug' && i.severity === 'major');
  const minor = fresh.filter(i => i.kind === 'bug' && i.severity === 'minor');
  const questions = items.filter(i => i.kind === 'question');
  const others = items.filter(i => i.kind === 'other');
  const promises = items.filter(i => i.dev_promise);

  const section = (title, list, opts) => { if (list.length) L.push('', title, ...list.map(i => line(ctx, i, opts))); };
  section('🔴 **심각한 버그**', critical);
  if (regressions.length) L.push('', '♻️ **다시 생긴 것 같음** (닫힌 이슈와 같은 증상)', ...regressions.map(i => `${line(ctx, i)}`));
  section('🆕 **새 건의**', newSugg);
  if (rereports.length) L.push('', '🔁 **재제보**', ...rereports.map(i => `• #${i.existing_issue} **${i.title}** +${i.reporters}명${link(ctx, ctx.byId.get(i.message_ids[0]))}`));
  section('🟠 **그 밖의 버그 (major)**', major);
  if (minor.length) L.push('', `⚪ minor 버그 ${minor.length}건: ${minor.map(i => i.title).join(' · ')}`);
  if (questions.length) L.push('', `❓ 질문 ${questions.length}건`, ...questions.map(i => line(ctx, i, { withIssue: false })));
  if (others.length) L.push('', `💬 기타 ${others.length}건: ${others.map(i => i.title).join(' · ')}`);
  if (promises.length) L.push('', `🙋 내가 하겠다고 한 것 ${promises.length}건: ${promises.map(i => i.title).join(' · ')}`);
  if (needsCheck.length) {
    L.push('', `🔍 **확인 필요** ${needsCheck.length}건 (검사에서 걸러져 이슈로 가지 않음)`,
      ...needsCheck.map(n => `• ${n.title} — ${n.reasons.join(', ')}${link(ctx, ctx.byId.get(n.message_ids[0]))}`));
  }
  if (plan) {
    const dry = issueResult?.mode !== 'on';
    const head = dry ? '📝 **이슈 (dry-run, 실제로는 만들지 않음)**' : '📝 **이슈**';
    const made = issueResult?.created ?? [];
    L.push('', `${head}: 새로 ${plan.create.length} · 댓글 ${plan.comment.length}${plan.overflow.length ? ` · 남은 항목 ${plan.overflow.length}` : ''}${plan.already ? ` · 이미 기록됨 ${plan.already}` : ''}${issueResult?.failed ? ` · 실패 ${issueResult.failed}` : ''}`);
    plan.create.forEach(c => L.push(`• ${c.number ? `#${c.number} ` : ''}[${c.labels.slice(1).join(', ')}] ${c.title}`));
    plan.comment.forEach(c => L.push(`• #${c.number} ${c.kind === 'regression' ? '다시 생긴 것 같음' : '재제보'} — ${c.title}`));
    if (plan.overflow.length) L.push(`• 남은 항목 (하루 한도 초과): ${plan.overflow.map(i => i.title).join(' · ')}`);
    if (!dry && !made.length && !plan.comment.length) L.push('• 오늘은 새로 기록할 것이 없어요');
  }
  return finish(L, usage, ctxExtra);
}

function finish(L, usage, { priceTable } = {}) {
  if (usage) {
    const tokens = `입력 ${usage.input.toLocaleString('en-US')} · 출력 ${usage.output.toLocaleString('en-US')} 토큰`;
    let cost = '';
    if (usage.billing === 'subscription') {
      cost = ` · 구독 사용량${usage.apiEquivalentUSD != null ? ` (API였다면 약 $${usage.apiEquivalentUSD.toFixed(3)})` : ''}`;
    } else {
      const p = priceTable?.[usage.model];
      if (p) cost = ` · 약 $${((usage.input * p[0] + usage.output * p[1]) / 1e6).toFixed(3)}`;
    }
    L.push('', `-# usage · ${usage.model} · ${tokens}${cost}`);
  }
  return L.join('\n');
}

// 2000자 제한에 맞춰 줄 단위로 나눈다 (한 줄이 너무 길면 자른다)
export function chunk(text, limit = LIMIT) {
  const out = [];
  let cur = '';
  for (let ln of text.split('\n')) {
    if (ln.length > limit) ln = ln.slice(0, limit - 1) + '…';
    if (cur && cur.length + 1 + ln.length > limit) { out.push(cur); cur = ln; } else cur = cur ? `${cur}\n${ln}` : ln;
  }
  if (cur) out.push(cur);
  return out;
}

export async function post(cfg, text) {
  const parts = chunk(text);
  const ids = [];
  for (const content of parts) {
    const r = await discord(`/channels/${cfg.discord.opsChannelId}/messages`, {
      method: 'POST',
      body: { content, allowed_mentions: { parse: [] }, flags: SUPPRESS_EMBEDS },
    });
    ids.push(r.id);
  }
  log(`요약 올림: 메시지 ${ids.length}개 [${ids.join(', ')}] · ${text.length}자`);
  return ids;
}
