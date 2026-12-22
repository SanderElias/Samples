import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import {
  type AtProtoClient,
  createAtProtoClient,
  createAtProtoSession,
  resolvePdsEndpoint
} from './atproto-client.ts';
import {
  buildDocumentRecord,
  buildPublicationRecord,
  documentCollection,
  type DocumentRecord,
  getDocumentRkey,
  isPublishedBlogArticle,
  publicationAtUri,
  publicationCollection,
  publicationRkey,
  type PublicationRecord,
  standardSiteDid,
  standardSiteHandle,
  type StandardSiteArticle
} from './standard-site.ts';
import { markdownToPlainText } from './util/markdown-plain-text.ts';

const maxCoverImageBytes = 1_000_000;

interface SyncOptions {
  dryRun: boolean;
  forceBlobs: boolean;
}

type StoredDocument = DocumentRecord & Record<string, unknown>;

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function parseSyncArgs(argv: string[]): SyncOptions {
  const normalizedArgs = argv[0] === '--' ? argv.slice(1) : argv;
  const { values } = parseArgs({
    args: normalizedArgs,
    options: {
      'dry-run': { type: 'boolean', default: false },
      'force-blobs': { type: 'boolean', default: false }
    },
    strict: false
  });
  return {
    dryRun: Boolean(values['dry-run']),
    forceBlobs: Boolean(values['force-blobs'])
  };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

async function readArticlePlainText(
  workspaceRoot: string,
  slug: string
): Promise<string> {
  const mdPath = resolve(workspaceRoot, 'articles', `${slug}.md`);
  if (!(await fileExists(mdPath))) {
    return '';
  }
  return markdownToPlainText(await readFile(mdPath, 'utf8'));
}

async function runDryRun(
  workspaceRoot: string,
  articles: StandardSiteArticle[]
): Promise<void> {
  console.log(`[dry-run] Publication: ${publicationAtUri}`);
  for (const article of articles) {
    const plain = await readArticlePlainText(workspaceRoot, article.name);
    const rkey = getDocumentRkey(article);
    console.log(
      `[dry-run] Document: at://${standardSiteDid}/${documentCollection}/${rkey} -> /blog/${article.name} (${plain.length} chars)`
    );
  }
}

async function syncPublication(
  client: AtProtoClient,
  workspaceRoot: string,
  forceBlobs: boolean
): Promise<void> {
  const existing = await client.getRecord<PublicationRecord>(
    publicationCollection,
    publicationRkey
  );
  const avatarPath = resolve(workspaceRoot, 'src/assets/sander-avatar.webp');

  let iconBlob = existing?.icon;
  if ((!iconBlob || forceBlobs) && (await fileExists(avatarPath))) {
    const avatarData = await readFile(avatarPath);
    iconBlob = await client.uploadBlob(avatarData, 'image/webp');
    console.log(
      `Uploaded publication icon blob (${avatarData.byteLength} bytes).`
    );
  }

  const nextPub = buildPublicationRecord(iconBlob);
  if (existing && stableJson(existing) === stableJson(nextPub)) {
    console.log(`Publication ${publicationAtUri} already up to date.`);
    return;
  }

  await client.putRecord(publicationCollection, publicationRkey, nextPub);
  console.log(
    `${existing ? 'Updated' : 'Created'} publication ${publicationAtUri}`
  );
}

async function syncSingleDocument({
  client,
  workspaceRoot,
  article,
  existing,
  forceBlobs
}: {
  client: AtProtoClient;
  workspaceRoot: string;
  article: StandardSiteArticle;
  existing?: StoredDocument;
  forceBlobs: boolean;
}): Promise<'created' | 'updated' | 'unchanged'> {
  const rkey = getDocumentRkey(article);
  const textContent = await readArticlePlainText(workspaceRoot, article.name);
  const snapshotPath = resolve(
    workspaceRoot,
    'src/assets/snapshots',
    `blog-${article.name}.png`
  );

  let coverImage = existing?.coverImage;
  if ((!coverImage || forceBlobs) && (await fileExists(snapshotPath))) {
    const pngData = await readFile(snapshotPath);
    if (pngData.byteLength < maxCoverImageBytes) {
      coverImage = await client.uploadBlob(pngData, 'image/png');
    }
  }

  const nextDoc: StoredDocument = buildDocumentRecord({
    article,
    textContent,
    coverImage
  });

  // Preserve any off-platform Bluesky thread reference attached to an existing record.
  if (existing?.['bskyPostRef']) {
    nextDoc['bskyPostRef'] = existing['bskyPostRef'];
  }

  if (existing && stableJson(existing) === stableJson(nextDoc)) {
    return 'unchanged';
  }

  await client.putRecord(documentCollection, rkey, nextDoc);
  const status = existing ? 'updated' : 'created';
  console.log(
    `${status === 'created' ? 'Created' : 'Updated'} /blog/${article.name} (${rkey})`
  );
  return status;
}

/**
 * Synchronizes the `site.standard.publication` record and all published
 * `site.standard.document` records (including plaintext `textContent` and
 * snapshot `coverImage` blobs) to the author's Bluesky / ATProto PDS.
 */
async function main(): Promise<void> {
  const options = parseSyncArgs(process.argv.slice(2));
  const workspaceRoot = process.cwd();
  const articlesPath = resolve(workspaceRoot, 'articles/articleList.json');
  const articles = JSON.parse(
    await readFile(articlesPath, 'utf8')
  ) as StandardSiteArticle[];
  const publishedArticles = articles.filter(isPublishedBlogArticle);

  if (options.dryRun) {
    await runDryRun(workspaceRoot, publishedArticles);
    return;
  }

  const handle = process.env['BSKY_HANDLE']?.trim() || standardSiteHandle;
  const password = process.env['BSKY_APP_PASSWORD']?.trim();
  if (!password) {
    throw new Error(
      'BSKY_APP_PASSWORD is required to sync Standard.site records (or pass --dry-run).'
    );
  }

  const pdsUrl = await resolvePdsEndpoint(standardSiteDid);
  const session = await createAtProtoSession(pdsUrl, handle, password);
  if (session.did !== standardSiteDid) {
    throw new Error(
      `Refusing to write: authenticated DID (${session.did}) does not match expected DID (${standardSiteDid}).`
    );
  }

  const client = createAtProtoClient(pdsUrl, session);
  console.log(
    `Authenticated as @${client.handle} (${client.did}) on ${pdsUrl}`
  );

  await syncPublication(client, workspaceRoot, options.forceBlobs);

  const existingDocs =
    await client.listAllRecords<StoredDocument>(documentCollection);
  const counts = { created: 0, updated: 0, unchanged: 0 };

  for (const article of publishedArticles) {
    const rkey = getDocumentRkey(article);
    const outcome = await syncSingleDocument({
      client,
      workspaceRoot,
      article,
      existing: existingDocs.get(rkey),
      forceBlobs: options.forceBlobs
    });
    counts[outcome] += 1;
  }

  console.log(
    `Standard.site sync complete — created: ${counts.created}, updated: ${counts.updated}, unchanged: ${counts.unchanged}.`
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
