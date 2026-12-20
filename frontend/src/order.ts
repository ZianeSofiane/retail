import type { Language } from './language'

export type OrderProduct = {
  id: string
  name: string
  price: number
}

export type CreateOrderRequest = {
  customerId: string
  items: {
    productId: string
    productName: string
    quantity: number
    unitPrice: number
  }[]
}

export function createOrderRequest(customerId: string, products: OrderProduct[], cart: Record<string, number>): CreateOrderRequest {
  const items = products
    .filter((product) => (cart[product.id] ?? 0) > 0)
    .map((product) => ({
      productId: product.id,
      productName: product.name,
      quantity: cart[product.id],
      unitPrice: product.price,
    }))
  if (!customerId.trim() || items.length === 0) throw new Error('Customer ID and cart are required')
  return { customerId: customerId.trim(), items }
}

export async function submitOrder(request: CreateOrderRequest): Promise<string> {
  const response = await fetch('/api/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  if (!response.ok) throw new Error(`Order request failed: ${response.status}`)
  const order: unknown = await response.json()
  if (typeof order !== 'object' || order === null || !('id' in order) ||
      typeof order.id !== 'string' || !order.id.trim()) {
    throw new Error('Order response has no ID')
  }
  return order.id
}

export type OrderStatus = {
  id: string
  status: string
}

export type CheckoutState = 'idle' | 'submitting' | 'success' | 'error'

export function checkoutDialogPhase(checkout: CheckoutState, status?: string): 'submitting' | 'waiting' | 'payment' | 'error' | 'terminal' {
  if (checkout === 'error') return 'error'
  if (checkout === 'submitting' || checkout === 'idle') return 'submitting'
  if (status && isTerminalOrderStatus(status)) return 'terminal'
  return status === 'STOCK_RESERVED' ? 'payment' : 'waiting'
}

export function isTerminalOrderStatus(status: string): boolean {
  return status === 'PAID' || status === 'PAYMENT_FAILED' || status === 'CANCELLED'
}

export class PaymentRequestError extends Error {
  status: number
  constructor(status: number) {
    super(`Payment request failed: ${status}`)
    this.status = status
  }
}

export async function decidePayment(id: string, action: 'confirm' | 'fail', signal?: AbortSignal): Promise<void> {
  const response = await fetch(`/api/v1/payments/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    signal,
  })
  if (!response.ok) throw new PaymentRequestError(response.status)
}

export async function fetchOrderStatus(id: string, signal?: AbortSignal): Promise<OrderStatus> {
  const response = await fetch(`/api/v1/orders/${encodeURIComponent(id)}`, { signal, cache: 'no-store' })
  if (!response.ok) throw new Error(`Order status request failed: ${response.status}`)
  const order: unknown = await response.json()
  if (typeof order !== 'object' || order === null || !('id' in order) || order.id !== id ||
      !('status' in order) || typeof order.status !== 'string' || !order.status.trim()) {
    throw new Error('Invalid order status response')
  }
  return { id, status: order.status }
}

export function describeOrderStatus(status: string, lang: Language = 'fr'): { label: string; description: string } {
  if (lang === 'en') {
    switch (status) {
      case 'CREATED': return { label: 'Order created', description: 'Your order has been recorded.' }
      case 'STOCK_RESERVED': return { label: 'Stock reserved', description: 'Stock is reserved while awaiting your payment decision.' }
      case 'PAID': return { label: 'Payment accepted', description: 'Your order payment has been confirmed.' }
      case 'CANCELLED': return { label: 'Order cancelled', description: 'The requested stock could not be reserved.' }
      case 'PAYMENT_FAILED': return { label: 'Payment failed', description: 'Your order payment failed.' }
      default: return { label: 'Unknown status', description: `Status received: ${status}` }
    }
  }
  switch (status) {
    case 'CREATED': return { label: 'Commande créée', description: 'Votre commande a été enregistrée.' }
    case 'STOCK_RESERVED': return { label: 'Stock réservé', description: 'Le stock est réservé en attendant votre décision de paiement.' }
    case 'PAID': return { label: 'Paiement accepté', description: 'Le paiement de votre commande a été confirmé.' }
    case 'CANCELLED': return { label: 'Commande annulée', description: 'Le stock demandé n’a pas pu être réservé.' }
    case 'PAYMENT_FAILED': return { label: 'Échec du paiement', description: 'Le paiement de votre commande a échoué.' }
    default: return { label: 'Statut non reconnu', description: `Statut reçu : ${status}` }
  }
}
