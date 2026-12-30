/* Sends what someone writes in the mail box on the site. Cloudflare Pages runs this for POST /send, and for nothing else.
   It needs three settings of the Pages project, under Settings > Variables and Secrets:
     MAIL_TOKEN    a Cloudflare API token that may only send email (as a secret)
     MAIL_ACCOUNT  the ID of the Cloudflare account
     MAIL_TO       where the messages go: an address that is confirmed in Cloudflare
   Without them it answers 503, and the box offers to open the visitor's own email program instead. */
// Its own subdomain, set up for sending in Cloudflare, so that the mail settings of zerix.net itself stay as they are
const FROM = { address: 'website@send.zerix.net', name: 'zerix.net' };
const PER_HOUR = 5; // messages from one visitor

const answer = (status, error, code) => Response.json(error ? { error, code } : { sent: true }, { status, headers: { 'Cache-Control': 'no-store' } });
const oneLine = (text, longest) => String(text ?? '').replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim().slice(0, longest);

export async function onRequestPost({ request, env }) {
	const missing = ['MAIL_TOKEN', 'MAIL_ACCOUNT', 'MAIL_TO'].filter((name) => !env[name]?.trim());
	if (missing.length) return answer(503, 'setup', missing);
	const [MAIL_TOKEN, MAIL_ACCOUNT, MAIL_TO] = [env.MAIL_TOKEN, env.MAIL_ACCOUNT, env.MAIL_TO].map((value) => value.trim()); // a space gets copied along easily
	// Only from a page of this site
	if (request.headers.get('Origin') !== new URL(request.url).origin) return answer(403, 'origin');

	let mail;
	try { mail = await request.json(); } catch { return answer(400, 'format'); }
	const from = oneLine(mail?.from, 150);
	const subject = oneLine(mail?.subject, 150);
	const text = String(mail?.text ?? '').replace(/\r\n?/g, '\n').trim();
	if (!from || !text) return answer(400, 'empty');
	if (text.length > 10_000) return answer(413, 'long');
	// Nobody sees this field, so only a robot fills it in. It gets to think that it worked.
	if (mail.website) return answer(200);

	// Counted per visitor in Cloudflare's cache, which forgets it by itself
	const visitor = encodeURIComponent(request.headers.get('CF-Connecting-IP') ?? '');
	const counter = new URL(`/send/count/${visitor}`, request.url).href;
	const count = Number(await (await caches.default.match(counter))?.text() ?? 0);
	if (count >= PER_HOUR) return answer(429, 'often');

	const address = from.match(/[^\s<>()",;:]+@[^\s<>()",;:@]+\.[^\s<>()",;:@.]{2,}/)?.[0];
	const name = from.replace(address ?? '', '').replace(/[<>()"]/g, '').trim();
	try {
		const reply = await fetch(`https://api.cloudflare.com/client/v4/accounts/${MAIL_ACCOUNT}/email/sending/send`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${MAIL_TOKEN}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({
				from: FROM,
				to: MAIL_TO,
				...(address && { reply_to: name ? { address, name } : address }), // so Reply goes to the visitor
				subject: subject || `Message from ${name || address}`,
				text: `${text}\n\n--\nFrom: ${from}\nSent from the contact box on zerix.net`,
			}),
		});
		const { success, errors, result } = await reply.json();
		// It also says "success" about a message that bounced
		if (!reply.ok || !success || result?.permanent_bounces?.length) {
			console.error('Not sent:', reply.status, JSON.stringify(errors));
			return answer(502, 'failed', errors?.[0]?.code ?? reply.status); // Cloudflare's number for what went wrong
		}
	} catch (error) {
		console.error('Not sent:', error.message);
		return answer(502, 'failed');
	}
	await caches.default.put(counter, new Response(String(count + 1), { headers: { 'Cache-Control': 'max-age=3600' } }));
	return answer(200);
}
