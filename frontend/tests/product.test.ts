import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localizedProduct, parseProducts } from '../src/product.ts'
import { filterProducts } from '../src/catalogFilters.ts'

const images = { './assets/storefront/ring.jpg': '/assets/ring.jpg' }
const rich = {
  _id: 'ring', slug: 'my-ring', category: 'Bagues', stock: 1,
  pricing: { amount: 38, currency: 'EUR' },
  media: { thumbnail: 'ring.jpg', gallery: ['ring.jpg'] },
  translations: { fr: { name: 'Bague', description: 'Une bague' }, en: { name: 'Ring', description: 'A ring' } },
  attributes: { pattern: 'flowers', ringSize: 52 },
}

test('reads nested product fields and localized text, including search', () => {
  const product = parseProducts([rich], images)[0]
  assert.equal(product.slug, 'my-ring')
  assert.deepEqual(product.gallery, ['/assets/ring.jpg'])
  const english = localizedProduct(product, 'en')
  assert.equal(english.name, 'Ring')
  assert.equal(english.description, 'A ring')
  assert.deepEqual(filterProducts([english], { category: 'Bagues', query: 'ring', shape: '', pattern: 'flowers', inStock: true }), [english])
})

test('falls back per field to French then legacy fields', () => {
  const product = parseProducts([{ ...rich, translations: { fr: { name: 'Bague', description: 'Description' }, en: { name: 'Ring' } } }], images)[0]
  assert.equal(localizedProduct(product, 'en').description, 'Description')
  assert.equal(localizedProduct(product, 'es').name, 'Bague')
  const legacy = parseProducts([{ id: 'old', name: 'Ancien', description: 'Ancienne description', category: 'Bagues', price: 10, stock: 0, image: 'ring.jpg' }], images)[0]
  assert.equal(localizedProduct(legacy, 'en').name, 'Ancien')
  assert.equal(localizedProduct(legacy, 'en').description, 'Ancienne description')
})

test('rejects invalid pricing and missing stock', () => {
  assert.throws(() => parseProducts([{ ...rich, stock: undefined }], images), /Invalid product/)
  assert.throws(() => parseProducts([{ ...rich, pricing: { amount: -1, currency: 'EUR' } }], images), /Invalid product/)
})
