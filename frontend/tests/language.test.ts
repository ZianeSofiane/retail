import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copy } from '../src/language.ts'

test('provides complete French and English storefront copy', () => {
  assert.deepEqual(Object.keys(copy.fr).sort(), Object.keys(copy.en).sort())
  for (const translations of Object.values(copy)) {
    for (const value of Object.values(translations)) assert.ok(value.trim())
  }
  assert.equal(copy.en.brand, 'Hand-Painted Art Jewelry')
  assert.equal(copy.en.cart, 'Your cart')
  assert.equal(copy.en.tracking, 'Order tracking')
  assert.equal(copy.en.pay, 'Pay')
})
