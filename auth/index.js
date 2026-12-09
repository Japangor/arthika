'use strict';
const { createAuthRouter } = require('./auth-routes');
const { createUsersApi, isPro, validSignup, verifyPassword, throttled } = require('./users');
const { sendMail, mailConfigured, passwordResetEmail } = require('./mail');
const { parseCookies, setCookie, clearCookie } = require('./cookies');
const { renderAccountPage } = require('./ui');
const {
  attachUserToCheckoutParams,
  grantFromCheckoutSession,
  grantFromSubscription,
} = require('./stripe-bridge');

function createAuth(opts) {
  const auth = createAuthRouter(opts);
  return {
    ...auth,
    renderAccountPage: (pageOpts = {}) =>
      renderAccountPage({
        siteName: opts.siteName || opts.appId,
        ...pageOpts,
      }),
  };
}

module.exports = {
  createAuth,
  createAuthRouter,
  createUsersApi,
  isPro,
  validSignup,
  verifyPassword,
  throttled,
  sendMail,
  mailConfigured,
  passwordResetEmail,
  parseCookies,
  setCookie,
  clearCookie,
  renderAccountPage,
  attachUserToCheckoutParams,
  grantFromCheckoutSession,
  grantFromSubscription,
};
