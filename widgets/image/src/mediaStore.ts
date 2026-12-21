/**
 * Files of the image widget that are too large or must keep moving (GIF and video). They are
 * kept in IndexedDB as blobs; the widget storage only holds their names and keys.
 */
const DB_NAME = 'edgestation-image-widget';
const STORE_NAME = 'blobs';

let opening: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
	opening ??= new Promise((resolve, reject) => {
		if (typeof indexedDB === 'undefined') {
			reject(new Error('IndexedDB is not available'));
			return;
		}
		const request = indexedDB.open(DB_NAME, 1);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error('Cannot open IndexedDB'));
	});
	return opening;
}

function request<T>(
	mode: IDBTransactionMode,
	act: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
	return database().then(
		(db) =>
			new Promise<T>((resolve, reject) => {
				const tx = db.transaction(STORE_NAME, mode);
				const result = act(tx.objectStore(STORE_NAME));
				result.onsuccess = () => resolve(result.result);
				result.onerror = () => reject(result.error ?? new Error('IndexedDB request failed'));
			})
	);
}

export async function putBlob(key: string, blob: Blob): Promise<void> {
	await request('readwrite', (store) => store.put(blob, key));
}

export function getBlob(key: string): Promise<Blob | undefined> {
	return request<Blob | undefined>(
		'readonly',
		(store) => store.get(key) as IDBRequest<Blob | undefined>
	);
}

export async function deleteBlobs(keys: string[]): Promise<void> {
	if (!keys.length) return;
	const db = await database();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		for (const key of keys) store.delete(key);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
		tx.onabort = () => reject(tx.error ?? new Error('IndexedDB delete aborted'));
	});
}

/** Removes stored files under `prefix` that `keep` does not name, for example of a removed card. */
export async function pruneBlobs(prefix: string, keep: Set<string>): Promise<void> {
	try {
		const keys = await request<IDBValidKey[]>('readonly', (store) => store.getAllKeys());
		const stale = keys.filter(
			(key): key is string =>
				typeof key === 'string' && key.startsWith(prefix) && !keep.has(key)
		);
		await deleteBlobs(stale);
	} catch {
		// Clearing leftovers is housekeeping; it must not keep the pictures from showing.
	}
}
