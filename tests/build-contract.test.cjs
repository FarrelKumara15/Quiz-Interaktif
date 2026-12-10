'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Writable } = require('node:stream');
const { createServer } = require('../scripts/dev-server.cjs');

const REPO_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(REPO_ROOT, 'dist');
const DIST_HTML_PATH = path.join(DIST_DIR, 'index.html');
const DIST_CSS_PATH = path.join(DIST_DIR, 'style.css');
const DIST_APP_PATH = path.join(DIST_DIR, 'app.js');
const DIST_ENGINE_PATH = path.join(DIST_DIR, 'engine.js');
const DIST_QUESTIONS_PATH = path.join(DIST_DIR, 'questions.js');
const STANDALONE_HTML_PATH = path.join(REPO_ROOT, 'index.html');

const REQUIRED_DOM_IDS = [
  // Existing core DOM IDs
  'activity', 'answerForm', 'answerHelp', 'answerInput',
  'bankBtn', 'bankCount', 'bankDialog', 'bankFilter', 'bankList',
  'board', 'cancelEditBtn', 'cancelQuestionBtn', 'cells',
  'confirmDialog', 'confirmNo', 'confirmText', 'confirmTitle', 'confirmYes',
  'easyBtn', 'easyCount', 'editAnswer', 'editId', 'editLevel', 'editText', 'editorStatus',
  'exportBtn', 'fullscreenBtn', 'hardBtn', 'hardCount', 'importBtn', 'importFile',
  'letterBoxes', 'letterHint', 'manualDetails', 'pieces',
  'questionDialog', 'questionFeedback', 'questionForm', 'questionLevel', 'questionTeam', 'questionText',
  'resetBtn', 'roundCount', 'rulesBtn', 'rulesDialog',
  'saveQuestionBtn', 'saveStatus', 'selection', 'submitAnswerBtn',
  'teams', 'timer', 'timerBtn', 'timerLabel', 'toast',
  'undoBtn', 'viewBoardBtn', 'winnerDialog', 'winnerReason', 'winnerResetBtn', 'winnerScores', 'winnerTitle',
  // New Pixel F1 Grand Prix DOM IDs
  'muteBtn', 'boardFx', 'boardTelemetry', 'startLights', 'rpmFill', 'confettiLayer',
  'bankHeading', 'rulesHeading'
];

function dispatchRequest(server, method, rawUrl) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let statusCode = null;
    const headers = {};

    const res = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        callback();
      }
    });
    res.headersSent = false;
    res.writeHead = (status, hdrs = {}) => {
      statusCode = status;
      res.headersSent = true;
      for (const [k, v] of Object.entries(hdrs)) {
        headers[k.toLowerCase()] = String(v);
      }
      return res;
    };

    res.on('finish', () => {
      resolve({
        status: statusCode,
        headers,
        body: Buffer.concat(chunks).toString('utf8')
      });
    });
    res.on('error', reject);

    server.emit('request', { method, url: rawUrl }, res);
  });
}

test('dist/index.html preserves exact standalone build markers and all required DOM IDs', () => {
  const html = fs.readFileSync(DIST_HTML_PATH, 'utf8');

  const cssMarker = '<link rel="stylesheet" href="style.css">';
  const jsMarker = '<script src="questions.js"></script><script src="engine.js"></script><script src="app.js"></script>';

  assert.equal(html.split(cssMarker).length - 1, 1, 'Expected exact single CSS marker');
  assert.equal(html.split(jsMarker).length - 1, 1, 'Expected exact single JS bundle marker');

  const presentIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  for (const id of REQUIRED_DOM_IDS) {
    assert.ok(presentIds.has(id), `Missing required DOM id="${id}" in dist/index.html`);
  }

  // Every static $('...') reference in dist/app.js must exist in dist/index.html
  const appJs = fs.readFileSync(DIST_APP_PATH, 'utf8');
  const staticRefs = [...new Set([...appJs.matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]))];
  assert.ok(staticRefs.length > 0, 'Expected static DOM ID references in dist/app.js');
  for (const refId of staticRefs) {
    assert.ok(presentIds.has(refId), `dist/app.js references missing DOM id="${refId}"`);
  }

  // Exactly 5 F1 start-light LEDs inside #startLights
  const lightsMatch = /id="startLights"[^>]*>([\s\S]*?)<\/div>/.exec(html);
  assert.ok(lightsMatch, 'Expected #startLights container in dist/index.html');
  const ledMatches = lightsMatch[1].match(/class="[^"]*\bf1-led\b[^"]*"/g) || [];
  assert.equal(ledMatches.length, 5, 'Expected exactly 5 .f1-led elements inside #startLights');
});

