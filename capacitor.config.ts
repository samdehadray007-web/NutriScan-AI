import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sam.nutriscan',
  appName: 'NutriScan AI',
  webDir: 'dist',
  backgroundColor: '#09090B',
  android: {
    allowMixedContent: false,
    backgroundColor: '#09090B',
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    Camera: {
      permissions: ['camera', 'photos'],
    },
  },
};

export default config;
