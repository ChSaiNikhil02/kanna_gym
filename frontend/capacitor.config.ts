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
};

export default config;
