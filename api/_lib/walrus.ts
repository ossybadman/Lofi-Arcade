/** Store a blob through a Walrus HTTP publisher. Returns the blob id. */
export async function putBlob(publisher: string, epochs: number, body: string): Promise<string> {
	if (!publisher) throw new Error('WALRUS_PUBLISHER is not set');
	const res = await fetch(`${publisher}/v1/blobs?epochs=${epochs}`, {
		method: 'PUT',
		headers: { 'content-type': 'application/octet-stream' },
		body,
	});
	if (!res.ok) throw new Error(`Walrus publisher returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
	const data = (await res.json()) as {
		newlyCreated?: { blobObject?: { blobId?: string } };
		alreadyCertified?: { blobId?: string };
	};
	const id = data.newlyCreated?.blobObject?.blobId ?? data.alreadyCertified?.blobId;
	if (!id) throw new Error('Walrus publisher did not return a blob id');
	return id;
}

/** Read a JSON blob through a Walrus aggregator. Returns null when the blob no longer exists. */
export async function getBlobJson<T>(aggregator: string, blobId: string): Promise<T | null> {
	const res = await fetch(`${aggregator}/v1/blobs/${encodeURIComponent(blobId)}`);
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`Walrus aggregator returned ${res.status}`);
	return (await res.json()) as T;
}
