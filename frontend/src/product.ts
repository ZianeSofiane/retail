export type Translation = { name?: string, description?: string }
export type Product = {
  id: string
  slug: string
  category: string
  price: number
  currency: string
  stock: number
  image: string
  gallery: string[]
  translations: Record<string, Translation>
  name: string
  description: string
  attributes?: Record<string, unknown>
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

export function localizedProduct(product: Product, lang: string): Product {
  const selected = product.translations[lang]
  const french = product.translations.fr
  return {
    ...product,
    name: selected?.name || french?.name || product.name,
    description: selected?.description || french?.description || product.description,
  }
}

export function parseProducts(data: unknown, images: Record<string, string>): Product[] {
  if (!Array.isArray(data)) throw new Error('Invalid catalog response')
  return data.map((item: unknown) => {
    const product = object(item)
    if (!product) throw new Error('Invalid product')
    const pricing = object(product.pricing)
    const media = object(product.media)
    const id = typeof product._id === 'string' ? product._id : product.id
    const price = pricing?.amount ?? product.price
    const currency = pricing?.currency ?? 'EUR'
    const thumbnail = media?.thumbnail ?? product.image
    const translationData = object(product.translations) ?? {}
    const translations: Record<string, Translation> = {}
    for (const [language, raw] of Object.entries(translationData)) {
      const entry = object(raw)
      if (entry) translations[language] = {
        name: typeof entry.name === 'string' ? entry.name : undefined,
        description: typeof entry.description === 'string' ? entry.description : undefined,
      }
    }
    const legacyName = typeof product.name === 'string' ? product.name : ''
    const legacyDescription = typeof product.description === 'string' ? product.description : ''
    const name = translations.fr?.name || legacyName || Object.values(translations).find((entry) => entry.name)?.name
    if (typeof id !== 'string' || !id || !name || typeof product.category !== 'string' ||
        typeof price !== 'number' || !Number.isFinite(price) || price < 0 ||
        typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) ||
        typeof product.stock !== 'number' || !Number.isInteger(product.stock) || product.stock < 0 ||
        typeof thumbnail !== 'string') throw new Error('Invalid product fields')
    const resolveImage = (image: string) => {
      const url = images[`./assets/storefront/${image}`]
      if (!url) throw new Error(`Unknown product image: ${image}`)
      return url
    }
    const gallery = Array.isArray(media?.gallery) ? media.gallery.map((image: unknown) => {
      if (typeof image !== 'string') throw new Error('Invalid product gallery')
      return resolveImage(image)
    }) : []
    return {
      id, slug: typeof product.slug === 'string' ? product.slug : id,
      category: product.category.replace("'", '’'),
      price, currency, stock: product.stock, image: resolveImage(thumbnail), gallery,
      translations, name, description: translations.fr?.description || legacyDescription,
      attributes: object(product.attributes),
    }
  })
}
