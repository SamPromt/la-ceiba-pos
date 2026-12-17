// Capacitor configuration for compiling La Ceiba POS to Android .APK
const config = {
  appId: 'com.laceiba.pos',
  appName: 'La Ceiba POS',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
