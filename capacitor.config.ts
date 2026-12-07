// Capacitor Configuration for Android (APK / AAB) & iOS (IPA / Xcode)
// Install native CLI & plugins when building mobile packages (see README.md).

const config = {
  appId: 'app.target.kpi',
  appName: 'Target',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#0D9488',
    },
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#020617',
    },
  },
};

export default config;
