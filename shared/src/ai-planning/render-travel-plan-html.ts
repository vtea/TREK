import type { TrekPlan, TrekPlanDay, TrekPlanItem, TrekPlanTransport } from './trek-plan.schema';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const WEEKDAY_ZH = ['日', '一', '二', '三', '四', '五', '六'] as const;

function weekdayZh(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return WEEKDAY_ZH[d.getUTCDay()];
}

function formatOverviewDate(iso: string): string {
  const [, m, day] = iso.split('-');
  return `${m}-${day} ${weekdayZh(iso)}`;
}

function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${m}-${d}`;
}

function dayNoteFor(plan: TrekPlan, date: string): string {
  return plan.day_notes?.find(n => n.date === date)?.text ?? '';
}

function budgetTotal(plan: TrekPlan): number {
  return (plan.budget ?? []).reduce((s, b) => s + (b.amount ?? 0), 0);
}

function cityFromTitle(title: string | undefined): string {
  if (!title) return '—';
  if (/转场|出发|返程|depart|return/i.test(title)) return '转场';
  const m = title.match(/^([^·\-–]+)/);
  return m ? m[1].trim() : title.slice(0, 12);
}

const WEATHER_RE = /天气|weather|气温|防晒|雨|台风|七月|aug|jul|pacing|午休|室内|泳池|湿热|均温/i;
const PACING_RE = /节奏|亲子|Plan B|台风|购票|备忘/i;
const ROUTE_DAY_RE = /转场|depart|return|day\s*\d|第\s*\d+\s*天/i;

function weatherTips(plan: TrekPlan): string[] {
  const fromTips = (plan.tips ?? []).filter(t => WEATHER_RE.test(t));
  if (fromTips.length) return fromTips;
  return (plan.day_notes ?? []).slice(0, 2).map(n => n.text);
}

function pacingTips(plan: TrekPlan): string[] {
  return (plan.tips ?? []).filter(t => PACING_RE.test(t) && !WEATHER_RE.test(t));
}

function extractTravelers(description: string | undefined): string | null {
  if (!description) return null;
  const m = description.match(/\d+\s*人[^，。]{0,20}|含\s*\d+\s*儿童|两大一小|两个大人[^，。]{0,12}/);
  return m ? m[0] : null;
}

function subtitleLine(plan: TrekPlan, cur: string): string {
  const parts = [`${plan.trip.start_date} 至 ${plan.trip.end_date}`];
  const travelers = extractTravelers(plan.trip.description);
  if (travelers) parts.push(travelers);
  parts.push(`货币 ${cur}`);
  return parts.join(' · ');
}

function transportFlightCell(t: TrekPlanTransport): string {
  const parts: string[] = [];
  if (t.flight_number) parts.push(`${esc(t.flight_number)}${t.airline ? ` ${esc(t.airline)}` : ''}`);
  else if (t.train_number) parts.push(esc(t.train_number));
  if (t.details) parts.push(esc(t.details));
  if (t.from_code && t.to_code) parts.push(`${esc(t.from_code)}→${esc(t.to_code)}`);
  return parts.join('<br>') || '—';
}

function transportTimeCell(t: TrekPlanTransport): string {
  const dep = t.departure_time || '—';
  const arr = t.arrival_time || '—';
  let html = `${esc(dep)}→${esc(arr)}`;
  if (t.details && /红眼|\+1|或/.test(t.details)) {
    html += `<br><span class="tip">${esc(t.details.split('\n')[0].slice(0, 40))}</span>`;
  }
  return html;
}

function transportSourceCell(t: TrekPlanTransport): string {
  if (t.data_status !== 'verified') {
    return esc(t.source_note || t.source || t.details || '估算，购票前确认');
  }
  return esc(t.source || t.source_note || '');
}

function transportFootnote(plan: TrekPlan): string {
  const estimated = (plan.transport ?? []).filter(t => t.data_status !== 'verified');
  if (!estimated.length) return '';
  return '上表含估算项（~），班期与票价以购票时为准；远期航班可能尚未开放预订。';
}

function inferRouteCards(plan: TrekPlan): string {
  const dayTrips = plan.days.filter(d => d.title && ROUTE_DAY_RE.test(d.title));
  if (!dayTrips.length) return '';

  const cards = dayTrips.map(d => {
    const note = dayNoteFor(plan, d.date);
    return `<span class="card"><strong>${esc(shortDate(d.date))}</strong>${esc(d.title ?? '')}${note ? `<br>${esc(note.slice(0, 50))}` : ''}</span>`;
  });

  const localTip = (plan.tips ?? []).find(t => /市内|网约车|包车/.test(t));
  const localCard = localTip
    ? `<div class="route"><span class="card"><strong>海口市内</strong>${esc(localTip)}</span></div>`
    : '';

  return `<div class="route">${cards.join('<span class="route-arrow">→</span>')}</div>${localCard}`;
}

function splitPacking(items: string[], cols: number): string[][] {
  const out: string[][] = Array.from({ length: cols }, () => []);
  items.forEach((item, i) => out[i % cols].push(item));
  return out;
}

function activityBadgeZh(item: TrekPlanItem): string {
  const text = `${item.name} ${item.notes ?? ''}`;
  if (item.category === 'food') return '餐饮';
  if (item.category === 'transport') {
    if (/抵达|返程|GX|CZ|G\d|航班|高铁|机场/.test(text)) return '交通';
    return '交通';
  }
  if (item.category === 'other') {
    if (/午休|泳池|退房|整理|寄存/.test(text)) return '午休';
    return '其他';
  }
  if (/玩海|海滩|挖沙|沙滩/.test(text)) return '玩海';
  if (/博物馆|水族|室内|乐园|航天|会址/.test(text)) return '室内';
  if (/日落|散步|逛街|打卡/.test(text)) return '观光';
  if (/动物园|火山|公园|湿地|图书馆/.test(text)) return '观光';
  return '观光';
}

function activityCell(item: TrekPlanItem): string {
  const badge = activityBadgeZh(item);
  const cls = item.category === 'food' ? 'b-food'
    : item.category === 'transport' ? 'b-trans'
      : item.category === 'other' ? 'b-other' : 'b-sight';
  const desc = item.notes?.split(/[；;]/)[0]?.slice(0, 24) || item.name.slice(0, 20);
  return `<span class="badge ${cls}">${esc(badge)}</span>${esc(desc)}`;
}

function itemRemarks(item: TrekPlanItem): string {
  return [item.notes, item.assignment_notes].filter(Boolean).join(' · ');
}

function splitSchedulePages(days: TrekPlanDay[]): TrekPlanDay[][] {
  if (days.length <= 3) return [days];
  const chunks: TrekPlanDay[][] = [];
  for (let i = 0; i < days.length; i += 4) chunks.push(days.slice(i, i + 4));
  return chunks;
}

function schedulePageTitle(chunk: TrekPlanDay[], index: number, total: number): string {
  if (total === 1) return '详细时间表';
  const from = shortDate(chunk[0].date);
  const to = shortDate(chunk[chunk.length - 1].date);
  const suffix = index === 0 ? ` · ${from} – ${to}` : ` · ${from} – ${to}（续 ${index + 1}）`;
  return `详细时间表${suffix}`;
}

const STYLES = `
@page { size: A4 portrait; margin: 10mm; }
*, *::before, *::after { box-sizing: border-box; }
body {
  font-family: "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 9pt; line-height: 1.45; color: #1a1a1a;
  margin: 0; padding: 12mm; background: #f5f5f5;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
.page { page-break-after: always; background: #fff; padding: 0; margin-bottom: 8mm; }
.page:last-child { page-break-after: auto; }
@media print { body { background: #fff; padding: 0; } .page { margin: 0; } }
h1 { font-size: 16pt; margin: 0 0 4px; color: #0f172a; }
.subtitle { font-size: 10pt; color: #475569; margin-bottom: 10px; }
h2 { font-size: 11pt; margin: 12px 0 6px; padding-bottom: 3px; border-bottom: 2px solid #2563eb; color: #1e40af; }
h3 { font-size: 9.5pt; margin: 8px 0 4px; color: #334155; }
.badge { display: inline-block; font-size: 7.5pt; padding: 1px 6px; border-radius: 3px; margin-right: 4px; vertical-align: middle; }
.b-sight { background: #dbeafe; color: #1e40af; }
.b-food { background: #fef3c7; color: #92400e; }
.b-trans { background: #e0e7ff; color: #3730a3; }
.b-other { background: #f1f5f9; color: #475569; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
.card { border: 1px solid #e2e8f0; border-radius: 4px; padding: 6px 8px; font-size: 8.5pt; }
.card strong { display: block; font-size: 8.5pt; color: #64748b; margin-bottom: 2px; }
.weather-box { background: #fff7ed; border: 1px solid #fed7aa; border-radius: 4px; padding: 8px; font-size: 8.5pt; margin-bottom: 8px; }
.highlight-box { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 4px; padding: 8px; font-size: 8.5pt; margin-bottom: 8px; }
table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin: 4px 0; }
th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #f1f5f9; font-weight: 600; font-size: 8.5pt; }
.day-header { background: #eff6ff; padding: 6px 8px; border-left: 4px solid #2563eb; margin: 10px 0 6px; font-weight: 600; font-size: 9.5pt; }
.route { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 8.5pt; margin: 6px 0; }
.route-arrow { color: #2563eb; font-weight: bold; }
.tip { font-size: 8pt; color: #64748b; font-style: italic; }
ul.compact { margin: 4px 0; padding-left: 16px; font-size: 8.5pt; }
ul.compact li { margin: 2px 0; }
.footer-note { font-size: 7.5pt; color: #94a3b8; margin-top: 10px; text-align: center; }
`;

const COMPACT_STYLES = `
body { padding: 6px; background: #fff; }
.page { margin-bottom: 0; }
h1 { font-size: 13pt; margin-bottom: 2px; }
.subtitle { margin-bottom: 4px; font-size: 9pt; }
.highlight-box, .weather-box { padding: 4px 6px; margin-bottom: 4px; }
h2 { margin: 6px 0 3px; }
h3 { margin: 4px 0 2px; }
.day-header { margin: 6px 0 3px; padding: 4px 6px; }
`;

function renderOverviewPage(plan: TrekPlan, cur: string): string {
  const overviewRows = plan.days.map(d => `
    <tr>
      <td>${esc(formatOverviewDate(d.date))}</td>
      <td>${esc(cityFromTitle(d.title))}</td>
      <td>${esc(d.title || '—')}</td>
      <td>${esc(dayNoteFor(plan, d.date) || '—')}</td>
    </tr>`).join('');

  const transportRows = (plan.transport ?? []).map(t => `
    <tr>
      <td><strong>${esc(t.title)}</strong></td>
      <td>${esc(formatOverviewDate(t.day_date))}</td>
      <td>${transportFlightCell(t)}</td>
      <td>${transportTimeCell(t)}</td>
      <td>${t.price != null ? `¥${esc(String(t.price))}` : '—'}</td>
      <td>${t.data_status === 'verified' ? '✓ ' : '~ '}${transportSourceCell(t)}</td>
    </tr>`).join('');

  const accCards = (plan.accommodations ?? []).map(a => `
    <div class="card">
      <strong>${esc(shortDate(a.start_date))} – ${esc(shortDate(a.end_date))}</strong>
      ${esc(a.name)}<br>${esc(a.address)}${a.price != null ? `<br>~${esc(String(a.price))}元/晚` : ''}
    </div>`).join('');

  const budgetRows = (plan.budget ?? []).map(b => `
    <tr><td>${esc(b.name)}</td><td>~${esc(String(b.amount))}</td></tr>`).join('');
  const total = budgetTotal(plan);

  const weather = weatherTips(plan);
  const pacing = pacingTips(plan);
  const footnote = transportFootnote(plan);
  const routes = inferRouteCards(plan);

  const packingNames = (plan.packing ?? []).map(p => p.name);
  const packingCols = packingNames.length
    ? `<h2>行李 & 儿童提示</h2><div class="grid-3">${splitPacking(packingNames, 3).map(col =>
      `<ul class="compact">${col.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`).join('')}</div>`
    : '';

  const phones = plan.emergency_phones ?? [];
  const phoneBlock = phones.length
    ? `<h2>紧急电话</h2><div class="grid-3" style="font-size:8.5pt">${phones.map(p =>
      `<span>${esc(p.label)} <strong>${esc(p.number)}</strong></span>`).join('')}</div>`
    : '';

  return `
<div class="page">
  <h1>${esc(plan.trip.title)}</h1>
  <div class="subtitle">${esc(subtitleLine(plan, cur))}</div>
  ${plan.trip.description ? `<div class="highlight-box"><strong>核心要点：</strong>${esc(plan.trip.description)}</div>` : ''}
  ${weather.length ? `<div class="weather-box"><strong>天气 / 节奏摘要</strong><br>${weather.map(w => esc(w)).join('<br>')}</div>` : ''}

  <h2>行程概览</h2>
  <table>
    <tr><th>日期</th><th>城市</th><th>主题</th><th>天气策略</th></tr>
    ${overviewRows}
  </table>

  <h2>交通 · 航班 / 高铁</h2>
  <table>
    <tr><th>方案</th><th>日期</th><th>航班/车次</th><th>时刻</th><th>参考票价</th><th>说明</th></tr>
    ${transportRows || '<tr><td colspan="6">—</td></tr>'}
  </table>
  ${footnote ? `<p class="tip">${esc(footnote)}</p>` : ''}
  ${routes}

  <div class="grid-2">
    <div>
      <h2>住宿</h2>
      ${accCards || '<p class="tip">—</p>'}
    </div>
    <div>
      <h2>预算摘要</h2>
      <table>
        ${budgetRows}
        ${total ? `<tr><th>合计约</th><th>~${total} ${esc(cur)}</th></tr>` : ''}
      </table>
    </div>
  </div>

  ${packingCols}
  ${pacing.length ? `<p class="tip">${pacing.map(p => esc(p)).join(' · ')}</p>` : ''}
  ${phoneBlock}
  <div class="footer-note">TREK AI 规划 · 模板渲染 · 打印请使用预览区按钮</div>
</div>`;
}

function renderScheduleDays(days: TrekPlanDay[]): string {
  return days.map(d => {
    const items = (d.items ?? []).map(it => {
      const time = `${it.start_time || '—'}${it.end_time ? `–${esc(it.end_time)}` : ''}`;
      return `
      <tr>
        <td>${esc(time)}</td>
        <td>${esc(it.name)}</td>
        <td>${activityCell(it)}</td>
        <td>${esc(itemRemarks(it) || '—')}</td>
      </tr>`;
    }).join('');
    const header = `${esc(formatOverviewDate(d.date))}${d.title ? ` · ${esc(d.title)}` : ''}`;
    return `
    <div class="day-header">${header}</div>
    <table>
      <tr><th>时间</th><th>地点</th><th>活动</th><th>备注</th></tr>
      ${items || '<tr><td colspan="4">—</td></tr>'}
    </table>`;
  }).join('');
}

function renderFamilyMemo(plan: TrekPlan): string {
  const memo = [
    ...(plan.tips ?? []).filter(t => PACING_RE.test(t)),
    ...(plan.day_notes ?? []).filter(n => /Plan B|台风|购票|跳过/.test(n.text)).map(n => n.text),
  ];
  if (!memo.length) return '';
  return `<h2>亲子备忘</h2><ul class="compact">${memo.map(m => `<li>${esc(m)}</li>`).join('')}</ul>`;
}

function renderSchedulePages(plan: TrekPlan): string {
  const chunks = splitSchedulePages(plan.days);
  return chunks.map((chunk, i) => {
    const title = schedulePageTitle(chunk, i, chunks.length);
    const memo = i === chunks.length - 1 ? renderFamilyMemo(plan) : '';
    return `<div class="page"><h2>${esc(title)}</h2>${renderScheduleDays(chunk)}${memo}</div>`;
  }).join('');
}

export interface RenderTravelPlanHtmlOptions {
  compact?: boolean;
}

/** Deterministic A4 HTML from TrekPlan (travel-sheet layout, no scripts). */
export function renderTravelPlanHtml(plan: TrekPlan, options?: RenderTravelPlanHtmlOptions): string {
  const cur = plan.trip.currency || 'CNY';
  const styles = options?.compact ? `${STYLES}${COMPACT_STYLES}` : STYLES;
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<title>${esc(plan.trip.title)}</title>
<style>${styles}</style>
</head>
<body>
${renderOverviewPage(plan, cur)}
${renderSchedulePages(plan)}
</body></html>`;
}