test('dist assets are inline-safe and follow XSS, storage, shortcut, and reduced-motion contracts', () => {
  const appJs = fs.readFileSync(DIST_APP_PATH, 'utf8');
  const engineJs = fs.readFileSync(DIST_ENGINE_PATH, 'utf8');
  const questionsJs = fs.readFileSync(DIST_QUESTIONS_PATH, 'utf8');
  const css = fs.readFileSync(DIST_CSS_PATH, 'utf8');

  // Inline-script / inline-style closing tag protection
  for (const [name, src] of [
    ['dist/app.js', appJs],
    ['dist/engine.js', engineJs],
    ['dist/questions.js', questionsJs]
  ]) {
    assert.equal(/<\/script>/i.test(src), false, `${name} must not contain literal </script>`);
  }
  assert.equal(/<\/style>/i.test(css), false, 'dist/style.css must not contain literal </style>');

  // XSS hygiene: disallow dangerous DOM sinks and constrain innerHTML strictly to f1CarSvg(...)
  assert.equal(/\binsertAdjacentHTML\b/.test(appJs), false, 'dist/app.js must not use insertAdjacentHTML');
  assert.equal(/\bouterHTML\b/.test(appJs), false, 'dist/app.js must not use outerHTML');
  assert.equal(/\bdocument\.write\b/.test(appJs), false, 'dist/app.js must not use document.write');
  assert.equal(/\beval\s*\(/.test(appJs), false, 'dist/app.js must not use eval()');
  assert.equal(/\bnew\s+Function\b/.test(appJs), false, 'dist/app.js must not use new Function');

  const innerHtmlAssignments = [...appJs.matchAll(/\.innerHTML\s*=\s*([^\n;]+)/g)].map(m => m[1].trim());
  assert.ok(innerHtmlAssignments.length > 0, 'Expected controlled f1CarSvg innerHTML assignments');
  for (const rhs of innerHtmlAssignments) {
    assert.match(
      rhs,
      /^f1CarSvg\([^)]+\)$/,
      `Unexpected dynamic innerHTML assignment in dist/app.js: ${rhs}`
    );
  }

  // Backward-compatible storage key and schema
  assert.match(appJs, /STORAGE_KEY\s*=\s*'adu-pintar-error-correction-v1'/);
  assert.match(appJs, /localStorage\.setItem\(\s*STORAGE_KEY\s*,\s*JSON\.stringify\(\{\s*bank,\s*state,\s*history\s*\}\)\s*\)/);

  // Keyboard shortcut guards (modifiers, open dialogs, text inputs)
  assert.match(appJs, /e\.ctrlKey\s*\|\|\s*e\.metaKey\s*\|\|\s*e\.altKey/);
  assert.match(appJs, /document\.querySelector\('dialog\[open\]'\)/);
  assert.match(appJs, /\['INPUT',\s*'TEXTAREA',\s*'SELECT'\]/);
  assert.match(appJs, /isContentEditable/);

  // Reduced motion support in CSS and JS
  assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
  assert.match(appJs, /prefers-reduced-motion:\s*reduce/);
});

test('standalone root index.html inlines CSS and all JS cleanly without external asset markers', () => {
  assert.ok(fs.existsSync(STANDALONE_HTML_PATH), 'Root index.html must exist (run npm run build)');
  const standalone = fs.readFileSync(STANDALONE_HTML_PATH, 'utf8');
  const distCss = fs.readFileSync(DIST_CSS_PATH, 'utf8');
  const distApp = fs.readFileSync(DIST_APP_PATH, 'utf8');

  assert.ok(standalone.length > distCss.length + distApp.length, 'Standalone index.html must be non-empty and complete');
  assert.match(standalone, /^<!doctype html>/i, 'Standalone index.html must start with doctype');
  assert.match(standalone, /<\/html>\s*$/i, 'Standalone index.html must close </html>');

  // External markers must all be replaced
  assert.equal(standalone.includes('<link rel="stylesheet" href="style.css">'), false);
  assert.equal(standalone.includes('<script src="questions.js"></script>'), false);
  assert.equal(standalone.includes('<script src="engine.js"></script>'), false);
  assert.equal(standalone.includes('<script src="app.js"></script>'), false);

  // Inlined CSS and JS must be present and synced with dist/
  assert.ok(standalone.includes(`<style>${distCss}</style>`), 'Root index.html CSS must match dist/style.css');
  assert.ok(standalone.includes(`<script>${distApp}</script>`), 'Root index.html app.js must match dist/app.js');
});

