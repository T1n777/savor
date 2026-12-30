const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Expo's dev-mode virtual env loader uses require.context on /^\.\/\.env/,
// while transform-worker only parses standard .env(.local|.development|.production)(.local)
// files. Exclude non-Expo env files (e.g. .env.garage.local, .env.supabase.local)
// so Metro never tries to parse backend secrets as JavaScript.
const nonExpoEnvFile =
  /(^|[\\/])\.env\.(?!local$|development(?:\.local)?$|production(?:\.local)?$).+/;

const existingBlockList = Array.isArray(config.resolver.blockList)
  ? config.resolver.blockList
  : config.resolver.blockList
    ? [config.resolver.blockList]
    : [];

config.resolver.blockList = [...existingBlockList, nonExpoEnvFile];

module.exports = config;
