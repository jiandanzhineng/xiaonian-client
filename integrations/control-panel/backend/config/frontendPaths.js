'use strict';

const path = require('path');

const frontendDistDir = path.resolve(__dirname, '..', '..', 'frontend', 'dist');

module.exports = Object.freeze({
  frontendDistDir,
  frontendIndexPath: path.join(frontendDistDir, 'index.html'),
});
