module.exports = {
    extension: ['ts', 'tsx'],
    // spec: ['./src/**.spec.{js,ts,jsx,tsx}', ],
    // conditions loads sibling packages from src, so specs don't need a build first
    'node-option': ['loader=ts-node/esm', 'conditions=bmoor-source'],
    // "require": "ts-node/esm-register"
    "enable-source-maps": true
};