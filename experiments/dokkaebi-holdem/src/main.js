// 시작점: 불러오기 → 눈밭의 첫 화면 → 정자로 걸어 들어가 하룻밤 → 새벽.
import { Stage } from './stage.js';
import { Hud, el, won } from './ui/hud.js';
import { Director, SEATS } from './director.js';
import { GameAudio } from './audio/audio.js';
import { TEX } from './render/textures.js';
import { NARRATION } from './game/lines.js';
import { equity } from './game/evaluator.js';
import { decide } from './game/ai.js';

const $ = s => document.querySelector(s), Q = new URLSearchParams(location.search), url = n => new URL(`../assets/${n}`, import.meta.url).href;
const store = { get() { try { return JSON.parse(localStorage.getItem('dokkaebi-holdem') || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('dokkaebi-holdem', JSON.stringify(v)); } catch { /* 저장이 막힌 곳에서도 놀 수 있어야 한다 */ } } };
const cfg = { tier: 'auto', vol: .8, mute: false, odds: true, fast: false, ...store.get() }; const save = () => store.set(cfg);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 기기에 맞는 첫 화질. 그다음은 엔진이 프레임을 보며 해상도를 조절한다 */
function guessTier() {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return null; const x = g.getExtension('WEBGL_debug_renderer_info'), n = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; const max = g.getParameter(g.MAX_TEXTURE_SIZE); g.getExtension('WEBGL_lose_context')?.loseContext(); TEX.maxSize = Math.min(max, 8192);
  if (/SwiftShader|llvmpipe|Basic Render/i.test(n)) return 'low'; const touch = matchMedia('(pointer: coarse)').matches; if (touch) return (navigator.deviceMemory || 6) >= 6 && !/Adreno \(TM\) [2-5]|Mali-(T|G5|G3)/i.test(n) ? 'medium' : 'low'; if (/Intel.*(HD|UHD) Graphics/i.test(n) || (navigator.deviceMemory || 8) < 4) return 'low'; if (/Intel|Iris|Vega \d\b|Radeon\(TM\) Graphics/i.test(n)) return 'medium'; return 'high';
}

/** 불러오기 화면의 차오르는 달 */
function moonMeter() { const c = $('#load .moon'), g = c.getContext('2d'), R = 118; let shown = 0, target = 0, on = true; const draw = () => { shown += (target - shown) * .08; const p = shown; g.clearRect(0, 0, 296, 296); g.save(); g.translate(148, 148); g.shadowColor = '#9fc0ff'; g.shadowBlur = 34 * p; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = '#0d1630'; g.fill(); g.shadowBlur = 40 * p; g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, Math.abs(1 - 2 * p) * R, R, 0, Math.PI / 2, -Math.PI / 2, p < .5); const f = g.createRadialGradient(-20, -30, 10, 0, 0, R); f.addColorStop(0, '#fffdf2'); f.addColorStop(1, '#cfdcf7'); g.fillStyle = f; g.fill(); g.restore(); if (on) requestAnimationFrame(draw); }; draw(); return { set: v => { target = Math.max(target, v); }, stop: () => setTimeout(() => { on = false; }, 1600) }; }

