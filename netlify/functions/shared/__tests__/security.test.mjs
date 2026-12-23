import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Compile and check security helper behavior with Node directly via esbuild output in /tmp
const securityPath = path.resolve(process.cwd(), 'netlify/functions/shared/security.ts');
const compiled = await import('esbuild').then((esbuild) =>
  esbuild.build({
    entryPoints: [securityPath],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  })
);

const dataUrl = `data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`;
const sec = await import(dataUrl);

test('sanitizeFileName removes path traversal and unsafe characters', () => {
  assert.equal(sec.sanitizeFileName('../../etc/passwd'), 'passwd');
  assert.equal(sec.sanitizeFileName('folder\\my photo (1).JPG'), 'my_photo_1_.JPG');
  assert.equal(sec.sanitizeFileName('...hidden.png'), 'hidden.png');
  assert.equal(sec.sanitizeFileName(''), 'photo.jpg');
});

test('isValidDeviceId enforces safe UUID/ID bounds', () => {
  assert.equal(sec.isValidDeviceId(crypto.randomUUID()), true);
  assert.equal(sec.isValidDeviceId('short'), false);
  assert.equal(sec.isValidDeviceId('bad/../id/with/slashes'), false);
  assert.equal(sec.isValidDeviceId(null), false);
});

test('isValidPhotoId validates UUID format', () => {
  assert.equal(sec.isValidPhotoId(crypto.randomUUID()), true);
  assert.equal(sec.isValidPhotoId('not-a-uuid'), false);
});

test('normalizeEventTag returns valid tags or Candid fallback', () => {
  assert.equal(sec.normalizeEventTag('haldi'), 'Haldi');
  assert.equal(sec.normalizeEventTag('Reception'), 'Reception');
  assert.equal(sec.normalizeEventTag('unknown'), 'Candid');
});

test('authorizeDeletion enforces strict owner & admin PIN authorization', () => {
  const ownerId = crypto.randomUUID();
  const otherId = crypto.randomUUID();

  process.env.ADMIN_PIN = '2408';

  assert.equal(
    sec.authorizeDeletion({ recordDeviceId: ownerId, requestDeviceId: ownerId }),
    'owner'
  );
  assert.equal(
    sec.authorizeDeletion({ recordDeviceId: ownerId, requestDeviceId: otherId }),
    'forbidden'
  );
  assert.equal(
    sec.authorizeDeletion({ recordDeviceId: ownerId, requestDeviceId: otherId, adminPin: '0000' }),
    'forbidden'
  );
  assert.equal(
    sec.authorizeDeletion({ recordDeviceId: ownerId, requestDeviceId: otherId, adminPin: '2408' }),
    'admin'
  );

  delete process.env.ADMIN_PIN;
  assert.equal(
    sec.authorizeDeletion({ recordDeviceId: ownerId, requestDeviceId: otherId, adminPin: '2408' }),
    'forbidden'
  );
});

test('verifyAdminPin resists empty values and mismatches', () => {
  process.env.ADMIN_PIN = '987654';
  assert.equal(sec.verifyAdminPin('987654'), true);
  assert.equal(sec.verifyAdminPin('987655'), false);
  assert.equal(sec.verifyAdminPin(''), false);
  assert.equal(sec.verifyAdminPin(undefined), false);
  delete process.env.ADMIN_PIN;
  assert.equal(sec.verifyAdminPin('987654'), false);
});

// Sanity check that key deployment files exist
test('deployment config files exist', () => {
  for (const rel of ['netlify.toml', '.env.example', 'cors.json', 'public/manifest.webmanifest', 'public/sw.js']) {
    assert.equal(fs.existsSync(path.resolve(process.cwd(), rel)), true, `Missing ${rel}`);
  }
});

