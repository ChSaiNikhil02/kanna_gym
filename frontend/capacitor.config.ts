import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kannagym.app',
  appName: 'Vaishnavi Kanna Gym',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0c0d0f',
    allowMixedContent: false,
  },
  plugins: {
    CapacitorUpdater: {
      // We handle update checks ourselves so small updates run silently
      // and major UI/native updates show an "Update now" button!
      autoUpdate: false,
    },
  },
};

export default config;
