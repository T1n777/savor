const { withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = 'WORKLETS_STABLE_API_TARGET';

const GRADLE_SNIPPET = `
// react-native-worklets 0.15+ requires consumers of <worklets/Compat/StableApi.h>
// to define WORKLETS_STABLE_API_TARGET as a SemVer string literal.
subprojects { subproject ->
  if (subproject.name in ['expo-modules-core', 'react-native-gesture-handler']) {
    subproject.afterEvaluate {
      def androidExt = subproject.extensions.findByName('android')
      if (androidExt != null) {
        androidExt.defaultConfig.externalNativeBuild.cmake.cppFlags(
          '-DWORKLETS_STABLE_API_TARGET=\\\\"0.14.0\\\\"'
        )
      }
    }
  }
}
`;

module.exports = function withWorkletsStableApiTarget(config) {
  return withProjectBuildGradle(config, (modConfig) => {
    if (
      modConfig.modResults.language === 'groovy' &&
      !modConfig.modResults.contents.includes(MARKER)
    ) {
      modConfig.modResults.contents = `${modConfig.modResults.contents.trimEnd()}\n${GRADLE_SNIPPET}`;
    }
    return modConfig;
  });
};
