// 시작점: 불러오기 → 눈밭의 첫 화면 → 정자로 걸어 들어가 하룻밤 → 새벽.
import { Stage } from './stage.js';
import { Hud, el, won, COIN } from './ui/hud.js';
import { Director, SEATS } from './director.js';
import { GameAudio } from './audio/audio.js';
import { TEX, grab } from './render/textures.js';
import { NARRATION } from './game/lines.js';
import { equity } from './game/evaluator.js';
import { LEVELS } from './game/holdem.js';
import { decide } from './game/ai.js';

const $ = s => document.querySelector(s), Q = new URLSearchParams(location.search), url = n => new URL(`../assets/${n}`, import.meta.url).href, wait = ms => new Promise(r => setTimeout(r, ms));
const store = { get() { try { return JSON.parse(localStorage.getItem('dokkaebi-holdem') || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('dokkaebi-holdem', JSON.stringify(v)); } catch { /* 저장이 막힌 곳에서도 놀 수 있어야 한다 */ } } };
const cfg = { tier: 'auto', vol: .8, mute: false, odds: true, fast: false, ...store.get() }; const save = () => store.set(cfg);
/** 치다 만 밤. 판을 돌릴 때마다 적어 두고, 이레가 지나면 잊는다 */
const NIGHT = 'dokkaebi-holdem-night', kept = { get() { try { const v = JSON.parse(localStorage.getItem(NIGHT)); return v?.v === 1 && Date.now() - v.t < 7 * DAY && v.from.handNo > 0 && v.from.stacks[0] > 0 ? v : null; } catch { return null; } }, set(v) { try { v ? localStorage.setItem(NIGHT, JSON.stringify({ v: 1, t: Date.now(), ...v })) : localStorage.removeItem(NIGHT); } catch { /* 저장이 막힌 곳 */ } } };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches, DAY = 864e5;

/** 기기에 맞는 첫 화질. 그다음은 엔진이 프레임을 보며 해상도를 조절한다 */
function guessTier() {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return null; const x = g.getExtension('WEBGL_debug_renderer_info'), n = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; const max = g.getParameter(g.MAX_TEXTURE_SIZE); g.getExtension('WEBGL_lose_context')?.loseContext(); TEX.maxSize = Math.min(max, 8192);
  if (/SwiftShader|llvmpipe|Basic Render/i.test(n)) return 'low'; if (touch) return (navigator.deviceMemory || 6) >= 6 && !/Adreno \(TM\) [2-5]|Mali-(T|G5|G3)/i.test(n) ? 'medium' : 'low'; if (/Intel.*(HD|UHD) Graphics/i.test(n) || (navigator.deviceMemory || 8) < 4) return 'low'; if (/Intel|Iris|Vega \d\b|Radeon\(TM\) Graphics/i.test(n)) return 'medium'; return 'high';
}

/** 불러오기 화면의 차오르는 달 */
function moonMeter() { const c = $('#load .moon'), g = c.getContext('2d'), R = 118; let shown = 0, target = 0, on = true; const draw = () => { shown += (target - shown) * .08; const p = shown; g.clearRect(0, 0, 296, 296); g.save(); g.translate(148, 148); g.shadowColor = '#9fc0ff'; g.shadowBlur = 34 * p; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = '#0d1630'; g.fill(); g.shadowBlur = 40 * p; g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, Math.abs(1 - 2 * p) * R, R, 0, Math.PI / 2, -Math.PI / 2, p < .5); const f = g.createRadialGradient(-20, -30, 10, 0, 0, R); f.addColorStop(0, '#fffdf2'); f.addColorStop(1, '#cfdcf7'); g.fillStyle = f; g.fill(); g.restore(); if (on) requestAnimationFrame(draw); }; draw(); return { set: v => { target = Math.max(target, v); }, stop: () => setTimeout(() => { on = false; }, 1600) }; }
/** 달이 뜬 화면에 말과 단추 하나 */
function notice(text, label = '다시 불 켜기') { const l = $('#load'); l.classList.remove('off'); l.innerHTML = `<p class="err">${text}</p>${label ? `<button class="big"><span>${label}</span></button>` : ''}`; l.querySelector('button')?.addEventListener('click', () => location.reload()); }

