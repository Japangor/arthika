'use strict';
const cfg = require('./config');
global.__BILLING_CFG = cfg;
const { createRouter, mountWebhook } = require('./routes');
const stripe = require('./stripe');
const store = require('./store');
module.exports = { cfg, createRouter, mountWebhook, stripe, store };
