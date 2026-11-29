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

export const isSuiAddress = (v: unknown): v is string => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v);