async function boot() {
  const tier0 = guessTier(), say = t => { const p = $('#load p'); if (p) p.textContent = t; }; if (!tier0 || typeof DecompressionStream === 'undefined') return notice('이 브라우저에서는 정자에 불을 켤 수 없습니다.<br>최신 크롬이나 사파리, 파이어폭스에서 열어 주세요.', '');
  // 지난번에 여는 도중 꺼졌다면(그래픽 메모리 부족) 가벼운 화질로 연다. 자동으로 낮춘 화질은 일주일이 지나면 잊는다
  const crashed = cfg.booting && Date.now() - cfg.booting < DAY; if (cfg.hint && !(Date.now() - (cfg.hintAt || 0) < 7 * DAY)) delete cfg.hint; if (crashed) { cfg.hint = 'low'; cfg.hintAt = Date.now(); } cfg.booting = Date.now(); save();
  const tier = Q.get('tier') || (crashed ? 'low' : cfg.tier === 'auto' ? cfg.hint || tier0 : cfg.tier); TEX.scale = tier === 'low' || touch ? .5 : tier === 'medium' ? .71 : 1; if (touch) TEX.limit = 2; TEX.maxSize = Math.min(TEX.maxSize, { low: 2048, medium: 4096 }[tier] || 8192); TEX.aniso = tier === 'high' ? 8 : 4; const meter = moonMeter(), canvas = $('#view'); let paused = false, held = 0;
  const audio = new GameAudio(); audio.setVolume({ master: cfg.vol }); audio.setMuted(cfg.mute); const stage = new Stage(canvas, { tier, reduced: reducedMotion, url }); stage.eng.auto = cfg.tier === 'auto' && !Q.has('tier');
  canvas.addEventListener('webglcontextlost', e => { // 절전·드라이버 재시작으로도 잃을 수 있다. 두 번째부터 화질을 낮춘다
    e.preventDefault(); if (paused === 'lost') return; paused = 'lost'; audio.suspend(); cfg.lost = (cfg.lost || 0) + 1; if (cfg.lost > 1) { cfg.tier = 'auto'; cfg.hint = 'low'; cfg.hintAt = Date.now(); cfg.lost = 0; } delete cfg.booting; save(); notice(cfg.lost ? '바람에 등불이 꺼졌습니다.' : '바람에 등불이 또 꺼졌습니다.<br>가벼운 화질로 다시 켜 드리겠습니다.');
  });
  const M = await (await grab(url('manifest.json'))).json(); let got = 0; const talk = [[0, '눈길을 걷는 중…'], [.22, '정자에 등을 거는 중…'], [.48, '상에 자개를 놓는 중…'], [.72, '도깨비들이 탈을 고르는 중…'], [.93, '패를 섞는 중…']]; TEX.onBytes = n => { got += n; const p = Math.min(.92, got / M.total * .92); meter.set(p); say(talk.filter(t => t[0] <= p).pop()[1]); };
  const hud = new Hud($('#hud'), { sheet: s => url(`sheet_${s}.webp`), cb: { ui: n => audio.play(n, { gain: .5 }), mute: () => toggleMute(), settings: () => settings(), sheet: on => { held += on ? 1 : -1; }, skip: () => dir.hurry() } }); const dir = new Director({ stage, hud, audio }); stage.onLayout = () => dir.relayout(); hud.mute(cfg.mute);
  const game = $('#game'), fit = () => stage.resize(Math.max(1, game.clientWidth), Math.max(1, game.clientHeight)); if (Q.has('ratio')) stage.eng.forceRatio = +Q.get('ratio'); fit(); new ResizeObserver(fit).observe(game);
  await Promise.all([stage.load(M, meter.set), document.fonts.ready, ...['DK Title', 'DK Body', 'DK Heo', 'DK Gaksi', 'DK Beom'].map(f => document.fonts.load(`20px "${f}"`, '도깨비').catch(() => {}))]); if (paused === 'lost') return; say('불을 붙이는 중…'); stage.titleView(); stage.update(1 / 60); if (!Q.has('nowarm')) await stage.eng.warm?.(); meter.set(1);

  // ── 화면 고리: 120·144Hz 화면에서도 필요한 만큼만 그린다. 창이 열려 있으면 장면을 멈추고 천천히 그린다 ──
  let last = performance.now(), acc = 0, since = 0; const manual = Q.has('step'), end = $('#end'), title = $('#title');
  const frame = dt => { stage.update(dt); hud.update(stage, dt); if ((since += dt) > .16) { since = 0; audio.setFlames([1, 2, 3].map(i => { const s = stage.spirits[i]; return s.alive ? s.fire.power * .62 : 0; })); } };
  const loop = now => { requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (paused) { acc = 0; return; } acc += raw; const slow = held > 0; if (acc < (slow ? .030 : .0105)) return; const d = acc; acc = 0; frame(slow && stage.playing ? 0 : Math.min(.1, d)); stage.render(slow ? 0 : d); };
  if (!manual) requestAnimationFrame(loop); else { frame(1 / 60); stage.render(0); }
  const onStage = () => { if (hud.raising) hud._raise(false); else if (stage.walking) stage.rig.go('table', 1.2); else dir.tap(); };
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') stage.rig.pointer(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }); canvas.addEventListener('pointerdown', onStage);
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; if (e.code === 'KeyM') toggleMute(); if (e.code === 'KeyH' && !held) hud.help(); if (e.code === 'Space' && !held && !e.target.closest?.('button,input') && (stage.playing || stage.walking) && !hud.req) { e.preventDefault(); onStage(); } });
  document.addEventListener('visibilitychange', () => { if (paused === 'lost') return; paused = document.hidden; last = performance.now(); document.hidden ? audio.suspend() : audio.resume(); if (!document.hidden && stage.playing) awake(); });
  let lock = null; const awake = async () => { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { /* 허락되지 않은 곳에서는 그냥 둔다 */ } };

  function toggleMute(v = !cfg.mute) { cfg.mute = v; audio.setMuted(v); hud.mute(v); save(); }
  function settings() {
    const seg = (key, opts, name) => { const s = el(`<div class="seg" role="group" aria-label="${name}">${opts.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('')}</div>`); const mark = () => s.querySelectorAll('button').forEach(b => { const on = b.dataset.v === String(cfg[key]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); s.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const v = b.dataset.v; cfg[key] = v === 'true' ? true : v === 'false' ? false : v; mark(); save(); audio.play('uiPress', { gain: .5 }); apply(key); }); mark(); return s; };
    const body = el('<div class="set"></div>'), row = (n, x, d = '') => { const r = el(`<div class="f"><span>${n}</span><div></div></div>`); r.lastElementChild.append(x); if (d) r.lastElementChild.append(el(`<small>${d}</small>`)); body.append(r); };
    row('화질', seg('tier', [['auto', '자동'], ['high', '높음'], ['medium', '중간'], ['low', '낮음']], '화질'), '자동은 기기에 맞춰 시작하고, 버거우면 해상도를 스스로 낮춥니다. 그림의 세밀함은 다음에 열 때 바뀝니다.');
    const v = el(`<div class="vol"><input type="range" min="0" max="1" step=".01" value="${cfg.vol}" aria-label="소리 크기"><output></output></div>`), show = () => { v.lastElementChild.textContent = Math.round(cfg.vol * 100); v.firstElementChild.style.setProperty('--t', cfg.vol); }; show(); v.firstElementChild.addEventListener('input', e => { cfg.vol = +e.target.value; show(); audio.setVolume({ master: cfg.vol }); if (cfg.mute) toggleMute(false); save(); }); row('소리', v);
    row('승산 보기', seg('odds', [[true, '켜기'], [false, '끄기']], '승산 보기'), '남은 상대가 아무 패나 들었다고 보고 끝까지 갔을 때 이길 확률입니다.'); row('진행', seg('fast', [[false, '느긋하게'], [true, '빠르게']], '진행'), '빈 곳을 누르면 그 장면만 건너뜁니다.'); hud.sheetOpen('설정', body, { cls: 'mini' });
  }
  function setTier(t) { stage.eng.setTier(t); for (let i = 1; i < 4; i++) stage.spirits[i].fire.setSteps(stage.eng.q.fireSteps); }
  function apply(key) { if (key === 'tier') { delete cfg.hint; save(); stage.eng.auto = cfg.tier === 'auto'; setTier(cfg.tier === 'auto' ? tier0 : cfg.tier); } if (key === 'fast') { dir.base = cfg.fast ? 1.55 : 1; dir.calm(); } if (key === 'odds' && !cfg.odds) hud.odds(null); }
  stage.eng.onStruggle = () => { // 해상도를 끝까지 낮춰도 버거우면 한 단계 가벼운 화질로. 다음에는 처음부터 그 화질로 연다
    if (cfg.tier !== 'auto' || Q.has('tier')) return; const t = { high: 'medium', medium: 'low' }[stage.eng.tierName]; if (!t) return; cfg.hint = t; cfg.hintAt = Date.now(); save(); setTier(t);
  };
  dir.base = cfg.fast ? 1.55 : 1; dir.onAsk = (hole, board, n, need) => { if (cfg.odds) hud.odds(equity(hole, board, n, 16000), need); }; if (Q.has('auto')) dir.autoplay = view => decide(view, Q.get('auto') || 'gaksi').action;

  // ── 첫 화면과 하룻밤 ──
  const old = Q.has('dev') && !Q.has('keep') ? null : kept.get(), per = 3; dir.onSave = v => { if (!Q.has('dev') || Q.has('keep')) kept.set(v); };
  title.innerHTML = `<div class="lock"><h1>도깨비 홀덤</h1><div class="sub">첫닭이 울기 전에</div><div class="stampv">월하정</div></div><div class="go"><button class="big"><span>${old ? '이어서 앉기' : '상 앞에 앉기'}</span></button>${old ? `<p class="kept">${LEVELS[(old.from.handNo / per) | 0].name} ${['첫', '둘째', '셋째'][old.from.handNo % per]} 판 · 내 밑천 ${won(old.from.stacks[0])}냥</p>` : ''}${crashed ? '<p class="kept">지난번에 등불이 꺼져 가벼운 화질로 열었습니다</p>' : ''}<div class="lnks">${old ? '<button class="lnk new">처음부터 새로</button>' : ''}<button class="lnk how">홀덤이 처음이라면</button></div></div>`;
  title.querySelector('.how').addEventListener('click', () => { audio.unlock?.(); hud.help(); }); const start = () => new Promise(r => { title.querySelector('.big').addEventListener('click', () => r(old), { once: true }); title.querySelector('.new')?.addEventListener('click', () => r(null), { once: true }); });
  async function night(opt = {}) {
    const walk = opt.walk !== false; audio.setScene('table'); hud.show(false); if (!walk) await stage.fade(1, .55); const { from, stats } = opt.kept || {}; stage.resetNight(); dir.reset(); hud.reset(SEATS, LEVELS[from ? (from.handNo / per) | 0 : 0]); from?.stacks.forEach((v, i) => { if (i && !v) { stage.gone(i); dir.out[i] = true; } }); awake();
    if (walk) { audio.play('snowStep', { gain: .7 }); stage.walking = true; await stage.rig.enter(Q.has('quick') ? .1 : 7.2); stage.walking = false; stage.rig.go('table', .35); } else { stage.rig.cut('table'); await stage.fade(0, .9); }
    stage.playing = true; hud.show(true); if (!Q.has('quick')) { dir.greet(); await stage.clock.wait(1.6); } const r = await dir.night({ seed: Q.has('seed') ? +Q.get('seed') : undefined, deckFor: opt.deckFor, from, stats }); stage.playing = false; if (r) await finale(r);
  }
  async function finale(r) {
    hud.show(false); const best = r.stats.best, d = r.stack - SEATS[0].stack, L = r.reason === 'busted' ? ['빈손', NARRATION.busted] : r.reason === 'cleared' ? ['정자의 주인', NARRATION.cleared] : r.won ? ['새벽의 승자', NARRATION.dawnWon] : ['첫닭이 울다', NARRATION.dawnLost];
    const rows = r.ranking.map((s, k) => `<li class="${s ? 's' + s : 'me0'}${r.stacks[s] ? '' : ' gone'}"><i>${k + 1}등</i><b>${s ? SEATS[s].name : '나'}</b><span>${r.stacks[s] ? won(r.stacks[s]) + '냥' : '빈손'}</span></li>`).join(''), stat = [['이긴 판', `${r.stats.won} / ${r.stats.hands}`], ['가장 크게 딴 판', `${won(r.stats.biggest)}냥`], ['가장 센 패', best ? best.name : '없음']];
    end.innerHTML = `<div class="pane2 lacq"><h1>${L[0]}</h1><p class="line">${L[1]}</p><div class="sum"><div class="hero"><small>남은 엽전</small><b>${COIN}${won(r.stack)}<i>냥</i></b><em class="${d >= 0 ? 'plus' : 'minus'}">${d >= 0 ? '+' : '−'}${won(Math.abs(d))}냥</em></div><ol class="rankl">${rows}</ol></div><dl>${stat.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div><div class="go"><button class="big"><span>한 밤 더</span></button></div>`; end.classList.toggle('sad', !r.won); end.classList.add('on');
    const again = end.querySelector('.big'); again.focus({ preventScroll: true }); await new Promise(res => again.addEventListener('click', res, { once: true })); audio.play('uiConfirm'); end.classList.remove('on'); await night({ walk: false });
  }
  if (Q.has('dev')) window.__dk = { stage, hud, dir, audio, night, finale, frame, cfg, step: async (sec, dt = 1 / 30) => { for (let i = 0, n = Math.round(sec / dt); i < n; i++) { frame(dt); for (let k = 0; k < 6; k++) await null; if (i % 12 === 0) await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } }, shot: () => { hud.update(stage, 0); stage.render(0); } };
  if (!manual) await wait(1500); if (paused === 'lost') return; delete cfg.booting; save();   // 달 뒤에서 잠시 그려 보며 해상도를 맞춘다
  $('#load').classList.add('off'); meter.stop(); title.classList.add('on'); window.__ready = 1; audio.setScene('title'); window.claude?.hot?.snapshot?.(() => ({ cfg })); addEventListener('pointerdown', () => audio.unlock?.(), { once: true });
  if (!Q.has('noplay')) { title.querySelector('.big').focus({ preventScroll: true }); const k = await start(); audio.unlock?.(); audio.play('uiConfirm'); title.classList.remove('on'); await night({ kept: k }); }
}
const fail = e => { console.error(e); delete cfg.booting; save(); notice(`정자까지 가는 길이 눈에 막혔습니다.<br><small>${String(e?.message || e).replace(/</g, '&lt;')}</small>`); window.__ready = 1; };
const go = () => boot().catch(fail); const H = window.claude?.hot; H?.ready ? H.ready(go) : go();
export { SEATS };
