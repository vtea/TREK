import type { TrekPlan, TrekPlanDay, TrekPlanItem, TrekPlanTransport } from './trek-plan.schema';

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

function weatherTips(plan: TrekPlan): string[] {
  const fromTips = (plan.tips ?? []).filter(t => WEATHER_RE.test(t));
  if (fromTips.length) return fromTips;
  return (plan.day_notes ?? []).slice(0, 2).map(n => n.text);
}

function mdEscape(s: string): string {
  return s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function mdTable(headers: string[], rows: string[][]): string {
  const head = `| ${headers.join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map(r => `| ${r.map(c => mdEscape(c)).join(' | ')} |`).join('\n');
  return `${head}\n${sep}\n${body}`;
}

function transportFlightCell(t: TrekPlanTransport): string {
  const parts: string[] = [];
  if (t.flight_number) parts.push(`${t.flight_number}${t.airline ? ` ${t.airline}` : ''}`);
  else if (t.train_number) parts.push(t.train_number);
  if (t.details) parts.push(t.details);
  if (t.from_code && t.to_code) parts.push(`${t.from_code}→${t.to_code}`);
  return parts.join(' · ') || '—';
}

function transportTimeCell(t: TrekPlanTransport): string {
  const dep = t.departure_time || '—';
  const arr = t.arrival_time || '—';
  return `${dep}→${arr}`;
}

function transportSourceCell(t: TrekPlanTransport): string {
  const prefix = t.data_status === 'verified' ? '✓ ' : '~ ';
  if (t.data_status !== 'verified') {
    return prefix + (t.source_note || t.source || t.details || '估算，购票前确认');
  }
  return prefix + (t.source || t.source_note || '');
}

function transportFootnote(plan: TrekPlan): string {
  const estimated = (plan.transport ?? []).filter(t => t.data_status !== 'verified');
  if (!estimated.length) return '';
  return '上表含估算项（~），班期与票价以购票时为准；远期航班可能尚未开放预订。';
}

function activityLabel(item: TrekPlanItem): string {
  const text = `${item.name} ${item.notes ?? ''}`;
  if (item.category === 'food') return '餐饮';
  if (item.category === 'transport') return '交通';
  if (item.category === 'other') {
    if (/午休|泳池|退房|整理|寄存/.test(text)) return '午休';
    return '其他';
  }
  if (/玩海|海滩|挖沙|沙滩/.test(text)) return '玩海';
  if (/博物馆|水族|室内|乐园|航天|会址/.test(text)) return '室内';
  return '观光';
}

function itemRemarks(item: TrekPlanItem): string {
  return [item.notes, item.assignment_notes].filter(Boolean).join(' · ');
}

function renderScheduleDay(d: TrekPlanDay): string {
  const header = `### ${formatOverviewDate(d.date)}${d.title ? ` · ${d.title}` : ''}`;
  const rows = (d.items ?? []).map(it => {
    const time = `${it.start_time || '—'}${it.end_time ? `–${it.end_time}` : ''}`;
    const activity = activityLabel(it);
    const desc = it.notes?.split(/[；;]/)[0]?.slice(0, 40) || it.name.slice(0, 30);
    return [time, it.name, `${activity} ${desc}`, itemRemarks(it) || '—'];
  });
  const table = rows.length
    ? mdTable(['时间', '地点', '活动', '备注'], rows)
    : '—';
  return `${header}\n\n${table}`;
}

/** Deterministic Markdown export from TrekPlan (mirrors HTML sections). */
export function renderTravelPlanMarkdown(plan: TrekPlan): string {
  const cur = plan.trip.currency || 'CNY';
  const lines: string[] = [];

  lines.push(`# ${plan.trip.title}`);
  lines.push('');
  lines.push(`${plan.trip.start_date} 至 ${plan.trip.end_date} · 货币 ${cur}`);
  if (plan.trip.description) {
    lines.push('');
    lines.push(`> **核心要点：** ${plan.trip.description}`);
  }

  const weather = weatherTips(plan);
  if (weather.length) {
    lines.push('');
    lines.push('## 天气 / 节奏摘要');
    weather.forEach(w => lines.push(`- ${w}`));
  }

  lines.push('');
  lines.push('## 行程概览');
  lines.push('');
  lines.push(mdTable(
    ['日期', '城市', '主题', '天气策略'],
    plan.days.map(d => [
      formatOverviewDate(d.date),
      cityFromTitle(d.title),
      d.title || '—',
      dayNoteFor(plan, d.date) || '—',
    ]),
  ));

  lines.push('');
  lines.push('## 交通 · 航班 / 高铁');
  lines.push('');
  const transportRows = (plan.transport ?? []).map(t => [
    t.title,
    formatOverviewDate(t.day_date),
    transportFlightCell(t),
    transportTimeCell(t),
    t.price != null ? `¥${t.price}` : '—',
    transportSourceCell(t),
  ]);
  lines.push(transportRows.length
    ? mdTable(['方案', '日期', '航班/车次', '时刻', '参考票价', '说明'], transportRows)
    : '—');
  const footnote = transportFootnote(plan);
  if (footnote) {
    lines.push('');
    lines.push(`*${footnote}*`);
  }

  lines.push('');
  lines.push('## 住宿');
  lines.push('');
  if (plan.accommodations?.length) {
    for (const a of plan.accommodations) {
      lines.push(`- **${shortDate(a.start_date)} – ${shortDate(a.end_date)}** ${a.name} — ${a.address}${a.price != null ? ` (~${a.price}元/晚)` : ''}`);
    }
  } else {
    lines.push('—');
  }

  lines.push('');
  lines.push('## 预算摘要');
  lines.push('');
  const budgetRows = (plan.budget ?? []).map(b => [b.name, `~${b.amount}`]);
  const total = budgetTotal(plan);
  if (budgetRows.length) {
    lines.push(mdTable(['项目', '金额'], budgetRows));
    if (total) lines.push(`\n**合计约 ~${total} ${cur}**`);
  } else {
    lines.push('—');
  }

  if (plan.packing?.length) {
    lines.push('');
    lines.push('## 行李 & 儿童提示');
    plan.packing.forEach(p => lines.push(`- ${p.name}`));
  }

  if (plan.emergency_phones?.length) {
    lines.push('');
    lines.push('## 紧急电话');
    plan.emergency_phones.forEach(p => lines.push(`- ${p.label}: **${p.number}**`));
  }

  lines.push('');
  lines.push('## 详细时间表');
  lines.push('');
  for (const d of plan.days) {
    lines.push(renderScheduleDay(d));
    lines.push('');
  }

  lines.push('---');
  lines.push('*TREK AI 规划 · Markdown 导出*');

  return lines.join('\n');
}
