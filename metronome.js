'use strict';
const el = id => document.getElementById(id);
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
let saved = {};
try {
    saved = JSON.parse(localStorage.getItem('downbeat-1')) || {};
}
catch { }
const integer = (value, fallback, min, max) => Number.isInteger(value) ? clamp(value, min, max) : fallback;
let bpm = integer(saved.bpm, 120, 30, 300), meter = integer(saved.meter, 4, 1, 12), sub = integer(saved.sub, 1, 1, 4);
let accents = Array.from({ length: 12 }, (_, i) => typeof saved.accents?.[i] === 'boolean' ? saved.accents[i] : i === 0);
let ctx, bus, timer, frame, next, beat, part, queue = [], running = false, starting = false, taps = [];
for (let n = 1; n <= 12; n++)
    el('meter').add(new Option(n, n));
el('meter').value = meter;
el('sub').value = sub;
if (['Woodblock', 'Digital', 'Soft tick'].includes(saved.tone))
    el('tone').value = saved.tone;
el('volume').value = integer(saved.volume, 65, 0, 100);
function persist() { try {
    localStorage.setItem('downbeat-1', JSON.stringify({ bpm, meter, sub, accents, tone: el('tone').value, volume: +el('volume').value }));
}
catch { } }
function setTempo(value) { if (Number.isFinite(value))
    bpm = clamp(Math.round(value), 30, 300); el('tempo').value = bpm; el('number').value = bpm; persist(); }
function drawBeats() { el('beats').replaceChildren(); for (let i = 0; i < meter; i++) {
    const b = document.createElement('button');
    b.className = 'beat';
    b.textContent = i + 1;
    b.setAttribute('aria-label', 'Accent beat ' + (i + 1));
    b.setAttribute('aria-pressed', accents[i]);
    b.onclick = () => { accents[i] = !accents[i]; b.setAttribute('aria-pressed', accents[i]); persist(); };
    el('beats').append(b);
} }
function volume() { const gain = (+el('volume').value / 100) ** 2; if (bus)
    bus.gain.setTargetAtTime(gain, ctx.currentTime, .008); el('level').textContent = el('volume').value + '%'; }
function clickAt(time, accent, weak) {
    const sound = el('tone').value;
    const hz = sound === 'Woodblock' ? 790 : sound === 'Digital' ? 1150 : 580;
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.type = sound === 'Digital' ? 'square' : sound === 'Woodblock' ? 'triangle' : 'sine';
    const pitch = hz * (weak ? .72 : accent ? 1.55 : 1), length = weak ? .023 : .043;
    osc.frequency.setValueAtTime(pitch, time);
    osc.frequency.exponentialRampToValueAtTime(pitch * (sound === 'Woodblock' ? .52 : .96), time + length);
    const peak = (weak ? .19 : accent ? .58 : .39) * (sound === 'Digital' ? .45 : 1);
    env.gain.setValueAtTime(.0001, time);
    env.gain.exponentialRampToValueAtTime(peak, time + .0015);
    env.gain.exponentialRampToValueAtTime(.0001, time + length);
    osc.connect(env);
    env.connect(bus);
    osc.onended = () => { osc.disconnect(); env.disconnect(); };
    osc.start(time);
    osc.stop(time + length + .002);
}
function schedule() {
    if (next < ctx.currentTime)
        next = ctx.currentTime + .01;
    while (next < ctx.currentTime + .09) {
        beat %= meter;
        clickAt(next, accents[beat], part !== 0);
        if (part === 0)
            queue.push({ time: next, beat });
        next += 60 / bpm / sub;
        if (++part >= sub) {
            part = 0;
            beat = (beat + 1) % meter;
        }
    }
}
function animate() { let event; while (queue.length && queue[0].time <= ctx.currentTime)
    event = queue.shift(); if (event)
    Array.from(el('beats').children).forEach((b, i) => b.classList.toggle('current', i === event.beat)); frame = requestAnimationFrame(animate); }
function stop() { running = false; clearInterval(timer); cancelAnimationFrame(frame); queue = []; if (bus) {
    bus.disconnect();
    bus = null;
} el('status').textContent = 'Stopped'; el('play').textContent = '▶　Start'; for (const b of el('beats').children)
    b.classList.remove('current'); }
async function toggle() { if (running) {
    stop();
    return;
} if (starting)
    return; starting = true; try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    if (document.hidden)
        return;
    bus = ctx.createGain();
    bus.connect(ctx.destination);
    bus.gain.value = (+el('volume').value / 100) ** 2;
    beat = part = 0;
    next = ctx.currentTime + .04;
    running = true;
    schedule();
    timer = setInterval(schedule, 25);
    animate();
    el('msg').textContent = '';
    el('status').textContent = 'Playing';
    el('play').textContent = '■　Stop';
}
catch {
    stop();
    el('msg').textContent = 'Audio could not start. Open the file in an audio-enabled browser or HTML viewer and tap Start.';
}
finally {
    starting = false;
} }
function tap() { const now = performance.now(); if (taps.length && now - taps.at(-1) > 2200)
    taps = []; taps.push(now); taps = taps.slice(-6); if (taps.length > 1)
    setTempo(60000 * (taps.length - 1) / (now - taps[0]));
else
    el('tap').textContent = 'Tap again'; clearTimeout(tap.reset); tap.reset = setTimeout(() => el('tap').textContent = 'Tap tempo', 700); }
el('play').onclick = toggle;
el('tap').onclick = tap;
el('minus').onclick = () => setTempo(bpm - 1);
el('plus').onclick = () => setTempo(bpm + 1);
el('tempo').oninput = e => setTempo(+e.target.value);
el('number').onchange = e => setTempo(e.target.valueAsNumber);
el('number').onkeydown = e => { if (e.key === 'Enter')
    e.target.blur(); };
el('meter').onchange = e => { meter = +e.target.value; drawBeats(); persist(); };
el('sub').onchange = e => { sub = +e.target.value; persist(); };
el('tone').onchange = persist;
el('volume').oninput = () => { volume(); persist(); };
document.addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input,select,textarea'))
    return; if (e.code === 'Space' && !e.target.closest('button')) {
    e.preventDefault();
    toggle();
} if (e.key.toLowerCase() === 't')
    tap(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && running)
    stop(); });
setTempo(bpm);
volume();
drawBeats();
