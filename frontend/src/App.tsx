import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { attributeOptions, filterProducts } from './catalogFilters'
import { localizedProduct, parseProducts } from './product'
import type { Product } from './product'
import { copy } from './language'
import type { Language } from './language'
import { createOrderRequest, decidePayment, describeOrderStatus, fetchOrderStatus, isTerminalOrderStatus, PaymentRequestError, submitOrder } from './order'
import type { OrderStatus } from './order'
import frontPage from './assets/storefront/front-page.jpg'
import './App.css'

type Category = 'Tous' | 'Bagues' | 'Colliers' | 'Bracelets' | "Boucles d’oreilles"
const images = import.meta.glob<string>('./assets/storefront/*.{jpg,png}', { eager: true, query: '?url', import: 'default' })

const categories: Category[] = ['Tous', 'Bagues', 'Colliers', 'Bracelets', 'Boucles d’oreilles']
const attributeLabels: Record<string, string> = {
  round: 'Ronde', rectangle: 'Rectangle', diamond: 'Losange', drop: 'Goutte',
  leopard: 'Léopard', zebra: 'Zèbre', 'water lily': 'Nymphéa', landscape: 'Paysage',
  'starry night': 'Nuit étoilée', flowers: 'Fleurs', sunflowers: 'Tournesols', azure: 'Azur',
}
const attributeLabel = (value: string) => attributeLabels[value] ?? value
const englishCategories: Record<Category, string> = {
  Tous: 'All', Bagues: 'Rings', Colliers: 'Necklaces', Bracelets: 'Bracelets',
  'Boucles d’oreilles': 'Earrings',
}
const money = (amount: number, currency = 'EUR', lang = 'fr') => new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { style: 'currency', currency }).format(amount)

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

