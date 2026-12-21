import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl = (process.env.CAPACITOR_SERVER_URL || 'https://kaasu-one-beta.vercel.app').replace(
  /\/+$/,
  '',
);
const serverHost = new URL(serverUrl).hostname;

const config: CapacitorConfig = {
  appId: 'in.kaasu.app',
  appName: 'Kaasu',
  webDir: 'capacitor-web',
  server: {
    url: serverUrl,
    cleartext: false,
    allowNavigation: [serverHost, `*.${serverHost}`],
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#0A0A0A',
    preferredContentMode: 'mobile',
    limitsNavigationsToAppBoundDomains: false,
  },
};

export default config;
