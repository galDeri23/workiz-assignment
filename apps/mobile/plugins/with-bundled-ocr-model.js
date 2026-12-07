// Expo loads config plugins with require(), so this file stays CommonJS.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// with-bundled-ocr-model';

/**
 * Ships the ML Kit text model inside the APK. expo-text-extractor uses the
 * Play-services variant, whose model Google Play services downloads on first use:
 * until it arrives scans fail ("Waiting for the text optional module to be
 * downloaded"), and phones without Play services never get it. With the bundled
 * library on the classpath, ML Kit finds the model locally and uses it (same API).
 * It adds a few MB per CPU architecture.
 */
module.exports = function withBundledOcrModel(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.contents.includes(MARK)) return cfg;
    cfg.modResults.contents += `
${MARK}
dependencies {
    implementation 'com.google.mlkit:text-recognition:16.0.1'
}
`;
    return cfg;
  });
};
