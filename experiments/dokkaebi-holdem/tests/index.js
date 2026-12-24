/**
 * 시험을 한꺼번에 돌리는 문.
 *   node --test /…/experiments/dokkaebi-holdem/tests/
 * Node 22 부터 폴더를 넘기면 그 폴더를 모듈로 여겨 이 파일을 연다. 새 시험 파일을 만들면 여기에 한 줄 더한다.
 */
await import('./evaluator.test.js')
await import('./holdem.test.js')
await import('./lines.test.js')
await import('./ai.test.js')
await import('./pak.test.js')
