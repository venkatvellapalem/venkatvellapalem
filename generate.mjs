// Draws every profile graphic and the README from public GitHub data. No dependencies.
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const login = 'venkatvellapalem'
const site = 'https://venkatvellapalem.vercel.app'

// GitHub's own dark surfaces and blue scale, so the graphics sit inside the page.
const color = { page: '#0d1117', raised: '#151b23', line: '#3d444d', soft: '#262c36', text: '#f0f6fc', muted: '#9198a1', blue: '#388bfd', bright: '#79c0ff' }
const ramp = { NONE: '#1b222c', FIRST_QUARTILE: '#0d3a86', SECOND_QUARTILE: '#1158c7', THIRD_QUARTILE: '#388bfd', FOURTH_QUARTILE: '#79c0ff' }
// Left and right faces of a column, each a darker step of its top.
const faces = { FIRST_QUARTILE: ['#0a2c66', '#071f49'], SECOND_QUARTILE: ['#0d419d', '#0a2f73'], THIRD_QUARTILE: ['#1f6feb', '#144eac'], FOURTH_QUARTILE: ['#388bfd', '#1f63cc'] }
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const projects = [
  { repo: 'BLUSOC', title: 'BluSOC', about: 'SOC lab with Wazuh detections and DFIR-IRIS' },
  { repo: 'External-Exposure-Monitor', title: 'Exposure Monitor', about: 'Asset inventory and exposure baselines' },
  { repo: 'ShadowLink', title: 'ShadowLink', about: 'Browser extension for phishing detection' },
  { repo: 'DevSecOps', title: 'DevSecOps Gates', about: 'Reusable GitHub Actions security gates' },
  { repo: 'ssh-honeypot', title: 'SSH Honeypot', about: 'Cowrie events mapped to MITRE ATT&CK' },
  { repo: 'RobustOTP', title: 'RobustOTP', about: 'Email OTP authentication and API' },
]

const links = [
  ['Portfolio', site],
  ['LinkedIn', 'https://linkedin.com/in/venkatvellapalem'],
  ['TryHackMe', 'https://tryhackme.com/p/venkatvellapalem'],
  ['Contact', site + '/contact'],
]

const esc = (value) => String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const n = (value) => Number(value.toFixed(2))
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

