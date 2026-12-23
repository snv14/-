import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'dz.mizaniyati.app',
  appName: 'ميزانيتي',
  webDir: 'dist-android',
  plugins: {
    // MainActivity pads the WebView with the system-bar insets itself.
    SystemBars: { insetsHandling: 'disable', style: 'DARK' },
  },
};

export default config;
