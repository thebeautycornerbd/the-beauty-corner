import { db } from '../config/db.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';

const money = (n) => Math.max(0, Math.round(Number(n) || 0));
const slugify = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const safeProduct = (p) => ({ ...p, regular_price: p.regular_price_minor / 100, sale_price: p.sale_price_minor == null ? null : p.sale_price_minor / 100 });

export const adminStats = asyncHandler(async (_req,res) => {
 const [products,orders,customers,revenue,pending] = await Promise.all([
  db('products').count({n:'id'}).first(), db('orders').count({n:'id'}).first(),
  db('customers').count({n:'id'}).first(), db('orders').whereIn('status',['confirmed','processing','shipped','delivered']).sum({n:'total_minor'}).first(),
  db('orders').where({status:'pending'}).count({n:'id'}).first()
 ]);
 res.json({stats:{products:Number(products.n),orders:Number(orders.n),customers:Number(customers.n),revenue:Number(revenue.n||0)/100,pendingOrders:Number(pending.n)}});
});

export const adminProducts = asyncHandler(async (req,res) => {
 const rows=await db('products as p').leftJoin('categories as c','c.id','p.category_id').select('p.*','c.name as category_name').orderBy('p.created_at','desc');
 const images=await db('product_images').orderBy('sort_order');
 const variants=await db('product_variants');
 const inventory=await db('inventory');
 const result=rows.map(p=>({...safeProduct(p),images:images.filter(i=>i.product_id===p.id),variants:variants.filter(v=>v.product_id===p.id).map(v=>({...v,stock:inventory.find(i=>i.variant_id===v.id)?.quantity_on_hand??0}))}));
 res.json({products:result});
});

export const createProduct = asyncHandler(async(req,res)=>{
 const b=req.body||{};
 if(!b.name||!b.categoryId||!Number.isFinite(Number(b.price))||Number(b.price)<0) throw new HttpError(400,'INVALID_PRODUCT','Name, category and a valid price are required.');
 const sku=String(b.sku||('TBC-'+Date.now())).trim();
 // Product names can repeat; include SKU to keep each product URL unique.
 const slug=slugify((b.slug||b.name)+'-'+sku);
 const [p]=await db('products').insert({sku,slug,name:String(b.name).trim(),description:b.description||'',category_id:Number(b.categoryId),subcategory_id:b.subcategoryId?Number(b.subcategoryId):null,product_type:b.productType||'other',brand:b.brand||null,regular_price_minor:money(Number(b.price)*100),sale_price_minor:b.salePrice?money(Number(b.salePrice)*100):null,status:b.status||'active',is_featured:!!b.featured,is_new_arrival:!!b.newArrival,is_best_seller:!!b.bestSeller,tags:Array.isArray(b.tags)?b.tags:[]}).returning('*');
 for(const [i,media] of (Array.isArray(b.images)?b.images:[]).filter((item)=>item&&item.url).entries()) await db('product_images').insert({product_id:p.id,url:String(media.url),media_type:media.mediaType==='video'?'video':'image',sort_order:i});
 const attrs=Array.isArray(b.variants)&&b.variants.length?b.variants:[{sku:sku+'-DEFAULT',attributes:{},stock:Number(b.stock)||0}];
 for(const [i,v] of attrs.entries()){const [variant]=await db('product_variants').insert({product_id:p.id,sku:String(v.sku||sku+'-'+(i+1)),attributes:v.attributes||{}}).returning('*');await db('inventory').insert({variant_id:variant.id,quantity_on_hand:Math.max(0,Number(v.stock)||0)});}
 res.status(201).json({product:safeProduct(p)});
});

