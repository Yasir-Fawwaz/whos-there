'use strict';

const PORT = Number(process.env.WHOS_THERE_PORT) || 7357;
const HOST = '127.0.0.1';
const DISABLED = process.env.WHOS_THERE_DISABLE === '1';
const AUTO_OPEN = process.env.WHOS_THERE_OPEN === '1';

module.exports = { PORT, HOST, DISABLED, AUTO_OPEN };
