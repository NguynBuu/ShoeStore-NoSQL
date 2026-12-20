export const isStripe = (order) => order?.paymentMethod === 'STRIPE';
export function paymentStatus(order) {
  if (order?.payment?.status) return order.payment.status;
  if (isStripe(order)) return 'UNPAID';
  return order?.status === 'COMPLETED' ? 'PAID' : order?.status === 'CANCELLED' ? 'VOIDED' : 'UNPAID';
}
export const canAdvanceOrder = (order) => !isStripe(order) || paymentStatus(order) === 'PAID';
export const awaitingPayment = (order) => isStripe(order) && order.status === 'PENDING' && paymentStatus(order) === 'UNPAID';
export const paymentMethodLabel = (order) => isStripe(order) ? 'Stripe (thử nghiệm)' : 'Thanh toán khi nhận hàng (COD)';

export function stripeCheckoutUrl(order) {
  if (!awaitingPayment(order) || !/^cs_test_[a-zA-Z0-9]+$/.test(order.payment?.checkoutSessionId ?? '')) return null;
  try {
    const url = new URL(order.payment.checkoutUrl);
    if (url.origin === 'https://checkout.stripe.com' && !url.username && !url.password) return url.href;
  } catch { /* Session URL is unavailable. */ }
  return null;
}

const resumeKey = (userId, orderId) => 'shoestore.stripe.resume.v1:' + userId + ':' + orderId;
export function saveStripeResume(userId, orderId, payload) {
  try {
    if (payload) sessionStorage.setItem(resumeKey(userId, orderId), JSON.stringify(payload));
    else sessionStorage.removeItem(resumeKey(userId, orderId));
  } catch { /* Storage may be unavailable. */ }
}
export function readStripeResume(userId, orderId) {
  try {
    const payload = JSON.parse(sessionStorage.getItem(resumeKey(userId, orderId)));
    return payload?.paymentMethod === 'STRIPE' && payload.idempotencyKey ? payload : null;
  } catch { return null; }
}
