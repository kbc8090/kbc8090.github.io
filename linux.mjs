// What is on the Linux page. build.mjs puts it between the menu and the footer in linux/index.html.
// The code in the windows, their colors and the little drawings all come from the real configs on GitHub.
import { readFileSync } from 'node:fs';

const esc = (text) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const GITHUB = 'https://github.com/kbc8090';

/* ---------- Colored code, the way it looks in Neovim with the Kanagawa colors ---------- */
const comments = { c: /\/\*.*?\*\/|\/\/.*/, hash: /#.*/, lua: /--.*/, haskell: /--.*/ };
const words = /\b(?:static|const|int|char|float|local|alias|where|true|false|True|False|vim)\b/;
const paint = (line, language) => {
	const kinds = [['c', comments[language]], ['s', /"[^"]*"|'[^']*'/], ['w', words], ['f', /[\w.]+(?=\()|\b[A-Z_]{4,}\w*|\bShiftMask\b/], ['m', /\b\d[\d.]*\b/]];
	const any = new RegExp(kinds.map(([, { source }]) => `(${source})`).join('|'), 'g');
	let html = '', end = 0;
	for (const found of line.matchAll(any)) {
		const [kind] = kinds[found.slice(1).findIndex((group) => group !== undefined)];
		html += `${esc(line.slice(end, found.index))}<i class="${kind}">${esc(found[0])}</i>`;
		end = found.index + found[0].length;
	}
	return html + esc(line.slice(end));
};
// Relative line numbers, as set in options.lua: the line you are on shows its own number, the others how far away they are
const file = (first, text, language, on = 0) => text.replace(/^\n|\n$/g, '').split('\n')
	.map((line, i) => `<span class="line${i === on ? ' now' : ''}"><b>${i === on ? first + i : Math.abs(i - on)}</b>${language ? paint(line, language) : esc(line)}</span>`).join('');

/* ---------- config.h: each line is a button that does what the line says ---------- */
const keys = [
	['enter', '', 'Return', 'spawn', '{.v = termcmd }'],
	['d', '', 'd', 'spawn', '{.v = dmenucmd }'],
	['n', '', 'n', 'spawn', 'SHCMD("nitrogen")'],
	['S-n', 'S', 'n', 'spawn', 'SHCMD("nitrogen --set-zoom-fill --random")'],
	['q', '', 'q', 'killclient', '{0}'],
	['b', '', 'b', 'togglebar', '{0}'],
	['j', '', 'j', 'focusstackvis', '{.i = +1 }'],
	['k', '', 'k', 'focusstackvis', '{.i = -1 }'],
	['S-j', 'S', 'j', 'rotatestack', '{.i = +1 }'],
	['S-k', 'S', 'k', 'rotatestack', '{.i = -1 }'],
	['i', '', 'i', 'incnmaster', '{.i = +1 }'],
	['S-i', 'S', 'i', 'incnmaster', '{.i = -1 }'],
	['h', '', 'h', 'setmfact', '{.f = -0.025}'],
	[';', '', 'semicolon', 'setmfact', '{.f = +0.025}'],
	['v', '', 'v', 'zoom', '{0}'],
	['t', '', 't', 'setlayout', '{.v = &layouts[0]}'],
	['m', '', 'm', 'setlayout', '{.v = &layouts[1]}'],
	['u', '', 'u', 'setlayout', '{.v = &layouts[2]}'],
	['S- ', 'S', 'space', 'togglefloating', '{0}'],
	['f', '', 'f', 'togglefullscr', '{0}'],
	['-', '', 'minus', 'setgaps', '{.i = -3 }'],
	['=', '', 'equal', 'setgaps', '{.i = +3 }'],
	['S-=', 'S', 'equal', 'setgaps', '{.i = GAP_TOGGLE}'],
	['y', '', 'y', 'hide', '{0}'],
	['s', '', 's', 'show', '{0}'],
];
const TOP = 136; // where this part starts in the real file
const configLine = (html, i, key) => `<${key ? `button type="button" tabindex="-1" data-key="${key}"` : 'span'} class="line${i ? '' : ' now'}"><b>${i ? i : TOP}</b>${html}</${key ? 'button' : 'span'}>`;
const configH = [
	[paint('static const Key keys[] = {', 'c')],
	[paint(' /* modifier         key           function        argument */', 'c')],
	...keys.map(([key, shift, sym, job, arg]) => {
		const mod = shift ? 'MODKEY|ShiftMask,' : 'MODKEY,';
		return [` { ${paint(mod, 'c')}${' '.repeat(18 - mod.length)}<i class="s">XK_${sym}</i>,${' '.repeat(10 - sym.length)}<i class="f">${job}</i>,${' '.repeat(15 - job.length)}${paint(arg, 'c')} },`, key];
	}),
	...[1, 2, 3, 4].map((n) => [` <i class="f">TAGKEYS</i>(           <i class="s">XK_${n}</i>,         <i class="m">${n - 1}</i>)`, n]),
].map(([html, key], i) => configLine(html, i, key)).join('');

/* ---------- The terminal ---------- */
const artix = '<path d="M8 0 5.3 5.4l7.4 3.9zM4.7 6.6 0 16l11.6-5.8zM13.3 10.6 9.5 12.5 16 16z"/>';
const prompt = (where, command = '<i class="cursor"> </i>') => `<span class="ps"><i class="p1">┌</i><svg class="artix" viewBox="0 0 16 16" aria-hidden="true">${artix}</svg> <i class="p2">${where}</i>\n<i class="p1">└</i><svg class="arrows" viewBox="0 0 30 12" aria-hidden="true"><path d="m0 1 14 5-14 5 4-5z"/><path d="m8 1 14 5-14 5 4-5z"/><path d="m16 1 14 5-14 5 4-5z"/></svg> <i class="p3">${command}</i>\n</span>`;
const diff = `
diff --git a/config.def.h b/config.def.h
index fd77a07..09737d7 100644
--- a/config.def.h
+++ b/config.def.h
@@ -64,6 +64,8 @@ static Key keys[] = {
  { MODKEY,           XK_p,      spawn,       {.v = dmenucmd } },
  { MODKEY|ShiftMask, XK_Return, spawn,       {.v = termcmd } },
  { MODKEY,           XK_b,      togglebar,   {0} },
+ { MODKEY|ShiftMask, XK_j,      rotatestack, {.i = +1 } },
+ { MODKEY|ShiftMask, XK_k,      rotatestack, {.i = -1 } },
  { MODKEY,           XK_j,      focusstack,  {.i = +1 } },
  { MODKEY,           XK_k,      focusstack,  {.i = -1 } },`.slice(1).split('\n')
	.map((line) => line.match(/^\+ /) ? `<i class="add">${esc(line)}</i>` : line.match(/^@@/) ? `<i class="f">${esc(line)}</i>` : line.match(/^ /) ? esc(line) : `<i class="c">${esc(line)}</i>`).join('\n');
const terminal = `${prompt('~/dwm', 'bat -p patches/dwm-rotatestack-20161021-ab9571b.diff')}${diff}\n\n${prompt('~/dwm', 'ls patches/*.diff | wc -l')}26\n\n${prompt('~/dwm')}`;

/* ---------- The other files, as they are ---------- */
const notes = `
=== DWM Patches, Changes, and Documentation ===

Status Bar: DWMBlocks-Async
- Tried to create POSIX compliant scripts where I can and are as fast as I can manage to get them.  They use nawk(awk) for output since printf couldnt play nicely with dwmblocks.
- Volume script uses a pkill signal to update it, everything else runs on sane intervals

/// Patches & Notes \\\\\\
 - Actual Fullscreen - Fullscreens given window and hides anything behind it
 - Always Center - Always centers floating windows
 - Autostart - Adds autostart script to $HOME/.local/share/dwm/autostart.sh, kills dwmblocks then restarts it also
 - Awesomebar - Window Titles that act like the bar from AwesomeWM, fully mouse functionality
 - Bar Height - This has been moved to the new DPI scaling method of using fontheight + x
 - Bottomstack Layout - Integrated with pertag and gaps
 - Colorbar - Added more colors and new color for active tags
 - Cycle Layouts - Cycle layouts with Button 1/3 on layout symbol or keybinds
 - Dmenumatchtop - Dmenu follows the topbar/bottombar position (should be a default option)
 - Focus on Click - Uses mouse clicks instead of sloppy focus on cursor entry/exit.  Did this one manually and kept code but commented it out. Sloppy focus is anti-suckless anyway imo.`;
const xmonad = `
-- The layout hook
myLayoutHook = avoidStruts $ mouseResize $ windowArrange
               $ mkToggle (NBFULL ?? NOBORDERS ?? EOT) myDefaultLayout
             where
               -- I've commented out the layouts I don't use.
               myDefaultLayout =     tiled
                                -- ||| magnify
                                 ||| smartBorders monocle
                                 -- ||| floats
                                 -- ||| smartBorders tabs
                                 -- ||| grid
                                 -- ||| spirals
                                 -- ||| threeCol
                                 -- ||| threeRow`;
const qtile = `
layouts = [
    layout.MonadTall(margin=6, border_width=2, border_focus="#82dbff", border_normal="#4c566a"),
    # layout.TreeTab(margin=6, border_width=2, border_focus="#ffb26b", border_normal="#4c566a"),
    #layout.MonadWide(margin=8, border_width=3, border_focus="#0099ff", border_normal="#4c566a"),
    #layout.Matrix(**layout_theme),
    #layout.Bsp(**layout_theme),
    #layout.Floating(fullscreen_border_width=0, max_border_width=1, border_width=1),
    #layout.RatioTile(**layout_theme),
    layout.Max()
]

# COLORS FOR THE BAR

def init_colors():
    return [["#3c4457", "#3c4457"], # color 0`;
const awesome = `
awful.layout.suit.tile.left.mirror = true
awful.layout.layouts = {
  awful.layout.suit.tile,
  -- awful.layout.suit.floating,
  -- awful.layout.suit.tile.left,
  awful.layout.suit.tile.bottom,
  awful.layout.suit.max,
  -- awful.layout.suit.tile.top,
  -- awful.layout.suit.fair,
  -- awful.layout.suit.fair.horizontal,
  -- awful.layout.suit.spiral,
  -- awful.layout.suit.spiral.dwindle,
  -- awful.layout.suit.max.fullscreen,
  -- awful.layout.suit.magnifier,
  -- awful.layout.suit.corner.nw,`;
const spectrwm = `
workspace_limit         = 6
focus_mode              = default
focus_close             = previous
focus_close_wrap        = 1
focus_default           = last
spawn_position          = next
workspace_clamp         = 1
warp_focus              = 1
warp_pointer            = 1

# Window Decoration
border_width            = 2
color_focus             = rgb:ff/b2/6b
#color_focus_maximized  = yellow
color_unfocus           = rgb:3d/3d/40`;
const nvim = `
o.encoding = 'utf-8'
o.fileencoding = 'utf-8'
o.autoindent = true
o.smartindent = true
o.confirm = true
o.hlsearch = true
o.showcmd = true
o.cmdheight = 0
o.scrolloff = 4
o.laststatus = 0
o.termguicolors = true
o.tabstop = 3
o.shiftwidth = 2
o.softtabstop = 3
o.expandtab = true
o.scrolloff = 3
o.cursorline = true
o.title = true
o.termguicolors = true
o.mouse = 'a'
o.updatetime = 140
o.splitright = true
o.splitbelow = true
o.number = true
o.wildmode = "longest:full,full"
o.relativenumber = true
o.ignorecase = true
o.smartcase = true
o.backup = false
o.pumblend = 10`;
const fish = `
alias ls='eza -a --group-directories-first --icons --color=always'
alias ll='eza -alh --group-directories-first --git --icons --color=always'
alias vim='$EDITOR'
alias btop='btop -lc'
alias v='$EDITOR'
alias neovim='nvim'
alias df='df -h'
alias shutdown='shutdown now'
# alias vimrc='nvim $HOME/.config/nvim/'
alias packagesizes="expac -H M '%m\\t%n' | sort -h"
alias sx='startx'
alias grep='rg -S'
alias rg='rg -S'
alias fd='fd -H'
alias bat='bat --theme="base16-256"'
alias du='du -h'`;
const xmobar = `
Config {
    font = "JetBrains Mono Bold 10",
    additionalFonts = ["FontAwesome Regular 10","CaskaydiaCove Nerd Font Medium 10","JoyPixels Regular 8"]
--   , bgColor          = "#2F343F"
   , bgColor          = "#1b1e2b"
   , fgColor          = "White"
   , position         = TopSize C 100 23
   , textOffset       = -1
   , border           = BottomB
   , borderColor      = "#000000"
   , borderWidth      = 0
   , iconOffset       = -15
   , alpha            = 255
   , lowerOnStart     = True`;

/* ---------- The windows, by tag. The first one of a tag is the big one. ---------- */
const picture = (name, widths, height, sizes, alt, more = '') => `<picture><source type="image/avif" srcset="${widths.map((w) => `/img/${name}-${w}.avif ${w}w`).join(', ')}" sizes="${sizes}"><img src="/img/${name}-${widths[1]}.webp" srcset="${widths.map((w) => `/img/${name}-${w}.webp ${w}w`).join(', ')}" sizes="${sizes}" width="1920" height="${height}" alt="${alt}"${more}></picture>`;
const win = (tag, name, title, inside, more = '') => `<section class="win${more ? ` ${more}` : ''}" data-name="${name}" data-tag="${tag}" data-title="${esc(title)}" aria-label="${esc(title)}"${tag > 1 ? ' hidden' : ''}>${inside}</section>`;
const text = (html, kind = 'file') => `<pre class="${kind}">${html}</pre>`;
const windows = [
	win(1, 'dwm', 'config.h - NVIM', text(configH)),
	win(1, 'patches', 'kbc@artix: ~/dwm', text(terminal, 'term')),
	win(1, 'notes', 'dwmdocs.txt - NVIM', text(file(1, notes), 'file wrap')),
	win(2, 'xmonad', 'xmonad.hs - NVIM', text(file(180, xmonad, 'haskell', 1))),
	win(2, 'qtile', 'config.py - NVIM', text(file(293, qtile, 'hash', 1))),
	win(2, 'awesome', 'rc.lua - NVIM', text(file(117, awesome, 'lua', 2))),
	win(2, 'spectrwm', '.spectrwm.conf - NVIM', text(file(5, spectrwm, 'hash'))),
	win(3, 'nvim', 'options.lua - NVIM', text(file(4, nvim, 'lua', 23))),
	win(3, 'fish', 'config.fish - NVIM', text(file(47, fish, 'hash', 2))),
	win(3, 'xmobar', 'xmobarrc - NVIM', text(file(4, xmobar, 'haskell', 4))),
	win(4, 'viewnior', 'ss2.png - Viewnior', picture('dwm', [560, 1120, 1920], 1080, '(max-width: 760px) 320px, 690px', 'The real thing: a terminal and the right-click menu on my dwm desktop', ' loading="lazy" decoding="async" draggable="false"'), 'float'),
].join('\n\t\t\t');
// Not open at the start, so the small pictures are only fetched once you open it
const blank = win(1, 'st', 'kbc@artix: ~', text(prompt('~'), 'term'));
const walls = ['aurora', 'drape', 'facets', 'fractal', 'hexagons', 'ice', 'mesh', 'mountains', 'nebula', 'petals', 'planet']; // in img/walls
const button = (key, label) => `<button type="button" tabindex="-1" data-key="${key}">${label}</button>`;
const nitrogen = win(0, 'nitrogen', 'Nitrogen', `<div class="papers">${walls.map((name) => `<button type="button" tabindex="-1" data-wall="${name}" title="${name}" aria-label="${name}"><picture><source type="image/avif" srcset="/img/walls/${name}-280.avif"><img src="/img/walls/${name}-280.webp" width="280" height="154" alt="" draggable="false"></picture></button>`).join('')}</div>
			<div class="picked">${button('S-n', 'Random')}<span></span>${button('apply', 'Apply')}</div>
			<div class="unsaved" role="alertdialog" aria-label="Not applied yet"><p>You previewed an image without applying it, apply?</p>${button('stay', 'Cancel')}${button('no', 'No')}${button('yes', 'Yes')}</div>`, 'float');
// The part of linux.js that brings back the wallpaper you applied. In the page itself it runs before another one is drawn.
const [restore] = readFileSync('linux.js', 'utf8').match(/^function hang[^]*?^}\nfunction restore[^]*?^}\n/m);

