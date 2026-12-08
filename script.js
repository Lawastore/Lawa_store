// LAWA storefront — live Supabase catalog, stock-aware cart and database checkout.
(() => {
  const supabase = window.supabase.createClient(window.LAWA_SUPABASE_URL, window.LAWA_SUPABASE_PUBLISHABLE_KEY);
  const $ = (s, root=document) => root.querySelector(s);
  const money = n => 'EGP ' + Number(n || 0).toLocaleString('en-US');
  const state = { products: [], cart: [] };
  const defaultColourImages = { 'BLACK':'assets/original-set-black.png', 'METALLIC GREY':'assets/original-set-grey.png', 'CHANEL LIGHT':'assets/original-set-light.png' };
  function imageFor(p, colour, variant) {
    if (variant?.image_url) return variant.image_url;
    if (p.slug === 'the-original-set') return defaultColourImages[colour] || p.image_url || 'assets/first-drop-reference.jpg';
    return p.image_url || 'assets/first-drop-reference.jpg';
  }
  const toast = $('#toast'); let toastTimer;
  function showToast(message) { toast.textContent=message;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),3000); }
  function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  $('#year').textContent=new Date().getFullYear();
  const menuButton=$('.menu-toggle'),mobileNav=$('.mobile-nav');
  menuButton.addEventListener('click',()=>{const x=menuButton.getAttribute('aria-expanded')==='true';menuButton.setAttribute('aria-expanded',String(!x));mobileNav.hidden=x;});
  mobileNav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{mobileNav.hidden=true;menuButton.setAttribute('aria-expanded','false');}));

  function renderCatalog(){
    const host=$('#store-products');
    if(!state.products.length){host.innerHTML='<p class="muted">No products are available right now.</p>';return;}
    host.innerHTML=state.products.map((p,index)=>{
      const colours=[...new Set((p.product_variants||[]).map(v=>v.colour))];
      const firstColour=colours[0]||'BLACK';
      const firstSize=['M','L','XL','XXL'].find(s=>(p.product_variants||[]).some(v=>v.colour===firstColour&&v.size===s&&Number(v.stock)>0))||'M';
      p._ui={colour:firstColour,size:firstSize,quantity:1};
      return `<article class="product-panel" data-product="${p.id}">
        <div class="product-gallery"><img class="catalog-image" src="${esc(imageFor(p,firstColour,(p.product_variants||[]).find(v=>v.colour===firstColour)))}" alt="${esc(p.name)} — ${esc(firstColour)}"><p class="gallery-note">LAWA / FIRST DROP</p></div>
        <div class="product-info"><p class="eyebrow">LAWA / FIRST DROP</p><h3>${esc(p.name)}</h3><p class="price">${money(p.price)}</p><p class="muted">${esc(p.description||'The original LAWA release.')}</p>
        <div class="option-block"><p class="eyebrow">SELECT COLOUR</p><div class="swatches" data-swatches>${colours.map((c,i)=>`<button class="swatch ${c===firstColour?'active':''}" data-colour="${esc(c)}" aria-pressed="${c===firstColour}"><i class="${/black/i.test(c)?'black':/grey|gray|metallic/i.test(c)?'grey':'light'}"></i><span>${esc(c)}</span></button>`).join('')}</div><p class="selected-colour">SELECTED: <strong data-selected-colour>${esc(firstColour)}</strong></p></div>
        <div class="option-block"><p class="eyebrow">SELECT SIZE</p><div class="sizes" data-sizes></div></div>
        <div class="buy-row"><div class="quantity"><button data-minus aria-label="Decrease quantity">−</button><output data-quantity>1</output><button data-plus aria-label="Increase quantity">+</button></div><button class="add-to-cart" data-add>ADD TO BAG — ${money(p.price)}</button></div>
        <p class="fine-print">Price is for the complete set: zip hoodie + wide-leg sweatpants.</p></div></article>`;
    }).join('');
    state.products.forEach(p=>{
      const card=host.querySelector(`[data-product="${p.id}"]`);
      const colours=[...new Set((p.product_variants||[]).map(v=>v.colour))];
      function drawOptions(){
        card.querySelector('[data-selected-colour]').textContent=p._ui.colour;
        const selectedVariant=(p.product_variants||[]).find(v=>v.colour===p._ui.colour&&v.size===p._ui.size) || (p.product_variants||[]).find(v=>v.colour===p._ui.colour);
        const productImage=card.querySelector('.catalog-image');
        productImage.src=imageFor(p,p._ui.colour,selectedVariant);
        productImage.alt=`${p.name} — ${p._ui.colour}`;
        card.querySelector('[data-swatches]').querySelectorAll('[data-colour]').forEach(b=>{b.classList.toggle('active',b.dataset.colour===p._ui.colour);b.setAttribute('aria-pressed',String(b.dataset.colour===p._ui.colour));b.onclick=()=>{p._ui.colour=b.dataset.colour;drawOptions();};});
        const sizes=['M','L','XL','XXL'];
        card.querySelector('[data-sizes]').innerHTML=sizes.map(s=>{const v=(p.product_variants||[]).find(x=>x.colour===p._ui.colour&&x.size===s);const available=Number(v?.stock||0)>0;return `<button class="size ${s===p._ui.size?'active':''}" data-size="${s}" ${available?'':'disabled aria-disabled="true" title="Out of stock"'} aria-pressed="${s===p._ui.size}">${s}</button>`;}).join('');
        card.querySelector('[data-sizes]').querySelectorAll('[data-size]').forEach(b=>b.onclick=()=>{p._ui.size=b.dataset.size;drawOptions();});
        const chosen=(p.product_variants||[]).find(v=>v.colour===p._ui.colour&&v.size===p._ui.size);
        card.querySelector('[data-add]').disabled=!chosen||Number(chosen.stock)<1;
        card.querySelector('[data-add]').textContent=`ADD TO BAG — ${money(p.price)}`;
        card.querySelector('[data-quantity]').textContent=p._ui.quantity;
      }
      drawOptions();
      card.querySelector('[data-minus]').onclick=()=>{p._ui.quantity=Math.max(1,p._ui.quantity-1);drawOptions();};
      card.querySelector('[data-plus]').onclick=()=>{p._ui.quantity=Math.min(10,p._ui.quantity+1);drawOptions();};
      card.querySelector('[data-add]').onclick=()=>{
        const v=(p.product_variants||[]).find(x=>x.colour===p._ui.colour&&x.size===p._ui.size);
        if(!v||Number(v.stock)<p._ui.quantity)return showToast('Selected size is out of stock.');
        const existing=state.cart.find(x=>x.variant_id===v.id);const already=existing?.quantity||0;
        if(already+p._ui.quantity>Number(v.stock))return showToast('Not enough stock for this quantity.');
        if(existing)existing.quantity+=p._ui.quantity;else state.cart.push({product_id:p.id,variant_id:v.id,name:p.name,colour:p._ui.colour,size:p._ui.size,quantity:p._ui.quantity,price:Number(p.price),image:imageFor(p,p._ui.colour,v)});
        p._ui.quantity=1;drawOptions();renderCart();openCart();
      };
    });
  }
  async function loadProducts(){
    const {data,error}=await supabase.from('products').select('id,name,slug,description,price,image_url,is_active,sort_order,product_variants(id,colour,size,stock,image_url)').eq('is_active',true).order('sort_order');
    if(error)throw error;state.products=data||[];renderCatalog();
  }
  const drawer=$('#cart-drawer');
  function openCart(){document.body.classList.add('cart-open');drawer.setAttribute('aria-hidden','false');}
  function closeCart(){document.body.classList.remove('cart-open');drawer.setAttribute('aria-hidden','true');}
  $('#open-cart').onclick=openCart;$('#close-cart').onclick=closeCart;$('#drawer-backdrop').onclick=closeCart;
  function renderCart(){
    const count=state.cart.reduce((n,x)=>n+x.quantity,0),subtotal=state.cart.reduce((n,x)=>n+x.quantity*x.price,0);
    $('#cart-count').textContent=count;$('#subtotal').textContent=money(subtotal);$('#checkout-button').disabled=!count;
    $('#cart-items').innerHTML=state.cart.length?state.cart.map((x,i)=>`<article class="cart-line"><img src="${esc(x.image||'assets/first-drop-reference.jpg')}" alt=""><div><h3>${esc(x.name)}</h3><p>Colour: ${esc(x.colour)}</p><p>Size: ${x.size} · Qty: ${x.quantity}</p><p>${money(x.price*x.quantity)}</p><button class="remove-item" data-remove="${i}">REMOVE</button></div></article>`).join(''):'<p class="empty-cart">Your bag is empty.</p>';
    $('#cart-items').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{state.cart.splice(Number(b.dataset.remove),1);renderCart();});
  }
  const modal=$('#checkout-modal');$('#checkout-button').onclick=()=>{closeCart();modal.classList.add('open');modal.setAttribute('aria-hidden','false');};
  function closeCheckout(){modal.classList.remove('open');modal.setAttribute('aria-hidden','true');}
  $('#close-checkout').onclick=closeCheckout;modal.addEventListener('click',e=>{if(e.target===modal)closeCheckout();});
  $('#checkout-form').addEventListener('submit',async e=>{
    e.preventDefault();if(!state.cart.length)return;const button=e.currentTarget.querySelector('[type=submit]');button.disabled=true;button.textContent='PLACING ORDER…';
    // Open the WhatsApp tab immediately during the user's click gesture so mobile/desktop popup blockers do not block it after the async order save.
    const waTab=window.LAWA_WHATSAPP?window.open('about:blank','_blank'):null;
    try{
      const form=e.currentTarget;
const f=new FormData(form);
      const {data,error}=await supabase.rpc('create_lawa_order',{p_customer_name:String(f.get('name')).trim(),p_phone:String(f.get('phone')).trim(),p_city:String(f.get('city')).trim(),p_address:String(f.get('address')).trim(),p_notes:String(f.get('notes')||'').trim(),p_items:state.cart.map(x=>({product_id:x.product_id,colour:x.colour,size:x.size,quantity:x.quantity}))});
      if(error)throw error;
      const msg=['NEW LAWA ORDER',`Order #${data.order_number}`,'',...state.cart.map(x=>`${x.name} | ${x.colour} | ${x.size} | Qty ${x.quantity} | ${money(x.price*x.quantity)}`),'',`TOTAL: ${money(data.subtotal)}`,'',`Name: ${f.get('name')}`,`Phone: ${f.get('phone')}`,`City: ${f.get('city')}`,`Address: ${f.get('address')}`,`Notes: ${f.get('notes')||'-'}`].join('\n');
      state.cart=[];renderCart();form.reset();closeCheckout();
      if(window.LAWA_WHATSAPP){const waUrl=`https://wa.me/${window.LAWA_WHATSAPP}?text=${encodeURIComponent(msg)}`;if(waTab){waTab.opener=null;waTab.location.href=waUrl;}else{window.location.href=waUrl;}}
      showToast(`Order #${data.order_number} saved successfully.`);
    }catch(err){if(waTab)waTab.close();console.error(err);showToast(err.message||'Could not place order. Please try again.');}
    finally{button.disabled=false;button.textContent='SEND ORDER VIA WHATSAPP';}
  });
  loadProducts().catch(err=>{console.error(err);showToast('Could not load LAWA products. Check Supabase setup and RLS.');});
})();
