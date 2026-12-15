import { useEffect, useMemo, useState } from 'react'
import atelier from './assets/storefront/atelier.png'
import coquelicots from './assets/storefront/coquelicots.png'
import nuitEtoilee from './assets/storefront/nuit-etoilee.png'
import tournesols from './assets/storefront/tournesols.png'
import azur from './assets/storefront/azur.png'
import collierNymphea from './assets/storefront/product-3814.jpg'
import bouclesLeopardRondes from './assets/storefront/product-3808.jpg'
import bagueNymphea from './assets/storefront/product-3807.jpg'
import bagueZebre from './assets/storefront/product-3804.jpg'
import bouclesLeopardRectangles from './assets/storefront/product-3803.jpg'
import bouclesZebreRondes from './assets/storefront/product-3809.jpg'
import bagueLeopard from './assets/storefront/product-3806.jpg'
import bouclesZebreDorees from './assets/storefront/product-3810.jpg'
import collierPaysage from './assets/storefront/product-3813.jpg'
import bouclesFleursRouges from './assets/storefront/product-3811.jpg'
import bouclesPaysage from './assets/storefront/product-3812.jpg'
import bagueNuitEtoilee from './assets/storefront/product-3802.jpg'
import bagueFleur from './assets/storefront/product-3805.jpg'
import './App.css'

type Category = 'Tous' | 'Bagues' | 'Colliers' | 'Bracelets' | "Boucles d’oreilles"
type Product = {
  id: string
  name: string
  category: Category
  price: number
  stock: number
  image: string
}

const products: Product[] = [
  { id: 'collier-nymphea', name: 'Collier Nymphéa', category: 'Colliers', price: 48, stock: 1, image: collierNymphea },
  { id: 'boucles-leopard-rondes', name: 'Boucles Rondes Léopard', category: 'Boucles d’oreilles', price: 42, stock: 1, image: bouclesLeopardRondes },
  { id: 'bague-nymphea', name: 'Bague Nymphéa Bleu', category: 'Bagues', price: 38, stock: 1, image: bagueNymphea },
  { id: 'bague-zebre', name: 'Bague Zèbre', category: 'Bagues', price: 35, stock: 1, image: bagueZebre },
  { id: 'boucles-leopard-rectangles', name: 'Boucles Rectangles Léopard', category: 'Boucles d’oreilles', price: 42, stock: 1, image: bouclesLeopardRectangles },
  { id: 'boucles-zebre-rondes', name: 'Boucles Rondes Zèbre', category: 'Boucles d’oreilles', price: 42, stock: 1, image: bouclesZebreRondes },
  { id: 'bague-leopard', name: 'Bague Léopard Dorée', category: 'Bagues', price: 38, stock: 1, image: bagueLeopard },
  { id: 'boucles-zebre-dorees', name: 'Boucles Zèbre Dorées', category: 'Boucles d’oreilles', price: 40, stock: 1, image: bouclesZebreDorees },
  { id: 'collier-paysage', name: 'Collier Paysage', category: 'Colliers', price: 48, stock: 1, image: collierPaysage },
  { id: 'boucles-fleurs-rouges', name: 'Boucles Fleurs Rouges', category: 'Boucles d’oreilles', price: 42, stock: 1, image: bouclesFleursRouges },
  { id: 'boucles-paysage', name: 'Boucles Paysage Doré', category: 'Boucles d’oreilles', price: 45, stock: 1, image: bouclesPaysage },
  { id: 'bague-nuit-etoilee', name: 'Bague Nuit Étoilée', category: 'Bagues', price: 38, stock: 1, image: bagueNuitEtoilee },
  { id: 'bague-fleur', name: 'Bague Fleur sur l’Eau', category: 'Bagues', price: 38, stock: 1, image: bagueFleur },
  { id: 'coquelicots', name: 'Boucles Coquelicots Éclatants', category: 'Boucles d’oreilles', price: 45, stock: 2, image: coquelicots },
  { id: 'nuit-etoilee', name: 'Médaillon Nuit Étoilée', category: 'Colliers', price: 58, stock: 1, image: nuitEtoilee },
  { id: 'tournesols', name: 'Boucles Tournesols d’Automne', category: 'Boucles d’oreilles', price: 42, stock: 4, image: tournesols },
  { id: 'azur', name: 'Boucles Teardrop Azur', category: 'Boucles d’oreilles', price: 48, stock: 3, image: azur },
]

const categories: Category[] = ['Tous', 'Bagues', 'Colliers', 'Bracelets', 'Boucles d’oreilles']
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

