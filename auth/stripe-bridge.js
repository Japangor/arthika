/**
 * Helpers to bind Stripe checkout / portal / webhook grants to auth users.
 * Apps keep their own Stripe price lookup; this only attaches identity.
 */

/**
 * @param {object} opts
 * @param {object} opts.users — createUsersApi instance
 * @param {(req) => object|null} opts.sessionUser
 */
function attachUserToCheckoutParams(params, user, { appId, kind } = {}) {
  const out = { ...params };
  out.client_reference_id = user.id;
  out.metadata = {
    ...(out.metadata || {}),
    app: appId,
    kind,
    user_id: user.id,
  };
  if (out.mode === 'subscription' || out.subscription_data) {
    out.subscription_data = {
      ...(out.subscription_data || {}),
      metadata: {
        ...(out.subscription_data?.metadata || {}),
        app: appId,
        kind,
        user_id: user.id,
      },
    };
  }
  if (out.payment_intent_data) {
    out.payment_intent_data = {
      ...out.payment_intent_data,
      metadata: {
        ...(out.payment_intent_data.metadata || {}),
        app: appId,
        kind,
        user_id: user.id,
      },
    };
  }
  // Prefer Stripe customer reuse when we already have one
  if (user.stripe_customer) {
    out.customer = user.stripe_customer;
    delete out.customer_email;
  } else if (user.email && !out.customer_email) {
    out.customer_email = user.email;
  }
  return out;
}

/** Grant / revoke Pro on the auth user from a Stripe Checkout session object. */
function grantFromCheckoutSession(users, session, { lifetime = false } = {}) {
  const userId =
    session.client_reference_id ||
    session.metadata?.user_id ||
    null;
  let user = userId ? users.userById(userId) : null;
  if (!user && session.customer) {
    user = users.userByStripeCustomer(String(session.customer));
  }
  if (!user && (session.customer_email || session.customer_details?.email)) {
    const email = session.customer_email || session.customer_details?.email;
    const raw = users.userByEmail(email);
    if (raw) user = users.publicUser(raw);
  }
  if (!user) return null;

  const isLife =
    lifetime ||
    session.mode === 'payment' ||
    session.metadata?.kind === 'lifetime';

  return users.grantPro(user.id, {
    status: isLife ? 'lifetime' : 'active',
    lifetime: isLife,
    stripe_customer: session.customer ? String(session.customer) : undefined,
    stripe_subscription: session.subscription ? String(session.subscription) : undefined,
    expires_at: null,
  });
}

/** Sync subscription status onto the user row. */
function grantFromSubscription(users, sub, emailHint) {
  const userId = sub.metadata?.user_id || null;
  let user = userId ? users.userById(userId) : null;
  if (!user && sub.customer) user = users.userByStripeCustomer(String(sub.customer));
  if (!user && emailHint) {
    const raw = users.userByEmail(emailHint);
    if (raw) user = users.publicUser(raw);
  }
  if (!user) return null;

  const active = ['active', 'trialing', 'past_due'].includes(sub.status);
  if (!active) return users.revokePro(user.id);

  return users.grantPro(user.id, {
    status: sub.status,
    stripe_customer: String(sub.customer),
    stripe_subscription: sub.id,
    expires_at: sub.current_period_end ? sub.current_period_end * 1000 : null,
  });
}

module.exports = { attachUserToCheckoutParams, grantFromCheckoutSession, grantFromSubscription };
