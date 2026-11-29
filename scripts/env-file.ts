import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export const ENV_FILE = '.env.local';

export function readEnvFile(path = ENV_FILE): Record<string, string> {
	if (!existsSync(path)) return {};
	const out: Record<string, string> = {};
	for (const line of readFileSync(path, 'utf8').split('\n')) {
		const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
		if (m) out[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
	}
	return out;
}

/** Add or replace keys in .env.local without touching other lines. */
export function updateEnvFile(values: Record<string, string>, path = ENV_FILE) {
	const lines = existsSync(path) ? readFileSync(path, 'utf8').split('\n') : [];
	const pending = new Map(Object.entries(values));
	const next = lines.map((line) => {
		const m = line.match(/^\s*([A-Z0-9_]+)\s*=/);
		if (m && pending.has(m[1])) {
			const v = pending.get(m[1])!;
			pending.delete(m[1]);
			return `${m[1]}=${v}`;
		}
		return line;
	});
	for (const [k, v] of pending) next.push(`${k}=${v}`);
	writeFileSync(path, next.filter((l, i, a) => !(l === '' && i === a.length - 1)).join('\n') + '\n', { mode: 0o600 });
}

/** Merge process.env over .env.local so scripts work locally and in CI. */
export function config() {
	return { ...readEnvFile(), ...process.env } as Record<string, string | undefined>;
}
