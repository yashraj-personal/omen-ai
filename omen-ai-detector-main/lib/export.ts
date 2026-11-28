import type { Conversation } from '@/types/chat'

const fmt = (t: number) => new Date(t).toLocaleString()
const who = (role: string) => (role === 'user' ? 'You' : 'OMEN AI')

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function safeName(title: string) {
  return title.replace(/[^\p{L}\p{N}\- ]/gu, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'omen-chat'
}

export function exportAsText(c: Conversation) {
  const body = c.messages.map((m) => `[${fmt(m.createdAt)}] ${who(m.role)}:\n${m.content}\n`).join('\n')
  download(`${safeName(c.title)}.txt`, `${c.title}\nExported from OMEN AI — ${fmt(Date.now())}\n\n${body}`, 'text/plain')
}

export function exportAsMarkdown(c: Conversation) {
  const body = c.messages.map((m) => `### ${who(m.role)} · ${fmt(m.createdAt)}\n\n${m.content}\n`).join('\n')
  download(`${safeName(c.title)}.md`, `# ${c.title}\n\n_Exported from OMEN AI — ${fmt(Date.now())}_\n\n${body}`, 'text/markdown')
}

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Opens a print-friendly window — the browser's "Save as PDF" produces the PDF. */
export function exportAsPdf(c: Conversation) {
  const win = window.open('', '_blank', 'noopener=no')
  if (!win) throw new Error('Pop-up blocked. Allow pop-ups to export as PDF.')
  const rows = c.messages
    .map(
      (m) =>
        `<section class="${m.role}"><header><strong>${who(m.role)}</strong><time>${escapeHtml(fmt(m.createdAt))}</time></header><pre>${escapeHtml(m.content)}</pre></section>`,
    )
    .join('')
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(c.title)}</title><style>
    body{font-family:system-ui,sans-serif;max-width:760px;margin:32px auto;color:#0b1220;padding:0 16px}
    h1{font-size:22px;margin:0 0 4px} p.meta{color:#5b6b80;margin:0 0 24px;font-size:12px}
    section{border:1px solid #dbe4f0;border-radius:12px;padding:12px 14px;margin:0 0 12px;break-inside:avoid}
    section.user{background:#eef5ff} header{display:flex;justify-content:space-between;font-size:12px;color:#5b6b80;margin-bottom:6px}
    pre{white-space:pre-wrap;word-wrap:break-word;font-family:inherit;font-size:14px;margin:0;line-height:1.55}
  </style></head><body><h1>${escapeHtml(c.title)}</h1><p class="meta">Exported from OMEN AI · ${escapeHtml(fmt(Date.now()))}</p>${rows}
  <script>window.onload=()=>{window.print()}</script></body></html>`)
  win.document.close()
}

export function downloadJson(filename: string, data: unknown) {
  download(filename, JSON.stringify(data, null, 2), 'application/json')
}
