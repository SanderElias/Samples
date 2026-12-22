import { createHash } from 'node:crypto';
import { glob, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const browserDistDir = resolve(process.cwd(), 'dist/samples/browser');
const inlineScriptPattern =
  /<script(?![^>]*(?:\bsrc=|\btype=["']application\/json["']))[^>]*>([\s\S]*?)<\/script>/gi;
const cspScriptSrcPattern = /(script-src\s+'self')([^;"]*)/;
const linkTagPattern = /<link\b[^>]*>/gi;
const modulePreloadRelPattern = /\brel=["']modulepreload["']/i;
const relativeHrefPattern = /(\bhref=["'])(?!\/|https?:\/\/|data:)([^"']+["'])/i;

/**
 * Post-processes prerendered HTML files in `dist/samples/browser`:
 * 1. Computes exact SHA-256 hashes for Angular's build-generated event-replay
 *    inline scripts (`ng-event-dispatch-contract` and `__jsaction_bootstrap`)
 *    and appends them to each prerendered page's CSP `script-src` directive.
 * 2. Rewrites relative `<link rel="modulepreload" href="...">` URLs to
 *    root-relative paths (`/chunk-*.js`) so hosts that promote `<link>` tags
 *    into HTTP `Link` / Early Hints headers (e.g. Cloudflare Pages) resolve
 *    chunks from `/` rather than nested route directories like `/routeList/`.
 *
 * Keeps `src/index.html` strict (`script-src 'self'`) without `'unsafe-inline'`
 * while allowing Angular event replay to execute on prerendered routes.
 */
async function main() {
  let updatedCspFiles = 0;
  let updatedPreloadFiles = 0;

  for await (const filePath of glob(['**/index.html', '**/index.csr.html'], {
    cwd: browserDistDir
  })) {
    const absolutePath = resolve(browserDistDir, filePath);
    const html = await readFile(absolutePath, 'utf8');

    let updatedHtml = html;
    const hashes = collectAngularReplayHashes(updatedHtml);
    if (hashes.length > 0) {
      const withHashes = injectScriptHashes(updatedHtml, hashes);
      if (withHashes !== updatedHtml) {
        updatedHtml = withHashes;
        updatedCspFiles += 1;
      }
    }

    const withRootPreloads = normalizeModulePreloadHrefs(updatedHtml);
    if (withRootPreloads !== updatedHtml) {
      updatedHtml = withRootPreloads;
      updatedPreloadFiles += 1;
    }

    if (updatedHtml !== html) {
      await writeFile(absolutePath, updatedHtml, 'utf8');
    }
  }

  console.log(
    `Applied Angular event-replay CSP hashes to ${updatedCspFiles} files and normalized modulepreload hrefs in ${updatedPreloadFiles} prerendered HTML files.`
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

function normalizeModulePreloadHrefs(html) {
  return html.replace(linkTagPattern, tag => {
    if (!modulePreloadRelPattern.test(tag)) {
      return tag;
    }
    return tag.replace(relativeHrefPattern, '$1/$2');
  });
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
