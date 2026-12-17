// Initial quantities for demo products. Existing inventory is never overwritten.
const products = [
  ['collier-nymphea', 1],
  ['boucles-leopard-rondes', 1],
  ['bague-nymphea', 1],
  ['bague-zebre', 1],
  ['boucles-leopard-rectangles', 1],
  ['boucles-zebre-rondes', 1],
  ['bague-leopard', 1],
  ['boucles-zebre-dorees', 1],
  ['collier-paysage', 1],
  ['boucles-fleurs-rouges', 1],
  ['boucles-paysage', 1],
  ['bague-nuit-etoilee', 1],
  ['bague-fleur', 1],
  ['coquelicots', 2],
  ['nuit-etoilee', 1],
  ['tournesols', 4],
  ['azur', 3],
]

const inventory = db.getSiblingDB('inventory')
let inserted = 0
products.forEach(([id, quantity]) => {
  const result = inventory.stock.updateOne(
    { _id: id },
    { $setOnInsert: { available: quantity, onHand: quantity } },
    { upsert: true },
  )
  inserted += result.upsertedCount
})
print(`Inserted ${inserted} of ${products.length} demo stock records; existing inventory was preserved.`)