function PaymentDialog({ orderId, onAccepted, lang }: { orderId: string, onAccepted: () => void, lang: Language }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const actionRef = useRef(false)
  const [action, setAction] = useState<'confirm' | 'fail' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'paymentNotReady' | 'paymentInvalid' | 'paymentUncertain' | null>(null)
  const text = copy[lang]

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function choose(next: 'confirm' | 'fail') {
    if (actionRef.current || (action && action !== next)) return
    actionRef.current = true
    setAction(next)
    setBusy(true)
    setError(null)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    try {
      await decidePayment(orderId, next, controller.signal)
      onAccepted()
    } catch (reason) {
      console.error('Impossible de confirmer la décision de paiement.', reason)
      if (reason instanceof PaymentRequestError && (reason.status === 404 || reason.status === 422)) {
        setAction(null)
        setError(reason.status === 404 ? 'paymentNotReady' : 'paymentInvalid')
      } else {
        setError('paymentUncertain')
      }
    } finally {
      clearTimeout(timeout)
      actionRef.current = false
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="payment-dialog" aria-labelledby="payment-title" onCancel={(event) => event.preventDefault()}>
    <h2 id="payment-title">{text.paymentTitle}</h2>
    <p>{text.paymentDescription}</p>
    {error && <p className="payment-error" role="alert">{text[error]}</p>}
    <div className="payment-actions">
      <button type="button" disabled={busy || action === 'fail'} onClick={() => void choose('confirm')}>{busy && action === 'confirm' ? text.sending : text.pay}</button>
      <button type="button" disabled={busy || action === 'confirm'} onClick={() => void choose('fail')}>{busy && action === 'fail' ? text.sending : text.cancelPayment}</button>
    </div>
  </dialog>
}

function OrderTracking({ orderId, onTerminal, lang }: { orderId: string, onTerminal: () => void, lang: Language }) {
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
  const text = copy[lang]
  const details = currentOrder ? describeOrderStatus(currentOrder.status, lang) : null
  const terminal = currentOrder ? isTerminalOrderStatus(currentOrder.status) : false
  return <><section className="panel tracking-panel" aria-labelledby="tracking-title">
    <div className="panel-heading tracking-heading">
      <div><span className="panel-eyebrow">{text.trackingEyebrow}</span><h2 id="tracking-title">{text.tracking}</h2></div>
    </div>
    <div className="tracking-content">
      {!orderId ? <p className="tracking-note">{text.noOrder}</p> : <>
        <p className="order-number">{text.order} <strong className="break-all">{orderId}</strong></p>
        {details && <div className="tracking-current" aria-live="polite">
          <strong>{details.label}</strong><p>{details.description}</p>
        </div>}
        {!details && !error && <p role="status">{text.loadingStatus}</p>}
        {error && <p className="tracking-error" role="alert">{text.trackingError} {details && `${text.staleStatus} `}{text.retryStatus}</p>}
        {paymentAccepted && !terminal && <p className="tracking-note" role="status">{text.decisionSaved}</p>}
        {!terminal && <p className="tracking-note">{text.polling}</p>}
      </>}
    </div>
  </section>
  {currentOrder?.status === 'STOCK_RESERVED' && !paymentAccepted &&
    <PaymentDialog orderId={orderId} lang={lang} onAccepted={() => setPaymentAccepted(true)} />}
  </>
}

function App() {
  const [category, setCategory] = useState<Category>('Tous')
  const [query, setQuery] = useState('')
  const [lang, setLang] = useState<Language>('fr')
  const text = copy[lang]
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
        const loaded = parseProducts(await catalog.json() as unknown, images)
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

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const filters = useMemo(() => ({ category, query, shape, pattern, inStock }), [category, query, shape, pattern, inStock])
  const localizedProducts = useMemo(() => products.map((product) => localizedProduct(product, lang)), [products, lang])
  const visibleProducts = useMemo(() => filterProducts(localizedProducts, filters), [localizedProducts, filters])
  const shapes = useMemo(() => attributeOptions(filterProducts(localizedProducts, { ...filters, shape: '', pattern: '' }), 'shape'), [localizedProducts, filters])
  const patterns = useMemo(() => attributeOptions(filterProducts(localizedProducts, { ...filters, pattern: '' }), 'pattern'), [localizedProducts, filters])
  const cartItems = localizedProducts.filter((product) => (cart[product.id] ?? 0) > 0)
  const itemCount = cartItems.reduce((sum, product) => sum + cart[product.id], 0)
  const total = cartItems.reduce((sum, product) => sum + product.price * cart[product.id], 0)
  const unavailableCart = cartItems.some((product) => cart[product.id] > product.stock)
  const unsupportedCurrency = cartItems.some((product) => product.currency !== 'EUR')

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
    if (submitting.current || !trackingComplete || !customerId.trim() || cartItems.length === 0 || catalogState !== 'ready' || unavailableCart || unsupportedCurrency) return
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
        <a className="brand" href="#accueil" aria-label={text.home}>
          <span className="brand-flower" aria-hidden="true">🌻</span>
          <span><strong>AMK Factory</strong><small>{text.brand}</small></span>
        </a>
        <nav className="main-nav" aria-label={text.categories}>
          {categories.slice(1).map((item) => <button key={item} type="button" onClick={() => selectCategory(item)}>{lang === 'en' ? englishCategories[item] : item}</button>)}
          <a href="#atelier">{text.workshop}</a>
        </nav>
        <div className="header-actions">
          <button type="button" className="language-toggle" onClick={() => setLang((current) => current === 'fr' ? 'en' : 'fr')} aria-label={lang === 'fr' ? 'Switch to English' : 'Passer en français'} title={lang === 'fr' ? 'Switch to English' : 'Passer en français'}>{lang.toUpperCase()}</button>
          <label className="search"><SearchIcon /><span className="sr-only">{lang === 'en' ? 'Search jewelry' : 'Rechercher un bijou'}</span><input type="search" placeholder={lang === 'en' ? 'Search' : 'Rechercher'} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <button type="button" className="theme-toggle" onClick={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? text.dark : text.light} title={theme === 'light' ? text.dark : text.light}>{theme === 'light' ? '☾' : '☀'}</button>
          <button type="button" className="cart-toggle" onClick={() => setCartOpen((open) => !open)} aria-expanded={cartOpen} aria-controls="panier"><CartIcon /> {lang === 'en' ? 'Cart' : 'Panier'} ({itemCount}) <span>— {unsupportedCurrency ? '—' : money(total, 'EUR', lang)}</span></button>
        </div>
      </header>

      <main className="page-layout" id="accueil">
        <div className="shop-content">
          <section className="hero" id="atelier">
            <img className="hero-image" src={frontPage} alt="" />
            <div className="hero-copy">
              <span className="eyebrow">{text.heroEyebrow}</span>
              <h1>{text.heroTitle}<br />{text.heroSubtitle}</h1>
              <p>{text.heroDescription} <span>•</span> AMK Factory</p>
              <a className="hero-link" href="#collection">{text.explore} <span aria-hidden="true">→</span></a>
            </div>
          </section>

          <section className="collection" id="collection" aria-labelledby="collection-title">
            <div className="collection-heading">
              <div><p className="section-kicker">{lang === 'en' ? 'UNIQUE PIECES, JUST LIKE YOU' : 'DES PIÈCES UNIQUES, COMME VOUS'}</p><h2 id="collection-title">{lang === 'en' ? 'Our collection' : 'Notre collection'}</h2></div>
              {catalogState === 'ready' && <span>{visibleProducts.length} {lang === 'en' ? (visibleProducts.length === 1 ? 'creation' : 'creations') : (visibleProducts.length === 1 ? 'création' : 'créations')}</span>}
            </div>
            <p className="collection-demo">{text.catalogDemo}</p>
            <div className="category-list" aria-label={text.filterCategory}>
              {categories.map((item) => {
                const count = item === 'Tous' ? products.length : products.filter((product) => product.category === item).length
                return <button className={category === item ? 'category active' : 'category'} key={item} type="button" aria-pressed={category === item} onClick={() => selectCategory(item)}>{lang === 'en' ? englishCategories[item] : item} <span>({count})</span></button>
              })}
            </div>
            <div className="secondary-filters" role="group" aria-label={text.filters}>
              {category === "Boucles d’oreilles" && <label>{lang === 'en' ? 'Shape' : 'Forme'}
                <select value={shape} onChange={(event) => setShape(event.target.value)}>
                  <option value="">{lang === 'en' ? 'All' : 'Toutes'}</option>
                  {shape && !shapes.includes(shape) && <option value={shape}>{lang === 'en' ? shape : attributeLabel(shape)}</option>}
                  {shapes.map((value) => <option key={value} value={value}>{lang === 'en' ? value : attributeLabel(value)}</option>)}
                </select>
              </label>}
              <label>{lang === 'en' ? 'Pattern / theme' : 'Motif / thème'}
                <select value={pattern} onChange={(event) => setPattern(event.target.value)}>
                  <option value="">{lang === 'en' ? 'All' : 'Tous'}</option>
                  {pattern && !patterns.includes(pattern) && <option value={pattern}>{lang === 'en' ? pattern : attributeLabel(pattern)}</option>}
                  {patterns.map((value) => <option key={value} value={value}>{lang === 'en' ? value : attributeLabel(value)}</option>)}
                </select>
              </label>
              <label className="stock-filter"><input type="checkbox" checked={inStock} onChange={(event) => setInStock(event.target.checked)} /> {lang === 'en' ? 'In stock only' : 'En stock uniquement'}</label>
              {(shape || pattern || inStock) && <button type="button" className="reset-filters" onClick={resetSecondaryFilters}>{lang === 'en' ? 'Reset filters' : 'Réinitialiser les filtres'}</button>}
            </div>
            {catalogState === 'loading' ? <div className="empty-products" role="status">{text.loadingCatalog}</div>
              : catalogState === 'error' ? <div className="empty-products" role="alert"><p>{text.catalogError}</p><button type="button" onClick={() => { setCatalogState('loading'); setCatalogAttempt((attempt) => attempt + 1) }}>{text.retry}</button></div>
              : visibleProducts.length ? <div className="product-grid">
              {visibleProducts.map((product) => {
                const inCart = cart[product.id] ?? 0
                const atLimit = inCart >= product.stock
                return <article className="product-card" key={product.id}>
                  <div className="product-image"><img src={product.image} alt={product.name} /></div>
                  <div className="product-details">
                    <p className="product-category">{lang === 'en' ? englishCategories[product.category as Category] ?? product.category : product.category}</p>
                    <h3>{product.name}</h3>
                    {product.description && <p className="product-description">{product.description}</p>}
                    <div className="product-meta"><strong>{money(product.price, product.currency, lang)}</strong><span>·</span><span>{product.stock} {lang === 'en' ? 'left' : product.stock === 1 ? 'restant' : 'restants'}</span></div>
                    <button className="add-button" type="button" disabled={atLimit || checkoutState === 'submitting'} onClick={() => addToCart(product)}>{product.stock === 0 ? (lang === 'en' ? 'Unavailable' : 'Indisponible') : atLimit ? (lang === 'en' ? 'In your cart' : 'Dans votre panier') : (lang === 'en' ? 'Add to cart' : 'Ajouter au panier')}</button>
                  </div>
                </article>
              })}
            </div> : <div className="empty-products"><p>{text.noProducts}</p><button type="button" onClick={() => { setCategory('Tous'); setQuery(''); resetSecondaryFilters() }}>{text.seeCollection}</button></div>}
          </section>
          <div className="shop-note"><span>✦</span> {text.shopNote}</div>
        </div>

        <aside className="sidebar" aria-label={text.sidebar}>
          {cartOpen && <section className="panel cart-panel" id="panier" aria-labelledby="cart-title">
            <div className="panel-heading"><div><span className="panel-eyebrow">{text.selection}</span><h2 id="cart-title">{text.cart} <span>({itemCount})</span></h2></div><button className="icon-button" type="button" onClick={() => setCartOpen(false)} aria-label={text.closeCart}>×</button></div>
            {cartItems.length ? <div className="cart-items">{cartItems.map((product) => <div className="cart-item" key={product.id}>
              <img src={product.image} alt="" />
              <div className="cart-item-info"><strong>{product.name}</strong><span>{money(product.price, product.currency, lang)} · {text.quantity} {cart[product.id]}</span>{cart[product.id] > product.stock && <span>{text.availableStock} : {product.stock}. {text.removeItem}</span>}<button type="button" disabled={checkoutState === 'submitting'} onClick={() => removeFromCart(product.id)}>{text.remove}</button></div>
              <strong className="item-total">{money(product.price * cart[product.id], product.currency, lang)}</strong>
            </div>)}</div> : <p className="empty-cart">{text.emptyCart}</p>}
            <div className="cart-total"><span>{text.total}</span><strong>{unsupportedCurrency ? '—' : money(total, 'EUR', lang)}</strong></div>
            <form onSubmit={checkout} className="checkout-form">
              <label htmlFor="customer-id">{text.customerId}</label>
              <input id="customer-id" type="text" required value={customerId} disabled={checkoutState === 'submitting'} onChange={(event) => setCustomerId(event.target.value)} placeholder={text.customerPlaceholder} />
              <button type="submit" className="checkout-button" disabled={checkoutState === 'submitting' || !trackingComplete || catalogState !== 'ready' || unavailableCart || unsupportedCurrency || cartItems.length === 0 || !customerId.trim()}>{checkoutState === 'submitting' ? text.submitting : text.checkout}</button>
            </form>
            {checkoutState === 'success' && <p className="checkout-success" role="status">{text.orderCreated} : {orderId}. {text.orderProcessing}</p>}
            {checkoutState === 'error' && <p className="checkout-error" role="alert">{text.checkoutError}</p>}
            {unsupportedCurrency && <p className="checkout-error" role="alert">{text.currencyError}</p>}
            {!trackingComplete && <p className="demo-caption">{text.finishOrder}</p>}
            <p className="demo-caption">{text.stockCaption}</p>
          </section>}

          <OrderTracking key={orderId} orderId={orderId} lang={lang} onTerminal={setTrackingCompleteTrue} />
          <p className="sidebar-note">{text.thanks}</p>
        </aside>
      </main>
      <footer className="site-footer"><span>🌻 &nbsp; AMK Factory</span><span>{text.footer}</span><span>© 2026 AMK Factory</span></footer>
    </div>
  )
}

export default App
