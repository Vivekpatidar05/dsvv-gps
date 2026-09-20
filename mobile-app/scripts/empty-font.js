/**
 * Stands in for an icon font this app never draws.
 *
 * `expo-router` depends on `expo-symbols`, which imports the full Material
 * Symbols typeface — 962 KB — so that `NativeTabs` can turn a Material icon
 * name into an image source. This app does not use `NativeTabs`: it passes its
 * own `tabBar` to `Tabs` and draws every icon with `lucide-react-native`. The
 * font was still being copied into the Android build because Metro follows the
 * import whether or not the screen that would use it exists.
 *
 * The export below is the shape `@expo-google-fonts/*` modules have — a module
 * whose named export is an asset id. Resolving to `null` keeps the import
 * valid and the typeface out of the build. If `NativeTabs` is ever adopted,
 * delete the resolver entry in metro.config.js along with this file.
 */
module.exports = new Proxy(
  {},
  {
    get: () => null,
  },
)
