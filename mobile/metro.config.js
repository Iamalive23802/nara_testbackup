const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// 8 GB RAM + Desktop path: fewer workers avoids ETIMEDOUT on node_modules reads.
config.maxWorkers = 1;
config.resetCache = false;

module.exports = config;
