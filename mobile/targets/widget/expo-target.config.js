/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'KaasuWidget',
  displayName: 'Kaasu Vault',
  bundleIdentifier: '.KaasuWidget',
  deploymentTarget: '16.0',
  frameworks: ['SwiftUI', 'WidgetKit', 'AppIntents'],
  entitlements: {
    'com.apple.security.application-groups':
      config.ios?.entitlements?.['com.apple.security.application-groups'] ?? [
        'group.in.kaasu.native',
      ],
    'keychain-access-groups':
      config.ios?.entitlements?.['keychain-access-groups'] ?? [
        '$(AppIdentifierPrefix)in.kaasu.shared',
      ],
  },
});
