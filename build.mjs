// Turns every text file in posts/ into a finished page in blog/, plus the list of posts and the RSS feed.
// Also writes the Linux page, from linux.mjs, and 404.html, the page for addresses that do not exist.
// Cloudflare runs this on each push. To try it here: npm install, then npm run build.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { imageSize } from 'image-size';
import { Marked } from 'marked';
import { linux } from './linux.mjs';

const SITE = 'https://zerix.net';
const esc = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const stop = (why) => {
	console.error(`\n${why}\n`);
	process.exit(1);
};

/* ---------- What the other pages share with the home page, taken from there so they always match ---------- */
const home = readFileSync('index.html', 'utf8');
const take = (pattern) => home.match(pattern)?.[0] ?? stop(`build.mjs could not find ${pattern} in index.html`);
const styles = take(/(?<=<style>)[^]*?(?=<\/style>)/);
const looks = take(/(?<=<style>)[^]*?(?=\n\*, \*::before)/); // only the fonts, the colors and the three modes
const grid = take(/\/\* -{10} Background grid[^]*?(?=\/\* -{10} Floating menu)/); // how the light and the snakes look
const pickFont = take(/<script>try [^]*?<\/script>/);
const script = take(/main\.js\?v=\d+/);
const version = (text) => createHash('sha1').update(text).digest('hex').slice(0, 8);
// What only these pages have: their styles, and a script with a new address whenever the file changes.
// main.js also puts them in the page you come from, on the way there.
// So these styles are there on every page in the end. Those of the Linux page only count inside it: each selector gets
// :where(.linux) in front, which adds no weight. (Not those that start with the page itself, or are for the root.)
const within = (css) => css.replace(/\/\*[^]*?\*\//g, '').replace(/([^{}]+)(\{[^{}]*\})/g, (rule, before, body) => {
	const selectors = before.trim();
	if (/^(@|\d|from\b|to\b)/.test(selectors)) return rule; // a font, a variable or a step of an animation
	const each = selectors.match(/(?:[^,(]|\((?:[^()]|\([^()]*\))*\))+/g).map((one) => one.trim());
	return `\n${each.map((one) => (/^\.(linux|covered)\b/.test(one) ? one : `:where(.linux) ${one}`)).join(', ')} ${body}`;
}).replace(/\n\s*\n/g, '\n');
const css = { blog: readFileSync('blog.css', 'utf8'), linux: within(readFileSync('linux.css', 'utf8')) };
// A registered variable cannot be confined like that, and breaks one with the same name on another page
for (const [own, other] of [['linux', 'blog'], ['blog', 'linux']]) for (const [, name] of css[own].matchAll(/@property (--[\w-]+)/g)) {
	if (new RegExp(`${name}(?![\\w-])`).test(styles + css[other])) throw new Error(`${name} is registered in ${own}.css, but another page uses it as well`);
}
const extra = (name) => `<style data-for="${name}">
${css[name]}</style>
<script data-for="${name}" src="/${name}.js?v=${version(readFileSync(`${name}.js`))}" defer></script>`;
const extras = { blog: extra('blog'), linux: extra('linux') };
// The 3D golfer, only for posts that have one: its parts in golf/src put together as one script
const golf = `/* Made by build.mjs from golf/src */\nconst GOLFER = '/golf/golfer.bin?v=${version(readFileSync('golf/golfer.bin'))}';\n${readdirSync('golf/src').sort().map((file) => readFileSync(`golf/src/${file}`, 'utf8')).join('\n')}`;
writeFileSync('golf/golf.js', golf);
const golfHead = `<style data-golf>${readFileSync('golf/golf.css', 'utf8')}</style>\n<script type="module" src="/golf/golf.js?v=${version(golf)}"></script>\n`;
const parts = readFileSync('main.js', 'utf8').split(/\n(?=\/\* -{10} )/);
const part = (title) => parts.find((text) => text.startsWith(`/* ---------- ${title}`)) ?? stop(`build.mjs could not find the part "${title}" in main.js`);
const background = [parts[0], ...['Faint light on the background grid', 'One clock for everything', 'Snakes that wander'].map(part)].join('\n');
const logo = take(/<svg width="0"[^]*?<\/svg>/);
const menu = take(/<header class="menu">[^]*?<\/header>/);
const footer = take(/<footer>[^]*?<\/footer>/);

