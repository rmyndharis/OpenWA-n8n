// Runs the n8n community-node scan against the LOCAL package, so a rule violation is
// caught in CI before publishing instead of after n8n sends the release back. It calls
// the scanner's own local entry, the one behind `npx @n8n/scan-community-package <path>`:
// the source and the files npm would publish, with the ruleset the scanner ships.
//
// A warning fails this gate as an error does. The scanner itself passes a package that
// only has warnings, while a verified node has to be free of them.
//
// The scanner MUST be installed in isolation: its pinned toolchain conflicts with this
// project's own devDeps if merged into the same node_modules. CI installs it in a
// throwaway dir and points here via env:
//
//   tmp=$(mktemp -d)
//   ( cd "$tmp" && npm init -y >/dev/null && npm i --ignore-scripts @n8n/scan-community-package@1.9.0 )
//   N8N_SCANNER_PATH="$tmp/node_modules/@n8n/scan-community-package/dist/scanner.js" \
//     node scripts/n8n-scan.mjs
//
// (--ignore-scripts skips a native module the scanner pulls in but never uses for linting.)
//
// The published files are the committed dist/, which CI separately holds equal to a
// fresh build. The two checks the scanner skips for a local path, npm provenance and
// the attested source repository, only exist once a version is published.
const scannerPath =
  process.env.N8N_SCANNER_PATH ?? '@n8n/scan-community-package/dist/scanner.js';
const { analyzeLocalPackage } = await import(scannerPath);

const target = process.argv[2] ?? process.cwd();
const result = await analyzeLocalPackage(target);

if (!result.passed) {
  console.error('\nn8n community-node scan failed\n');
  console.error(result.details ?? result.message ?? 'unknown error');
  process.exit(1);
}

// A scanner that reports no warning list would pass anything below.
if (!Array.isArray(result.warnings)) {
  console.error('\nThe scanner returned no warning list. Use the version pinned in ci.yml.');
  process.exit(1);
}

if (result.warnings.length > 0) {
  console.error(`\nn8n community-node scan: ${result.warnings.length} warning(s)\n`);
  for (const { origin, file, line, rule, message } of result.warnings) {
    console.error(`${file}:${line} (${origin})  ${rule}\n  ${message}`);
  }
  process.exit(1);
}

console.log('\nn8n community-node scan passed with no warning');
