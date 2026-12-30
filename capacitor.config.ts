// Capacitor configuration used when building the Android APK via GitHub Actions.
// Keep this as a plain object so web builds do not require @capacitor/cli installed.
const config = {
  appId: 'com.gardner5x5.chess',
  appName: 'Gardner 5x5',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#13110f',
  },
};

export default config;
