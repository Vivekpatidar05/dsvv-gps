// Learn more: https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config')
const path = require('node:path')

const config = getDefaultConfig(__dirname)

// See scripts/empty-font.js. Keeps an icon font this app never draws — pulled
// in transitively by expo-router — out of the Android build.
const UNUSED_FONT = '@expo-google-fonts/material-symbols'
const stub = path.resolve(__dirname, 'scripts/empty-font.js')
const upstream = config.resolver.resolveRequest

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith(UNUSED_FONT)) {
    return { type: 'sourceFile', filePath: stub }
  }
  return (upstream ?? context.resolveRequest)(context, moduleName, platform)
}

module.exports = config
