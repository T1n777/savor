import type { ConfigContext, ExpoConfig } from 'expo/config';

const EAS_PROJECT_ID =
  process.env.EXPO_PUBLIC_EAS_PROJECT_ID || '76147ba1-7c1a-45b4-95f3-ec8ef6a4fdb6';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Savor',
  slug: 'tin',
  version: '0.1.0',
  orientation: 'portrait',
  scheme: 'savor',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  android: {
    package: 'com.t1n777.savor',
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/monochrome-icon.png',
      backgroundColor: '#141418',
    },
    permissions: [
      'CAMERA',
      'READ_MEDIA_IMAGES',
      'READ_MEDIA_VIDEO',
      'POST_NOTIFICATIONS',
    ],
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: false,
        data: [
          {
            scheme: 'savor',
            host: 'join',
          },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  plugins: [
    'expo-router',
    'expo-video',
    'expo-notifications',
    '@react-native-google-signin/google-signin',
    './plugins/withWorkletsStableApiTarget',
  ],
  runtimeVersion: {
    policy: 'appVersion',
  },
  updates: {
    url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
    fallbackToCacheTimeout: 0,
  },
  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
    googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
    inviteBaseUrl: process.env.EXPO_PUBLIC_INVITE_BASE_URL ?? '',
    eas: {
      projectId: EAS_PROJECT_ID,
    },
  },
});
