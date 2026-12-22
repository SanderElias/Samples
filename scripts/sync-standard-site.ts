import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import {
  type AtProtoBlobRef,
  buildDocumentRecord,
  buildPublicationRecord,
  DOCUMENT_COLLECTION,
  type DocumentRecord,
  getDocumentRkey,
  isPublishedBlogArticle,
  markdownToPlainText,
  PUBLICATION_AT_URI,
  PUBLICATION_COLLECTION,
  PUBLICATION_RKEY,
  type PublicationRecord,
  STANDARD_SITE_DID,
  STANDARD_SITE_HANDLE,
  type StandardSiteArticle
} from './standard-site.ts';

const MAX_COVER_IMAGE_BYTES = 1_000_000;

interface AtProtoSession {
  did: string;
  handle: string;
  accessJwt: string;
}

interface ListedRecord<T> {
  uri: string;
  cid: string;
  value: T;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function resolvePdsEndpoint(did: string): Promise<string> {
  try {
    const res = await fetch(`https://plc.directory/${encodeURIComponent(did)}`);
    if (res.ok) {
      const doc = (await res.json()) as {
        service?: { id?: string; type?: string; serviceEndpoint?: string }[];
      };
      const pds = doc.service?.find(
        svc => svc.id === '#atproto_pds' || svc.type === 'AtprotoPersonalDataServer'
      );
      if (pds?.serviceEndpoint) {
        return pds.serviceEndpoint.replace(/\/+$/, '');
      }
    }
  } catch {
    // Fall back to Bluesky's default entrypoint if plc.directory is unreachable.
  }
  return 'https://bsky.social';
}

async function createSession(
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
    const body = await res.text();
    throw new Error(`ATProto login failed (${res.status}): ${body}`);
  }

  return (await res.json()) as AtProtoSession;
}

async function uploadBlob(
  pdsUrl: string,
  accessJwt: string,
  data: Buffer,
  mimeType: string
): Promise<AtProtoBlobRef> {
  const res = await fetch(`${pdsUrl}/xrpc/com.atproto.repo.uploadBlob`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessJwt}`,
      'Content-Type': mimeType
    },
    body: data
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Blob upload failed (${res.status}): ${body}`);
  }

  const json = (await res.json()) as { blob: AtProtoBlobRef };
  return json.blob;
}

async function getRecord<T>(
  pdsUrl: string,
  repo: string,
  collection: string,
  rkey: string
): Promise<T | undefined> {
  const url = new URL(`${pdsUrl}/xrpc/com.atproto.repo.getRecord`);
  url.searchParams.set('repo', repo);
  url.searchParams.set('collection', collection);
  url.searchParams.set('rkey', rkey);

  const res = await fetch(url);
  if (res.status === 400 || res.status === 404) {
    return undefined;
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`getRecord failed (${res.status}): ${body}`);
  }

  const json = (await res.json()) as { value: T };
  return json.value;
}

async function listAllRecords<T>(
  pdsUrl: string,
  repo: string,
  collection: string
): Promise<Map<string, T>> {
  const byRkey = new Map<string, T>();
  let cursor: string | undefined;

  do {
    const url = new URL(`${pdsUrl}/xrpc/com.atproto.repo.listRecords`);
    url.searchParams.set('repo', repo);
    url.searchParams.set('collection', collection);
    url.searchParams.set('limit', '100');
    if (cursor) {
      url.searchParams.set('cursor', cursor);
    }

    const res = await fetch(url);
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`listRecords failed (${res.status}): ${body}`);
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
}

async function putRecord(
  pdsUrl: string,
  accessJwt: string,
  repo: string,
  collection: string,
  rkey: string,
  record: PublicationRecord | DocumentRecord
): Promise<void> {
  const res = await fetch(`${pdsUrl}/xrpc/com.atproto.repo.putRecord`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessJwt}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      repo,
      collection,
      rkey,
      record
    })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`putRecord ${collection}/${rkey} failed (${res.status}): ${body}`);
  }
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Synchronizes the `site.standard.publication` record and all published
 * `site.standard.document` records (including plaintext `textContent` and
 * snapshot `coverImage` blobs) to the author's Bluesky / ATProto PDS.
 */