/* ---------- The bar ---------- */
const icon = (inside, box = 16) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${inside}</svg>`;
const blocks = [
	['weather', '#e46876', icon('<circle cx="6" cy="5.6" r="3.2" fill="#ffd35c"/><path d="M4.6 13.6a2.9 2.9 0 0 1 .2-5.8 3.9 3.9 0 0 1 7.4 1 2.4 2.4 0 0 1-.3 4.8z" fill="#fff"/>'), '74°F'],
	['updates', '#ffa066', icon('<path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 2.8 4 4.2H9.4v4H6.6V8H4z"/>'), '40 Updates'],
	['volume', '#7fb4ca', icon('<path d="M1 5.6v4.8h2.8L8 14V2L3.8 5.6zM10 5.2v5.6a3.2 3.2 0 0 0 0-5.6ZM10 1.9v1.7a4.7 4.7 0 0 1 0 8.8v1.7a6.3 6.3 0 0 0 0-12.2Z"/>'), '100%'],
	['kernel', '#957fb8', icon(artix), '6.10.3'],
	['memory', '#98bb6c', icon('<path d="M5 1v2H3v2H1v1.5h2v3H1V11h2v2h2v2h1.5v-2h3v2H11v-2h2v-2h2V9.5h-2v-3h2V5h-2V3h-2V1H9.5v2h-3V1zm0 4h6v6H5zm1.5 1.5v3h3v-3z" fill-rule="evenodd"/>'), '474M'],
	['time', '#a3d4d5', icon('<path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.7a5.3 5.3 0 1 1 0 10.6A5.3 5.3 0 0 1 8 2.7ZM7.2 4.5v4.2h3.6V7.2H8.7V4.5z" fill-rule="evenodd"/>'), '<span class="clock">Wed, Aug 28 08:33AM</span>'],
];
const tag = (n) => `<button type="button" tabindex="-1" data-tag="${n}" aria-label="Tag ${n}"${n < 5 ? ` class="taken${n === 1 ? ' on' : ''}"` : ''}>${n}</button>`;
const symbols = [
	'<path d="M1 2h6.5v12H1zM8.5 2H15v5.5H8.5zM8.5 8.5H15V14H8.5z"/>',
	'<path d="M1 2h14v12H1z"/>',
	'<path d="M1 2h14v5.5H1zM1 8.5h6.5V14H1zM8.5 8.5H15V14H8.5z"/>',
].map((shape) => icon(shape)).join('');

/* ---------- Small drawings of the others, with the colors, gaps and layouts from their configs ---------- */
const draw = ({ bar, tags, on, square, pieces, gap, focus, rest, ink }) => {
	const [W, H, TOP_BAR] = [264, 148, 13];
	const box = (x, y, w, h, line) => `<rect x="${x + 0.75}" y="${y + 0.75}" width="${w - 1.5}" height="${h - 1.5}" rx="3" fill="#0f1119cc" stroke="${line}" stroke-width="1.5"/>`;
	const lines = (x, y, widths) => widths.map((w, i) => w && `<rect x="${x + 7}" y="${y + 8 + i * 7}" width="${w}" height="2.5" rx="1.25" fill="${ink[i % ink.length]}" opacity="0.75"/>`).join('');
	const half = (W - gap) / 2;
	const [y, h] = [TOP_BAR + gap, H - TOP_BAR - gap * 2];
	const right = pieces.reduceRight(({ html, x }, [width, color, text]) => ({
		x: x - width - 1.5,
		html: html + (text ? `<rect x="${x - width}" y="5.5" width="${width - 5}" height="2.5" rx="1.25" fill="${color}"/>` : `<rect x="${x - width}" width="${width}" height="${TOP_BAR}" fill="${color}"/>`),
	}), { html: '', x: W }).html;
	return `<svg class="sketch" viewBox="0 0 ${W} ${H}" aria-hidden="true"><rect width="${W}" height="${H}" fill="url(#sky)"/><rect width="${W}" height="${TOP_BAR}" fill="${bar}"/>${
		Array.from({ length: tags }, (_, i) => `${i === 0 && square ? `<rect width="11" height="${TOP_BAR}" fill="${on}"/>` : ''}<circle cx="${5.5 + i * 11}" cy="6.5" r="1.9" fill="${i ? '#8d93ad' : square ? bar : on}"/>`).join('')}${right}${
		box(gap, y, half - gap, h, focus)}${lines(gap, y, [52, 78, 40, 0, 66, 84, 30, 58, 0, 46, 70])}${
		box(half + gap, y, half - gap, (h - gap) / 2, rest)}${lines(half + gap, y, [44, 70, 26, 60])}${
		box(half + gap, y + (h + gap) / 2, half - gap, (h - gap) / 2, rest)}${lines(half + gap, y + (h + gap) / 2, [64, 32, 80, 50])}</svg>`;
};
const others = [
	{
		name: 'xmonad', path: 'xmonad', about: 'Written in Haskell, and set up in Haskell too. Two layouts, with xmobar on top.',
		look: { bar: '#1b1e2b', tags: 7, on: '#82aaff', pieces: [[34, '#ffb26b', 1], [30, '#82aaff', 1], [40, '#fff', 1], [30, '#ffb26b', 1]], gap: 4, focus: '#82dbff', rest: '#383c45', ink: ['#c387ea', '#82aaff', '#a8b4ff', '#b7e07c'] },
	},
	{
		name: 'Qtile', path: 'qtile', about: 'All Python, down to each widget in the bar.',
		look: { bar: '#24283b', tags: 7, on: '#0099ff', pieces: [[24, '#ffb26b'], [28, '#82dbff'], [22, '#82aaff'], [18, '#f07178'], [34, '#c3e88d']], gap: 6, focus: '#82dbff', rest: '#4c566a', ink: ['#ffb26b', '#b7e07c', '#719eff', '#c0c5ce'] },
	},
	{
		name: 'awesome', path: 'awesomewm', about: 'Lua, and the one whose window titles my dwm copies.',
		look: { bar: '#24283b', tags: 7, on: '#548bff', square: true, pieces: [[52, '#c387ea'], [22, '#f07178'], [16, '#ffb26b'], [16, '#719eff'], [16, '#c387ea'], [16, '#b7e07c'], [28, '#82dbff']], gap: 5, focus: '#82dbff', rest: '#404661', ink: ['#719eff', '#c387ea', '#ffb26b', '#a8b4ff'] },
	},
	{
		name: 'spectrwm', path: 'spectrwm', about: 'No code to write, just one text file and a script that feeds the bar.',
		look: { bar: '#1b1e2b', tags: 6, on: '#7193ff', square: true, pieces: [[22, '#ffb26b', 1], [30, '#c387ea', 1], [34, '#7193ff', 1], [26, '#b7e07c', 1], [36, '#82dbff', 1]], gap: 6, focus: '#ffb26b', rest: '#3d3d40', ink: ['#ffb26b', '#a8b4ff', '#82dbff', '#a8b4ff'] },
	},
];
const rest = [
	['dwmblocks', 'dwmblocks-async', 'Runs the colored blocks in the bar. Each one is a small shell script with its own timer.'],
	['st', 'stnew', 'The terminal. A little see-through, and it draws box lines itself so they always join up.'],
	['dmenu', 'dmenu', 'DistroTube’s build of the launcher, with fuzzy search. The desktop above has a small one.'],
	['Neovim', 'nvim', 'Set up in Lua, with twenty color schemes to choose from. Kanagawa is the one that’s on.'],
	['xmobar', 'xmobar', 'The bar that goes with xmonad, with its own scripts for volume, memory and updates.'],
	['dotfiles', 'dotfiles', 'Everything else: fish, kitty, Alacritty, picom, starship, dunst and jgmenu.'],
];

const changes = [
	['The bar', [
		'Every window has its title there, like in awesome. Click one to focus or hide it, middle-click to close it, or scroll through them all.',
		'Status blocks in color, next to a tray that finally lines up with them.',
		'The icon of each window beside its title.',
		'One black pixel along the bottom, tray included.',
	]],
	['Tags', [
		'Each tag remembers its own layout, gaps, borders and split.',
		'Mod+Tab goes to the next tag that has something on it.',
		'Scroll over the tags to go through them, or send a window one over.',
		'Tags in use have a color of their own.',
	]],
	['Windows', [
		'A layout with the main window on top.',
		'Gaps you can grow, shrink or switch off.',
		'Drag a tile onto another one to move it there, or drag the split.',
		'Floating windows open in the middle, with a border in another color.',
		'Focus follows clicks, not the pointer.',
	]],
	['Underneath', [
		'Mod+Shift+R restarts dwm, and every window stays on its tag.',
		'Resizing a window no longer stops at 60 frames per second.',
		'One key closes everything but the window you are in.',
		'Quitting asks first, through dmenu.',
	]],
];

const chips = [
	['j', 'J', 'Next window'],
	['S-j', 'Shift J', 'Rotate'],
	['v', 'V', 'Main spot'],
	['t', 'T', 'Side by side'],
	['u', 'U', 'Main on top'],
	['m', 'M', 'One at a time'],
	['S-=', 'Shift =', 'Gaps'],
	['enter', 'Enter', 'Terminal'],
	['d', 'D', 'Launcher'],
	['n', 'N', 'Wallpaper'],
	['q', 'Q', 'Close'],
	['reboot', '', 'Start over'],
	['whole', '', 'Full view'],
];

// What the mouse does, by where it is
const mouse = [
	['titles', 'Window titles', [['Click', 'to go to it, again to hide it'], ['Middle-click', 'to close it'], ['Scroll', 'to go through them'], ['Right-click', 'for the menu']]],
	['tags', 'Tags', [['Click', 'to go there'], ['Right-click', 'to see both at once'], ['Scroll', 'for the next one'], ['Shift-click', 'to send the window there']]],
	['windows', 'Windows', [['Drag', 'to give it another place'], ['Right-drag', 'to resize it'], ['Middle-click', 'to let it float'], ['Drag the gap', 'to share out the room']]],
	['other', 'Layout icon and wallpaper', [['Click', 'the icon for the next layout'], ['Right-click', 'it for the one before'], ['Right-click', 'the wallpaper for the menu']]],
];

// Both once more, short, on the two sides of the desktop while you use it. Here with every key;
// a dash is a range, and those are not buttons.
const flapKeys = [
	[['Next, previous', 'j', 'k'], ['Move along', 'S-j', 'S-k'], ['Main spot', 'v'], ['Float', 'S- '], ['Fill the screen', 'f'], ['Hide, show', 'y', 's'], ['Close', 'q']],
	[['Side by side', 't'], ['Main on top', 'u'], ['One at a time', 'm'], ['Move split', 'h', ';'], ['Main windows', 'i', 'S-i'], ['Gap size', '-', '='], ['Gaps on, off', 'S-=']],
	[['Go to a tag', '1-7'], ['Send window', 'S-1-7']],
	[['Terminal', 'enter'], ['Launcher', 'd'], ['Wallpaper', 'n'], ['Random Wallpaper', 'S-n'], ['Bar on, off', 'b']],
];
const flapMouse = [
	['titles', 'Window titles', [['Go to it, or hide it', 'Click'], ['Close it', 'Middle-click'], ['Go through them', 'Scroll'], ['Menu', 'Right-click']]],
	['tags', 'Tags', [['Go there', 'Click'], ['See both', 'Right-click'], ['Next one', 'Scroll'], ['Send window', 'Shift-click']]],
	['windows', 'Windows', [['Move', 'Drag'], ['Resize', 'Right-drag'], ['Float', 'Middle-click'], ['Move split', 'Drag the gap']]],
	['other', 'Layout icon', [['Next one', 'Click'], ['One before', 'Right-click']]],
	['wall', 'Wallpaper', [['Menu', 'Right-click']]],
];
const capOf = (key) => {
	const plain = key.replace('S-', '');
	const range = plain.length === 3 && plain[1] === '-';
	const cap = { ' ': 'Space', enter: 'Enter', '-': '\u2212' }[plain] ?? (range ? plain.replace('-', '\u2013') : plain.toUpperCase());
	const lit = range && Array.from({ length: plain[2] - plain[0] + 1 }, (_, i) => `${key.startsWith('S-') ? 'S-' : ''}${+plain[0] + i}`).join(' ');
	return range ? `<b data-lit="${lit}">${cap}</b>` : `<button type="button" tabindex="-1" data-key="${key}">${cap}</button>`;
};
const flapRow = ([does, ...on]) => `<p><span>${does}</span>${on.map((key, i) => `${key.startsWith('S-') && !on[i - 1]?.startsWith('S-') ? '<i>Shift</i>' : ''}${capOf(key)}`).join('')}</p>`;
const flaps = `<div class="flap"><div><h3><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="1.500" y="5" width="21" height="14" rx="3"/><path d="M6 9.500h.01M10 9.500h.01M14 9.500h.01M18 9.500h.01M6 14.500h.01M10 14.500h4M18 14.500h.01"/></svg>Keyboard actions</h3>${flapKeys.map((group) => `<div>${group.map(flapRow).join('')}</div>`).join('')}</div></div>
			<div class="flap"><div><h3><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="5.500" y="2" width="13" height="20" rx="6.500"/><path d="M12 6.500v3.500"/></svg>Mouse actions</h3>${flapMouse.map(([place, name, actions]) => `<div data-on="${place}"><h4>${name}</h4>${actions.map(([does, what]) => `<p><span>${does}</span><em>${what}</em></p>`).join('')}</div>`).join('')}</div></div>`;

export const linux = {
	title: 'Linux',
	about: 'My dwm as a small working copy to try in the browser, plus configs for xmonad, Qtile, awesome, spectrwm and Neovim.',
	main: `<main class="linux" id="start">
	<section class="intro">
		<h1>dwm, the way I like it</h1>
		<p>A tiny window manager for Linux, and the one I put the most work into. This is a working copy of mine.</p>
		<div class="hero">
			<button class="demo" type="button" tabindex="-1" aria-hidden="true">Interactive demo<svg viewBox="0 0 26 24"><path d="M2 3c9-1 15 4 16 17M12 15l6 6 6-7"/></svg></button>
			${flaps}
			<div class="desk" tabindex="0" role="application" aria-label="A small working copy of my dwm desktop. Press J for the next window, T, U or M for a layout and 1 to 7 for a tag.">
				<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="in-terminal" viewBox="0 0 16 16"><rect width="16" height="16" rx="2" fill="#2e4a5c"/><path d="m3 3.5 3 2.5-3 2.5M7.500 9H12" fill="none" stroke="#e8f4fa" stroke-width="1.4"/></symbol><symbol id="in-nitrogen" viewBox="0 0 16 16"><g fill="#4a7fc1"><circle cx="8" cy="4.6" r="4.6"/><circle cx="8" cy="11.4" r="4.6"/><circle cx="4.6" cy="8" r="4.6"/><circle cx="11.4" cy="8" r="4.6"/></g><path d="m2.5 2.5 11 11M13.5 2.5l-11 11" stroke="#f3f7fb" stroke-width="1.7" stroke-linecap="round"/></symbol><symbol id="in-viewer" viewBox="0 0 16 16"><rect width="16" height="16" rx="2" fill="#e8eef2"/><path d="m1.5 13 4-6 3 3.5 2-2 4 4.5z" fill="#5b9a68"/><circle cx="11" cy="5" r="1.6" fill="#ffa066"/></symbol></svg>
				<div class="bar">
					<div class="tags">${[1, 2, 3, 4, 5, 6, 7].map(tag).join('')}</div>
					<button class="symbol" type="button" tabindex="-1" data-layout="0" aria-label="Next layout">${symbols}<span></span></button>
					<div class="titles"></div>
					<div class="status" aria-hidden="true">${blocks.map(([name, color, drawing, words]) => `<span class="${name}" style="background:${color}">${drawing}${words}</span>`).join('')}</div>
					<div class="dmenu" hidden><input type="text" aria-label="Run a program" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="20"><div class="found"></div></div>
				</div>
				<div class="area">
			${picture('walls/planet', [720, 1120, 1920], 1058, '(max-width: 760px) 480px, (max-width: 1160px) 96vw, 1112px', '', ' class="wall" draggable="false"')}
			<template>${blank}${nitrogen}</template>
			<script>${restore}restore(document.querySelector('.desk'));</script>
			${windows}
			<i class="split" hidden></i>
			<div class="jgmenu" hidden></div>
				</div>
				<button class="grow" type="button" tabindex="-1" data-key="whole" title="Full view" aria-label="Full view"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2H14v4.5M6.5 14H2V9.5M14 2 9.5 6.5M2 14l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><span>Esc</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M14 6.5H9.5V2M2 9.5h4.5V14M9.5 6.5 14 2M6.5 9.5 2 14" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
			</div>
			<button class="hint" type="button" tabindex="-1" data-key="whole" aria-hidden="true"><span>Full view</span><svg viewBox="0 0 26 24"><path d="M2 3c9-1 15 4 16 17M12 15l6 6 6-7"/></svg></button>
		</div>
		<div class="keys">${chips.map(([key, cap, does]) => `<button type="button" data-key="${key}">${cap && `<kbd>${cap}</kbd>`}${does}</button>`).join('')}</div>
		<dl class="mouse">${mouse.map(([place, name, actions]) => `<div data-on="${place}"><dt>${name}</dt>${actions.map(([what, does]) => `<dd><b>${what}</b> ${does}</dd>`).join('')}</div>`).join('')}</dl>
		<p class="unseen said" aria-live="polite"></p>
	</section>

	<section>
		<h2>What I changed</h2>
		<p class="lead">26 patches, and plenty more edited by hand.</p>
		<div class="changes">
