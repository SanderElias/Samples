import { createHash } from 'node:crypto';
import { glob, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const browserDistDir = resolve(process.cwd(), 'dist/samples/browser');
const inlineScriptPattern =
  /<script(?![^>]*(?:\bsrc=|\btype=["']application\/json["']))[^>]*>([\s\S]*?)<\/script>/gi;
const cspScriptSrcPattern = /(script-src\s+'self')([^;"]*)/;

/**
 * Computes exact SHA-256 hashes for Angular's build-generated event-replay
 * inline scripts (`ng-event-dispatch-contract` and `__jsaction_bootstrap`) and
 * appends them to each prerendered page's CSP `script-src` directive.
 *
 * Keeps `src/index.html` strict (`script-src 'self'`) without `'unsafe-inline'`
 * while allowing Angular event replay to execute on prerendered routes.
 */
async function main() {
  let updatedFiles = 0;

  for await (const filePath of glob('**/index.html', {
    cwd: browserDistDir
  })) {
    const absolutePath = resolve(browserDistDir, filePath);
    const html = await readFile(absolutePath, 'utf8');
    const hashes = collectAngularReplayHashes(html);
    if (hashes.length === 0) {
      continue;
    }

    const updatedHtml = injectScriptHashes(html, hashes);
    if (updatedHtml !== html) {
      await writeFile(absolutePath, updatedHtml, 'utf8');
      updatedFiles += 1;
    }
  }

  console.log(
    `Applied Angular event-replay CSP hashes to ${updatedFiles} prerendered HTML files.`
  );
}

function collectAngularReplayHashes(html) {
  const hashes = new Set();
  for (const match of html.matchAll(inlineScriptPattern)) {
    const tag = match[0];
    const body = match[1];
    if (!isAngularEventReplayScript(tag, body)) {
      continue;
    }
    const digest = createHash('sha256').update(body, 'utf8').digest('base64');
    hashes.add(`'sha256-${digest}'`);
  }
  return [...hashes];
}

function isAngularEventReplayScript(tag, body) {
  return (
    tag.includes('id="ng-event-dispatch-contract"') ||
    body.trimStart().startsWith('window.__jsaction_bootstrap(')
  );
}

function injectScriptHashes(html, hashes) {
  return html.replace(cspScriptSrcPattern, (full, prefix, existing) => {
    const missing = hashes.filter(hash => !existing.includes(hash));
    if (missing.length === 0) {
      return full;
    }
    return `${prefix}${existing} ${missing.join(' ')}`;
  });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