function App() {
  const [category, setCategory] = useState<Category>('Tous')
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({ coquelicots: 1, 'nuit-etoilee': 1 })
  const [cartOpen, setCartOpen] = useState(true)
  const [theme, setTheme] = useState(getInitialTheme)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.style.colorScheme = theme
    try {
      localStorage.setItem('retail-theme', theme)
    } catch (error) {
      console.warn('Impossible d’enregistrer la préférence de thème.', error)
    }
  }, [theme])

  const visibleProducts = useMemo(() => products.filter((product) =>
    (category === 'Tous' || product.category === category) &&
    product.name.toLocaleLowerCase('fr').includes(query.trim().toLocaleLowerCase('fr')),
  ), [category, query])
  const cartItems = products.filter((product) => (cart[product.id] ?? 0) > 0)
  const itemCount = cartItems.reduce((sum, product) => sum + cart[product.id], 0)
  const total = cartItems.reduce((sum, product) => sum + product.price * cart[product.id], 0)

  function addToCart(product: Product) {
    setCart((current) => ({ ...current, [product.id]: Math.min((current[product.id] ?? 0) + 1, product.stock) }))
    setCartOpen(true)
  }

  function removeFromCart(id: string) {
    setCart((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  function selectCategory(next: Category) {
    setCategory(next)
    document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' })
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
          <section className="hero" id="atelier" style={{ backgroundImage: `linear-gradient(90deg, var(--color-amber-950) 0%, var(--color-amber-950) 24%, color-mix(in srgb, var(--color-amber-950) 87%, transparent) 40%, transparent 85%), url(${atelier})` }}>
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
              <span>{visibleProducts.length} {visibleProducts.length === 1 ? 'création' : 'créations'}</span>
            </div>
            <p className="collection-demo">Catalogue de démonstration : noms, prix et stocks indicatifs.</p>
            <div className="category-list" aria-label="Filtrer par catégorie">
              {categories.map((item) => {
                const count = item === 'Tous' ? products.length : products.filter((product) => product.category === item).length
                return <button className={category === item ? 'category active' : 'category'} key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>{item} <span>({count})</span></button>
              })}
            </div>
            {visibleProducts.length ? <div className="product-grid">
              {visibleProducts.map((product) => {
                const inCart = cart[product.id] ?? 0
                const atLimit = inCart >= product.stock
                return <article className="product-card" key={product.id}>
                  <div className="product-image"><img src={product.image} alt={product.name} /><span className="product-tag">PEINT À LA MAIN</span></div>
                  <div className="product-details">
                    <p className="product-category">{product.category}</p>
                    <h3>{product.name}</h3>
                    <div className="product-meta"><strong>{money(product.price)}</strong><span>·</span><span>{product.stock} {product.stock === 1 ? 'restant' : 'restants'}</span></div>
                    <button className="add-button" type="button" disabled={atLimit} onClick={() => addToCart(product)}>{atLimit ? 'Dans votre panier' : 'Ajouter au panier'}</button>
                  </div>
                </article>
              })}
            </div> : <div className="empty-products"><p>Aucune création trouvée.</p><button type="button" onClick={() => { setCategory('Tous'); setQuery('') }}>Voir toute la collection</button></div>}
          </section>
          <div className="shop-note"><span>✦</span> Chaque bijou est une petite œuvre d’art, créée avec soin.</div>
        </div>

        <aside className="sidebar" aria-label="Panier et suivi de commande">
          {cartOpen && <section className="panel cart-panel" id="panier" aria-labelledby="cart-title">
            <div className="panel-heading"><div><span className="panel-eyebrow">VOTRE SÉLECTION</span><h2 id="cart-title">Votre panier <span>({itemCount})</span></h2></div><button className="icon-button" type="button" onClick={() => setCartOpen(false)} aria-label="Fermer le panier">×</button></div>
            {cartItems.length ? <div className="cart-items">{cartItems.map((product) => <div className="cart-item" key={product.id}>
              <img src={product.image} alt="" />
              <div className="cart-item-info"><strong>{product.name}</strong><span>{money(product.price)} · Qté {cart[product.id]}</span><button type="button" onClick={() => removeFromCart(product.id)}>Retirer</button></div>
              <strong className="item-total">{money(product.price * cart[product.id])}</strong>
            </div>)}</div> : <p className="empty-cart">Votre panier est vide. Découvrez nos créations !</p>}
            <div className="cart-total"><span>Total</span><strong>{money(total)}</strong></div>
            <button type="button" className="checkout-button" disabled>Commander</button>
            <p className="demo-caption">Commande bientôt disponible · Panier de démonstration</p>
          </section>}

          <section className="panel tracking-panel" aria-labelledby="tracking-title">
            <div className="panel-heading tracking-heading"><div><span className="panel-eyebrow">DE L’ATELIER À CHEZ VOUS</span><h2 id="tracking-title">Suivi de commande</h2></div><span className="demo-badge"><span /> EXEMPLE</span></div>
            <div className="tracking-content">
              <p className="order-number">Commande <strong>#ORD-2026-004</strong></p>
              <ol className="timeline">
                <li><span className="timeline-dot completed">✓</span><div><strong>COMMANDE CRÉÉE</strong><p>Votre commande a bien été reçue</p></div><time>18:35</time></li>
                <li><span className="timeline-dot completed">✓</span><div><strong>STOCK RÉSERVÉ</strong><p>Vos créations sont mises de côté</p></div><time>18:35</time></li>
                <li><span className="timeline-dot completed">✓</span><div><strong>PAIEMENT ACCEPTÉ</strong><p>Votre paiement a été confirmé</p></div><time>18:35</time></li>
                <li><span className="timeline-dot current" /><div><strong>COMMANDE CONFIRMÉE</strong><p>Votre commande est en préparation</p></div><time>En cours</time></li>
              </ol>
              <p className="tracking-note">✦ &nbsp; Un exemple de suivi de commande</p>
            </div>
          </section>
          <p className="sidebar-note">Merci de soutenir l’artisanat et les créations faites main.</p>
        </aside>
      </main>
      <footer className="site-footer"><span>🌻 &nbsp; AMK Factory</span><span>Des bijoux imaginés et peints avec passion.</span><span>© 2026 AMK Factory</span></footer>
    </div>
  )
}

export default App
