// Add document fields to legacy products without overwriting existing values.
const englishNames = {
  'collier-nymphea': 'Water Lily Necklace',
  'boucles-leopard-rondes': 'Round Leopard Earrings',
  'bague-nymphea': 'Blue Water Lily Ring',
  'bague-zebre': 'Zebra Ring',
  'boucles-leopard-rectangles': 'Rectangular Leopard Earrings',
  'boucles-zebre-rondes': 'Round Zebra Earrings',
  'bague-leopard': 'Golden Leopard Ring',
  'boucles-zebre-dorees': 'Golden Zebra Earrings',
  'collier-paysage': 'Landscape Necklace',
  'boucles-fleurs-rouges': 'Red Flower Earrings',
  'boucles-paysage': 'Golden Landscape Earrings',
  'bague-nuit-etoilee': 'Starry Night Ring',
  'bague-fleur': 'Flower on Water Ring',
  coquelicots: 'Radiant Poppy Earrings',
  'nuit-etoilee': 'Starry Night Pendant',
  tournesols: 'Autumn Sunflower Earrings',
  azur: 'Azure Teardrop Earrings',
}
let updated = 0
db.products.find().forEach((product) => {
  const set = {}
  if (product.slug == null) set.slug = String(product._id)
  if (product.pricing == null && product.price != null) {
    set.pricing = { amount: product.price, currency: 'EUR' }
  }
  if (product.media == null && typeof product.image === 'string') {
    set.media = { thumbnail: product.image, gallery: [product.image] }
  }
  if (product.translations == null && typeof product.name === 'string') {
    set.translations = { fr: { name: product.name, description: product.description || (englishNames[product._id] ? 'Bijou de la collection de démonstration.' : '') } }
    if (englishNames[product._id]) {
      set.translations.en = { name: englishNames[product._id], description: 'Jewelry from the demo collection.' }
    }
  }
  if (Object.keys(set).length) {
    let changed = false
    Object.entries(set).forEach(([key, value]) => {
      const result = db.products.updateOne({ _id: product._id, [key]: null }, { $set: { [key]: value } })
      changed = changed || result.modifiedCount > 0
    })
    if (changed) updated++
  }
})
print(`Enriched ${updated} products; legacy fields and existing document values were preserved.`)
