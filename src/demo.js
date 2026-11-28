const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const kb = (b) => `${(b / 1024).toFixed(1)} KB`;

const AR = 'الخط الجيد يجعل القراءة أسهل والواجهة أوضح ١٢٣٤٥';
const EN = 'Good type makes reading easier. 0123456789';

export function buildDemo(fonts, css, preload, totals = null) {
  const families = [...new Set(fonts.map((f) => f.family))];
  const converted = fonts.every((f) => f.sizeBefore);
  const before = fonts.reduce((s, f) => s + (f.sizeBefore || 0), 0);
  const after = totals ? totals.totalBytes : fonts.reduce((s, f) => s + f.sizeAfter, 0);
  const fileCount = totals ? totals.fileCount : fonts.length;
  const pct = (a, b) => Math.round((1 - a / b) * 100);

  const faces = fonts
    .map((f) => {
      // A variable font shows its range ends; a static one shows its single weight.
      const weights = f.weights
        ? f.weights
        : f.weight.includes(' ')
        ? [...new Set([f.weight.split(' ')[0], '400', '700', f.weight.split(' ')[1]])]
            .map(Number)
            .filter((w) => w >= +f.weight.split(' ')[0] && w <= +f.weight.split(' ')[1])
            .sort((a, b) => a - b)
        : [Number(f.weight)];
      const text = f.arabic ? AR : EN;
      const samples = weights
        .map(
          (w) => `
        <div class="sample">
          <span class="tag">${w}</span>
          <p dir="auto" contenteditable spellcheck="false" style="font-family:'${esc(
            f.family,
          )}';font-weight:${w};font-style:${f.italic ? 'italic' : 'normal'}">${esc(text)}</p>
        </div>`,
        )
        .join('');
      const notes = (f.notes || []).length
        ? `<ul class="notes">${f.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`
        : '';
      return `
    <article class="face">
      <header>
        <h2>${esc(f.family)} <small>${esc(f.subfamily)}${f.variable ? ' · variable' : ''}</small></h2>
        <code>${esc(f.fileName)}</code>
      </header>${samples}${notes}
      ${
        f.sizeBefore
          ? `<div class="size">
        <span>${esc(f.source)} ${kb(f.sizeBefore)}</span>
        <div class="bar"><i style="width:${Math.max(
          2,
          Math.round((f.sizeAfter / f.sizeBefore) * 100),
        )}%"></i></div>
        <span>${kb(f.sizeAfter)} <b>-${pct(f.sizeAfter, f.sizeBefore)}%</b></span>
      </div>`
          : `<div class="size"><span>${esc(f.source)}</span><span style="margin-inline-start:auto">${kb(
              f.sizeAfter,
            )}</span></div>`
      }
    </article>`;
    })
    .join('');

  const usage = families
    .map((fam) => `font-family: '${fam}', system-ui, sans-serif;`)
    .join('\n');
  const head = `<link rel="stylesheet" href="fonts.css">`;

  const block = (title, code) => `
    <section class="code">
      <header><h3>${title}</h3><button type="button">Copy</button></header>
      <pre><code>${esc(code)}</code></pre>
    </section>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(families.join(', '))} — ttf2web demo</title>
<link rel="stylesheet" href="fonts.css">
<style>
  :root {
    color-scheme: light dark;
    --bg: #f7f7f5; --card: #fff; --ink: #16181d; --mute: #6b7280;
    --line: #e5e7eb; --accent: #2563eb; --code: #f1f2f4;
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #0f1115; --card: #171a21; --ink: #eceef2; --mute: #9aa3b2;
      --line: #272c36; --accent: #7aa7ff; --code: #0f1217; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink);
    font: 15px/1.5 system-ui, -apple-system, 'Segoe UI', sans-serif; }
  main { max-width: 920px; margin: 0 auto; padding: 48px 20px 80px; }
  h1 { font-size: 28px; margin: 0 0 4px; letter-spacing: -0.01em; }
  .lead { color: var(--mute); margin: 0 0 32px; }
  .lead b { color: var(--ink); }
  .face, .code { background: var(--card); border: 1px solid var(--line);
    border-radius: 12px; padding: 20px; margin-bottom: 16px; }
  .face header, .code header { display: flex; justify-content: space-between;
    align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
  h2 { font-size: 16px; margin: 0; }
  h2 small { color: var(--mute); font-weight: 400; margin-inline-start: 6px; }
  h3 { font-size: 14px; margin: 0; }
  code, pre { font: 13px/1.6 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  header > code { color: var(--mute); }
  .sample { display: flex; align-items: baseline; gap: 14px;
    border-top: 1px solid var(--line); padding: 14px 0; }
  .tag { flex: none; width: 36px; color: var(--mute); font-size: 12px;
    font-variant-numeric: tabular-nums; }
  .sample p { flex: 1; margin: 0; font-size: clamp(22px, 4vw, 34px); line-height: 1.5;
    outline: none; overflow-wrap: anywhere; }
  .size { display: flex; align-items: center; gap: 12px; color: var(--mute);
    font-size: 13px; border-top: 1px solid var(--line); padding-top: 14px;
    font-variant-numeric: tabular-nums; }
  .size b { color: var(--accent); }
  .bar { flex: 1; height: 6px; border-radius: 3px; background: var(--line);
    overflow: hidden; min-width: 60px; }
  .notes { margin: 0; padding: 12px 18px; border-top: 1px solid var(--line);
    color: #b45309; font-size: 13px; }
  @media (prefers-color-scheme: dark) { .notes { color: #fbbf24; } }
  .bar i { display: block; height: 100%; background: var(--accent); }
  pre { margin: 0; background: var(--code); border-radius: 8px; padding: 14px;
    overflow-x: auto; }
  button { font: inherit; font-size: 13px; color: var(--accent); background: none;
    border: 1px solid var(--line); border-radius: 6px; padding: 3px 10px; cursor: pointer; }
  button:hover { border-color: var(--accent); }
  .h { font-size: 13px; text-transform: uppercase; letter-spacing: .06em;
    color: var(--mute); margin: 32px 0 12px; }
</style>
</head>
<body>
<main>
  <h1>${esc(families.join(', '))}</h1>
  <p class="lead">${
    converted
      ? `${fileCount} file(s) · ${kb(before)} → <b>${kb(after)}</b> · ${pct(after, before)}% smaller.`
      : `${fileCount} file(s) · <b>${kb(after)}</b> · self-hosted from Google Fonts.`
  } Click any sample to type your own text.</p>
  ${faces}
  <p class="h">Link it</p>
  ${block('1. In your &lt;head&gt;', head)}
  ${block('2. In your CSS', usage)}
  ${block('Optional: preload the main face', preload)}
  ${block('fonts.css', css.trim())}
</main>
<script>
  document.querySelectorAll('.code button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.closest('.code').querySelector('code').textContent;
      navigator.clipboard.writeText(text).then(function () {
        btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = 'Copy'; }, 1200);
      });
    });
  });
</script>
</body>
</html>
`;
}
