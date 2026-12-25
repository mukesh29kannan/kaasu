import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { packageIosIpa } from './package-ios-ipa.mjs';

const require = createRequire(import.meta.url);
const { expo } = require('../app.json');
const widgetConfig = require('../targets/widget/expo-target.config.js')(expo);
const appId = expo.ios.bundleIdentifier;
const widgetId = `${appId}${widgetConfig.bundleIdentifier}`;
const product = widgetConfig.name;
const archiveApp = 'Payload/Kaasu.app';
const archiveWidget = `${archiveApp}/PlugIns/${product}.appex`;

function fixture(t, options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kaasu-ipa-test-'));
  t.after(() => {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    assert.ok(path.basename(root).startsWith('kaasu-ipa-test-'));
    fs.rmSync(root, { recursive: true, force: true });
  });
  const app = path.join(root, 'build', 'Build', 'Products', 'Release-iphoneos', 'Kaasu.app');
  const widget = path.join(app, 'PlugIns', `${product}.appex`);
  const appEntitlements = path.join(root, 'Kaasu', 'Kaasu.entitlements');
  const widgetEntitlements = path.join(root, '.targets', product, 'generated.entitlements');
  const output = path.join(root, 'Kaasu-Native.ipa');
  const write = (file, content) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  };
  write(path.join(app, 'Info.plist'), { CFBundleIdentifier: appId, CFBundleExecutable: 'Kaasu', CFBundleSupportedPlatforms: ['iPhoneOS'] });
  write(path.join(app, 'Kaasu'), 'mock executable');
  if (!options.missingWidget) {
    write(path.join(widget, 'Info.plist'), { CFBundleIdentifier: options.widgetId ?? widgetId, CFBundleExecutable: options.widgetExecutable ?? product, CFBundleSupportedPlatforms: [options.platform ?? 'iPhoneOS'], NSExtension: { NSExtensionPointIdentifier: 'com.apple.widgetkit-extension' } });
    write(path.join(widget, product), 'mock widget executable');
  }
  if (options.extraExtension) fs.mkdirSync(path.join(app, 'PlugIns', 'Unexpected.appex'));
  write(appEntitlements, expo.ios.entitlements);
  if (!options.missingEntitlements) write(widgetEntitlements, options.widgetEntitlements ?? widgetConfig.entitlements);
  const calls = [];
  function execute(command, args, cwd) {
    calls.push({ command, args, cwd });
    if (command === 'plutil') {
      assert.deepEqual(args.slice(0, -1), ['-convert', 'json', '-o', '-']);
      return fs.readFileSync(args.at(-1), 'utf8');
    }
    if (command === 'xcrun') {
      assert.deepEqual(args.slice(0, -1), ['lipo', '-archs']);
      if (options.lipoFailure) throw new Error('lipo failed');
      return args.at(-1).endsWith(product) ? options.widgetArch ?? 'arm64\n' : 'arm64e arm64\n';
    }
    if (command === 'ditto') {
      fs.cpSync(args[0], args[1], { recursive: true });
      return '';
    }
    if (command === 'codesign') {
      assert.deepEqual(args.slice(0, 4), ['--force', '--sign', '-', '--entitlements']);
      assert.ok(fs.existsSync(args[4]));
      assert.ok(fs.existsSync(path.join(cwd, args[5])));
      if (options.signFailure) throw new Error('codesign failed');
      return '';
    }
    if (command === 'zip') {
      assert.deepEqual(args, ['-qry', 'Kaasu-Native.ipa', 'Payload']);
      fs.writeFileSync(path.join(cwd, 'Kaasu-Native.ipa'), options.emptyArchive ? '' : 'mock IPA archive');
      return '';
    }
    if (command === 'unzip' && args[0] === '-tq') {
      if (options.corrupt) throw new Error('corrupt archive');
      return '';
    }
    if (command === 'unzip' && args[0] === '-Z1') {
      return [`${archiveApp}/Info.plist`, `${archiveApp}/Kaasu`, `${archiveWidget}/Info.plist`, ...(options.incompleteArchive ? [] : [`${archiveWidget}/${product}`])].join('\n');
    }
    throw new Error(`Unexpected tool invocation: ${command} ${args.join(' ')}`);
  }
  return { root, output, calls, execute, appEntitlements, widgetEntitlements };
}

test('packages iPhoneOS app and widget using exact architecture tokens, explicit entitlements and validated archive', (t) => {
  const f = fixture(t);
  assert.equal(packageIosIpa(f.root, f.execute), f.output);
  assert.equal(fs.readFileSync(f.output, 'utf8'), 'mock IPA archive');
  assert.deepEqual(f.calls.filter(({ command }) => command === 'codesign').map(({ args }) => args.slice(-2)), [
    [f.widgetEntitlements, archiveWidget], [f.appEntitlements, archiveApp],
  ]);
  assert.equal(f.calls.filter(({ command }) => command === 'xcrun').length, 2);
  assert.equal(fs.readdirSync(f.root).some((name) => name.startsWith('.kaasu-ipa-')), false);
});

for (const [name, options, error] of [
  ['missing widget', { missingWidget: true }, /Missing required directory/],
  ['unexpected extension', { extraExtension: true }, /Unexpected extensions/],
  ['lipo failure', { lipoFailure: true }, /lipo failed/],
  ['arm64e without exact arm64', { widgetArch: 'arm64e' }, /Missing arm64 architecture/],
  ['simulator platform with arm64', { platform: 'iPhoneSimulator' }, /Expected iPhoneOS bundle/],
  ['wrong widget identifier', { widgetId: 'in.kaasu.other' }, /Expected iPhoneOS bundle/],
  ['missing executable', { widgetExecutable: 'Missing' }, /Missing required file/],
  ['missing generated entitlements', { missingEntitlements: true }, /Missing required file/],
  ['wrong shared entitlements', { widgetEntitlements: {} }, /Missing Kaasu shared app\/keychain groups/],
  ['signing failure', { signFailure: true }, /codesign failed/],
  ['invalid ZIP', { corrupt: true }, /corrupt archive/],
  ['ZIP lacks widget binary', { incompleteArchive: true }, /IPA archive is missing/],
  ['empty archive', { emptyArchive: true }, /IPA archive is empty/],
]) {
  test(`rejects ${name} without publishing an IPA or leaving staging`, (t) => {
    const f = fixture(t, options);
    assert.throws(() => packageIosIpa(f.root, f.execute), error);
    assert.equal(fs.existsSync(f.output), false);
    assert.equal(fs.readdirSync(f.root).some((n) => n.startsWith('.kaasu-ipa-')), false);
  });
}

test('a failed rerun cannot overwrite a previously packaged IPA', (t) => {
  const f = fixture(t, { corrupt: true });
  fs.writeFileSync(f.output, 'previous verified output');
  assert.throws(() => packageIosIpa(f.root, f.execute), /corrupt archive/);
  assert.equal(fs.readFileSync(f.output, 'utf8'), 'previous verified output');
  assert.equal(fs.readdirSync(f.root).some((n) => n.startsWith('.kaasu-ipa-')), false);
});

test('a successful rerun replaces an old IPA only after verification', (t) => {
  const f = fixture(t);
  fs.writeFileSync(f.output, 'previous verified output');
  assert.equal(packageIosIpa(f.root, f.execute), f.output);
  assert.equal(fs.readFileSync(f.output, 'utf8'), 'mock IPA archive');
});
