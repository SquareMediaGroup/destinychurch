// Dynamic layer over app.json. Everything static stays in app.json; this file
// only adds what can't be committed to a public repo, and what native code
// needs to share with JavaScript.
//
// Siri shortcuts (app-intents/) answer some questions without starting
// JavaScript, so they read the API's address from Info.plist. It comes from the
// same place as src/lib/config.ts, so the two can't point at different servers.
//
// Android push: Expo's push service delivers to Android through Firebase Cloud
// Messaging, which needs the Firebase project's google-services.json in the
// build. On EAS it comes from the GOOGLE_SERVICES_JSON file variable; locally,
// from an untracked ./google-services.json. Without either, the build still
// works, but Android phones can't get a push token (see README, "Android push").
const { existsSync } = require("fs");

function googleServicesFile() {
  if (process.env.GOOGLE_SERVICES_JSON) return process.env.GOOGLE_SERVICES_JSON;
  if (existsSync("./google-services.json")) return "./google-services.json";
  return undefined;
}

/** @param {import("expo/config").ConfigContext} ctx @returns {import("expo/config").ExpoConfig} */
module.exports = ({ config }) => {
  const file = googleServicesFile();
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL || config.extra?.apiBaseUrl;
  const ios = { ...config.ios, infoPlist: { ...config.ios?.infoPlist, D1ApiBaseUrl: apiBaseUrl } };
  return { ...config, ios, android: { ...config.android, ...(file ? { googleServicesFile: file } : {}) } };
};
