/**
 * 조율 도구 (시험이 아님):  node tests/selfplay.js [밤 수=2000] [봇=tight,solid,reader] [표본=140] [씨앗=1]
 */
import { runArena, report } from './support/arena.js'

const [nights = '2000', guests = 'tight,solid,reader', samples = '140', seed = '1'] = process.argv.slice(2)
for (const guest of guests.split(',')) {
  const t = performance.now()
  const r = runArena({ nights: +nights, guest, samples: +samples, seed: +seed })
  const sec = (performance.now() - t) / 1000
  console.log(`\n=== 나그네 = ${guest} === ${sec.toFixed(1)}초, 판단 ${r.total.decisions}회`)
  console.log(report(r))
}
