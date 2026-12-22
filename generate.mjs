// Draws every profile graphic and the README from public GitHub data. No dependencies.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const login = 'venkatvellapalem'
const site = 'https://venkatvellapalem.vercel.app'

const color = { carbon: '#131213', raised: '#1c1a1b', line: '#332e2f', text: '#f7f3ee', muted: '#aaa19d', cherry: '#d2163c', signal: '#ff5c72' }
const ramp = { NONE: '#262324', FIRST_QUARTILE: '#5a1522', SECOND_QUARTILE: '#981a31', THIRD_QUARTILE: '#d2163c', FOURTH_QUARTILE: '#ff5c72' }
const levels = Object.keys(ramp)
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const projects = [
  { repo: 'BLUSOC', title: 'BluSOC', lines: ['Security operations lab with Wazuh', 'detections, DFIR-IRIS and an', 'interactive showcase.'], icon: '<path d="M6 12h9M25 12h9M20 17v8"/><circle cx="20" cy="12" r="5"/><circle cx="4" cy="12" r="2"/><circle cx="36" cy="12" r="2"/><rect x="13" y="25" width="14" height="9" rx="2"/>' },
  { repo: 'External-Exposure-Monitor', title: 'Exposure Monitor', lines: ['Asset inventories, intelligence', 'enrichment and baseline comparisons', 'for external exposure.'], icon: '<circle cx="20" cy="20" r="14"/><ellipse cx="20" cy="20" rx="6" ry="14"/><path d="M6 20h28M20 1v6M20 33v6"/>' },
  { repo: 'ShadowLink', title: 'ShadowLink', lines: ['Browser extension that detects', 'phishing from URL analysis, page', 'signals and reputation.'], icon: '<path d="M20 3l14 5v11c0 9-6 15-14 18C12 34 6 28 6 19V8z"/><path d="M14 20l4 4 8-9"/>' },
  { repo: 'DevSecOps', title: 'DevSecOps Gates', lines: ['Reusable GitHub Actions gates for', 'Python containers, from scanning to', 'deployment evidence.'], icon: '<circle cx="20" cy="20" r="10"/><path d="M15.500 20l3 3 6-6M1 20h9M30 20h9"/>' },
  { repo: 'ssh-honeypot', title: 'SSH Honeypot', lines: ['Cowrie honeypot with IP enrichment,', 'MITRE ATT&CK mapping and a', 'SOC dashboard.'], icon: '<rect x="4" y="6" width="32" height="28" rx="3"/><path d="M11 15l5 5-5 5M20 26h9"/>' },
  { repo: 'RobustOTP', title: 'RobustOTP', lines: ['Email OTP authentication with a', 'browser interface and a', 'verification API.'], icon: '<rect x="7" y="17" width="26" height="18" rx="3"/><path d="M12 17v-5a8 8 0 0 1 16 0v5"/><path d="M14 26h.1M20 26h.1M26 26h.1" stroke-width="3.5"/>' },
]

const links = [
  { file: 'portfolio', label: 'Portfolio', url: site },
  { file: 'linkedin', label: 'LinkedIn', url: 'https://linkedin.com/in/venkatvellapalem' },
  { file: 'tryhackme', label: 'TryHackMe', url: 'https://tryhackme.com/p/venkatvellapalem' },
  { file: 'contact', label: 'Contact', url: site + '/contact' },
]

const esc = (value) => String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const n = (value) => Number(value.toFixed(2))
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
const shortDate = (date) => `${Number(date.slice(8))} ${months[Number(date.slice(5, 7)) - 1]}`

const fontFile = async (name) => (await readFile(new URL(`./fonts/${name}`, import.meta.url))).toString('base64')
const [sans, mono] = await Promise.all([fontFile('bricolage-grotesque-730-ascii.woff2'), fontFile('ibm-plex-mono-latin-500-normal.woff2')])

