import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkoutDialogPhase, createOrderRequest, decidePayment, describeOrderStatus, fetchOrderStatus, isTerminalOrderStatus, submitOrder } from '../src/order.ts'

const products = [
  { id: 'bague', name: 'Bague Nymphéa', price: 38 },
  { id: 'collier', name: 'Collier', price: 48.5 },
]

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('maps cart quantities, prices and customer to the order API contract', () => {
  assert.deepEqual(createOrderRequest(' cust-001 ', products, { bague: 2, collier: 1 }), {
    customerId: 'cust-001',
    items: [
      { productId: 'bague', productName: 'Bague Nymphéa', quantity: 2, unitPrice: 38 },
      { productId: 'collier', productName: 'Collier', quantity: 1, unitPrice: 48.5 },
    ],
  })
  assert.throws(() => createOrderRequest(' ', products, { bague: 1 }))
  assert.throws(() => createOrderRequest('cust-001', products, {}))
})

test('posts JSON and returns the created order ID', async () => {
  const request = createOrderRequest('cust-001', products, { bague: 1 })
  globalThis.fetch = async (input, init) => {
    assert.equal(input, '/api/v1/orders')
    assert.equal(init?.method, 'POST')
    assert.deepEqual(init?.headers, { 'Content-Type': 'application/json' })
    assert.deepEqual(JSON.parse(String(init?.body)), request)
    return new Response(JSON.stringify({ id: 'order-123' }), { status: 201 })
  }
  assert.equal(await submitOrder(request), 'order-123')
})

test('rejects failed or malformed responses and network errors', async () => {
  const request = createOrderRequest('cust-001', products, { bague: 1 })
  globalThis.fetch = async () => new Response('unavailable', { status: 503 })
  await assert.rejects(submitOrder(request), /503/)
  globalThis.fetch = async () => new Response('{}', { status: 201 })
  await assert.rejects(submitOrder(request), /no ID/)
  globalThis.fetch = async () => { throw new Error('network error') }
  await assert.rejects(submitOrder(request), /network error/)
})

test('fetches the requested order status without caching', async () => {
  const controller = new AbortController()
  globalThis.fetch = async (input, init) => {
    assert.equal(input, '/api/v1/orders/order%2F123')
    assert.equal(init?.cache, 'no-store')
    assert.equal(init?.signal, controller.signal)
    return new Response(JSON.stringify({ id: 'order/123', status: 'STOCK_RESERVED' }))
  }
  assert.deepEqual(await fetchOrderStatus('order/123', controller.signal), { id: 'order/123', status: 'STOCK_RESERVED' })
})

test('rejects unavailable, malformed and mismatched order status responses', async () => {
  globalThis.fetch = async () => new Response('', { status: 404 })
  await assert.rejects(fetchOrderStatus('order-123'), /404/)
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'other', status: 'CREATED' }))
  await assert.rejects(fetchOrderStatus('order-123'), /Invalid/)
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'order-123' }))
  await assert.rejects(fetchOrderStatus('order-123'), /Invalid/)
  globalThis.fetch = async () => { throw new Error('network error') }
  await assert.rejects(fetchOrderStatus('order-123'), /network error/)
})

test('describes actual order states without inventing steps', () => {
  assert.equal(describeOrderStatus('CREATED').label, 'Commande créée')
  assert.equal(describeOrderStatus('STOCK_RESERVED').label, 'Stock réservé')
  assert.equal(describeOrderStatus('PAID').label, 'Paiement accepté')
  assert.equal(describeOrderStatus('CANCELLED').label, 'Commande annulée')
  assert.equal(describeOrderStatus('PAYMENT_FAILED').label, 'Échec du paiement')
  assert.equal(describeOrderStatus('NEW_STATE').description, 'Statut reçu : NEW_STATE')
})

test('describes each order state and unknown statuses in English', () => {
  const expected = {
    CREATED: ['Order created', 'Your order has been recorded.'],
    STOCK_RESERVED: ['Stock reserved', 'Stock is reserved while awaiting your payment decision.'],
    PAID: ['Payment accepted', 'Your order payment has been confirmed.'],
    CANCELLED: ['Order cancelled', 'The requested stock could not be reserved.'],
    PAYMENT_FAILED: ['Payment failed', 'Your order payment failed.'],
    NEW_STATE: ['Unknown status', 'Status received: NEW_STATE'],
  }
  for (const [status, [label, description]] of Object.entries(expected)) {
    assert.deepEqual(describeOrderStatus(status, 'en'), { label, description })
    assert.deepEqual(describeOrderStatus(status, 'fr'), describeOrderStatus(status))
  }
})

test('sends payment decisions for the selected order', async () => {
  for (const action of ['confirm', 'fail'] as const) {
    globalThis.fetch = async (input, init) => {
      assert.equal(input, `/api/v1/payments/order%2F123/${action}`)
      assert.equal(init?.method, 'POST')
      return new Response('{}')
    }
    await decidePayment('order/123', action)
  }
  globalThis.fetch = async () => new Response('', { status: 404 })
  await assert.rejects(decidePayment('order-123', 'confirm'), /404/)
})

test('stops polling only for terminal order states', () => {
  for (const status of ['PAID', 'PAYMENT_FAILED', 'CANCELLED']) assert.equal(isTerminalOrderStatus(status), true)
  for (const status of ['CREATED', 'STOCK_RESERVED', 'UNKNOWN']) assert.equal(isTerminalOrderStatus(status), false)
})

test('checkout dialog waits for a reservation before allowing payment', () => {
  assert.equal(checkoutDialogPhase('submitting'), 'submitting')
  assert.equal(checkoutDialogPhase('success'), 'waiting')
  assert.equal(checkoutDialogPhase('success', 'CREATED'), 'waiting')
  assert.equal(checkoutDialogPhase('success', 'UNKNOWN'), 'waiting')
  assert.equal(checkoutDialogPhase('success', 'STOCK_RESERVED'), 'payment')
  for (const status of ['PAID', 'PAYMENT_FAILED', 'CANCELLED']) {
    assert.equal(checkoutDialogPhase('success', status), 'terminal')
  }
  assert.equal(checkoutDialogPhase('error', 'STOCK_RESERVED'), 'error')
})
