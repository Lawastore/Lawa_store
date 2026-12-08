(() => {
  const sb = window.supabase.createClient(window.LAWA_SUPABASE_URL, window.LAWA_SUPABASE_PUBLISHABLE_KEY);
  const $ = id => document.getElementById(id);
  const sizes = ['M','L','XL','XXL'];
  let currentUser = null;
  const status = (msg, bad=false) => { $('product-status').textContent = msg; $('product-status').style.color = bad ? '#ff8a8a' : '#aaa'; };
  function slugify(s) { return s.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || `lawa-${Date.now()}`; }
  function stockMap(text, colours) {
    const map = new Map();
    text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).forEach(line=>{
      const [colour,size,qty] = line.split(',').map(x=>x.trim());
      if (!colour || !sizes.includes(size) || !Number.isInteger(Number(qty)) || Number(qty)<0) throw new Error(`Invalid stock line: ${line}`);
      map.set(`${colour}|${size}`, Number(qty));
    });
    const rows=[];
    colours.forEach(colour=>sizes.forEach(size=>rows.push({colour,size,stock:map.get(`${colour}|${size}`)||0})));
    return rows;
  }
  async function checkAdmin(user) {
    const {data,error}=await sb.from('admin_users').select('user_id').eq('user_id',user.id).maybeSingle();
    if(error) throw error;
    if(!data) throw new Error('This account is signed in but is not registered as a LAWA admin.');
  }
  async function showDashboard(user) {
    await checkAdmin(user); currentUser=user;
    $('login-box').classList.add('admin-hidden'); $('dashboard').classList.remove('admin-hidden');
    $('admin-identity').textContent=`SIGNED IN: ${user.email}`;
    await Promise.all([loadProducts(),loadOrders()]);
  }
  $('login-form').addEventListener('submit',async e=>{
    e.preventDefault(); $('login-status').textContent='Signing in…';
    const {data,error}=await sb.auth.signInWithPassword({email:$('admin-email').value.trim(),password:$('admin-password').value});
    if(error){$('login-status').textContent=error.message;return;}
    try{await showDashboard(data.user);$('login-status').textContent='';}catch(err){$('login-status').textContent=err.message;await sb.auth.signOut();}
  });
  $('logout').addEventListener('click',async()=>{await sb.auth.signOut();currentUser=null;$('dashboard').classList.add('admin-hidden');$('login-box').classList.remove('admin-hidden');});
  document.querySelectorAll('.admin-tabs button').forEach(b=>b.addEventListener('click',()=>{
    document.querySelectorAll('.admin-tabs button').forEach(x=>x.classList.toggle('active',x===b));
    $('products-tab').classList.toggle('admin-hidden',b.dataset.tab!=='products-tab');
    $('orders-tab').classList.toggle('admin-hidden',b.dataset.tab!=='orders-tab');
  }));
  async function loadProducts(){
    const {data,error}=await sb.from('products').select('*,product_variants(*)').order('sort_order');
    if(error)throw error;
    $('admin-products').innerHTML=(data||[]).map(p=>`<div class="admin-product"><img src="${esc(p.image_url||'assets/first-drop-reference.jpg')}" alt=""><div><h3>${esc(p.name)}</h3><p>EGP ${Number(p.price).toLocaleString('en-US')} · ${p.is_active?'ACTIVE':'HIDDEN'}</p><p>${(p.product_variants||[]).reduce((n,v)=>n+Number(v.stock),0)} units in stock · ${(p.product_variants||[]).length} variants</p><div class="admin-actions"><button data-edit="${p.id}">EDIT</button><button data-toggle="${p.id}" data-active="${p.is_active}">${p.is_active?'HIDE':'PUBLISH'}</button><button data-delete="${p.id}" class="secondary">DELETE</button></div></div></div>`).join('')||'<p class="muted">No products yet.</p>';
    $('admin-products').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editProduct(data.find(p=>p.id===b.dataset.edit)));
    $('admin-products').querySelectorAll('[data-toggle]').forEach(b=>b.onclick=async()=>{const {error}=await sb.from('products').update({is_active:b.dataset.active!=='true'}).eq('id',b.dataset.toggle);if(error)status(error.message,true);else await loadProducts();});
    $('admin-products').querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this product and its variants?'))return;const {error}=await sb.from('products').delete().eq('id',b.dataset.delete);if(error)status(error.message,true);else{status('Product deleted.');await loadProducts();}});
  }
  function editProduct(p){
    $('product-id').value=p.id;$('product-name').value=p.name;$('product-price').value=p.price;$('product-description').value=p.description||'';
    const colours=[...new Set((p.product_variants||[]).map(v=>v.colour))];$('product-colours').value=colours.join(', ');
    $('product-image-url').value=p.image_url||'';
    $('colour-images').value=[...new Map((p.product_variants||[]).filter(v=>v.image_url).map(v=>[v.colour,v.image_url])).entries()].map(([c,u])=>`${c},${u}`).join('\n');
    $('product-stock').value=(p.product_variants||[]).map(v=>`${v.colour},${v.size},${v.stock}`).join('\n');
    $('form-title').textContent='EDIT PRODUCT';window.scrollTo({top:0,behavior:'smooth'});
  }
  $('reset-form').onclick=()=>{$('product-form').reset();$('product-id').value='';$('product-price').value='1800';$('product-colours').value='BLACK, METALLIC GREY, CHANEL LIGHT';$('product-stock').value='';$('product-image-url').value='';$('colour-images').value='';$('form-title').textContent='ADD / EDIT PRODUCT';status('');};
  $('product-form').addEventListener('submit',async e=>{
    e.preventDefault();const button=e.currentTarget.querySelector('[type=submit]');button.disabled=true;status('Saving product…');
    try{
      const id=$('product-id').value;const name=$('product-name').value.trim();const colours=$('product-colours').value.split(',').map(x=>x.trim()).filter(Boolean);
      if(!colours.length)throw new Error('Add at least one colour.');
      const variants=stockMap($('product-stock').value,colours);
      const colourImages=new Map();
      $('colour-images').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).forEach(line=>{const comma=line.indexOf(',');if(comma<1)throw new Error(`Invalid colour image line: ${line}`);const colour=line.slice(0,comma).trim();const url=line.slice(comma+1).trim();if(!colours.includes(colour)||!/^https?:\/\//i.test(url))throw new Error(`Invalid colour image URL: ${line}`);colourImages.set(colour,url);});
      let imageUrl=$('product-image-url').value.trim()||null;
      const file=$('product-image').files[0];
      if(file){const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'');const path=`${crypto.randomUUID()}.${ext}`;const {error:upErr}=await sb.storage.from('lawa-products').upload(path,file,{upsert:false,contentType:file.type});if(upErr)throw upErr;const {data:pub}=sb.storage.from('lawa-products').getPublicUrl(path);imageUrl=pub.publicUrl;}
      const payload={name,slug:slugify(name),description:$('product-description').value.trim(),price:Number($('product-price').value),image_url:imageUrl,sort_order:0};
      let productId=id;
      if(id){const {error}=await sb.from('products').update(payload).eq('id',id);if(error)throw error;}
      else{const {data,error}=await sb.from('products').insert({...payload,is_active:true}).select('id').single();if(error)throw error;productId=data.id;}
      const rows=variants.map(v=>({product_id:productId,colour:v.colour,size:v.size,stock:v.stock,image_url:colourImages.get(v.colour)||null}));
      const {error:variantError}=await sb.from('product_variants').upsert(rows,{onConflict:'product_id,colour,size'});
      if(variantError)throw variantError;
      // Remove old combinations that are no longer included in the form.
      const keep=new Set(rows.map(v=>`${v.colour}|${v.size}`));
      const {data:oldVariants,error:readErr}=await sb.from('product_variants').select('id,colour,size').eq('product_id',productId);
      if(readErr)throw readErr;
      const remove=(oldVariants||[]).filter(v=>!keep.has(`${v.colour}|${v.size}`)).map(v=>v.id);
      if(remove.length){const {error:delErr}=await sb.from('product_variants').delete().in('id',remove);if(delErr)throw delErr;}
      $('reset-form').click();status('Product saved to Supabase.');await loadProducts();
    }catch(err){console.error(err);status(err.message||'Could not save product.',true);}finally{button.disabled=false;}
  });
  async function loadOrders(){
    const {data,error}=await sb.from('orders').select('id,order_number,customer_name,phone,city,address,notes,subtotal,status,created_at,order_items(product_name,colour,size,quantity,unit_price)').order('created_at',{ascending:false}).limit(50);
    if(error){$('admin-orders').textContent=error.message;return;}
    $('admin-orders').innerHTML=(data||[]).map(o=>`<article class="admin-order"><div><h3>ORDER #${o.order_number} · EGP ${Number(o.subtotal).toLocaleString('en-US')}</h3><p>${esc(o.customer_name)} · ${esc(o.phone)} · ${esc(o.city)}</p><p>${esc(o.address)}</p><p>${(o.order_items||[]).map(i=>`${esc(i.product_name)} / ${esc(i.colour)} / ${i.size} × ${i.quantity}`).join('<br>')}</p><p>${new Date(o.created_at).toLocaleString()} · ${esc(o.status)}</p><label style="font-size:10px;color:#aaa">STATUS <select data-order-status="${o.id}">${['new','confirmed','processing','shipped','delivered','cancelled'].map(s=>`<option ${s===o.status?'selected':''}>${s}</option>`).join('')}</select></label></div></article>`).join('')||'<p class="muted">No orders yet.</p>';
    $('admin-orders').querySelectorAll('[data-order-status]').forEach(sel=>sel.onchange=async()=>{const {error}=await sb.from('orders').update({status:sel.value}).eq('id',sel.dataset.orderStatus);if(error)alert(error.message);});
  }
  function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  sb.auth.getSession().then(async({data})=>{if(data.session){try{await showDashboard(data.session.user);}catch(e){$('login-status').textContent=e.message;await sb.auth.signOut();}}});
})();