// The base state is always the finished drawing; motion only ever animates from a hidden or lit keyframe.
function svg(width, height, label, body, css = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
<style>
@font-face{font-family:'Cytrus Sans';src:url(data:font/woff2;base64,${sans}) format('woff2')}
@font-face{font-family:'Cytrus Mono';src:url(data:font/woff2;base64,${mono}) format('woff2')}
.s{font-family:'Cytrus Sans','Bricolage Grotesque',system-ui,sans-serif;font-weight:700;fill:${color.text}}
.m{font-family:'Cytrus Mono','IBM Plex Mono',ui-monospace,monospace;font-weight:500;font-size:13px;fill:${color.muted}}
@keyframes rise{from{opacity:0;transform:translateY(10px)}}
${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.motion{display:none}}
</style>
<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="18" fill="${color.carbon}" stroke="${color.line}"/>
${body}
</svg>
`
}

export function summarize(user) {
  const calendar = user.contributionsCollection.contributionCalendar
  const weeks = calendar.weeks.map((week) => week.contributionDays.map((day) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date) || !Number.isInteger(day.contributionCount) || !(day.contributionLevel in ramp)) throw new Error('Unexpected contribution day')
    return { date: day.date, count: day.contributionCount, level: day.contributionLevel, weekday: new Date(day.date + 'T00:00:00Z').getUTCDay() }
  }))
  const days = weeks.flat()
  const total = calendar.totalContributions
  if (days.length < 360 || days.reduce((sum, day) => sum + day.count, 0) !== total) throw new Error('Contribution days do not match the total')

  let run = 0
  let streak = 0
  const byMonth = new Map()
  for (const day of days) {
    run = day.count ? run + 1 : 0
    streak = Math.max(streak, run)
    byMonth.set(day.date.slice(0, 7), (byMonth.get(day.date.slice(0, 7)) ?? 0) + day.count)
  }
  const monthly = [...byMonth].map(([key, count]) => ({ name: `${months[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`, count }))

  const repos = user.repositories.nodes
  const languages = new Map()
  for (const repo of repos) for (const { node } of repo.languages.edges) languages.set(node.name, (languages.get(node.name) ?? 0) + 1)

  return {
    weeks, total, streak, monthly,
    active: days.filter((day) => day.count).length,
    bestDay: days.reduce((best, day) => (day.count > best.count ? day : best)),
    bestMonth: monthly.reduce((best, month) => (month.count > best.count ? month : best)),
    repoCount: repos.length,
    languages: [...languages].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 5),
    stack: Object.fromEntries(repos.map((repo) => [repo.name, repo.languages.edges.slice(0, 2).map(({ node }) => node.name).join(', ') || 'Documentation'])),
  }
}

// Label a month at its first full week, skipping any that would touch the previous label.
function monthMarks(weeks, gap = 3) {
  const marks = []
  weeks.forEach((week, index) => {
    const month = Number(week[0].date.slice(5, 7)) - 1
    const previous = index && Number(weeks[index - 1][0].date.slice(5, 7)) - 1
    if (index && month === previous) return
    if (marks.length && index - marks.at(-1).index < gap) marks.pop()
    marks.push({ index, name: months[month] })
  })
  return marks.filter((mark) => mark.index <= weeks.length - gap)
}

function radar(data, cx, cy, scale = 1) {
  const slots = data.weeks.length + 1
  const spin = 14
  const inner = 58 * scale
  const pitch = 13.5 * scale
  const point = (radius, turn) => `${n(cx + radius * Math.sin(turn * 2 * Math.PI))} ${n(cy - radius * Math.cos(turn * 2 * Math.PI))}`
  const cells = data.weeks.map((week, w) => {
    const from = (w + 0.62) / slots
    const to = (w + 1.38) / slots
    const drawn = week.map((day) => {
      const radius = inner + day.weekday * pitch
      return `<path class="l${levels.indexOf(day.level)}" d="M${point(radius, from)}A${n(radius)} ${n(radius)} 0 0 1 ${point(radius, to)}"/>`
    }).join('')
    return `<g style="--d:${n((w + 1) / slots * spin - spin)}s">${drawn}</g>`
  }).join('')
  const outer = inner + 6.5 * pitch
  const beam = Array.from({ length: 14 }, (_, i) => `<path d="M${cx} ${cy}L${point(outer, -(i + 1) / 90)}A${n(outer)} ${n(outer)} 0 0 1 ${point(outer, -i / 90)}Z" fill="${color.signal}" fill-opacity="${n(0.2 * (1 - i / 14) ** 1.6)}"/>`).join('')
  const css = `${levels.map((level, i) => `.l${i}{stroke:${ramp[level]}}`).join('')}
${levels.slice(1).map((level, i) => `.l${i + 1}{animation:ping${i + 1} ${spin}s linear var(--d) infinite}@keyframes ping${i + 1}{0%{stroke:#fff1ee}14%,100%{stroke:${ramp[level]}}}`).join('')}
.beam{transform-origin:${cx}px ${cy}px;animation:spin ${spin}s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.core{transform-origin:${cx}px ${cy}px;animation:core 3.5s ease-out infinite}
@keyframes core{from{transform:scale(.72);opacity:.9}to{transform:scale(1);opacity:0}}`
  const body = `<circle cx="${cx}" cy="${cy}" r="${n(outer + 60)}" fill="url(#glow)"/>
<g fill="none" stroke-width="${n(9.5 * scale)}">${cells}</g>
<g class="motion"><g class="beam">${beam}<path d="M${cx} ${cy}L${point(outer, 0)}" stroke="${color.signal}" stroke-width="1.5"/></g></g>
<circle cx="${cx}" cy="${cy}" r="${n(inner - 9 * scale)}" fill="${color.carbon}"/>
<circle class="core motion" cx="${cx}" cy="${cy}" r="${n(inner - 10 * scale)}" fill="none" stroke="${color.cherry}" stroke-width="1.5"/>
<text class="s" x="${cx}" y="${n(cy + 6)}" text-anchor="middle" font-size="${n(31 * scale)}">${data.total.toLocaleString('en-US')}</text>
<text class="m" x="${cx}" y="${n(cy + 23)}" text-anchor="middle" style="font-size:11px">past year</text>`
  return { css, body }
}

const defs = `<defs>
<radialGradient id="glow"><stop offset="0" stop-color="${color.cherry}" stop-opacity=".3"/><stop offset=".6" stop-color="${color.cherry}" stop-opacity=".09"/><stop offset="1" stop-color="${color.cherry}" stop-opacity="0"/></radialGradient>
<pattern id="weave" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0h4v4H0zM4 4h4v4H4z" fill="#fff" fill-opacity=".014"/></pattern>
</defs>`

function brand(x, y) {
  return `<g class="r1"><rect x="${x}" y="${y}" width="30" height="30" rx="8" fill="${color.cherry}"/><path d="M${x + 9} ${y + 10}l5 5-5 5M${x + 16} ${y + 21}h6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><text class="s" x="${x + 41}" y="${y + 22}" font-size="21">cytrus<tspan fill="${color.signal}">.</tspan></text></g>`
}

function hero(data, compact) {
  const [width, height] = compact ? [420, 640] : [840, 380]
  const signal = compact ? radar(data, 210, 455, 1.02) : radar(data, 640, 190, 1.08)
  const size = compact ? 50 : 60
  const [x, top] = compact ? [30, 128] : [44, 158]
  const css = `${signal.css}
.r1,.r2,.r3,.r4,.r5{animation:rise .8s cubic-bezier(.2,.72,.22,1) backwards}.r2{animation-delay:.1s}.r3{animation-delay:.2s}.r4{animation-delay:.32s}.r5{animation-delay:.44s}`
  const body = `${defs}<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="17" fill="url(#weave)"/>
${signal.body}
${brand(x, compact ? 30 : 44)}
<text class="s r2" x="${x - 2}" y="${top}" font-size="${size}" letter-spacing="-1.5">Venkat</text>
<text class="s r3" x="${x - 2}" y="${top + size}" font-size="${size}" letter-spacing="-1.5">Vellapalem</text>
<text class="s r4" x="${x}" y="${top + size + 42}" font-size="21" style="fill:${color.signal}">Cybersecurity Engineer</text>
<g class="r5"><text class="m" x="${x}" y="${top + size + 70}">SOC automation, threat detection,</text><text class="m" x="${x}" y="${top + size + 90}">cloud security and forensics.</text></g>`
  return svg(width, height, `Venkat Vellapalem, Cybersecurity Engineer. A radar of ${data.total} contributions over the last year, one spoke per week.`, body, css)
}

function calendar(data, compact) {
  const weeks = compact ? data.weeks.slice(-24) : data.weeks
  const width = compact ? 420 : 840
  const pad = compact ? 26 : 32
  const left = pad + 36
  const pitch = (width - pad - left + 2.6) / weeks.length
  const cell = pitch - 2.6
  const top = 104
  const cells = weeks.map((week, w) => `<g class="w" style="animation-delay:${n(w * 0.018)}s">${week.map((day) =>
    `<rect x="${n(left + w * pitch)}" y="${n(top + day.weekday * pitch)}" width="${n(cell)}" height="${n(cell)}" rx="3" fill="${ramp[day.level]}"/>`).join('')}</g>`).join('')
  const lit = weeks.map((week, w) => week.filter((day) => day.count).map((day) =>
    `<rect x="${n(left + w * pitch)}" y="${n(top + day.weekday * pitch)}" width="${n(cell)}" height="${n(cell)}" rx="3"/>`).join('')).join('')
  const bottom = top + 7 * pitch
  const marks = monthMarks(weeks).map((mark) => `<text class="m" x="${n(left + mark.index * pitch)}" y="${top - 12}" style="font-size:12px">${mark.name}</text>`).join('')
  const rows = ['Mon', 'Wed', 'Fri'].map((name, i) => `<text class="m" x="${pad}" y="${n(top + (i * 2 + 1) * pitch + cell / 2 + 4)}" style="font-size:12px">${name}</text>`).join('')
  const legendX = width - pad - 5 * 16 - 38
  const legendY = compact ? bottom + 14 : 36
  const legend = `<text class="m" x="${legendX - 8}" y="${n(legendY + 11)}" text-anchor="end" style="font-size:12px">Less</text>${levels.map((level, i) => `<rect x="${legendX + i * 16}" y="${n(legendY)}" width="13" height="13" rx="3" fill="${ramp[level]}"/>`).join('')}<text class="m" x="${width - pad}" y="${n(legendY + 11)}" text-anchor="end" style="font-size:12px">More</text>`
  const stats = [
    [data.active, 'active days'],
    [plural(data.streak, 'day'), 'longest streak'],
    [data.bestDay.count, `best day, ${shortDate(data.bestDay.date)}`],
    [data.bestMonth.count, `best month, ${data.bestMonth.name.slice(0, 3)}`],
  ]
  const statTop = bottom + (compact ? 72 : 52)
  const columns = compact ? 2 : 4
  const statBody = stats.map(([value, label], i) => {
    const x = pad + (i % columns) * ((width - 2 * pad) / columns)
    const y = statTop + Math.floor(i / columns) * 68
    return `<text class="s" x="${n(x)}" y="${n(y)}" font-size="28">${esc(value)}</text><text class="m" x="${n(x)}" y="${n(y + 21)}">${esc(label)}</text>`
  }).join('')
  const height = Math.round(statTop + (compact ? 68 : 0) + 46)
  const heading = `${data.total.toLocaleString('en-US')} contributions`
  const body = `<defs><clipPath id="lit">${lit}</clipPath><linearGradient id="sheen"><stop offset="0" stop-color="#fff1ee" stop-opacity="0"/><stop offset=".7" stop-color="#fff1ee" stop-opacity=".6"/><stop offset="1" stop-color="#fff1ee" stop-opacity="0"/></linearGradient></defs>
<text class="s" x="${pad}" y="49" font-size="22">${heading}<tspan fill="${color.muted}" font-size="15" dx="8">in the last year</tspan></text>${compact ? `<text class="m" x="${pad}" y="${n(legendY + 11)}" style="font-size:12px">Latest ${weeks.length} weeks</text>` : ''}
${legend}${marks}${rows}${cells}
<g class="motion" clip-path="url(#lit)"><rect class="sheen" x="-170" y="${top}" width="150" height="${n(7 * pitch)}" fill="url(#sheen)"/></g>
<path d="M${pad} ${n(statTop - 38)}H${width - pad}" stroke="${color.line}"/>
${statBody}`
  const css = `.w{animation:rise .6s cubic-bezier(.2,.72,.22,1) backwards}
.sheen{animation:sheen 9s cubic-bezier(.45,0,.55,1) 2s infinite}
@keyframes sheen{55%,100%{transform:translateX(${width + 190}px)}}`
  return svg(width, height, `${heading} in the last year. ${data.active} active days, longest streak ${plural(data.streak, 'day')}.`, body, css)
}

function activity(data) {
  const totals = data.weeks.map((week) => week.reduce((sum, day) => sum + day.count, 0))
  const best = Math.max(...totals)
  const max = best || 1
  const [x0, x1, y0, y1] = [26, 384, 208, 92]
  const at = totals.map((count, i) => [n(x0 + i / (totals.length - 1) * (x1 - x0)), n(y0 - count / max * (y0 - y1))])
  const line = 'M' + at.map((point) => point.join(' ')).join('L')
  const peak = totals.indexOf(best)
  const [px, py] = at[peak]
  const [ex, ey] = at.at(-1)
  const anchor = px > 300 ? 'end' : px < 110 ? 'start' : 'middle'
  const marks = monthMarks(data.weeks).filter((_, i) => i % 2 === 0).map((mark) => `<text class="m" x="${at[mark.index][0]}" y="232" style="font-size:12px">${mark.name}</text>`).join('')
  const body = `<defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="${color.cherry}" stop-opacity=".5"/><stop offset="1" stop-color="${color.cherry}" stop-opacity="0"/></linearGradient></defs>
<text class="s" x="26" y="45" font-size="20">Weekly rhythm</text>
<path d="M${x0} ${y0}H${x1}M${x0} ${(y0 + y1) / 2}H${x1}" stroke="${color.line}"/>
<path class="area" d="${line}L${x1} ${y0}L${x0} ${y0}Z" fill="url(#fill)"/>
<path class="line" pathLength="1" d="${line}" fill="none" stroke="${color.signal}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="${px}" cy="${py}" r="4" fill="${color.text}" stroke="${color.carbon}" stroke-width="2"/>
<text class="m" x="${px}" y="${py - 12}" text-anchor="${anchor}" style="fill:${color.text}">${best} in a week</text>
<circle class="pulse motion" cx="${ex}" cy="${ey}" r="9" fill="${color.signal}"/><circle cx="${ex}" cy="${ey}" r="4" fill="${color.signal}" stroke="${color.carbon}" stroke-width="2"/>
${marks}`
  const css = `.line{animation:draw 2.4s cubic-bezier(.45,0,.2,1)}
@keyframes draw{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}
.area{animation:show 1.2s ease 1.4s backwards}@keyframes show{from{opacity:0}}
.pulse{transform-origin:${ex}px ${ey}px;animation:pulse 2.6s ease-out infinite}@keyframes pulse{from{transform:scale(.4);opacity:.7}to{transform:scale(1.5);opacity:0}}`
  return svg(410, 256, `Weekly contributions over the last year, peaking at ${best} in one week.`, body, css)
}

function languages(data) {
  const max = Math.max(...data.languages.map((language) => language.count), 1)
  const rows = data.languages.map(({ name, count }, i) => {
    const y = 88 + i * 34
    const width = count / max * 190
    return `<text class="m" x="26" y="${y + 5}" style="fill:${color.text}">${esc(name)}</text><rect x="162" y="${y - 4}" width="190" height="8" rx="4" fill="${ramp.NONE}"/><rect class="bar" style="animation-delay:${n(0.15 + i * 0.1)}s" x="162" y="${y - 4}" width="${n(width)}" height="8" rx="4" fill="${color.cherry}"/><text class="m" x="384" y="${y + 5}" text-anchor="end">${count}</text>`
  }).join('')
  const body = `<text class="s" x="26" y="45" font-size="20">Languages in use</text><text class="m" x="384" y="44" text-anchor="end" style="font-size:12px">public repos</text>${rows}`
  const css = '.bar{transform-origin:162px 0;animation:grow 1.1s cubic-bezier(.2,.72,.22,1) backwards}@keyframes grow{from{transform:scaleX(0)}}'
  return svg(410, 256, `Public repositories using each language: ${data.languages.map((language) => `${language.name} ${language.count}`).join(', ')}.`, body, css)
}

function project(data, { repo, title, lines, icon }, index) {
  const body = `<rect class="edge motion" pathLength="100" x="1" y="1" width="408" height="174" rx="17.5" fill="none" stroke="${color.signal}" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="14 86" stroke-opacity="0"/>
<text class="s" x="26" y="48" font-size="22">${esc(title)}</text>
<g transform="translate(344 22)" fill="none" stroke="${color.signal}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</g>
${lines.map((line, i) => `<text class="m" x="26" y="${78 + i * 19}">${esc(line)}</text>`).join('')}
<circle cx="30" cy="148" r="4" fill="${color.cherry}"/><text class="m" x="42" y="152.500" style="fill:${color.text}">${esc(data.stack[repo] ?? 'Repository')}</text>
<path d="M368 154l10-10M369.500 144h8.500v8.500" fill="none" stroke="${color.muted}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
  // Cards take turns, so only one edge is ever lit.
  const css = `.edge{animation:edge 18s linear ${index * 3}s infinite}
@keyframes edge{0%{stroke-dashoffset:0;stroke-opacity:0}3%{stroke-opacity:1}13%{stroke-opacity:1}16%,100%{stroke-dashoffset:-100;stroke-opacity:0}}`
  return svg(410, 176, `${title}. ${lines.join(' ')}`, body, css)
}

function button({ label }, index) {
  return svg(200, 48, label, `<circle class="dot" cx="24" cy="24" r="4" fill="${color.signal}"/><text class="s" x="40" y="29.500" font-size="16">${esc(label)}</text><path d="M168 29l9-9M169 20h8v8" fill="none" stroke="${color.muted}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    `.dot{animation:blink 4s ease-in-out ${index * 0.5}s infinite}@keyframes blink{50%{opacity:.35}}`)
}

function readme(data) {
  const image = (file, width, alt) => `<img src="assets/${file}.svg" width="${width}" alt="${esc(alt)}">`
  const responsive = (file, alt) => `<picture><source media="(max-width: 700px)" srcset="assets/${file}-compact.svg">${image(file, '100%', alt)}</picture>`
  return `<!-- Generated by generate.mjs. Edit that file, not this one. -->
<p align="center"><a href="${site}">${responsive('hero', 'Venkat Vellapalem, Cybersecurity Engineer. SOC automation, threat detection, cloud security and forensics.')}</a></p>

<p align="center">
${links.map((link) => `<a href="${link.url}">${image(`link-${link.file}`, 200, link.label)}</a>`).join('\n')}
</p>

<p align="center">${responsive('calendar', `${data.total} contributions in the last year, ${data.active} active days, longest streak ${plural(data.streak, 'day')}.`)}</p>

<p align="center">
${image('activity', 410, 'Weekly contributions over the last year')}
${image('languages', 410, `Languages by public repository count: ${data.languages.map((language) => `${language.name} ${language.count}`).join(', ')}`)}
</p>

<p align="center">
${projects.map((item) => `<a href="https://github.com/${login}/${item.repo}">${image(`project-${item.repo.toLowerCase()}`, 410, `${item.title}: ${item.lines.join(' ')}`)}</a>`).join('\n')}
</p>

<details>
<summary>Contributions by month</summary>

| Month | Contributions |
| :-- | --: |
${data.monthly.map((month) => `| ${month.name} | ${month.count} |`).join('\n')}

</details>

<p align="center"><sub>Every graphic is drawn from GitHub data by <a href="generate.mjs">one script</a> and refreshed daily.</sub></p>
`
}

export function render(user) {
  const data = summarize(user)
  const files = {
    'assets/hero.svg': hero(data, false),
    'assets/hero-compact.svg': hero(data, true),
    'assets/calendar.svg': calendar(data, false),
    'assets/calendar-compact.svg': calendar(data, true),
    'assets/activity.svg': activity(data),
    'assets/languages.svg': languages(data),
    'README.md': readme(data),
  }
  projects.forEach((item, i) => { files[`assets/project-${item.repo.toLowerCase()}.svg`] = project(data, item, i) })
  links.forEach((link, i) => { files[`assets/link-${link.file}.svg`] = button(link, i) })
  return files
}

async function fetchUser() {
  const token = process.env.GITHUB_TOKEN
  if (!token) throw new Error('GITHUB_TOKEN is required')
  const query = `query($login:String!){user(login:$login){
    contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}
    repositories(first:100,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC){nodes{name languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{node{name}}}}}
  }}`
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'profile-readme' },
    body: JSON.stringify({ query, variables: { login } }),
    signal: AbortSignal.timeout(30_000),
  })
  const result = await response.json()
  if (!response.ok || result.errors || !result.data?.user) throw new Error(`GitHub API failed (${response.status}): ${JSON.stringify(result.errors ?? result.message)}`)
  return result.data.user
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  // Everything renders before anything is written, so a bad response keeps the last good files.
  const files = render(await fetchUser())
  await mkdir(new URL('./assets/', import.meta.url), { recursive: true })
  for (const [path, content] of Object.entries(files)) await writeFile(new URL(path, import.meta.url), content)
  console.log(`Wrote ${Object.keys(files).length} files`)
}
