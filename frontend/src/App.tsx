import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { attributeOptions, filterProducts } from './catalogFilters'
import { createOrderRequest, decidePayment, describeOrderStatus, fetchOrderStatus, isTerminalOrderStatus, PaymentRequestError, submitOrder } from './order'
import type { OrderStatus } from './order'
import frontPage from './assets/storefront/front-page.jpg'
import './App.css'

type Category = 'Tous' | 'Bagues' | 'Colliers' | 'Bracelets' | "Boucles d’oreilles"
type Product = {
  id: string
  name: string
  category: string
  price: number
  stock: number
  image: string
  attributes?: Record<string, unknown>
}

const images = import.meta.glob<string>('./assets/storefront/*.{jpg,png}', { eager: true, query: '?url', import: 'default' })

function parseProducts(data: unknown): Product[] {
  if (!Array.isArray(data)) throw new Error('Invalid catalog response')
  return data.map((item: unknown) => {
    if (typeof item !== 'object' || item === null) throw new Error('Invalid product')
    const product = item as Record<string, unknown>
    const { id, name, category, price, stock, image, attributes } = product
    if (typeof id !== 'string' || typeof name !== 'string' || typeof category !== 'string' ||
        typeof price !== 'number' || !Number.isFinite(price) || price < 0 ||
        typeof stock !== 'number' || !Number.isInteger(stock) || stock < 0 || typeof image !== 'string') {
      throw new Error('Invalid product fields')
    }
    const imageUrl = images[`./assets/storefront/${image}`]
    if (!imageUrl) throw new Error(`Unknown product image: ${image}`)
    const productAttributes = typeof attributes === 'object' && attributes !== null && !Array.isArray(attributes)
      ? attributes as Record<string, unknown> : undefined
    return { id, name, category, price, stock, image: imageUrl, attributes: productAttributes }
  })
}

const categories: Category[] = ['Tous', 'Bagues', 'Colliers', 'Bracelets', 'Boucles d’oreilles']
const attributeLabels: Record<string, string> = {
  round: 'Ronde', rectangle: 'Rectangle', diamond: 'Losange', drop: 'Goutte',
  leopard: 'Léopard', zebra: 'Zèbre', 'water lily': 'Nymphéa', landscape: 'Paysage',
  'starry night': 'Nuit étoilée', flowers: 'Fleurs', sunflowers: 'Tournesols', azure: 'Azur',
}
const attributeLabel = (value: string) => attributeLabels[value] ?? value
const money = (amount: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(amount)

function SearchIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></svg>
}

function CartIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h2l2 10h10l2-7H6" /><circle cx="9" cy="19" r="1" /><circle cx="17" cy="19" r="1" /></svg>
}

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('retail-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch (error) {
    console.warn('Impossible de lire la préférence de thème.', error)
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function PaymentDialog({ orderId, onAccepted }: { orderId: string, onAccepted: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const actionRef = useRef(false)
  const [action, setAction] = useState<'confirm' | 'fail' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function choose(next: 'confirm' | 'fail') {
    if (actionRef.current || (action && action !== next)) return
    actionRef.current = true
    setAction(next)
    setBusy(true)
    setError('')
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    try {
      await decidePayment(orderId, next, controller.signal)
      onAccepted()
    } catch (reason) {
      console.error('Impossible de confirmer la décision de paiement.', reason)
      if (reason instanceof PaymentRequestError && (reason.status === 404 || reason.status === 422)) {
        setAction(null)
        setError(reason.status === 404 ? 'Le paiement est en cours de préparation. Réessayez dans quelques secondes.' : 'Le montant est invalide. Annulez le paiement pour libérer le stock.')
      } else {
        setError('La décision n’a pas été confirmée. Elle a peut-être été enregistrée ; réessayez la même action dans quelques secondes.')
      }
    } finally {
      clearTimeout(timeout)
      actionRef.current = false
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="payment-dialog" aria-labelledby="payment-title" onCancel={(event) => event.preventDefault()}>
    <h2 id="payment-title">Paiement de votre commande</h2>
    <p>Votre article est réservé. Choisissez de payer ou d’annuler le paiement. Ceci est une simulation.</p>
    {error && <p className="payment-error" role="alert">{error}</p>}
    <div className="payment-actions">
      <button type="button" disabled={busy || action === 'fail'} onClick={() => void choose('confirm')}>{busy && action === 'confirm' ? 'Envoi…' : 'Payer'}</button>
      <button type="button" disabled={busy || action === 'confirm'} onClick={() => void choose('fail')}>{busy && action === 'fail' ? 'Envoi…' : 'Annuler le paiement'}</button>
    </div>
  </dialog>
}

function OrderTracking({ orderId, onTerminal }: { orderId: string, onTerminal: () => void }) {
  const [order, setOrder] = useState<OrderStatus | null>(null)
  const [error, setError] = useState(false)
  const [paymentAccepted, setPaymentAccepted] = useState(false)

  useEffect(() => {
    if (!orderId) return
    let active = true
    let pollTimer: ReturnType<typeof setTimeout>
    let requestTimer: ReturnType<typeof setTimeout>
    let controller: AbortController

    async function refresh() {
      controller = new AbortController()
      requestTimer = setTimeout(() => controller.abort(), 10000)
      let terminal = false
      try {
        const updated = await fetchOrderStatus(orderId, controller.signal)
        if (!active) return
        setOrder(updated)
        setError(false)
        terminal = isTerminalOrderStatus(updated.status)
        if (terminal) onTerminal()
      } catch (reason) {
        if (!active) return
        console.error('Impossible de récupérer le statut de la commande.', reason)
        setError(true)
      } finally {
        clearTimeout(requestTimer)
        if (active && !terminal) pollTimer = setTimeout(refresh, 5000)
      }
    }

    void refresh()
    return () => {
      active = false
      controller.abort()
      clearTimeout(pollTimer)
      clearTimeout(requestTimer)
    }
  }, [orderId, onTerminal])

  const currentOrder = order?.id === orderId ? order : null
  const details = currentOrder ? describeOrderStatus(currentOrder.status) : null
  const terminal = currentOrder ? isTerminalOrderStatus(currentOrder.status) : false
  return <><section className="panel tracking-panel" aria-labelledby="tracking-title">
    <div className="panel-heading tracking-heading">
      <div><span className="panel-eyebrow">DE L’ATELIER À CHEZ VOUS</span><h2 id="tracking-title">Suivi de commande</h2></div>
    </div>
    <div className="tracking-content">
      {!orderId ? <p className="tracking-note">Passez une commande pour suivre son statut ici.</p> : <>
        <p className="order-number">Commande <strong className="break-all">{orderId}</strong></p>
        {details && <div className="tracking-current" aria-live="polite">
          <strong>{details.label}</strong><p>{details.description}</p>
        </div>}
        {!details && !error && <p role="status">Chargement du statut…</p>}
        {error && <p className="tracking-error" role="alert">Impossible d’actualiser le statut. {details ? 'Le statut affiché peut être obsolète. ' : ''}Nouvelle tentative automatique dans quelques secondes.</p>}
        {paymentAccepted && !terminal && <p className="tracking-note" role="status">Décision enregistrée. Mise à jour de la commande en cours…</p>}
        {!terminal && <p className="tracking-note">Actualisation automatique toutes les 5 secondes.</p>}
      </>}
    </div>
  </section>
  {currentOrder?.status === 'STOCK_RESERVED' && !paymentAccepted &&
    <PaymentDialog orderId={orderId} onAccepted={() => setPaymentAccepted(true)} />}
  </>
}

function App() {
  const [category, setCategory] = useState<Category>('Tous')
  const [query, setQuery] = useState('')
  const [shape, setShape] = useState('')
  const [pattern, setPattern] = useState('')
  const [inStock, setInStock] = useState(false)
  const [cart, setCart] = useState<Record<string, number>>({ coquelicots: 1, 'nuit-etoilee': 1 })
  const [cartOpen, setCartOpen] = useState(true)
  const [theme, setTheme] = useState(getInitialTheme)
  const [products, setProducts] = useState<Product[]>([])
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [catalogAttempt, setCatalogAttempt] = useState(0)
  const [customerId, setCustomerId] = useState('')
  const [checkoutState, setCheckoutState] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle')
  const [orderId, setOrderId] = useState('')
  const [trackingComplete, setTrackingComplete] = useState(true)
  const submitting = useRef(false)
  const setTrackingCompleteTrue = useCallback(() => setTrackingComplete(true), [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function refresh() {
      try {
        const catalog = await fetch('/api/v1/products', { signal: controller.signal, cache: 'no-store' })
        if (!catalog.ok) throw new Error('Catalog or inventory unavailable')
        const loaded = parseProducts(await catalog.json() as unknown)
        if (!active) return
        setProducts(loaded)
        setCatalogState('ready')
      } catch (error) {
        if (!active) return
        console.error('Impossible de charger le catalogue ou le stock.', error)
        setCatalogState('error')
      } finally {
        if (active) timer = setTimeout(refresh, 5000)
      }
    }
    void refresh()
    return () => { active = false; controller.abort(); clearTimeout(timer) }
  }, [catalogAttempt])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.style.colorScheme = theme
    try {
      localStorage.setItem('retail-theme', theme)
    } catch (error) {
      console.warn('Impossible d’enregistrer la préférence de thème.', error)
    }
  }, [theme])

  const filters = useMemo(() => ({ category, query, shape, pattern, inStock }), [category, query, shape, pattern, inStock])
  const visibleProducts = useMemo(() => filterProducts(products, filters), [products, filters])
  const shapes = useMemo(() => attributeOptions(filterProducts(products, { ...filters, shape: '', pattern: '' }), 'shape'), [products, filters])
  const patterns = useMemo(() => attributeOptions(filterProducts(products, { ...filters, pattern: '' }), 'pattern'), [products, filters])
  const cartItems = products.filter((product) => (cart[product.id] ?? 0) > 0)
  const itemCount = cartItems.reduce((sum, product) => sum + cart[product.id], 0)
  const total = cartItems.reduce((sum, product) => sum + product.price * cart[product.id], 0)
  const unavailableCart = cartItems.some((product) => cart[product.id] > product.stock)

  function addToCart(product: Product) {
    if (submitting.current) return
    setCart((current) => ({ ...current, [product.id]: Math.min((current[product.id] ?? 0) + 1, product.stock) }))
    if (checkoutState === 'success') setCheckoutState('idle')
    setCartOpen(true)
  }

  function removeFromCart(id: string) {
    if (submitting.current) return
    setCart((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || !trackingComplete || !customerId.trim() || cartItems.length === 0 || catalogState !== 'ready' || unavailableCart) return
    submitting.current = true
    setCheckoutState('submitting')
    try {
      const request = createOrderRequest(customerId, cartItems, cart)
      const id = await submitOrder(request)
      setTrackingComplete(false)
      setOrderId(id)
      setCart({})
      setCheckoutState('success')
    } catch (error) {
      console.error('Échec de la commande.', error)
      setCheckoutState('error')
    } finally {
      submitting.current = false
    }
  }

  function selectCategory(next: Category) {
    setCategory(next)
    setShape('')
    setPattern('')
    document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' })
  }

  function resetSecondaryFilters() {
    setShape('')
    setPattern('')
    setInStock(false)
  }

  return (
    <div className="site">
      <header className="site-header">
        <a className="brand" href="#accueil" aria-label="AMK Factory, accueil">
          <span className="brand-flower" aria-hidden="true">🌻</span>
          <span><strong>AMK Factory</strong><small>Bijoux d’Art Peints à la Main</small></span>
        </a>
        <nav className="main-nav" aria-label="Catégories">
          {categories.slice(1).map((item) => <button key={item} type="button" onClick={() => selectCategory(item)}>{item}</button>)}
          <a href="#atelier">L’Atelier</a>
        </nav>
        <div className="header-actions">
          <label className="search"><SearchIcon /><span className="sr-only">Rechercher un bijou</span><input type="search" placeholder="Rechercher" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <button type="button" className="theme-toggle" onClick={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? 'Activer le mode sombre' : 'Activer le mode clair'} title={theme === 'light' ? 'Activer le mode sombre' : 'Activer le mode clair'}>{theme === 'light' ? '☾' : '☀'}</button>
          <button type="button" className="cart-toggle" onClick={() => setCartOpen((open) => !open)} aria-expanded={cartOpen} aria-controls="panier"><CartIcon /> Panier ({itemCount}) <span>— {money(total)}</span></button>
        </div>
      </header>

      <main className="page-layout" id="accueil">
        <div className="shop-content">
          <section className="hero" id="atelier">
            <img className="hero-image" src={frontPage} alt="" />
            <div className="hero-copy">
              <span className="eyebrow">FAIT MAIN · AVEC AMOUR</span>
              <h1>L’Art à Porter :<br />Bijoux Peints à la Main</h1>
              <p>Créations uniques peintes à l’huile par l’artiste <span>•</span> AMK Factory</p>
              <a className="hero-link" href="#collection">Explorer la collection <span aria-hidden="true">→</span></a>
            </div>
          </section>

          <section className="collection" id="collection" aria-labelledby="collection-title">
            <div className="collection-heading">
              <div><p className="section-kicker">DES PIÈCES UNIQUES, COMME VOUS</p><h2 id="collection-title">Notre collection</h2></div>
              {catalogState === 'ready' && <span>{visibleProducts.length} {visibleProducts.length === 1 ? 'création' : 'créations'}</span>}
            </div>
            <p className="collection-demo">Catalogue de démonstration · Disponibilité actualisée toutes les 5 secondes.</p>
            <div className="category-list" aria-label="Filtrer par catégorie">
              {categories.map((item) => {
                const count = item === 'Tous' ? products.length : products.filter((product) => product.category === item).length
                return <button className={category === item ? 'category active' : 'category'} key={item} type="button" aria-pressed={category === item} onClick={() => selectCategory(item)}>{item} <span>({count})</span></button>
              })}
            </div>
            <div className="secondary-filters" role="group" aria-label="Filtres de la collection">
              {category === "Boucles d’oreilles" && <label>Forme
                <select value={shape} onChange={(event) => setShape(event.target.value)}>
                  <option value="">Toutes</option>
                  {shape && !shapes.includes(shape) && <option value={shape}>{attributeLabel(shape)}</option>}
                  {shapes.map((value) => <option key={value} value={value}>{attributeLabel(value)}</option>)}
                </select>
              </label>}
              <label>Motif / thème
                <select value={pattern} onChange={(event) => setPattern(event.target.value)}>
                  <option value="">Tous</option>
                  {pattern && !patterns.includes(pattern) && <option value={pattern}>{attributeLabel(pattern)}</option>}
                  {patterns.map((value) => <option key={value} value={value}>{attributeLabel(value)}</option>)}
                </select>
              </label>
              <label className="stock-filter"><input type="checkbox" checked={inStock} onChange={(event) => setInStock(event.target.checked)} /> En stock uniquement</label>
              {(shape || pattern || inStock) && <button type="button" className="reset-filters" onClick={resetSecondaryFilters}>Réinitialiser les filtres</button>}
            </div>
            {catalogState === 'loading' ? <div className="empty-products" role="status">Chargement du catalogue…</div>
              : catalogState === 'error' ? <div className="empty-products" role="alert"><p>Impossible de charger le catalogue ou le stock. Vérifiez les services catalogue et inventaire.</p><button type="button" onClick={() => { setCatalogState('loading'); setCatalogAttempt((attempt) => attempt + 1) }}>Réessayer</button></div>
              : visibleProducts.length ? <div className="product-grid">
              {visibleProducts.map((product) => {
                const inCart = cart[product.id] ?? 0
                const atLimit = inCart >= product.stock
                return <article className="product-card" key={product.id}>
                  <div className="product-image"><img src={product.image} alt={product.name} /></div>
                  <div className="product-details">
                    <p className="product-category">{product.category}</p>
                    <h3>{product.name}</h3>
                    <div className="product-meta"><strong>{money(product.price)}</strong><span>·</span><span>{product.stock} {product.stock === 1 ? 'restant' : 'restants'}</span></div>
                    <button className="add-button" type="button" disabled={atLimit || checkoutState === 'submitting'} onClick={() => addToCart(product)}>{product.stock === 0 ? 'Indisponible' : atLimit ? 'Dans votre panier' : 'Ajouter au panier'}</button>
                  </div>
                </article>
              })}
            </div> : <div className="empty-products"><p>Aucune création trouvée.</p><button type="button" onClick={() => { setCategory('Tous'); setQuery(''); resetSecondaryFilters() }}>Voir toute la collection</button></div>}
          </section>
          <div className="shop-note"><span>✦</span> Chaque bijou est une petite œuvre d’art, créée avec soin.</div>
        </div>

        <aside className="sidebar" aria-label="Panier et suivi de commande">
          {cartOpen && <section className="panel cart-panel" id="panier" aria-labelledby="cart-title">
            <div className="panel-heading"><div><span className="panel-eyebrow">VOTRE SÉLECTION</span><h2 id="cart-title">Votre panier <span>({itemCount})</span></h2></div><button className="icon-button" type="button" onClick={() => setCartOpen(false)} aria-label="Fermer le panier">×</button></div>
            {cartItems.length ? <div className="cart-items">{cartItems.map((product) => <div className="cart-item" key={product.id}>
              <img src={product.image} alt="" />
              <div className="cart-item-info"><strong>{product.name}</strong><span>{money(product.price)} · Qté {cart[product.id]}</span>{cart[product.id] > product.stock && <span>Stock disponible : {product.stock}. Retirez cet article.</span>}<button type="button" disabled={checkoutState === 'submitting'} onClick={() => removeFromCart(product.id)}>Retirer</button></div>
              <strong className="item-total">{money(product.price * cart[product.id])}</strong>
            </div>)}</div> : <p className="empty-cart">Votre panier est vide. Découvrez nos créations !</p>}
            <div className="cart-total"><span>Total</span><strong>{money(total)}</strong></div>
            <form onSubmit={checkout} className="checkout-form">
              <label htmlFor="customer-id">Identifiant client</label>
              <input id="customer-id" type="text" required value={customerId} disabled={checkoutState === 'submitting'} onChange={(event) => setCustomerId(event.target.value)} placeholder="Ex. cust-001" />
              <button type="submit" className="checkout-button" disabled={checkoutState === 'submitting' || !trackingComplete || catalogState !== 'ready' || unavailableCart || cartItems.length === 0 || !customerId.trim()}>{checkoutState === 'submitting' ? 'Envoi en cours…' : 'Commander'}</button>
            </form>
            {checkoutState === 'success' && <p className="checkout-success" role="status">Commande créée : {orderId}. Son traitement est en cours.</p>}
            {checkoutState === 'error' && <p className="checkout-error" role="alert">La réponse n’a pas confirmé la commande. Elle a peut-être été enregistrée : vérifiez avant de réessayer pour éviter un doublon.</p>}
            {!trackingComplete && <p className="demo-caption">Terminez la commande en cours avant d’en créer une autre.</p>}
            <p className="demo-caption">Le stock est réservé après la création de la commande. Les prix restent indicatifs.</p>
          </section>}

          <OrderTracking key={orderId} orderId={orderId} onTerminal={setTrackingCompleteTrue} />
          <p className="sidebar-note">Merci de soutenir l’artisanat et les créations faites main.</p>
        </aside>
      </main>
      <footer className="site-footer"><span>🌻 &nbsp; AMK Factory</span><span>Des bijoux imaginés et peints avec passion.</span><span>© 2026 AMK Factory</span></footer>
    </div>
  )
}

export default App
