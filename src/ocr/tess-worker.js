'use strict';
// Luồng nền chạy tesseract.js. Trong Electron, thư viện nhận nhầm môi trường "electron" và coi đường dẫn dữ liệu ngôn ngữ là URL
// (rồi treo); giả lập "không phải electron" để nó đọc thẳng file tiếng Việt đi kèm.
const Module = require('module'), orig = Module._load;
Module._load = function (req, ...a) { return req === 'is-electron' ? () => false : orig.call(this, req, ...a); };
require('tesseract.js/src/worker-script/node/index.js');