const page = ({ title, about, path, type, main, draft, kind = 'blog' }) => `<!DOCTYPE html>
<html lang="en" data-mode="dim">
<head>
<meta charset="utf-8">
<title>zerix.net - ${title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${about}">
<meta name="theme-color" content="#1b1f28">
${draft ? '<meta name="robots" content="noindex">\n' : ''}<link rel="canonical" href="${SITE}${path}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${about}">
<meta property="og:type" content="${type}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/img/share.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/fonts/bricolage-v2.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="/favicon.png" type="image/png">
<link rel="alternate" type="application/rss+xml" title="zerix.net blog" href="/blog/feed.xml">
${pickFont}
<style>${styles}</style>
<script src="/${script}" defer></script>
${extras[kind]}
${main.includes('class="golf"') ? golfHead : ''}${take(/<!--[^\n]*-->\n<script type="speculationrules">[^\n]*/)}
</head>
<body>
<a class="skip" href="#start">Skip the menu</a>
${logo}
${menu.replace(` href="/${kind}/"`, ` href="/${kind}/" aria-current="page"`)}
${main}
${footer}
</body>
</html>
`;

/* ---------- Posts ---------- */
const markdown = new Marked({
	renderer: {
		// Pictures sit next to the posts. Their size goes in the page, so the text does not jump when they arrive.
		image({ href, title, text }) {
			let size = '';
			if (!/^(\/|\w+:)/.test(href)) {
				const file = `posts/${decodeURI(href)}`;
				try {
					const { width, height, orientation } = imageSize(readFileSync(file));
					const [w, h] = orientation >= 5 ? [height, width] : [width, height]; // a phone photo, turned on its side
					size = ` width="${w}" height="${h}"`;
				} catch (problem) {
					stop(`A post shows the picture ${file}, but it could not be read: ${problem.message}`);
				}
				href = `/posts/${href.replace(/^\.\//, '')}`;
			}
			return `<img src="${esc(href)}" alt="${esc(text)}"${title ? ` title="${esc(title)}"` : ''}${size} loading="lazy" decoding="async">`;
		},
	},
});