export const updateProduct = asyncHandler(async(req,res)=>{
 const id=Number(req.params.id), b=req.body||{};
 const current=await db('products').where({id}).first(); if(!current) throw new HttpError(404,'NOT_FOUND','Product not found.');
 const patch={};
 for(const [k,col] of Object.entries({name:'name',description:'description',brand:'brand',status:'status',productType:'product_type',categoryId:'category_id',subcategoryId:'subcategory_id',featured:'is_featured',newArrival:'is_new_arrival',bestSeller:'is_best_seller'})) if(b[k]!==undefined) patch[col]=k==='categoryId'||k==='subcategoryId'?(b[k]?Number(b[k]):null):k==='featured'||k==='newArrival'||k==='bestSeller'?!!b[k]:b[k];
 if(b.price!==undefined) patch.regular_price_minor=money(Number(b.price)*100);
 if(b.salePrice!==undefined) patch.sale_price_minor=b.salePrice?money(Number(b.salePrice)*100):null;
 if(b.slug!==undefined) patch.slug=slugify(b.slug);
 patch.updated_at=db.fn.now();
 const [p]=await db('products').where({id}).update(patch).returning('*');
 if(Array.isArray(b.images)){await db('product_images').where({product_id:id}).del();for(const [i,media] of b.images.filter((item)=>item&&item.url).entries())await db('product_images').insert({product_id:id,url:String(media.url),media_type:media.mediaType==='video'?'video':'image',sort_order:i});}
 if(Array.isArray(b.variants)){for(const v of b.variants){if(v.id){await db('product_variants').where({id:v.id,product_id:id}).update({attributes:v.attributes||{},is_active:v.isActive!==false});await db('inventory').insert({variant_id:v.id,quantity_on_hand:Math.max(0,Number(v.stock)||0)}).onConflict('variant_id').merge({quantity_on_hand:Math.max(0,Number(v.stock)||0),updated_at:db.fn.now()});}else{const [nv]=await db('product_variants').insert({product_id:id,sku:String(v.sku||current.sku+'-'+Date.now()),attributes:v.attributes||{}}).returning('*');await db('inventory').insert({variant_id:nv.id,quantity_on_hand:Math.max(0,Number(v.stock)||0)});}}}
 res.json({product:safeProduct(p)});
});
export const deleteProduct=asyncHandler(async(req,res)=>{const id=Number(req.params.id);const n=await db('products').where({id}).del();if(!n)throw new HttpError(404,'NOT_FOUND','Product not found.');res.status(204).end();});

export const adminCategories=asyncHandler(async(_req,res)=>res.json({categories:await db('categories').orderBy('sort_order').orderBy('name')}));
export const saveCategory=asyncHandler(async(req,res)=>{const b=req.body||{};if(!b.name)throw new HttpError(400,'INVALID_CATEGORY','Category name is required.');const data={name:String(b.name).trim(),slug:slugify(b.slug||b.name),description:b.description||null,parent_id:b.parentId?Number(b.parentId):null,image_url:b.imageUrl||null,sort_order:Number(b.sortOrder)||0,is_active:b.isActive!==false};let row;if(req.params.id){[row]=await db('categories').where({id:Number(req.params.id)}).update({...data,updated_at:db.fn.now()}).returning('*');if(!row)throw new HttpError(404,'NOT_FOUND','Category not found.');}else{[row]=await db('categories').insert(data).returning('*');}res.json({category:row});});
export const deleteCategory=asyncHandler(async(req,res)=>{const id=Number(req.params.id);try{const n=await db('categories').where({id}).del();if(!n)throw new HttpError(404,'NOT_FOUND','Category not found.');res.status(204).end();}catch(e){if(e.code==='23503')throw new HttpError(409,'CATEGORY_IN_USE','Move or delete its products and subcategories first.');throw e;}});

