import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appId = 'in.kaasu.native';
const widgetId = `${appId}.KaasuWidget`;
const appGroup = 'group.in.kaasu.native';
const keychainGroup = '$(AppIdentifierPrefix)in.kaasu.shared';
const appRelative = 'Payload/Kaasu.app';
const widgetRelative = `${appRelative}/PlugIns/KaasuWidget.appex`;

function run(command, args, cwd) {
  try {
    return execFileSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  } catch (error) {
    throw new Error(`${command} ${args.join(' ')} failed: ${error.stderr?.trim() || error.message}`);
  }
}

/** Package the known iPhone app and widget; this is ad-hoc, not provisioned signing. */
export function packageIosIpa(iosDirectory, execute = run) {
  const ios = path.resolve(iosDirectory);
  const builtApp = path.join(ios, 'build', 'Build', 'Products', 'Release-iphoneos', 'Kaasu.app');
  const builtWidget = path.join(builtApp, 'PlugIns', 'KaasuWidget.appex');
  const appEntitlements = path.join(ios, 'Kaasu', 'Kaasu.entitlements');
  // @bacons/apple-targets 5.0.0 generates the widget's entitlements here.
  const widgetEntitlements = path.join(ios, '.targets', 'KaasuWidget', 'generated.entitlements');

  function requirePath(file, type) {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat || !(type === 'directory' ? stat.isDirectory() : stat.isFile())) {
      throw new Error(`Missing required ${type}: ${file}`);
    }
  }

  function plist(file) {
    requirePath(file, 'file');
    return JSON.parse(execute('plutil', ['-convert', 'json', '-o', '-', file], ios));
  }

  function validateBundle(bundle, expectedId, isWidget = false) {
    requirePath(bundle, 'directory');
    const info = plist(path.join(bundle, 'Info.plist'));
    if (info.CFBundleIdentifier !== expectedId || !Array.isArray(info.CFBundleSupportedPlatforms) || !info.CFBundleSupportedPlatforms.includes('iPhoneOS')) {
      throw new Error(`Expected iPhoneOS bundle ${expectedId}: ${bundle}`);
    }
    if (isWidget && info.NSExtension?.NSExtensionPointIdentifier !== 'com.apple.widgetkit-extension') {
      throw new Error(`Expected a WidgetKit extension: ${bundle}`);
    }
    const executable = info.CFBundleExecutable;
    if (typeof executable !== 'string' || !executable || /[\\/]/.test(executable) || executable === '.' || executable === '..') {
      throw new Error(`Invalid CFBundleExecutable: ${bundle}`);
    }
    const binary = path.join(bundle, executable);
    requirePath(binary, 'file');
    // Exact token membership avoids the variable-arity lipo -verify_arch parser entirely.
    const architectures = execute('xcrun', ['lipo', '-archs', binary], ios).trim().split(/\s+/);
    console.log(`${expectedId}: ${architectures.join(' ')}`);
    if (!architectures.includes('arm64')) throw new Error(`Missing arm64 architecture: ${binary}`);
    return executable;
  }

  function validateEntitlements(file) {
    const entitlements = plist(file);
    const groups = entitlements['com.apple.security.application-groups'];
    const keychain = entitlements['keychain-access-groups'];
    if (!Array.isArray(groups) || !groups.includes(appGroup) || !Array.isArray(keychain) || !keychain.includes(keychainGroup)) {
      throw new Error(`Missing Kaasu shared app/keychain groups: ${file}`);
    }
  }

  const appExecutable = validateBundle(builtApp, appId);
  const widgetExecutable = validateBundle(builtWidget, widgetId, true);
  const extraExtensions = fs.readdirSync(path.join(builtApp, 'PlugIns')).filter((name) => name.endsWith('.appex') && name !== 'KaasuWidget.appex');
  if (extraExtensions.length) throw new Error(`Unexpected extensions require explicit signing configuration: ${extraExtensions.join(', ')}`);
  validateEntitlements(appEntitlements);
  validateEntitlements(widgetEntitlements);

  // A unique staging directory keeps failed packaging attempts away from the published file.
  const staging = fs.mkdtempSync(path.join(ios, '.kaasu-ipa-'));
  const output = path.join(ios, 'Kaasu-Native.ipa');
  try {
    fs.mkdirSync(path.join(staging, 'Payload'));
    execute('ditto', [builtApp, path.join(staging, appRelative)], staging);
    // The real device/team signing is supplied by the user's sideloading workflow later.
    execute('codesign', ['--force', '--sign', '-', '--entitlements', widgetEntitlements, widgetRelative], staging);
    execute('codesign', ['--force', '--sign', '-', '--entitlements', appEntitlements, appRelative], staging);
    execute('zip', ['-qry', 'Kaasu-Native.ipa', 'Payload'], staging);
    execute('unzip', ['-tq', 'Kaasu-Native.ipa'], staging);
    const entries = new Set(execute('unzip', ['-Z1', 'Kaasu-Native.ipa'], staging).trim().split(/\r?\n/));
    for (const expected of [`${appRelative}/Info.plist`, `${appRelative}/${appExecutable}`, `${widgetRelative}/Info.plist`, `${widgetRelative}/${widgetExecutable}`]) {
      if (!entries.has(expected)) throw new Error(`IPA archive is missing ${expected}`);
    }
    const stagedIPA = path.join(staging, 'Kaasu-Native.ipa');
    requirePath(stagedIPA, 'file');
    if (fs.statSync(stagedIPA).size === 0) throw new Error('IPA archive is empty');
    fs.renameSync(stagedIPA, output);
    console.log(`Created ad-hoc, unprovisioned IPA: ${output} (${fs.statSync(output).size} bytes)`);
    return output;
  } finally {
    // Only remove the exact scratch directory created above, never a supplied path.
    if (path.dirname(staging) === ios && path.basename(staging).startsWith('.kaasu-ipa-')) {
      fs.rmSync(staging, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    packageIosIpa(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../ios'));
  } catch (error) {
    console.error(`IPA packaging failed: ${error.message}`);
    process.exitCode = 1;
  }
}
