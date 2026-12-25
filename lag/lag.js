/* Only on the preview: finds out which part of the "come in out of a blur" animation makes Chrome stand still.
   Runs twice, with a reload in between, and shows the longest standstill of each part. */
{
const later = (ms) => new Promise((done) => setTimeout(done, ms));
const speck = document.createElement('i'); // changes in every picture, so that each has to be drawn
speck.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;background:#888;will-change:transform';
document.body.append(speck);

const picture = () => new Promise(requestAnimationFrame);
// Waits until pictures come evenly again, so that no part is blamed for the one before it
async function calm() {
	let last = await picture();
	const until = last + 700;
	for (let even = 0; even < 8 && last < until;) {
		const now = await picture();
		even = now - last < 24 ? even + 1 : 0;
		last = now;
	}
}
// The times between pictures while something happens, in ms
async function watch(ms, what) {
	await calm();
	const times = [await picture()];
	const start = performance.now();
	what?.();
	while (times.at(-1) < start + ms) {
		times.push(await picture());
		speck.style.opacity = times.length % 2 ? 0.02 : 0.03;
	}
	const gaps = times.slice(1).map((time, i) => [Math.round(times[i] - start), Math.round(time - times[i])]);
	return { longest: Math.max(...gaps.map(([, gap]) => gap)), slow: gaps.filter(([, gap]) => gap > 24).map(([at, gap]) => `${gap}@${at}`), fps: Math.round(gaps.length / (times.at(-1) - times[0]) * 1000) };
}
const pieces = () => [...document.querySelectorAll('.boxed, main section > h2, .cards > .card, footer')].filter((el) => {
	const { top, bottom, width } = el.getBoundingClientRect();
	return width && bottom > 0 && top < innerHeight;
});
const each = (frames, duration) => () => pieces().forEach((el, i) => { el.animate(frames, { duration, delay: Math.min(i, 4) * 39, fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }); });
const go = (hash) => history.replaceState(null, '', location.pathname + hash);
const toTop = () => { go(''); scrollTo({ top: 0, behavior: 'instant' }); };
const strengths = [10, 9, 8, 6.5, 5.5, 4.5, 3.8, 3, 2.3, 1.7, 1.2, 0.9, 0.6, 0.3, 0.1];

const slide = ['translateY(28px) scale(0.985)', 'none'];
// One frosted layer over everything that fades away: the same strength all the time
const veil = Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;z-index:9;pointer-events:none;backdrop-filter:blur(8px);visibility:hidden' });
document.querySelector('.menu').before(veil);
const plain = () => { each({ opacity: [0, 1] }, 520)(); each({ transform: slide }, 243)(); };
const frosted = () => {
	plain();
	veil.style.visibility = '';
	veil.animate({ opacity: [1, 0] }, { duration: 420, easing: 'cubic-bezier(0.3, 0.2, 0.3, 1)' }).finished.then(() => { veil.style.visibility = 'hidden'; });
};

async function run() {
	const found = [];
	const part = async (name, ms, what) => { found.push([name, await watch(ms, what)]); };
	toTop();
	await later(2200); // the other pages are fetched meanwhile
	await part('nothing, just the page', 600);
	await part('jump to Projects', 600, () => { go('#projects'); document.querySelector('#projects').scrollIntoView({ behavior: 'instant' }); });
	await part('layers', 300, () => { for (const el of pieces()) el.style.willChange = 'transform'; });
	await part('A fade and slide (now)', 750, plain);
	await part('A again', 750, plain);
	await part('B one frosted layer', 750, frosted);
	await part('B again', 750, frosted);
	for (const strength of strengths) await part(`blur ${strength}`, 90, () => { for (const el of pieces()) el.style.filter = `blur(${strength}px)`; });
	for (const strength of strengths) {
		await part(`blur ${strength} while moving`, 90, () => { for (const el of pieces()) Object.assign(el.style, { filter: `blur(${strength}px)`, transform: `translateY(5.3px) scale(${1 - strength / 700})`, opacity: 1 - strength / 11 }); });
	}
	for (const el of pieces()) Object.assign(el.style, { filter: '', transform: '', opacity: '' });
	await part('C blur, the old way', 750, comeIn);
	await part('C again', 750, comeIn);
	await part('C back at the top', 750, () => { go(''); comeIn(); });
	await part('C at Projects once more', 750, () => { go('#projects'); comeIn(); });
	toTop();
	return found;
}

const box = document.createElement('div');
box.style.cssText = 'position:fixed;z-index:99;left:50%;top:50%;translate:-50% -50%;width:min(720px,92vw);max-height:88vh;overflow:auto;padding:22px 26px;border-radius:14px;background:#14171f;color:#e8eaf0;border:1px solid #3a4152;font:15px/1.5 system-ui;text-align:left;text-shadow:none';
const button = (text, job) => Object.assign(document.createElement('button'), { textContent: text, onclick: job, style: 'display:block;margin-top:14px;padding:10px 18px;border:0;border-radius:9px;background:#e8eaf0;color:#14171f;font:600 15px system-ui;cursor:pointer' });
function show() {
	const runs = JSON.parse(sessionStorage.lag);
	const gl = document.createElement('canvas').getContext('webgl');
	const card = gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) ?? 'no WebGL';
	const line = ([name, { longest, slow, fps }]) => `${name.padEnd(28)}${String(longest).padStart(5)} ms  ${String(fps).padStart(4)} fps  ${slow.slice(0, 7).join(' ')}`;
	// Of the single strengths, only those that took long
	const worth = (run) => run.filter(([name, { longest }]) => !/^blur/.test(name) || longest > 24);
	const text = [`${navigator.userAgent.match(/(Chrome|Firefox)\/[\d.]+/)?.[0] ?? navigator.userAgent}, ${innerWidth}x${innerHeight} at ${devicePixelRatio}`, card, ...runs.flatMap((run, i) => ['', i ? 'After a reload' : 'First run', ...worth(run).map(line), `standstills over all blur strengths: ${run.filter(([name]) => /^blur/.test(name)).reduce((sum, [, { longest }]) => sum + (longest > 24 ? longest : 0), 0)} ms`])].join('\n');
	const result = Object.assign(document.createElement('pre'), { textContent: text, style: 'margin:0;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;user-select:text' });
	box.replaceChildren(result, button('Copy the result', async ({ target }) => { await navigator.clipboard.writeText(text); target.textContent = 'Copied'; }), button('Start over', () => { delete sessionStorage.lag; location.reload(); }));
	document.body.append(box);
}
addEventListener('load', async () => {
	const runs = JSON.parse(sessionStorage.lag ?? '[]');
	if (runs.length > 1) return show();
	const test = async () => {
		box.remove();
		await later(400);
		runs.push(await run());
		sessionStorage.lag = JSON.stringify(runs);
		if (runs.length > 1) show(); else location.reload();
	};
	if (runs.length) return test();
	box.innerHTML = '<b style="font-size:18px">Where does it get stuck?</b><p style="margin:8px 0 0">This plays every part of the Projects animation on its own, twice, and takes less than a minute. Leave the mouse alone and keep this tab in front until the numbers appear.</p><p style="margin:8px 0 0">It only counts right after starting the browser: close all its windows, open it again and come straight here.</p>';
	box.append(button('Start the test', test));
	document.body.append(box);
});
}