async function main() {
  const rawArgs = process.argv.slice(2);
  const normalizedArgs = rawArgs[0] === '--' ? rawArgs.slice(1) : rawArgs;
  const { values } = parseArgs({
    args: normalizedArgs,
    options: {
      'dry-run': { type: 'boolean', default: false },
      'force-blobs': { type: 'boolean', default: false }
    },
    strict: false
  });

  const dryRun = Boolean(values['dry-run']);
  const forceBlobs = Boolean(values['force-blobs']);
  const handle = process.env['BSKY_HANDLE']?.trim() || STANDARD_SITE_HANDLE;
  const password = process.env['BSKY_APP_PASSWORD']?.trim();

  const workspaceRoot = process.cwd();
  const articlesPath = resolve(workspaceRoot, 'articles/articleList.json');
  const avatarPath = resolve(workspaceRoot, 'src/assets/sander-avatar.webp');

  const articles = JSON.parse(await readFile(articlesPath, 'utf8')) as StandardSiteArticle[];
  const publishedArticles = articles.filter(isPublishedBlogArticle);

  if (dryRun) {
    console.log(`[dry-run] Publication: ${PUBLICATION_AT_URI}`);
    for (const article of publishedArticles) {
      const mdPath = resolve(workspaceRoot, 'articles', `${article.name}.md`);
      const md = (await fileExists(mdPath)) ? await readFile(mdPath, 'utf8') : '';
      const plain = markdownToPlainText(md);
      const rkey = getDocumentRkey(article);
      console.log(
        `[dry-run] Document: at://${STANDARD_SITE_DID}/${DOCUMENT_COLLECTION}/${rkey} -> /blog/${article.name} (${plain.length} chars)`
      );
    }
    return;
  }

  if (!password) {
    throw new Error(
      'BSKY_APP_PASSWORD is required to sync Standard.site records (or pass --dry-run).'
    );
  }

  const pdsUrl = await resolvePdsEndpoint(STANDARD_SITE_DID);
  const session = await createSession(pdsUrl, handle, password);

  if (session.did !== STANDARD_SITE_DID) {
    throw new Error(
      `Refusing to write: authenticated DID (${session.did}) does not match expected DID (${STANDARD_SITE_DID}).`
    );
  }

  console.log(`Authenticated as @${session.handle} (${session.did}) on ${pdsUrl}`);

  // 1. Sync publication record.
  const existingPub = await getRecord<PublicationRecord>(
    pdsUrl,
    session.did,
    PUBLICATION_COLLECTION,
    PUBLICATION_RKEY
  );

  let iconBlob = existingPub?.icon;
  if ((!iconBlob || forceBlobs) && (await fileExists(avatarPath))) {
    const avatarData = await readFile(avatarPath);
    iconBlob = await uploadBlob(pdsUrl, session.accessJwt, avatarData, 'image/webp');
    console.log(`Uploaded publication icon blob (${avatarData.byteLength} bytes).`);
  }

  const nextPub = buildPublicationRecord(iconBlob);
  if (!existingPub || stableJson(existingPub) !== stableJson(nextPub)) {
    await putRecord(
      pdsUrl,
      session.accessJwt,
      session.did,
      PUBLICATION_COLLECTION,
      PUBLICATION_RKEY,
      nextPub
    );
    console.log(`${existingPub ? 'Updated' : 'Created'} publication ${PUBLICATION_AT_URI}`);
  } else {
    console.log(`Publication ${PUBLICATION_AT_URI} already up to date.`);
  }

  // 2. Sync published document records.
  const existingDocs = await listAllRecords<DocumentRecord & Record<string, unknown>>(
    pdsUrl,
    session.did,
    DOCUMENT_COLLECTION
  );

  let createdCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;

  for (const article of publishedArticles) {
    const rkey = getDocumentRkey(article);
    const existing = existingDocs.get(rkey);
    const mdPath = resolve(workspaceRoot, 'articles', `${article.name}.md`);
    const snapshotPath = resolve(
      workspaceRoot,
      'src/assets/snapshots',
      `blog-${article.name}.png`
    );

    const md = (await fileExists(mdPath)) ? await readFile(mdPath, 'utf8') : '';
    const textContent = markdownToPlainText(md);

    let coverImage = existing?.coverImage;
    if ((!coverImage || forceBlobs) && (await fileExists(snapshotPath))) {
      const pngData = await readFile(snapshotPath);
      if (pngData.byteLength < MAX_COVER_IMAGE_BYTES) {
        coverImage = await uploadBlob(pdsUrl, session.accessJwt, pngData, 'image/png');
      }
    }

    const nextDoc: DocumentRecord & Record<string, unknown> = buildDocumentRecord({
      article,
      textContent,
      coverImage
    });

    // Preserve any off-platform Bluesky thread reference attached to an existing record.
    if (existing?.['bskyPostRef']) {
      nextDoc['bskyPostRef'] = existing['bskyPostRef'];
    }

    if (!existing) {
      await putRecord(
        pdsUrl,
        session.accessJwt,
        session.did,
        DOCUMENT_COLLECTION,
        rkey,
        nextDoc
      );
      createdCount += 1;
      console.log(`Created /blog/${article.name} (${rkey})`);
    } else if (stableJson(existing) !== stableJson(nextDoc)) {
      await putRecord(
        pdsUrl,
        session.accessJwt,
        session.did,
        DOCUMENT_COLLECTION,
        rkey,
        nextDoc
      );
      updatedCount += 1;
      console.log(`Updated /blog/${article.name} (${rkey})`);
    } else {
      unchangedCount += 1;
    }
  }

  console.log(
    `Standard.site sync complete — created: ${createdCount}, updated: ${updatedCount}, unchanged: ${unchangedCount}.`
  );
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
