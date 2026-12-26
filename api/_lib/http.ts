export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
	});
}

export function fail(status: number, error: string) {
	return json({ error }, status);
}

export async function readJson<T>(request: Request): Promise<Partial<T>> {
	try {
		return (await request.json()) as Partial<T>;
	} catch {
		return {};
	}
}

/**
 * Let work carry on once the response is sent. On Vercel this needs waitUntil, which is read the same way the
 * @vercel/functions package reads it. Anywhere else the work simply runs.
 */
export function afterResponse(work: Promise<unknown>) {
	const settled = work.catch((err) => console.error(err));
	const vercel = (globalThis as Record<symbol, unknown>)[Symbol.for('@vercel/request-context')] as
		| { get?: () => { waitUntil?: (work: Promise<unknown>) => void } | undefined }
		| undefined;
	vercel?.get?.()?.waitUntil?.(settled);
}

export const isSuiAddress = (v: unknown): v is string => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v);
