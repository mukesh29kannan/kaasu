const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
  withStringsXml,
} = require('@expo/config-plugins');

const DEFAULT_PACKAGE = 'in.kaasu.app';

const KOTLIN_KEYWORDS = new Set([
  'as',
  'break',
  'class',
  'continue',
  'do',
  'else',
  'false',
  'for',
  'fun',
  'if',
  'in',
  'interface',
  'is',
  'null',
  'object',
  'package',
  'return',
  'super',
  'this',
  'throw',
  'true',
  'try',
  'typealias',
  'typeof',
  'val',
  'var',
  'when',
  'while',
]);

function getAndroidPackage(config) {
  return config.android?.package || DEFAULT_PACKAGE;
}

function sanitizeKotlinPackage(packageName) {
  return packageName
    .split('.')
    .map((segment) => (KOTLIN_KEYWORDS.has(segment) ? `\`${segment}\`` : segment))
    .join('.');
}

function copyDirRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function withWidgetStrings(config) {
  return withStringsXml(config, (modConfig) => {
    const items = [
      { name: 'kaasu_vault_widget_label', value: 'Kaasu Vault' },
      {
        name: 'kaasu_vault_widget_description',
        value: 'Live liquid balance, monthly cashflow, and credit card bill due.',
      },
      { name: 'kaasu_quick_expense_widget_label', value: 'Quick Expense' },
      {
        name: 'kaasu_quick_expense_widget_description',
        value: 'Log a new expense directly from your Home Screen or open prefilled entry.',
      },
    ];
    for (const item of items) {
      modConfig.modResults = AndroidConfig.Strings.setStringItem(
        [AndroidConfig.Resources.buildResourceItem({ name: item.name, value: item.value })],
        modConfig.modResults,
      );
    }
    return modConfig;
  });
}

function withWidgetManifest(config) {
  return withAndroidManifest(config, (modConfig) => {
    const pkg = getAndroidPackage(modConfig);
    const manifest = modConfig.modResults.manifest;

    // Declare Android 11+ package visibility queries for messaging/reminder apps
    manifest.queries = manifest.queries || [];
    const existingQuerySchemes = new Set();
    for (const q of manifest.queries) {
      for (const intent of q.intent || []) {
        for (const data of intent.data || []) {
          if (data.$?.['android:scheme']) existingQuerySchemes.add(data.$['android:scheme']);
        }
      }
    }
    const requiredSchemes = ['whatsapp', 'tg', 'instagram', 'mailto', 'sms'];
    const missingSchemes = requiredSchemes.filter((s) => !existingQuerySchemes.has(s));
    if (missingSchemes.length > 0) {
      manifest.queries.push({
        intent: missingSchemes.map((scheme) => ({
          action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
          data: [{ $: { 'android:scheme': scheme } }],
        })),
      });
    }

    const mainApp = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults);
    mainApp.receiver = mainApp.receiver || [];

    const vaultName = `${pkg}.widget.KaasuVaultWidgetProvider`;
    const quickName = `${pkg}.widget.KaasuQuickExpenseWidgetProvider`;
    const smsReceiverName = `${pkg}.widget.KaasuSmsReceiver`;
    const reminderReceiverName = `${pkg}.widget.KaasuReminderReceiver`;

    mainApp.receiver = mainApp.receiver.filter((r) => {
      const name = r.$?.['android:name'];
      return (
        name !== vaultName &&
        name !== quickName &&
        name !== smsReceiverName &&
        name !== reminderReceiverName &&
        name !== '.widget.KaasuVaultWidgetProvider' &&
        name !== '.widget.KaasuQuickExpenseWidgetProvider' &&
        name !== '.widget.KaasuSmsReceiver' &&
        name !== '.widget.KaasuReminderReceiver'
      );
    });

    if (config.extra?.smsAutoDetect === true) mainApp.receiver.push({
      $: {
        'android:name': smsReceiverName,
        'android:exported': 'true',
        'android:permission': 'android.permission.BROADCAST_SMS',
      },
      'intent-filter': [
        {
          $: { 'android:priority': '999' },
          action: [{ $: { 'android:name': 'android.provider.Telephony.SMS_RECEIVED' } }],
        },
      ],
    });

    mainApp.receiver.push({
      $: {
        'android:name': reminderReceiverName,
        'android:exported': 'false',
      },
      'intent-filter': [
        {
          action: [
            { $: { 'android:name': `${pkg}.widget.ACTION_CHECK_TEN_DAY_REMINDERS` } },
            { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
          ],
        },
      ],
    });

    mainApp.receiver.push({
      $: {
        'android:name': vaultName,
        'android:label': '@string/kaasu_vault_widget_label',
        'android:exported': 'true',
      },
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }],
        },
      ],
      'meta-data': [
        {
          $: {
            'android:name': 'android.appwidget.provider',
            'android:resource': '@xml/kaasu_vault_widget_info',
          },
        },
      ],
    });

    mainApp.receiver.push({
      $: {
        'android:name': quickName,
        'android:label': '@string/kaasu_quick_expense_widget_label',
        'android:exported': 'true',
      },
      'intent-filter': [
        {
          action: [
            { $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } },
            { $: { 'android:name': `${pkg}.widget.ACTION_ADD_AMOUNT` } },
            { $: { 'android:name': `${pkg}.widget.ACTION_CLEAR_DRAFT` } },
            { $: { 'android:name': `${pkg}.widget.ACTION_CYCLE_CATEGORY` } },
            { $: { 'android:name': `${pkg}.widget.ACTION_LOG_EXPENSE` } },
          ],
        },
      ],
      'meta-data': [
        {
          $: {
            'android:name': 'android.appwidget.provider',
            'android:resource': '@xml/kaasu_quick_expense_widget_info',
          },
        },
      ],
    });

    return modConfig;
  });
}

