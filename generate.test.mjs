import assert from 'node:assert/strict'
import test from 'node:test'
import { render, summarize } from './generate.mjs'

function fixture() {
  const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE']
  const start = Date.UTC(2025, 11, 21)
  const days = Array.from({ length: 367 }, (_, i) => ({
    date: new Date(start + i * 86_400_000).toISOString().slice(0, 10), contributionCount: i % 5, contributionLevel: levels[i % 5],
  }))
  return {
    contributionsCollection: { contributionCalendar: {
      totalContributions: days.reduce((sum, day) => sum + day.contributionCount, 0),
      weeks: Array.from({ length: 53 }, (_, i) => ({ contributionDays: days.slice(i * 7, i * 7 + 7) })),
    } },
    repositories: { nodes: [
      { name: 'BLUSOC', languages: { edges: [{ node: { name: 'A<B&C' } }, { node: { name: 'Python' } }] } },
      { name: 'DevSecOps', languages: { edges: [{ node: { name: 'Python' } }] } },
    ] },
  }
}

function assertWellFormed(name, source) {
  const open = []
  for (const [, close, tag, self] of source.matchAll(/<(\/?)([a-zA-Z]+)(?:\s+[\w:-]+="[^"<]*")*\s*(\/?)>/g)) {
    if (close) assert.equal(open.pop(), tag, name)
    else if (!self) open.push(tag)
  }
  assert.deepEqual(open, [], name)
  assert.doesNotMatch(source, /NaN|undefined|Infinity/, name)
}

test('summary matches the calendar', () => {
  const data = summarize(fixture())
  assert.equal(data.streak, 4)
  assert.equal(data.active, 293)
  assert.equal(data.bestDay.count, 4)
  assert.deepEqual(data.languages[0], { name: 'Python', count: 2 })
})

test('a response that does not add up is rejected', () => {
  const user = fixture()
  user.contributionsCollection.contributionCalendar.totalContributions++
  assert.throws(() => render(user), /do not match/)
})

test('an account with no contributions still renders', () => {
  const user = fixture()
  user.contributionsCollection.contributionCalendar.totalContributions = 0
  for (const week of user.contributionsCollection.contributionCalendar.weeks) for (const day of week.contributionDays) Object.assign(day, { contributionCount: 0, contributionLevel: 'NONE' })
  for (const [name, source] of Object.entries(render(user))) if (name.endsWith('.svg')) assertWellFormed(name, source)
})

test('graphics are well formed, self-contained and all referenced', () => {
  const files = render(fixture())
  for (const [name, source] of Object.entries(files)) {
    if (!name.endsWith('.svg')) continue
    assertWellFormed(name, source)
    assert.doesNotMatch(source, /<script|<foreignObject|(?:href|src)="|url\((?!#)/, name)
    assert.ok(files['README.md'].includes(name), `${name} is not used`)
  }
  for (const [, path] of files['README.md'].matchAll(/(?:src|srcset)="([^"]+)"/g)) assert.ok(files[path], `${path} is missing`)
  assert.equal(files['assets/dark/skyline.svg'].match(/class="l"/g).length, 293)
  assert.ok(files['assets/dark/skyline.svg'].includes('#0d1117') && !files['assets/light/skyline.svg'].includes('#0d1117'))
  assert.ok(files['assets/light/insights.svg'].includes('A&lt;B&amp;C'))
})

test('a forced GitHub theme gets its own full-size graphic', () => {
  const readme = render(fixture())['README.md']
  for (const picture of readme.match(/<picture>.*?<\/picture>/g)) {
    for (const theme of ['dark', 'light']) {
      const forced = [...picture.matchAll(/media="([^"]+)" srcset="([^"]+)"/g)].find(([, media]) => media.includes(`prefers-color-scheme: ${theme}`))
      assert.match(forced[2], new RegExp(`^assets/${theme}/(?!.*-compact)`))
    }
  }
})
