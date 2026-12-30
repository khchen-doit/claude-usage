const fs = require('fs');

let raw = '';
try { raw = fs.readFileSync(0, 'utf8'); } catch { process.exit(0); }
if (!raw.trim()) process.exit(0);

let data;
try { data = JSON.parse(raw); } catch { process.exit(0); }

function bar(pct, width = 10) {
  if (width <= 0) return '';
  const n = pct == null ? 0 : Math.round(Math.min(100, Math.max(0, pct)) / 100 * width);
  return '█'.repeat(n) + '░'.repeat(width - n);
}

function color(pct, text) {
  if (pct == null) return text;
  const c = pct < 50 ? 32 : pct < 80 ? 33 : 31; // green / yellow / red
  return `\x1b[${c}m${text}\x1b[0m`;
}

function resetIn(ts) {
  if (!ts) return null;
  const diff = ts * 1000 - Date.now();
  if (diff <= 0) return 'ready';
  const m = Math.floor(diff / 60000);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

const fh = data?.rate_limits?.five_hour;
const sd = data?.rate_limits?.seven_day;
const fhPct = fh?.used_percentage ?? null;
const sdPct = sd?.used_percentage ?? null;

// Input tokens of the last API response relative to the auto-compact window
// (or the full context window when auto-compact is off). Null early in a session.
const ctxPct = data?.context_window?.used_percentage ?? null;

if (ctxPct == null && fhPct == null && sdPct == null) process.exit(0);

function resetDay(ts) {
  if (!ts) return null;
  const d = new Date(ts * 1000);
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
  const h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

const fhReset = resetIn(fh?.resets_at);
const sdReset = resetDay(sd?.resets_at);

function segment(label, pct, reset, barWidth) {
  if (pct == null) return null;
  return color(pct, [label, bar(pct, barWidth), `${Math.round(pct)}%`, reset].filter(Boolean).join(' '));
}

function render(barWidth) {
  return [
    segment('ctx', ctxPct, null, barWidth),
    segment('5h', fhPct, fhReset, barWidth),
    segment('7d', sdPct, sdReset, barWidth),
  ].filter(Boolean).join('  │  ');
}

const visibleLength = text => text.replace(/\x1b\[[0-9;]*m/g, '').length;

// stdout is a pipe here, so Claude Code passes the terminal width via COLUMNS.
// Keep a few columns spare for the UI's own padding.
const columns = Number(process.env.COLUMNS) || process.stdout.columns;
const maxWidth = columns ? columns - 4 : 79;

// Shrink, then drop, the bars when the terminal is too narrow.
let line;
for (const barWidth of [10, 5, 0]) {
  line = render(barWidth);
  if (visibleLength(line) <= maxWidth) break;
}

const pad = Math.max(0, maxWidth - visibleLength(line));
process.stdout.write(' '.repeat(pad) + line + '\n');