test('scripts/dev-server.cjs enforces path traversal protection, method checks, and security headers', async t => {
  const sandboxParent = fs.mkdtempSync(path.join(os.tmpdir(), 'adu-pintar-dev-'));
  const siteRoot = path.join(sandboxParent, 'dist');
  const siblingPrefixDir = path.join(sandboxParent, 'dist-secret');
  const subDir = path.join(siteRoot, 'subdir');

  fs.mkdirSync(subDir, { recursive: true });
  fs.mkdirSync(siblingPrefixDir, { recursive: true });
  fs.writeFileSync(path.join(siteRoot, 'index.html'), '<!doctype html><h1>OK</h1>', 'utf8');
  fs.writeFileSync(path.join(siteRoot, 'app.js'), 'console.log("ok");', 'utf8');
  fs.writeFileSync(path.join(sandboxParent, 'secret.txt'), 'TOP_SECRET_PARENT', 'utf8');
  fs.writeFileSync(path.join(siblingPrefixDir, 'secret.txt'), 'TOP_SECRET_SIBLING', 'utf8');

  const server = createServer(siteRoot);
  t.after(() => {
    fs.rmSync(sandboxParent, { recursive: true, force: true });
  });

  // Happy path GET /
  const rootRes = await dispatchRequest(server, 'GET', '/');
  assert.equal(rootRes.status, 200);
  assert.equal(rootRes.headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(rootRes.headers['x-content-type-options'], 'nosniff');
  assert.equal(rootRes.headers['cache-control'], 'no-store');
  assert.equal(rootRes.body, '<!doctype html><h1>OK</h1>');

  // Happy path GET with query string
  const jsRes = await dispatchRequest(server, 'GET', '/app.js?v=123');
  assert.equal(jsRes.status, 200);
  assert.equal(jsRes.headers['content-type'], 'application/javascript; charset=utf-8');
  assert.equal(jsRes.body, 'console.log("ok");');

  // HEAD request returns headers without body
  const headRes = await dispatchRequest(server, 'HEAD', '/index.html');
  assert.equal(headRes.status, 200);
  assert.equal(headRes.headers['x-content-type-options'], 'nosniff');
  assert.equal(headRes.headers['cache-control'], 'no-store');
  assert.equal(Number(headRes.headers['content-length']), Buffer.byteLength('<!doctype html><h1>OK</h1>'));
  assert.equal(headRes.body, '');

  // Disallowed HTTP methods -> 405
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
    const res = await dispatchRequest(server, method, '/index.html');
    assert.equal(res.status, 405, `Expected 405 for ${method}`);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['cache-control'], 'no-store');
  }

  // Raw and encoded path traversal -> 403 and no secret leakage
  for (const attackPath of [
    '/../secret.txt',
    '/%2e%2e/secret.txt',
    '/%2e%2e%2fsecret.txt',
    '/../dist-secret/secret.txt',
    '/subdir/../../secret.txt'
  ]) {
    const res = await dispatchRequest(server, 'GET', attackPath);
    assert.equal(res.status, 403, `Expected 403 for traversal vector ${attackPath}`);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.body.includes('TOP_SECRET'), false, `Secret leaked on ${attackPath}`);
  }

  // Double-encoded traversal stays confined and returns 404 (never leaks secret)
  const doubleEncodedRes = await dispatchRequest(server, 'GET', '/%252e%252e/secret.txt');
  assert.equal(doubleEncodedRes.status, 404);
  assert.equal(doubleEncodedRes.body.includes('TOP_SECRET'), false);

  // Null byte and malformed percent-encoding -> 400
  for (const badPath of ['/index.html%00.txt', '/%00', '/%E0%A4%A']) {
    const res = await dispatchRequest(server, 'GET', badPath);
    assert.equal(res.status, 400, `Expected 400 for malformed vector ${badPath}`);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['cache-control'], 'no-store');
  }

  // Directory listing blocked -> 403
  const dirRes = await dispatchRequest(server, 'GET', '/subdir');
  assert.equal(dirRes.status, 403);

  // Missing file -> 404
  const missingRes = await dispatchRequest(server, 'GET', '/missing-asset.css');
  assert.equal(missingRes.status, 404);
});