export const adminOrders=asyncHandler(async(_req,res)=>{const rows=await db('orders').orderBy('created_at','desc').limit(300);const orders=rows.map(o=>({...o,subtotal_display:'৳ '+(o.subtotal_minor/100).toFixed(2),delivery_display:'৳ '+(o.delivery_fee_minor/100).toFixed(2),discount_display:'৳ '+(o.discount_minor/100).toFixed(2),total_display:'৳ '+(o.total_minor/100).toFixed(2)}));res.json({orders});});
export const updateOrder=asyncHandler(async(req,res)=>{
 const id=Number(req.params.id),status=String(req.body.status||'');
 const allowed=['pending','confirmed','processing','shipped','delivered','cancelled'];
 if(!allowed.includes(status))throw new HttpError(400,'INVALID_STATUS','Invalid order status.');
 const order=await db.transaction(async trx=>{
  const current=await trx('orders').where({id}).forUpdate().first();
  if(!current)throw new HttpError(404,'NOT_FOUND','Order not found.');
  if(current.status==='delivered'&&status!=='delivered')throw new HttpError(409,'ORDER_ALREADY_DELIVERED','A delivered order cannot be moved backwards.');
  const items=Array.isArray(current.items_snapshot)?current.items_snapshot:[];
  if(current.status==='cancelled'&&status!=='cancelled'){
   for(const item of items){
    const qty=Math.max(1,Number(item.quantity)||1);
    const inv=await trx('inventory').where({variant_id:Number(item.variantId)}).forUpdate().first();
    if(!inv||inv.quantity_on_hand-inv.reserved<qty)throw new HttpError(409,'OUT_OF_STOCK','Stock is no longer available to reopen this order.');
    await trx('inventory').where({variant_id:Number(item.variantId)}).update({reserved:inv.reserved+qty,updated_at:trx.fn.now()});
   }
  }
  if(status==='cancelled'&&current.status!=='cancelled'){
   for(const item of items){
    const qty=Math.max(1,Number(item.quantity)||1);
    const inv=await trx('inventory').where({variant_id:Number(item.variantId)}).forUpdate().first();
    if(inv)await trx('inventory').where({variant_id:Number(item.variantId)}).update({reserved:Math.max(0,inv.reserved-qty),updated_at:trx.fn.now()});
   }
  }
  if(status==='delivered'&&current.status!=='delivered'){
   for(const item of items){
    const qty=Math.max(1,Number(item.quantity)||1);
    const inv=await trx('inventory').where({variant_id:Number(item.variantId)}).forUpdate().first();
    if(!inv||inv.quantity_on_hand<qty||inv.reserved<qty)throw new HttpError(409,'INVENTORY_MISMATCH','Reserved stock is not available to complete this order.');
    await trx('inventory').where({variant_id:Number(item.variantId)}).update({quantity_on_hand:inv.quantity_on_hand-qty,reserved:inv.reserved-qty,updated_at:trx.fn.now()});
   }
  }
  const [saved]=await trx('orders').where({id}).update({status,updated_at:trx.fn.now()}).returning('*');
  await trx('order_status_history').insert({order_id:id,status,changed_by:req.admin.id,note:req.body.note||null});
  return saved;
 });
 res.json({order});
});
export const adminCustomers=asyncHandler(async(_req,res)=>{const customers=await db('customers').orderBy('created_at','desc').limit(500);res.json({customers});});
export const adminSettings=asyncHandler(async(_req,res)=>res.json({settings:await db('store_settings').select('*').orderBy('key')}));
export const updateSettings=asyncHandler(async(req,res)=>{const values=req.body.settings;if(!values||typeof values!=='object'||Array.isArray(values))throw new HttpError(400,'INVALID_SETTINGS','Settings object is required.');for(const [key,value] of Object.entries(values)){if(!/^[a-z0-9_.-]{1,80}$/i.test(key))continue;await db('store_settings').insert({key,value:JSON.stringify(value),is_public:false,updated_at:db.fn.now()}).onConflict('key').merge({value:JSON.stringify(value),updated_at:db.fn.now()});}res.json({settings:await db('store_settings').select('*').orderBy('key')});});
export const adminCoupons=asyncHandler(async(_req,res)=>res.json({coupons:await db('coupons').orderBy('created_at','desc')}));
export const saveCoupon=asyncHandler(async(req,res)=>{const b=req.body||{},code=String(b.code||'').trim().toUpperCase();if(!code||!['percentage','fixed'].includes(b.discountType)||Number(b.discountValue)<=0)throw new HttpError(400,'INVALID_COUPON','Code and valid discount are required.');const data={code,discount_type:b.discountType,discount_value:b.discountType==='fixed'?money(Number(b.discountValue)*100):money(b.discountValue),min_order_minor:money(Number(b.minOrder||0)*100),max_discount_minor:b.maxDiscount?money(Number(b.maxDiscount)*100):null,usage_limit:b.usageLimit?Number(b.usageLimit):null,expires_at:b.expiresAt||null,is_active:b.isActive!==false};let row;if(req.params.id){[row]=await db('coupons').where({id:Number(req.params.id)}).update({...data,updated_at:db.fn.now()}).returning('*');}else{[row]=await db('coupons').insert(data).returning('*');}res.json({coupon:row});});
export const adminReviews=asyncHandler(async(_req,res)=>res.json({reviews:await db('product_reviews as r').leftJoin('products as p','p.id','r.product_id').select('r.*','p.name as product_name').orderBy('r.created_at','desc')}));
export const updateReview=asyncHandler(async(req,res)=>{const status=String(req.body.status||'');if(!['approved','rejected','pending'].includes(status))throw new HttpError(400,'INVALID_STATUS','Invalid review status.');const [review]=await db('product_reviews').where({id:Number(req.params.id)}).update({status,updated_at:db.fn.now()}).returning('*');if(!review)throw new HttpError(404,'NOT_FOUND','Review not found.');res.json({review});});

