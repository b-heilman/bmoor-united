const {join} = require('node:path');
const {pathToFileURL} = require('node:url');

module.exports = {
    extension: ['ts', 'tsx'],
    // spec: ['./src/**.spec.{js,ts,jsx,tsx}', ],
    // conditions loads sibling packages from src, so specs don't need a build first
    'node-option': [
        // ts-node, except for what's in node_modules
        'loader=' + pathToFileURL(join(__dirname, 'ci/loader.mjs')),
        'conditions=bmoor-source'
    ],
    // "require": "ts-node/esm-register"
    "enable-source-maps": true
};