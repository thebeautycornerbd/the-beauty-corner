import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../services/api.js';
import { useCart } from '../context/CartContext.jsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.js';
import { useStoreSettings } from '../hooks/useCatalog.js';
import { formatPrice } from '../utils/format.js';
import StateMessage from '../components/ui/StateMessage.jsx';
import './StoreFlow.css';

export default function ProductPage() {
  const { slug } = useParams();
  const { addItem } = useCart();
  const { settings } = useStoreSettings();
  const [variantId, setVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const query = useQuery({ queryKey: ['product', slug], queryFn: () => apiGet('/catalog/products/' + encodeURIComponent(slug)), enabled: Boolean(slug) });
  const product = query.data?.product;
  useEffect(() => {
    setVariantId(product?.variants?.[0]?.id ? String(product.variants[0].id) : '');
    setQuantity(1);
    setAdded(false);
  }, [product?.id]);
  useDocumentMeta({ title: product?.name || 'Product', description: product?.description || 'Shop fashion, beauty and jewellery at The Beauty Corner.' });

  if (query.isLoading) return <div className="container section"><p>Loading product…</p></div>;
  if (query.isError || !product) return <div className="container section"><StateMessage title="Product unavailable" message={query.error?.message || 'This product may have been removed.'} actionLabel="Continue shopping" actionTo="/shop" /></div>;

  const variant = product.variants?.find((item) => String(item.id) === variantId);
  const available = variant?.available || 0;
  const price = variant?.priceOverride ?? product.salePrice ?? product.regularPrice;
  const symbol = settings.currency.symbol;
  const attributes = variant?.attributes || {};

  function handleAdd() {
    if (!variant || available < quantity) return;
    addItem(product, variant, quantity);
    setAdded(true);
  }

  return (
    <section className="store-flow section">
      <div className="container">
        <p className="store-breadcrumb"><Link to="/">Home</Link> / <Link to="/shop">Shop</Link> / {product.name}</p>
        <div className="product-detail">
          <div className="product-gallery">
            {product.images?.length ? product.images.map((media, index) => media.mediaType === 'video' ? <video className="product-gallery-video" key={media.url + index} src={media.url} controls playsInline preload="metadata" aria-label={product.name + ' product video'} /> : <img key={media.url + index} src={media.url} alt={media.alt || product.name} />) : <div className="product-no-image">Image coming soon</div>}
          </div>
          <div className="product-information">
            <p className="store-eyebrow">{product.departmentName || 'THE BEAUTY CORNER'}</p>
            <h1>{product.name}</h1>
            {product.brand && <p className="product-brand">{product.brand}</p>}
            <p className="product-price">{formatPrice(price, symbol)}</p>
            {product.description && <p className="product-description">{product.description}</p>}
            {product.variants?.length > 1 && (
              <label className="store-field">Choose an option
                <select value={variantId} onChange={(event) => { setVariantId(event.target.value); setQuantity(1); setAdded(false); }}>
                  {product.variants.map((item) => <option key={item.id} value={item.id}>{Object.values(item.attributes || {}).join(' / ') || item.sku} · {item.available} available</option>)}
                </select>
              </label>
            )}
            {Object.keys(attributes).length > 0 && <p className="product-variant-label">{Object.entries(attributes).map(([key, value]) => key + ': ' + value).join(' · ')}</p>}
            <p className={available > 0 ? 'stock-available' : 'stock-unavailable'}>{available > 0 ? available + ' available' : 'Out of stock'}</p>
            <div className="product-buy-row">
              <label className="store-field">Qty
                <input type="number" min="1" max={Math.min(20, available || 1)} value={quantity} onChange={(event) => setQuantity(Math.max(1, Math.min(20, Number(event.target.value) || 1)))} />
              </label>
              <button className="store-primary-button" type="button" disabled={!variant || available < quantity} onClick={handleAdd}>Add to bag</button>
            </div>
            {added && <p className="store-success">Added to your bag. <Link to="/cart">View bag</Link></p>}
            <p className="product-delivery-note">Delivery available across Bangladesh. Payment is confirmed when your order is reviewed.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