export const createOrder=asyncHandler(async(req,res)=>{
 const b=req.body||{},items=Array.isArray(b.items)?b.items:[];
 if(!items.length||items.length>30)throw new HttpError(400,'INVALID_ITEMS','Add between 1 and 30 products.');
 if(!b.customerName||!b.phone||!b.address||!b.city||!['cod','bkash','nagad'].includes(b.paymentMethod))throw new HttpError(400,'INVALID_ORDER','Name, phone, address, city and payment method are required.');
 const order=await db.transaction(async trx=>{
  let subtotal=0;const snapshot=[];
  for(const item of items){
   const p=await trx('products').where({id:Number(item.productId),status:'active'}).first();
   if(!p)throw new HttpError(400,'PRODUCT_UNAVAILABLE','A selected product is unavailable.');
   const variant=await trx('product_variants').where({id:Number(item.variantId),product_id:p.id,is_active:true}).first();
   if(!variant)throw new HttpError(400,'INVALID_VARIANT','A selected product option is unavailable.');
   const inv=await trx('inventory').where({variant_id:variant.id}).forUpdate().first();
   const qty=Math.max(1,Math.min(20,Number(item.quantity)||1));
   if(!inv||inv.quantity_on_hand-inv.reserved<qty)throw new HttpError(409,'OUT_OF_STOCK',p.name+' is out of stock.');
   const price=variant.price_override_minor??p.sale_price_minor??p.regular_price_minor;
   subtotal+=price*qty;
   snapshot.push({productId:p.id,variantId:variant.id,name:p.name,sku:variant.sku,attributes:variant.attributes,unitPrice:price/100,quantity:qty,image:(await trx('product_images').where({product_id:p.id}).orderBy('sort_order').first())?.url||null});
   await trx('inventory').where({variant_id:variant.id}).update({reserved:inv.reserved+qty,updated_at:trx.fn.now()});
  }
  const deliverySetting=(await trx('store_settings').where({key:'delivery.fee'}).first())?.value||{};
  const cityIsDhaka=/dhaka|ঢাকা/i.test(String(b.city||'').trim());
  const deliveryAmount=typeof deliverySetting==='number'?deliverySetting:(cityIsDhaka?deliverySetting.dhaka:deliverySetting.outsideDhaka);
  const delivery=Math.max(0,Math.round(Number(deliveryAmount)||0))*100;
  let discount=0;let couponCode=null;
  const requestedCode=String(b.couponCode||'').trim().toUpperCase();
  if(requestedCode){
   const coupon=await trx('coupons').where({code:requestedCode}).forUpdate().first();
   const now=Date.now();
   if(!coupon||!coupon.is_active)throw new HttpError(400,'INVALID_COUPON','This coupon code is not valid.');
   if(coupon.starts_at&&new Date(coupon.starts_at).getTime()>now)throw new HttpError(400,'COUPON_NOT_STARTED','This coupon is not active yet.');
   if(coupon.expires_at&&new Date(coupon.expires_at).getTime()<now)throw new HttpError(400,'COUPON_EXPIRED','This coupon has expired.');
   if(coupon.usage_limit!==null&&coupon.used_count>=coupon.usage_limit)throw new HttpError(400,'COUPON_LIMIT_REACHED','This coupon has reached its usage limit.');
   if(subtotal<coupon.min_order_minor)throw new HttpError(400,'COUPON_MINIMUM_NOT_MET','Your order does not meet the minimum amount for this coupon.');
   discount=coupon.discount_type==='percentage'?Math.round(subtotal*coupon.discount_value/100):coupon.discount_value;
   if(coupon.max_discount_minor!==null)discount=Math.min(discount,coupon.max_discount_minor);
   discount=Math.min(subtotal,Math.max(0,discount));
   couponCode=coupon.code;
   await trx('coupons').where({id:coupon.id}).update({used_count:coupon.used_count+1,updated_at:trx.fn.now()});
  }
  const customerPhone=String(b.phone).replace(/\s+/g,'');
  let customer=await trx('customers').where({phone:customerPhone}).first();
  if(customer)await trx('customers').where({id:customer.id}).update({full_name:b.customerName,email:b.email||null,updated_at:trx.fn.now()});
  else [customer]=await trx('customers').insert({full_name:b.customerName,email:b.email||null,phone:customerPhone}).returning('*');
  const number='TBC-'+Date.now().toString(36).toUpperCase();
  const [created]=await trx('orders').insert({order_number:number,customer_id:customer.id,customer_name:b.customerName,customer_email:b.email||null,customer_phone:customerPhone,shipping_address:b.address,shipping_city:b.city,shipping_area:b.area||null,customer_note:b.note||null,payment_method:b.paymentMethod,payment_status:'pending',status:'pending',subtotal_minor:subtotal,delivery_fee_minor:delivery,discount_minor:discount,coupon_code:couponCode,total_minor:subtotal+delivery-discount,items_snapshot:JSON.stringify(snapshot)}).returning('*');
  await trx('order_status_history').insert({order_id:created.id,status:'pending',note:'Order placed by customer'});
  return created;
 });
 res.status(201).json({order:{orderNumber:order.order_number,status:order.status,total:order.total_minor/100,subtotal:order.subtotal_minor/100,deliveryFee:order.delivery_fee_minor/100,discount:order.discount_minor/100,couponCode:order.coupon_code,paymentStatus:order.payment_status}});
});

export const trackOrder=asyncHandler(async(req,res)=>{const phone=String(req.query.phone||''),number=String(req.query.order||'');if(!phone||!number)throw new HttpError(400,'TRACK_FIELDS_REQUIRED','Order number and phone are required.');const order=await db('orders').where({order_number:number,customer_phone:phone.replace(/\s+/g,'')}).first();if(!order)throw new HttpError(404,'NOT_FOUND','Order not found.');res.json({order:{orderNumber:order.order_number,status:order.status,paymentStatus:order.payment_status,total:order.total_minor/100,createdAt:order.created_at}});});