function withWidgetMainApplication(config) {
  return withMainApplication(config, (modConfig) => {
    const pkg = getAndroidPackage(modConfig);
    const ktPkg = sanitizeKotlinPackage(pkg);
    let contents = modConfig.modResults.contents;
    const isKotlin = modConfig.modResults.language === 'kt';
    const importLine = isKotlin
      ? `import ${ktPkg}.widget.KaasuWidgetPackage`
      : `import ${pkg}.widget.KaasuWidgetPackage;`;

    if (!contents.includes('.widget.KaasuWidgetPackage')) {
      contents = contents.replace(
        /^(package\s+[^\n]+\n)/m,
        `$1${importLine}\n`,
      );
    }

    if (!contents.includes('KaasuWidgetPackage()') && !contents.includes('new KaasuWidgetPackage()')) {
      if (isKotlin) {
        if (/PackageList\(this\)\.packages\.apply\s*\{/.test(contents)) {
          contents = contents.replace(
            /(PackageList\(this\)\.packages\.apply\s*\{)/,
            `$1\n              add(KaasuWidgetPackage())`,
          );
        } else if (/return\s+PackageList\(this\)\.packages/.test(contents)) {
          contents = contents.replace(
            /return\s+PackageList\(this\)\.packages/,
            `return PackageList(this).packages.apply {\n              add(KaasuWidgetPackage())\n            }`,
          );
        }
      } else {
        contents = contents.replace(
          /(List<ReactPackage>\s+packages\s*=\s*new\s+PackageList\(this\)\.getPackages\(\);)/,
          `$1\n          packages.add(new KaasuWidgetPackage());`,
        );
      }
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });
}

function withWidgetNativeFiles(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const pkg = getAndroidPackage(modConfig);
      const ktPkg = sanitizeKotlinPackage(pkg);
      const projectRoot = modConfig.modRequest.projectRoot;
      const androidRoot = modConfig.modRequest.platformProjectRoot;
      const templateRoot = path.join(projectRoot, 'targets', 'android-widget');

      const kotlinSrcDir = path.join(templateRoot, 'kotlin');
      const resSrcDir = path.join(templateRoot, 'res');

      const pkgPath = pkg.split('.').join(path.sep);
      const kotlinDestDir = path.join(androidRoot, 'app', 'src', 'main', 'java', pkgPath, 'widget');
      const resDestDir = path.join(androidRoot, 'app', 'src', 'main', 'res');

      fs.mkdirSync(kotlinDestDir, { recursive: true });
      for (const fileName of fs.readdirSync(kotlinSrcDir)) {
        if (!fileName.endsWith('.kt')) continue;
        const raw = fs.readFileSync(path.join(kotlinSrcDir, fileName), 'utf8');
        const rendered = raw
          .replace(/__KOTLIN_PACKAGE__/g, ktPkg)
          .replace(/__RAW_PACKAGE__/g, pkg)
          .replace(/__PACKAGE_NAME__/g, ktPkg);
        fs.writeFileSync(path.join(kotlinDestDir, fileName), rendered, 'utf8');
      }

      copyDirRecursive(resSrcDir, resDestDir);

      return modConfig;
    },
  ]);
}

module.exports = function withAndroidWidgets(config) {
  config = withWidgetStrings(config);
  config = withWidgetManifest(config);
  config = withWidgetMainApplication(config);
  config = withWidgetNativeFiles(config);
  return config;
};