${changes.map(([title, items]) => `			<div><h3>${title}</h3><ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul></div>`).join('\n')}
			<p class="go"><a href="${GITHUB}/dwm">View the source</a> <a href="${GITHUB}/dwm/blob/master/dwmdocs.txt">Read all my notes</a></p>
		</div>
	</section>

	<section>
		<h2>The real one</h2>
		<p class="lead">My desktop on August 28, 2024, running Artix.</p>
		<div class="shots">
			<a href="${GITHUB}/dwm/blob/master/ss2.png">${picture('dwm', [560, 1120, 1920], 1080, '(max-width: 760px) calc(100vw - 48px), 549px', 'A terminal with a list of files, and the menu that opens with a right click', ' loading="lazy" decoding="async"')}</a>
			<a href="${GITHUB}/dwm/blob/master/ss.png"><picture><source type="image/avif" srcset="/img/dwm-bar.avif"><img src="/img/dwm-bar.webp" width="610" height="343" alt="The colored status blocks at the end of the bar, up close" loading="lazy" decoding="async"></picture></a>
		</div>
	</section>

	<section>
		<h2>Four more window managers</h2>
		<p class="lead">I haven’t been on Linux in a while, so these stay as they are. Take whatever is useful.</p>
		<svg width="0" height="0" style="position:absolute" aria-hidden="true"><linearGradient id="sky" x2="0.5" y2="1"><stop stop-color="#1d3a4a"/><stop offset="0.55" stop-color="#6b3f56"/><stop offset="1" stop-color="#2c6b6d"/></linearGradient></svg>
		<div class="cards">
${others.map(({ name, path, about, look }) => `			<a class="card" href="${GITHUB}/${path}">${draw(look)}<h3>${name}</h3><p>${about}</p></a>`).join('\n')}
		</div>
	</section>

	<section>
		<h2>And around them</h2>
		<ul class="tools">
${rest.map(([name, path, about]) => `			<li class="go"><a href="${GITHUB}/${path}">${name}</a><p>${about}</p></li>`).join('\n')}
		</ul>
	</section>
</main>`,
};
