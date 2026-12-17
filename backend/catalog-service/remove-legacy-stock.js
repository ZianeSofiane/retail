// Remove legacy catalog stock only when every affected product has an inventory record.
const catalog = db.getSiblingDB('catalog')
const inventory = db.getSiblingDB('inventory')
const missing = []
catalog.products.find({ stock: { $exists: true } }, { _id: 1 }).forEach((product) => {
  if (!inventory.stock.findOne({ _id: product._id })) missing.push(product._id)
})
if (missing.length) {
  throw new Error(`Missing inventory for ${missing.join(', ')}; resolve before removing legacy stock`)
}
const result = catalog.products.updateMany({ stock: { $exists: true } }, { $unset: { stock: '' } })
print(`Removed legacy stock from ${result.modifiedCount} products; inventory was not changed.`)
