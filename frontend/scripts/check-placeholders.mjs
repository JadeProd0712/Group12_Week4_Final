// Fails (exit 1) if any page still contains placeholder text.
// Run: npm run check:placeholders
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const BANNED = [/being built/i, /coming soon/i, /coming in the next step/i, /lorem ipsum/i]
const found = []
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else if (/\.(jsx?|tsx?)$/.test(name)) {
      readFileSync(path, 'utf8').split('\n').forEach((line, i) => {
        if (BANNED.some((re) => re.test(line))) found.push(`${path}:${i + 1}: ${line.trim()}`)
      })
    }
  }
}
walk(fileURLToPath(new URL('../src', import.meta.url))) // handles the space in the folder name
if (found.length) {
  console.error('Placeholder text found:\n' + found.join('\n'))
  process.exit(1)
}
console.log('OK: no placeholder pages.')
