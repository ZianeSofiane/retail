// Run explicitly against the local catalog database.
const products = [
  ['collier-nymphea', 'Collier Nymphéa', 'Colliers', 48, 'product-3814.jpg'],
  ['boucles-leopard-rondes', 'Boucles Rondes Léopard', 'Boucles d’oreilles', 42, 'product-3808.jpg'],
  ['bague-nymphea', 'Bague Nymphéa Bleu', 'Bagues', 38, 'product-3807.jpg'],
  ['bague-zebre', 'Bague Zèbre', 'Bagues', 35, 'product-3804.jpg'],
  ['boucles-leopard-rectangles', 'Boucles Rectangles Léopard', 'Boucles d’oreilles', 42, 'product-3803.jpg'],
  ['boucles-zebre-rondes', 'Boucles Rondes Zèbre', 'Boucles d’oreilles', 42, 'product-3809.jpg'],
  ['bague-leopard', 'Bague Léopard Dorée', 'Bagues', 38, 'product-3806.jpg'],
  ['boucles-zebre-dorees', 'Boucles Zèbre Dorées', 'Boucles d’oreilles', 40, 'product-3810.jpg'],
  ['collier-paysage', 'Collier Paysage', 'Colliers', 48, 'product-3813.jpg'],
  ['boucles-fleurs-rouges', 'Boucles Fleurs Rouges', 'Boucles d’oreilles', 42, 'product-3811.jpg'],
  ['boucles-paysage', 'Boucles Paysage Doré', 'Boucles d’oreilles', 45, 'product-3812.jpg'],
  ['bague-nuit-etoilee', 'Bague Nuit Étoilée', 'Bagues', 38, 'product-3802.jpg'],
  ['bague-fleur', 'Bague Fleur sur l’Eau', 'Bagues', 38, 'product-3805.jpg'],
  ['coquelicots', 'Boucles Coquelicots Éclatants', 'Boucles d’oreilles', 45, 'coquelicots.png'],
  ['nuit-etoilee', 'Médaillon Nuit Étoilée', 'Colliers', 58, 'nuit-etoilee.png'],
  ['tournesols', 'Boucles Tournesols d’Automne', 'Boucles d’oreilles', 42, 'tournesols.png'],
  ['azur', 'Boucles Teardrop Azur', 'Boucles d’oreilles', 48, 'azur.png'],
]

// Demo attributes are illustrative and can be edited in MongoDB.
const attributes = {
  'collier-nymphea': { pattern: 'water lily' },
  'boucles-leopard-rondes': { shape: 'round', pattern: 'leopard' },
  'bague-nymphea': { pattern: 'water lily' },
  'bague-zebre': { pattern: 'zebra' },
  'boucles-leopard-rectangles': { shape: 'rectangle', pattern: 'leopard' },
  'boucles-zebre-rondes': { shape: 'round', pattern: 'zebra' },
  'bague-leopard': { pattern: 'leopard' },
  'boucles-zebre-dorees': { pattern: 'zebra' },
  'collier-paysage': { pattern: 'landscape' },
  'boucles-fleurs-rouges': { pattern: 'flowers' },
  'boucles-paysage': { pattern: 'landscape' },
  'bague-nuit-etoilee': { pattern: 'starry night' },
  'bague-fleur': { pattern: 'flowers' },
  'coquelicots': { pattern: 'flowers' },
  'nuit-etoilee': { pattern: 'starry night' },
  'tournesols': { pattern: 'sunflowers' },
  'azur': { shape: 'drop', pattern: 'azure' },
}

const englishNames = [
  'Water Lily Necklace', 'Round Leopard Earrings', 'Blue Water Lily Ring', 'Zebra Ring',
  'Rectangular Leopard Earrings', 'Round Zebra Earrings', 'Golden Leopard Ring',
  'Golden Zebra Earrings', 'Landscape Necklace', 'Red Flower Earrings',
  'Golden Landscape Earrings', 'Starry Night Ring', 'Flower on Water Ring',
  'Radiant Poppy Earrings', 'Starry Night Pendant', 'Autumn Sunflower Earrings',
  'Azure Teardrop Earrings',
]

let inserted = 0
products.forEach(([id, name, category, price, image], sortOrder) => {
  const result = db.products.updateOne(
    { _id: id },
    { $setOnInsert: {
      slug: id, category, pricing: { amount: price, currency: 'EUR' },
      media: { thumbnail: image, gallery: [image] },
      translations: {
        fr: { name, description: 'Bijou de la collection de démonstration.' },
        en: { name: englishNames[sortOrder], description: 'Jewelry from the demo collection.' },
      },
      sortOrder, attributes: attributes[id],
    } },
    { upsert: true },
  )
  inserted += result.upsertedCount
})
print(`Inserted ${inserted} products; existing products were preserved.`)
