'use strict';
const cfg = require('./config');
global.__BILLING_CFG = cfg;
const { createRouter, mountWebhook } = require('./routes');
const stripe = require('./stripe');
const store = require('./store');
module.exports = { setAuth: require('./routes').setAuth,  cfg, createRouter, mountWebhook, stripe, store };
