// Android's own alerts, text cursors and pickers take their colour from the
// theme's accent, which is a stock teal unless the app sets one. This gives them
// the app's tint (src/theme/tokens.ts), light and dark.

const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles } = require("expo/config-plugins");

const NAME = "colorAccent";

const setColor = (value) => (config) => {
  config.modResults = AndroidConfig.Colors.assignColorValue(config.modResults, { name: NAME, value });
  return config;
};

/** @param {import("expo/config").ExpoConfig} config */
module.exports = function withAndroidAccent(config, { light, dark }) {
  config = withAndroidColors(config, setColor(light));
  config = withAndroidColorsNight(config, setColor(dark));
  return withAndroidStyles(config, (c) => {
    c.modResults = AndroidConfig.Styles.assignStylesValue(c.modResults, { add: true, parent: AndroidConfig.Styles.getAppThemeGroup(), name: NAME, value: `@color/${NAME}` });
    return c;
  });
};