// The base state is always the finished drawing; motion only ever animates from a hidden or lit keyframe.
function svg(width, height, label, body, css = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">
<style>
text{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif;font-size:13px;fill:${color.muted}}
.t{fill:${color.text};font-weight:600}
${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.motion{display:none}}
</style>
${body}
</svg>
`
}

const panel = (width, height) => `<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="6" fill="${color.page}" stroke="${color.line}"/>`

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

// Isometric year: weeks run up and to the right, weekdays run down and to the right.
function skyline(data, compact) {
  const [width, height] = compact ? [420, 440] : [800, 410]
  const weeks = compact ? data.weeks.slice(-26) : data.weeks
  const [ax, ay, bx, by, x0, y0, tall] = compact ? [11.6, -4.6, 9.6, 5.2, 25, 290, 62] : [12.3, -4.3, 10.2, 5.4, 38, 338, 78]
  const size = 0.84
  const at = (w, d) => [x0 + w * ax + d * bx, y0 + w * ay + d * by]
  const poly = (points, attributes) => `<path ${attributes}d="M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z"/>`
  const floor = []
  const columns = []
  // Furthest week first, so nearer columns overlap the ones behind them.
  for (let w = weeks.length - 1; w >= 0; w--) {
    const drawn = weeks[w].map((day) => {
      const [x, y] = at(w, day.weekday)
      const [a, b] = [[ax * size, ay * size], [bx * size, by * size]]
      const base = [[x, y], [x + a[0], y + a[1]], [x + a[0] + b[0], y + a[1] + b[1]], [x + b[0], y + b[1]]]
      if (!day.count) { floor.push(poly(base, '')); return '' }
      const rise = 5 + (tall - 5) * Math.sqrt(day.count / data.bestDay.count)
      const top = base.map(([px, py]) => [px, py - rise])
      const [left, right] = faces[day.level]
      return poly([top[0], top[3], base[3], base[0]], `fill="${left}" `) + poly([top[3], top[2], base[2], base[3]], `fill="${right}" `) + poly(top, `class="l" fill="${ramp[day.level]}" `)
    }).join('')
    if (drawn) columns.push(`<g class="c" style="--g:${n(0.2 + w * 0.02)}s;--p:${n(2.5 + w / weeks.length * 4)}s">${drawn}</g>`)
  }
  const marks = monthMarks(weeks).map((mark) => {
    const [x, y] = at(mark.index, 7)
    return `<text x="${n(x + 4)}" y="${n(y + 13)}" style="font-size:11px">${mark.name}</text>`
  }).join('')
  const stats = [[data.total.toLocaleString('en-US'), 'contributions'], [data.active, 'active days'], [data.streak, 'day best streak']]
  const pad = 24
  const statBody = stats.map(([value, label], i) => {
    const x = compact ? pad + i * 130 : 488 + i * 104
    const y = compact ? 392 : 358
    return `<text class="t" x="${x}" y="${y}" style="font-size:24px">${value}</text><text x="${x}" y="${y + 20}" style="font-size:12px">${label}</text>`
  }).join('')
  const intro = compact ? ['SOC automation, threat detection,', 'cloud security and forensics'] : ['SOC automation, threat detection, cloud security and forensics']
  const body = `<defs><radialGradient id="glow"><stop stop-color="${color.blue}" stop-opacity=".16"/><stop offset="1" stop-color="${color.blue}" stop-opacity="0"/></radialGradient></defs>
${panel(width, height)}
<ellipse cx="${compact ? 270 : 590}" cy="${compact ? 215 : 165}" rx="${compact ? 145 : 205}" ry="${compact ? 120 : 150}" fill="url(#glow)"/>
<text class="t" x="${pad}" y="46" style="font-size:24px">Cybersecurity Engineer</text>
${intro.map((line, i) => `<text x="${pad}" y="${70 + i * 19}" style="font-size:14px">${line}</text>`).join('')}
<g fill="${ramp.NONE}">${floor.join('')}</g>
${columns.join('')}
${marks}
${statBody}`
  const css = `.c{animation:rise .7s cubic-bezier(.2,.72,.22,1) var(--g) backwards}
@keyframes rise{from{opacity:0;transform:translateY(16px)}}
.l{animation:wave 9s ease-out var(--p) infinite}
@keyframes wave{0%{filter:brightness(1)}4%{filter:brightness(1.7)}18%,100%{filter:brightness(1)}}`
  return svg(width, height, `Cybersecurity Engineer. ${data.total} contributions in the last year across ${data.active} active days, drawn as a skyline.`, body, css)
}

function insights(data, compact) {
  const [width, height] = compact ? [420, 432] : [800, 226]
  const totals = data.weeks.map((week) => week.reduce((sum, day) => sum + day.count, 0))
  const best = Math.max(...totals)
  const [x0, x1, y0, y1] = compact ? [24, 396, 172, 76] : [24, 476, 178, 76]
  const line = totals.map((count, i) => [n(x0 + i / (totals.length - 1) * (x1 - x0)), n(y0 - count / (best || 1) * (y0 - y1))])
  const path = 'M' + line.map((point) => point.join(' ')).join('L')
  const [px, py] = line[totals.indexOf(best)]
  const marks = monthMarks(data.weeks).filter((_, i) => !compact || i % 2 === 0).map((mark) => `<text x="${line[mark.index][0]}" y="${y0 + 21}" style="font-size:11px">${mark.name}</text>`).join('')
  const [lx, ly] = compact ? [24, 212] : [524, 0]
  const end = width - 24
  const barX = lx + 104
  const barWidth = end - 28 - barX
  const max = Math.max(...data.languages.map((language) => language.count), 1)
  const rows = data.languages.map(({ name, count }, i) => {
    const y = ly + 76 + i * 28
    const label = name.length > 14 ? name.slice(0, 13) + '…' : name
    return `<text x="${lx}" y="${y + 4}">${esc(label)}</text><rect x="${barX}" y="${y - 3}" width="${barWidth}" height="6" rx="3" fill="${ramp.NONE}"/><rect class="bar" style="animation-delay:${n(0.3 + i * 0.08)}s" x="${barX}" y="${y - 3}" width="${n(count / max * barWidth)}" height="6" rx="3" fill="${color.blue}"/><text class="t" x="${end}" y="${y + 4}" text-anchor="end">${count}</text>`
  }).join('')
  const divider = compact ? `M0 212H${width}` : `M500 0V${height}`
  const body = `<defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="${color.blue}" stop-opacity=".35"/><stop offset="1" stop-color="${color.blue}" stop-opacity="0"/></linearGradient></defs>
${panel(width, height)}
<path d="${divider}" stroke="${color.line}"/>
<text class="t" x="24" y="35" style="font-size:14px">Weekly activity</text><text x="${x1}" y="35" text-anchor="end" style="font-size:12px">peak ${best} in a week</text>
<path d="M${x0} ${y0}H${x1}" stroke="${color.soft}"/>
<path class="area" d="${path}L${x1} ${y0}L${x0} ${y0}Z" fill="url(#fill)"/>
<path class="line" pathLength="1" d="${path}" fill="none" stroke="${color.blue}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
<circle class="pulse motion" cx="${px}" cy="${py}" r="9" fill="${color.blue}"/><circle cx="${px}" cy="${py}" r="4" fill="${color.bright}" stroke="${color.page}" stroke-width="2"/>
${marks}
<text class="t" x="${lx}" y="${ly + 35}" style="font-size:14px">Languages</text><text x="${end}" y="${ly + 35}" text-anchor="end" style="font-size:12px">public repos</text>
${rows}`
  const css = `.line{animation:draw 2.2s cubic-bezier(.45,0,.2,1)}@keyframes draw{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}
.area{animation:show 1s ease 1.3s backwards}@keyframes show{from{opacity:0}}
.pulse{transform-origin:${px}px ${py}px;animation:pulse 2.8s ease-out infinite}@keyframes pulse{from{transform:scale(.4);opacity:.6}to{transform:scale(1.4);opacity:0}}
.bar{transform-origin:${barX}px 0;animation:grow 1s cubic-bezier(.2,.72,.22,1) backwards}@keyframes grow{from{transform:scaleX(0)}}`
  return svg(width, height, `Weekly activity peaking at ${best} contributions. Languages by public repository: ${data.languages.map((language) => `${language.name} ${language.count}`).join(', ')}.`, body, css)
}

// Header and rows are separate images so each row can link, and stack into one table.
function workHeader(compact) {
  const width = compact ? 420 : 800
  return svg(width, 46, 'Selected work', `<path d="M.5 46V6.500a6 6 0 0 1 6-6H${width - 6.5}a6 6 0 0 1 6 6V46" fill="${color.raised}" stroke="${color.line}"/><text class="t" x="24" y="28" style="font-size:14px">Selected work</text>`)
}

function workRow(data, { repo, title, about }, last, compact) {
  const [width, height] = compact ? [420, 70] : [800, 52]
  const right = width - 0.5
  const frame = last
    ? `M.5 0V${height - 6.5}a6 6 0 0 0 6 6H${width - 6.5}a6 6 0 0 0 6-6V0`
    : `M.5 0V${height}M${right} 0V${height}`
  const stack = data.stack[repo] ?? 'Repository'
  const body = `${last ? '' : `<path d="M0 0H${width}V${height}H0Z" fill="${color.page}"/>`}<path d="${frame}" fill="${last ? color.page : 'none'}" stroke="${color.line}"/><path d="M0 .5H${width}" stroke="${color.line}"/>
${compact
    ? `<text x="24" y="30" style="font-size:15px;font-weight:600;fill:#4493f8">${esc(title)}</text><text x="396" y="30" text-anchor="end" style="font-size:12px">${esc(stack)}</text><text x="24" y="52">${esc(about)}</text>`
    : `<text x="24" y="31" style="font-size:14px;font-weight:600;fill:#4493f8">${esc(title)}</text><text x="200" y="31">${esc(about)}</text><text x="776" y="31" text-anchor="end" style="font-size:12px">${esc(stack)}</text>`}`
  return svg(width, height, `${title}. ${about}. ${stack}.`, body)
}

function readme(data) {
  // Every image is full width with no gaps, so nothing can wrap or drift at any column size.
  const image = (file, alt) => `<picture><source media="(max-width: 900px)" srcset="assets/${file}-compact.svg"><img src="assets/${file}.svg" width="100%" align="top" alt="${esc(alt)}"></picture>`
  const rows = projects.map((item) => `<a href="https://github.com/${login}/${item.repo}">${image(`work-${item.repo.toLowerCase()}`, `${item.title}: ${item.about}`)}</a>`).join('')
  return `<!-- Generated by generate.mjs. Edit that file, not this one. -->
<p><a href="${site}">${image('skyline', `Cybersecurity Engineer. ${data.total} contributions in the last year, ${data.active} active days, longest streak ${plural(data.streak, 'day')}.`)}</a></p>

<p>${image('insights', `Weekly activity over the last year. Languages by public repository: ${data.languages.map((language) => `${language.name} ${language.count}`).join(', ')}.`)}</p>

<p>${image('work', 'Selected work')}${rows}</p>

${links.map(([label, url]) => `[${label}](${url})`).join(' &nbsp;·&nbsp; ')}

<details>
<summary>Contributions by month</summary>

| Month | Contributions |
| :-- | --: |
${data.monthly.map((month) => `| ${month.name} | ${month.count} |`).join('\n')}

</details>
`
}

export function render(user) {
  const data = summarize(user)
  const files = { 'README.md': readme(data) }
  for (const compact of [false, true]) {
    const add = (name, source) => { files[`assets/${name}${compact ? '-compact' : ''}.svg`] = source }
    add('skyline', skyline(data, compact))
    add('insights', insights(data, compact))
    add('work', workHeader(compact))
    projects.forEach((item, i) => add(`work-${item.repo.toLowerCase()}`, workRow(data, item, i === projects.length - 1, compact)))
  }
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
