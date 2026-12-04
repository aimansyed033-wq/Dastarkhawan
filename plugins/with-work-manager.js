// Fixes the Android APK closing on start ("Failed to create an instance of class
// androidx.work.impl.WorkDatabase"). react-native-maps brings in WorkManager 2.9, which can't open
// its database once a newer Room (2.7, from another library) is in the app. WorkManager 2.10 works
// with Room 2.7, so the app asks for that version; Gradle then uses it for every library.
const { withAppBuildGradle } = require('expo/config-plugins');

const WORK_VERSION = '2.10.1';
const MARK = '// dastarkhawan: WorkManager that works with Room 2.7';

module.exports = function withWorkManager(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARK)) {
      cfg.modResults.contents += `
${MARK}
dependencies {
    implementation "androidx.work:work-runtime:${WORK_VERSION}"
    implementation "androidx.work:work-runtime-ktx:${WORK_VERSION}"
}
`;
    }
    return cfg;
  });
};
