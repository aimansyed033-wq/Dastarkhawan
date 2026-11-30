// Learn more https://docs.expo.dev/guides/customizing-metro
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { FileStore } = require('metro-cache');

const config = getDefaultConfig(__dirname);

// Keep Metro's build cache inside the project on D: instead of the Windows
// temp folder on C:, which is nearly full on this PC.
config.cacheStores = [new FileStore({ root: path.join(__dirname, '.metro-cache') })];

module.exports = config;
