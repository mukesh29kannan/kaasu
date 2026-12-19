import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const IOS_APP = path.join(ROOT, 'ios', 'App', 'App');
const ASSETS = path.join(IOS_APP, 'Assets.xcassets');
const ICON_SRC = path.join(ROOT, 'ios-assets', 'icon-1024.png');
const SPLASH_SRC = path.join(ROOT, 'ios-assets', 'splash-2732.png');

async function patchAppIcon() {
  const iconDir = path.join(ASSETS, 'AppIcon.appiconset');
  await copyFile(ICON_SRC, path.join(iconDir, 'AppIcon-512@2x.png'));
  const contents = {
    images: [
      {
        filename: 'AppIcon-512@2x.png',
        idiom: 'universal',
        platform: 'ios',
        size: '1024x1024',
      },
    ],
    info: { author: 'xcode', version: 1 },
  };
  await writeFile(path.join(iconDir, 'Contents.json'), JSON.stringify(contents, null, 2) + '\n');
  console.log('Updated iOS AppIcon (1024x1024).');
}

async function patchSplash() {
  const splashDir = path.join(ASSETS, 'Splash.imageset');
  const entries = await readdir(splashDir);
  const pngs = entries.filter((f) => f.endsWith('.png'));
  if (pngs.length === 0) {
    await copyFile(SPLASH_SRC, path.join(splashDir, 'splash-2732x2732.png'));
  } else {
    for (const file of pngs) {
      await copyFile(SPLASH_SRC, path.join(splashDir, file));
    }
  }
  console.log(`Updated iOS Splash images (${Math.max(1, pngs.length)} files).`);
}

async function patchLaunchStoryboard() {
  const storyboardPath = path.join(IOS_APP, 'Base.lproj', 'LaunchScreen.storyboard');
  let xml = await readFile(storyboardPath, 'utf8');
  // Force obsidian #0A0A0A background behind Splash imageView so there is zero white flash
  xml = xml.replace(
    /systemColor="systemBackgroundColor"/g,
    'red="0.03921568627" green="0.03921568627" blue="0.03921568627" alpha="1" colorSpace="custom" customColorSpace="sRGB"',
  );
  await writeFile(storyboardPath, xml);
  console.log('Patched LaunchScreen.storyboard to #0A0A0A obsidian.');
}

async function patchInfoPlist() {
  const plistPath = path.join(IOS_APP, 'Info.plist');
  let plist = await readFile(plistPath, 'utf8');

  const additions = [
    ['UIStatusBarStyle', '<string>UIStatusBarStyleLightContent</string>'],
    ['UIViewControllerBasedStatusBarAppearance', '<false/>'],
    ['UIUserInterfaceStyle', '<string>Dark</string>'],
  ];

  for (const [key, val] of additions) {
    if (!plist.includes(`<key>${key}</key>`)) {
      plist = plist.replace(
        '</dict>\n</plist>',
        `\t<key>${key}</key>\n\t${val}\n</dict>\n</plist>`,
      );
    }
  }

  const version = process.env.APP_VERSION || '1.0.0';
  const buildNum = process.env.APP_BUILD_NUMBER || '1';
  plist = plist.replace(
    /(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]*(<\/string>)/,
    `$1${version}$2`,
  );
  plist = plist.replace(
    /(<key>CFBundleVersion<\/key>\s*<string>)[^<]*(<\/string>)/,
    `$1${buildNum}$2`,
  );

  await writeFile(plistPath, plist);
  console.log(`Patched Info.plist (version ${version}, build ${buildNum}, dark status bar).`);
}

async function main() {
  await patchAppIcon();
  await patchSplash();
  await patchLaunchStoryboard();
  await patchInfoPlist();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