async function boot(saved = {}) {
  const tier0 = guessTier(), say = t => { $('#load p').textContent = t; }; if (!tier0) { $('#load').innerHTML = '<p class="err">이 브라우저에서는 WebGL2 를 쓸 수 없어 정자에 불을 켜지 못했습니다.<br>최신 크롬·사파리·파이어폭스에서 열어 주세요.</p>'; return; }
  const tier = Q.get('tier') || (cfg.tier === 'auto' ? tier0 : cfg.tier); const touch = matchMedia('(pointer: coarse)').matches; TEX.scale = tier === 'low' || (touch && tier !== 'high') ? .5 : tier === 'medium' ? .71 : 1; if (touch) TEX.limit = 2; TEX.maxSize = Math.min(TEX.maxSize, { low: 2048, medium: 4096 }[tier] || 8192); TEX.aniso = tier === 'high' ? 8 : 4; const meter = moonMeter(), canvas = $('#view');
  const M = await (await fetch(url('manifest.json'))).json(); let got = 0; const talk = [[0, '눈길을 걷는 중…'], [.22, '정자에 등을 거는 중…'], [.48, '상에 자개를 놓는 중…'], [.72, '도깨비들이 탈을 고르는 중…'], [.93, '패를 섞는 중…']]; TEX.onBytes = n => { got += n; const p = Math.min(.92, got / M.total * .92); meter.set(p); say(talk.filter(t => t[0] <= p).pop()[1]); };
  const audio = new GameAudio(); audio.setVolume({ master: cfg.vol }); audio.setMuted(cfg.mute); const stage = new Stage(canvas, { tier, reduced: reducedMotion, url });
  const hud = new Hud($('#hud'), { sheet: s => url(`sheet_${s}.webp`), cb: { ui: n => audio.play(n, { gain: .5 }), mute: () => toggleMute(), settings: () => settings() } }); const dir = new Director({ stage, hud, audio }); stage.onLayout = () => dir.relayout(); hud.mute(cfg.mute);
  const fit = () => stage.resize(Math.max(1, $('#game').clientWidth), Math.max(1, $('#game').clientHeight)); if (Q.has('ratio')) stage.eng.forceRatio = +Q.get('ratio'); fit(); new ResizeObserver(fit).observe($('#game'));
  await Promise.all([stage.load(M, meter.set), document.fonts.ready, ...['DK Title', 'DK Body', 'DK Heo', 'DK Gaksi', 'DK Beom'].map(f => document.fonts.load(`20px "${f}"`, '도깨비'))]); say('불을 붙이는 중…'); stage.titleView(); stage.update(1 / 60); if (!Q.has('nowarm')) await stage.eng.warm?.(); meter.set(1);

  // ── 화면 고리 ──
  let last = performance.now(), paused = false; const manual = Q.has('step'); let since = 0; const frame = dt => { stage.update(dt); hud.update(stage, dt); if ((since += dt) > .16) { since = 0; audio.setFlames([1, 2, 3].map(i => { const s = stage.spirits[i]; return s.alive ? s.fire.power * .62 : 0; })); } }; const loop = now => { const dt = Math.min(.1, (now - last) / 1000); last = now; if (!paused) { frame(dt); stage.render(dt); } requestAnimationFrame(loop); }; if (!manual) requestAnimationFrame(loop); else { frame(1 / 60); stage.render(0); }
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') stage.rig.pointer(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }); canvas.addEventListener('pointerdown', () => dir.tap()); addEventListener('keydown', e => { if (e.key.toLowerCase() === 'm') toggleMute(); if (e.key.toLowerCase() === 'h' && !document.querySelector('.sheet')) hud.help(); if (e.key === ' ' && stage.playing) dir.tap(); });
  document.addEventListener('visibilitychange', () => { if (paused === 'lost') return; paused = document.hidden; last = performance.now(); document.hidden ? audio.suspend() : audio.resume(); }); canvas.addEventListener('webglcontextlost', e => { // 그래픽 메모리가 모자란 기기: 화질을 낮춰 다시 연다
    e.preventDefault(); if (paused === 'lost') return; paused = 'lost'; audio.suspend(); cfg.tier = 'low'; save(); const l = $('#load'); l.classList.remove('off'); l.innerHTML = '<p class="err">그래픽 메모리가 모자라 등불이 꺼졌습니다.<br>화질을 낮춰 다시 켜 드리겠습니다.</p><button class="big">다시 불 켜기</button>'; l.querySelector('button').addEventListener('click', () => location.reload());
  });

  function toggleMute(v = !cfg.mute) { cfg.mute = v; audio.setMuted(v); hud.mute(v); save(); }
  function settings() {
    const seg = (key, opts) => { const s = el(`<div class="seg">${opts.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('')}</div>`); const mark = () => s.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === String(cfg[key]))); s.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const v = b.dataset.v; cfg[key] = v === 'true' ? true : v === 'false' ? false : v; mark(); save(); audio.play('uiPress', { gain: .5 }); apply(key); }); mark(); return s; };
    const body = el('<div class="set"></div>'), row = (n, x, d = '') => { const r = el(`<div class="f"><span>${n}</span><div></div></div>`); r.lastElementChild.append(x); if (d) r.lastElementChild.append(el(`<small>${d}</small>`)); body.append(r); }; row('화질', seg('tier', [['auto', '자동'], ['high', '높음'], ['medium', '중간'], ['low', '낮음']]), '자동은 기기에 맞춰 시작하고, 버거우면 해상도를 스스로 낮춥니다.'); const v = el(`<input type="range" min="0" max="1" step=".01" value="${cfg.vol}" aria-label="소리 크기">`); v.addEventListener('input', () => { cfg.vol = +v.value; audio.setVolume({ master: cfg.vol }); if (cfg.mute) toggleMute(false); save(); }); row('소리', v); row('승산 보기', seg('odds', [[true, '켜기'], [false, '끄기']]), '남은 상대가 아무 패나 들었다고 보고 끝까지 갔을 때 이길 확률입니다.'); row('진행', seg('fast', [[false, '느긋하게'], [true, '빠르게']]), '빈 곳을 누르면 그 장면만 건너뜁니다.'); hud.sheetOpen('설정', body);
  }
  function apply(key) { if (key === 'tier') { const t = cfg.tier === 'auto' ? tier0 : cfg.tier; stage.eng.setTier(t); for (let i = 1; i < 4; i++) stage.spirits[i].fire.setSteps(stage.eng.q.fireSteps); } if (key === 'fast') { dir.base = cfg.fast ? 1.55 : 1; dir.calm(); } if (key === 'odds' && !cfg.odds) hud.odds(null); }
  dir.base = cfg.fast ? 1.55 : 1; dir.onAsk = (hole, board, n) => { if (cfg.odds) hud.odds(equity(hole, board, n, 700)); }; if (Q.has('auto')) dir.autoplay = view => decide(view, Q.get('auto') || 'gaksi').action;

  // ── 첫 화면 ──
  const title = $('#title'); title.innerHTML = '<div class="lock"><h1>도깨비 홀덤</h1><div class="sub">첫닭이 울기 전에</div><div class="stampv">월하정</div></div><div class="go"><button class="big">상 앞에 앉기</button><button class="lnk">족보와 길잡이</button></div>';
  title.querySelector('.lnk').addEventListener('click', () => { audio.unlock?.(); hud.help(); }); const start = () => new Promise(r => title.querySelector('.big').addEventListener('click', r, { once: true }));
  const end = $('#end');
  async function night(opt = {}) {
    stage.resetNight(); dir.reset(); hud.show(false); if (opt.walk !== false) { audio.setScene('table'); audio.play('snowStep', { gain: .7 }); await stage.rig.enter(Q.has('quick') ? .1 : 7.2); } else stage.rig.go('table', 2); stage.playing = true; hud.show(true); if (!Q.has('quick')) { dir.greet(); await stage.clock.wait(1.6); } const r = await dir.night({ seed: Q.has('seed') ? +Q.get('seed') : undefined, deckFor: opt.deckFor }); stage.playing = false; if (r) await finale(r);
  }
  async function finale(r) {
    hud.show(false); const best = r.stats.best, L = r.reason === 'busted' ? ['빈손', NARRATION.busted] : r.reason === 'cleared' ? ['정자의 주인', NARRATION.cleared] : r.won ? ['새벽의 승자', NARRATION.dawnWon] : ['첫닭이 울다', NARRATION.dawnLost]; end.innerHTML = `<div class="pane2"><h1>${L[0]}</h1><p class="line">${L[1]}</p><dl><dt>남은 엽전</dt><dd>${won(r.stack)}냥</dd><dt>이긴 판</dt><dd>${r.stats.won} / ${r.stats.hands}</dd><dt>가장 큰 판돈</dt><dd>${won(r.stats.biggest)}냥</dd><dt>가장 센 패</dt><dd>${best ? best.name : '—'}</dd></dl></div><div class="go"><button class="big">한 밤 더</button></div>`; end.classList.add('on'); hud.root.classList.remove('live'); await new Promise(res => end.querySelector('.big').addEventListener('click', res, { once: true })); audio.play('uiConfirm'); end.classList.remove('on'); await night({ walk: false });
  }
  if (Q.has('dev')) window.__dk = { stage, hud, dir, audio, night, finale, frame, cfg, step: async (sec, dt = 1 / 30) => { for (let i = 0, n = Math.round(sec / dt); i < n; i++) { frame(dt); for (let k = 0; k < 6; k++) await null; if (i % 12 === 0) await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } }, shot: () => { hud.update(stage, 0); stage.render(0); } };
  $('#load').classList.add('off'); meter.stop(); title.classList.add('on'); window.__ready = 1; audio.setScene('title'); window.claude?.hot?.snapshot?.(() => ({ cfg })); addEventListener('pointerdown', () => audio.unlock?.(), { once: true });
  if (!Q.has('noplay')) { await start(); audio.unlock?.(); audio.play('uiConfirm'); title.classList.remove('on'); await night(); }
}
const fail = e => { console.error(e); const l = $('#load'); l.classList.remove('off'); l.innerHTML = `<p class="err">정자까지 가는 길이 눈에 막혔습니다.<br>새로고침해 다시 걸어 보세요.<br><small>${String(e?.message || e).replace(/</g, '&lt;')}</small></p>`; window.__ready = 1; };
const go = d => boot(d).catch(fail); const H = window.claude?.hot; H?.ready ? H.ready(go) : go(H?.data ?? {});
export { SEATS };