const read = (file) => {
	const text = readFileSync(`posts/${file}`, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
	const [top, head] = text.match(/^---\n([^]*?)\n---(?:\n|$)/) ?? stop(`posts/${file} has to start with a title and a date between two lines of ---. See posts/README.md.`);
	const facts = Object.fromEntries(head.split('\n').filter((l) => l.includes(':')).map((l) => {
		const [name, ...rest] = l.split(':');
		return [name.trim().toLowerCase(), rest.join(':').trim().replace(/^(["'])(.*)\1$/, '$2')];
	}));
	if (!facts.title) stop(`posts/${file} needs a title, like this: title: My first post`);
	const day = new Date(`${facts.date}T00:00Z`);
	if (!/^\d{4}-\d\d-\d\d$/.test(facts.date) || Number.isNaN(+day) || day.toISOString().slice(0, 10) !== facts.date) {
		stop(`posts/${file} needs a date, like this: date: 2026-12-31`);
	}
	const name = file.slice(0, -3).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
	if (!name) stop(`posts/${file} needs some letters or numbers in its file name, for its address`);
	const html = markdown.parse(text.slice(top.length));
	const opening = (html.match(/<p>([^]*?)<\/p>/)?.[1] ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
	return {
		file, name, day, html,
		draft: facts.draft === 'true',
		title: esc(facts.title),
		about: opening.length > 160 ? `${opening.slice(0, 160).replace(/\s\S*$/, '')}…` : opening,
		path: `/blog/${name}/`,
		time: `<time datetime="${facts.date}">${day.toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}</time>`,
	};
};
const posts = readdirSync('posts')
	.filter((file) => file.endsWith('.md') && file !== 'README.md')
	.map(read)
	.sort((a, b) => b.day - a.day || a.name.localeCompare(b.name));
for (const post of posts) {
	const twin = posts.find((other) => other !== post && other.name === post.name);
	if (twin) stop(`posts/${post.file} and posts/${twin.file} would get the same address. Rename one of them.`);
}

/* ---------- Write it all ---------- */
rmSync('blog', { recursive: true, force: true });
mkdirSync('blog');
for (const { name, title, about, path, time, html, draft } of posts) {
	mkdirSync(`blog/${name}`);
	writeFileSync(`blog/${name}/index.html`, page({
		title, about, path, draft, type: 'article',
		main: `<main class="blog post" id="start">
	<div class="sheet">
		<h1>${title}</h1>
		<a class="close flood" style="--i:9" href="/blog/" aria-label="Close"><svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m2 2 10 10M12 2 2 12"/></svg></a>
		<p class="when">${time}</p>
		<article>
${html}		</article>
	</div>
	<p class="go"><a href="/blog/">All posts</a></p>
</main>`,
	}));
}
// A draft has its page, to look at with its address, but nothing points to it
const listed = posts.filter((post) => !post.draft);
writeFileSync('blog/index.html', page({
	title: 'Blog', about: 'Ramblings by zerix.', path: '/blog/', type: 'website',
	main: `<main class="blog" id="start">
	<div class="list">
	<h1 class="unseen">Blog</h1>
	${listed.length ? `<ul class="posts">
${listed.map(({ title, about, path, time }) => `		<li><a class="card" href="${path}"><h2>${title}</h2>${about && `<p>${about}</p>`}<p class="when">${time}</p></a></li>`).join('\n')}
	</ul>` : '<p class="when">Nothing here yet.</p>'}
	<p class="go"><a href="/blog/feed.xml">RSS feed</a></p>
	</div>
</main>`,
}));
writeFileSync('blog/feed.xml', `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>zerix.net blog</title>
<link>${SITE}/blog/</link>
<description>Ramblings by zerix.</description>
<language>en</language>
<atom:link href="${SITE}/blog/feed.xml" rel="self" type="application/rss+xml"/>
${listed.map(({ title, path, day, html }) => `<item>
<title>${title}</title>
<link>${SITE}${path}</link>
<guid>${SITE}${path}</guid>
<pubDate>${day.toUTCString()}</pubDate>
<description>${esc(html.replace(/(src|href)="\//g, `$1="${SITE}/`))}</description>
</item>
`).join('')}</channel>
</rss>
`);
rmSync('linux', { recursive: true, force: true });
mkdirSync('linux');
writeFileSync('linux/index.html', page({ ...linux, path: '/linux/', type: 'website', kind: 'linux' }));
writeFileSync('404.html', `<!DOCTYPE html>
<html lang="en" data-mode="dim">
<head>
<meta charset="utf-8">
<title>Page not found, zerix.net</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preload" href="/fonts/bricolage-v2.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="/favicon.png" type="image/png">
<!-- Written by build.mjs, so make changes there -->
<script>
const pick = () => { ${pickFont.replace(/<\/?script>/g, '')} };
pick();
// Again when someone comes Back after picking something else. main.js says why the colors need more than that.
let rolled;
addEventListener("pagehide", () => { try { rolled = localStorage.rolled; } catch {} });
addEventListener("pageshow", (e) => {
	if (!e.persisted) return;
	try { if (localStorage.rolled !== rolled) sessionStorage.colors = localStorage.rolled; } catch {}
	pick();
});
</script>
<style>${looks}
:root { overflow-y: auto; transition: none; }
${grid.trim()}
body {
	box-sizing: border-box; margin: 0; min-height: 100svh; padding: 24px;
	display: grid; place-content: center; justify-items: center; gap: 20px;
	background:
		radial-gradient(60vmax 40vmax at 30% 40%, color-mix(in srgb, var(--g1) calc(var(--haze) * 18%), transparent), transparent),
		radial-gradient(60vmax 40vmax at 70% 60%, color-mix(in srgb, var(--g2) calc(var(--haze) * 19%), transparent), transparent),
		var(--bg);
	color: var(--ink); text-align: center;
}
h1 { margin: 0; font-size: clamp(2.1rem, 4.4vw, 3.4rem); font-weight: 650; line-height: 1.06; letter-spacing: -0.03em; text-shadow: var(--shade); }
a { padding: 12px 22px; border-radius: 12px; background: var(--ink); color: var(--bg); font-weight: 600; text-decoration: none; }
a:hover { background: color-mix(in srgb, var(--ink) 88%, var(--bg)); }
:focus-visible { outline: 2px solid var(--c1); outline-offset: 4px; }
</style>
</head>
<body>
<h1>There’s no page here</h1>
<a class="btn" href="/">Go to the home page</a>
<script>
${background.trim()}
for (const job of onPage) job();
</script>
</body>
</html>
`);
console.log(`Blog built: ${listed.length} post${listed.length === 1 ? '' : 's'}${posts.length > listed.length ? ` and ${posts.length - listed.length} draft${posts.length - listed.length === 1 ? '' : 's'}` : ''}.`);
