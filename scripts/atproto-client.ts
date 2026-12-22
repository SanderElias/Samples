export interface AtProtoBlobRef {
  $type: 'blob';
  ref: { $link: string };
  mimeType: string;
  size: number;
}

export interface AtProtoSession {
  did: string;
  handle: string;
  accessJwt: string;
}

interface ListedRecord<T> {
  uri: string;
  cid: string;
  value: T;
}

export interface AtProtoClient {
  readonly did: string;
  readonly handle: string;
  readonly pdsUrl: string;
  getRecord<T>(collection: string, rkey: string): Promise<T | undefined>;
  listAllRecords<T>(collection: string): Promise<Map<string, T>>;
  uploadBlob(data: Buffer, mimeType: string): Promise<AtProtoBlobRef>;
  putRecord(collection: string, rkey: string, record: object): Promise<void>;
}

/**
 * Resolves the authoritative PDS endpoint for a DID from plc.directory,
 * falling back to Bluesky's default entrypoint if the lookup fails.
 */
export async function resolvePdsEndpoint(did: string): Promise<string> {
  try {
    const res = await fetch(`https://plc.directory/${encodeURIComponent(did)}`);
    if (!res.ok) {
      return 'https://bsky.social';
    }
    const doc = (await res.json()) as {
      service?: { id?: string; type?: string; serviceEndpoint?: string }[];
    };
    const pds = doc.service?.find(
      svc =>
        svc.id === '#atproto_pds' || svc.type === 'AtprotoPersonalDataServer'
    );
    return pds?.serviceEndpoint
      ? pds.serviceEndpoint.replace(/\/+$/, '')
      : 'https://bsky.social';
  } catch {
    return 'https://bsky.social';
  }
}

export async function createAtProtoSession(
  pdsUrl: string,
  identifier: string,
  password: string
): Promise<AtProtoSession> {
  const res = await fetch(`${pdsUrl}/xrpc/com.atproto.server.createSession`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password })
  });

  if (!res.ok) {
    throw new Error(
      `ATProto login failed (${res.status}): ${await res.text()}`
    );
  }
  return (await res.json()) as AtProtoSession;
}

/**
 * Creates a lightweight authenticated ATProto repository client scoped to one
 * PDS session so callers never pass credentials or DIDs through every call.
 */
export function createAtProtoClient(
  pdsUrl: string,
  session: AtProtoSession
): AtProtoClient {
  const authHeader = { Authorization: `Bearer ${session.accessJwt}` };

  return {
    did: session.did,
    handle: session.handle,
    pdsUrl,

    async getRecord<T>(
      collection: string,
      rkey: string
    ): Promise<T | undefined> {
      const url = new URL(`${pdsUrl}/xrpc/com.atproto.repo.getRecord`);
      url.searchParams.set('repo', session.did);
      url.searchParams.set('collection', collection);
      url.searchParams.set('rkey', rkey);

      const res = await fetch(url);
      if (res.status === 400 || res.status === 404) {
        return undefined;
      }
      if (!res.ok) {
        throw new Error(
          `getRecord failed (${res.status}): ${await res.text()}`
        );
      }
      const json = (await res.json()) as { value: T };
      return json.value;
    },

    async listAllRecords<T>(collection: string): Promise<Map<string, T>> {
      const byRkey = new Map<string, T>();
      let cursor: string | undefined;

      do {
        const url = new URL(`${pdsUrl}/xrpc/com.atproto.repo.listRecords`);
        url.searchParams.set('repo', session.did);
        url.searchParams.set('collection', collection);
        url.searchParams.set('limit', '100');
        if (cursor) {
          url.searchParams.set('cursor', cursor);
        }

        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(
            `listRecords failed (${res.status}): ${await res.text()}`
          );
        }
        const json = (await res.json()) as {
          records: ListedRecord<T>[];
          cursor?: string;
        };
        for (const item of json.records ?? []) {
          const rkey = item.uri.split('/').pop();
          if (rkey) {
            byRkey.set(rkey, item.value);
          }
        }
        cursor = json.cursor;
      } while (cursor);

      return byRkey;
    },

    async uploadBlob(data: Buffer, mimeType: string): Promise<AtProtoBlobRef> {
      const res = await fetch(`${pdsUrl}/xrpc/com.atproto.repo.uploadBlob`, {
        method: 'POST',
        headers: { ...authHeader, 'Content-Type': mimeType },
        body: data
      });
      if (!res.ok) {
        throw new Error(
          `Blob upload failed (${res.status}): ${await res.text()}`
        );
      }
      const json = (await res.json()) as { blob: AtProtoBlobRef };
      return json.blob;
    },

    async putRecord(
      collection: string,
      rkey: string,
      record: object
    ): Promise<void> {
      const res = await fetch(`${pdsUrl}/xrpc/com.atproto.repo.putRecord`, {
        method: 'POST',
        headers: { ...authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo: session.did, collection, rkey, record })
      });
      if (!res.ok) {
        throw new Error(
          `putRecord ${collection}/${rkey} failed (${res.status}): ${await res.text()}`
        );
      }
    }
  };
}
