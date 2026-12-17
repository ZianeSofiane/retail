import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attributeOptions, filterProducts } from '../src/catalogFilters.ts'

const products = [
  { name: 'Boucles Léopard', category: 'Boucles d’oreilles', stock: 1, attributes: { shape: 'round', pattern: 'leopard' } },
  { name: 'Boucles Zèbre', category: 'Boucles d’oreilles', stock: 0, attributes: { shape: 'rectangle', pattern: 'zebra' } },
  { name: 'Bague Léopard', category: 'Bagues', stock: 2, attributes: { pattern: 'leopard' } },
  { name: 'Bague simple', category: 'Bagues', stock: 1 },
  { name: 'Bague ancienne', category: 'Bagues', stock: 1, attributes: { shape: null, pattern: 123 } },
]
const all = { category: 'Tous', query: '', shape: '', pattern: '', inStock: false }

test('combines category, search, shape, pattern and stock', () => {
  assert.deepEqual(filterProducts(products, { ...all, category: 'Boucles d’oreilles', query: 'léopard', shape: 'round', pattern: 'leopard', inStock: true }), [products[0]])
  assert.deepEqual(filterProducts(products, { ...all, category: 'Boucles d’oreilles', inStock: true }), [products[0]])
  assert.deepEqual(filterProducts(products, { ...all, category: 'Boucles d’oreilles', pattern: 'zebra', inStock: true }), [])
})

test('missing and non-string attributes are unset rather than matching a filter', () => {
  assert.deepEqual(filterProducts(products, { ...all, category: 'Bagues', pattern: 'leopard' }), [products[2]])
  assert.deepEqual(filterProducts(products, { ...all, category: 'Bagues', shape: 'round' }), [])
  assert.equal(filterProducts(products, all).length, 5)
})

test('options are unique and derived from current filtered products', () => {
  const earrings = filterProducts(products, { ...all, category: 'Boucles d’oreilles' })
  assert.deepEqual(attributeOptions(earrings, 'pattern'), ['leopard', 'zebra'])
  assert.deepEqual(attributeOptions(earrings, 'shape'), ['rectangle', 'round'])
  assert.deepEqual(attributeOptions(filterProducts(products, { ...all, inStock: true }), 'pattern'), ['leopard'])
})
