// Expo loads config plugins with require(), so this file stays CommonJS.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Keeps the layout left-to-right on phones set to an RTL language (Hebrew, Arabic).
 * The app's copy is English only, so mirroring it would put the amount, icons and
 * chevrons on the wrong side. React Native only mirrors when the manifest says the
 * app supports RTL, so turning that off works from the very first launch.
 */
module.exports = function withLtrLayout(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) app.$['android:supportsRtl'] = 'false';
    return cfg;
  });
};
