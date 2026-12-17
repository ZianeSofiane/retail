export type FilterableProduct = {
  category: string
  name: string
  stock: number
  attributes?: Record<string, unknown>
}

export type CatalogFilters = {
  category: string
  query: string
  shape: string
  pattern: string
  inStock: boolean
}

export function attributeValue(product: FilterableProduct, key: 'shape' | 'pattern'): string | undefined {
  const value = product.attributes?.[key]
  return typeof value === 'string' && value.trim() ? value : undefined
}

export function filterProducts<T extends FilterableProduct>(products: T[], filters: CatalogFilters): T[] {
  const query = filters.query.trim().toLocaleLowerCase('fr')
  return products.filter((product) =>
    (filters.category === 'Tous' || product.category === filters.category) &&
    product.name.toLocaleLowerCase('fr').includes(query) &&
    (!filters.shape || attributeValue(product, 'shape') === filters.shape) &&
    (!filters.pattern || attributeValue(product, 'pattern') === filters.pattern) &&
    (!filters.inStock || product.stock > 0),
  )
}

export function attributeOptions(products: FilterableProduct[], key: 'shape' | 'pattern'): string[] {
  const values = products.flatMap((product) => {
    const value = attributeValue(product, key)
    return value ? [value] : []
  })
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, 'fr'))
}
