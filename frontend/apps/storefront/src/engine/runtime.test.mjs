import assert from 'node:assert/strict';
import { test } from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const script = readFileSync(new URL('./runtime/shop.js', import.meta.url), 'utf8');

test('storefront runtime queues cart mutations, preserves valid carts, and never applies stale section HTML', async () => {
const cookies=new Map(),storage=new Map(),seen=[],events=new Map(),stats={creates:0,items:0,tokens:[],requests:0};
const count={textContent:'0',dataset:{}};
let section={textContent:'Start',replaceWith(next){section=next;}};
const loc=new URL('https://shop.example/');
function el(text){return {textContent:text,querySelectorAll(){return[]},dispatchEvent(e){e.target=this;document.dispatchEvent(e);},replaceWith(other){section=other;}};}
const document={
 body:{}, getElementById(id){return id==='shop-config'?{textContent:'{"currency":"PLN","drawers":false}'}:null;},
 querySelector(sel){return sel.includes('[data-shop-section=')?section:null},
 querySelectorAll(sel){return sel==='[data-shop-cart-count]'?[count]:[]},
 addEventListener(name,fn){if(!events.has(name))events.set(name,[]);events.get(name).push(fn);},
 dispatchEvent(e){if(e.type==='shop:section-load')seen.push(e.target.textContent);for(const cb of (events.get(e.type)||[]))cb(e);return true;},
 get cookie(){return [...cookies].map(([k,v])=>k+'='+v).join('; ');},
 set cookie(raw){const [kv,...attrs]=raw.split(';');const [key,val]=kv.split('=');if(attrs.some(x=>x.trim()==='Max-Age=0'))cookies.delete(key);else cookies.set(key,val);}
};
const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
function json(data){return new Response(JSON.stringify(data),{status:200})}
const fetch=async (path,options={})=>{
 if(path==='/api/v1/storefront/cart' && options.method==='GET') return json({itemCount:stats.items,subtotalMinor:stats.items*100,lines:[]});
 if(path==='/api/v1/storefront/cart'){stats.creates++;await new Promise(r=>setTimeout(r,25));return json({token:'test-cart-token-1234567890'});}
 if(path==='/api/v1/storefront/cart/items' && JSON.parse(options.body).variantId.endsWith('002')) return new Response('{"detail":"Produkt nie istnieje"}',{status:404});
 if(path==='/api/v1/storefront/cart/items'){stats.tokens.push(options.headers['X-Cart-Token']);const n=++stats.items;return json({itemCount:n,subtotalMinor:n*100,lines:[]});}
 if(path.startsWith('/_shop/sections?')){const n=++stats.requests;await new Promise(r=>setTimeout(r,n===1?75:5));return json({main:'<div>Widok '+n+'</div>'});}
 throw Error('unexpected '+path);
};
const context={document,localStorage,sessionStorage:localStorage,location:loc,URL,URLSearchParams,Intl,Math,Date,JSON,fetch,console,setTimeout,clearTimeout,HTMLInputElement:class{},Element:class{},HTMLElement:class{},MutationObserver:class{observe(){}},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail}},CSS:{escape:x=>x},DOMParser:class{parseFromString(markup){return {body:{firstElementChild:el(markup.replace(/<[^>]+>/g,''))}}}}};
const browserEvents = new Map();
context.addEventListener = (name, fn) => browserEvents.set(name, fn);
context.window=context;vm.createContext(context);vm.runInContext(script,context);
const shop=context.Shop,uuid='00000000-0000-4000-8000-000000000001';
await Promise.all([shop.cart.add(uuid),shop.cart.add(uuid)]);
assert.equal(count.textContent,'2');assert.equal(stats.creates,1);
assert.deepEqual(stats.tokens,['test-cart-token-1234567890','test-cart-token-1234567890']);
await assert.rejects(shop.cart.add('00000000-0000-4000-8000-000000000002'), /Produkt nie istnieje/);
assert.equal(stats.creates,1);
assert.equal((await shop.cart.get()).itemCount,2);
await shop.cart.add(uuid);
assert.equal(count.textContent,'3');
await Promise.all([shop.refreshSections(['main']),shop.refreshSections(['main'])]);
assert.equal(section.textContent,'Widok 2');assert.deepEqual(seen,['Widok 2']);
const revision='shopivo.cart.revision';
assert.ok(storage.get(revision));
const notice={hidden:true},submit={disabled:false};
const form={querySelector(sel){return sel==='[data-cart-changed]'?notice:submit;}};
document.querySelector=sel=>sel==='[data-shop-checkout]'?form:null;
browserEvents.get('pageshow')({persisted:true});
assert.equal(submit.disabled,false);
for(const [name,event] of [['storage',{key:revision}],['pageshow',{persisted:true}]]){
  notice.hidden=true;
  submit.disabled=false;
  storage.set(revision,name);
  browserEvents.get(name)(event);
  assert.equal(submit.disabled,true);
  assert.equal(notice.hidden,false);
}
});

test('native variant selects update both price and Omnibus and keep unavailable variants disabled', () => {
  class Element {
    constructor(props = {}) { Object.assign(this, props); }
    querySelectorAll() { return []; }
  }
  const events = new Map(), price = { innerHTML: 'od 10 zł' }, omnibus = { innerHTML: 'Najniższa 9 zł' };
  const button = { disabled: false }, status = { textContent: '' };
  const optionA = { value: 'a', disabled: false }, optionB = { value: 'b', disabled: true };
  const templates = {
    'template[data-shop-variant-price="a"]': { innerHTML: '10 zł' },
    'template[data-shop-variant-omnibus="a"]': { innerHTML: 'Najniższa 9 zł' },
    'template[data-shop-variant-price="b"]': { innerHTML: '20 zł' },
    'template[data-shop-variant-omnibus="b"]': { innerHTML: '' },
  };
  const scope = { querySelector(sel) { return sel === '[data-shop-price]' ? price : sel === '[data-shop-omnibus]' ? omnibus : null; } };
  const form = {
    closest(sel) { return sel === '[data-shop-section]' ? scope : null; },
    querySelector(sel) { return templates[sel] || (sel === 'button[type="submit"]' ? button : sel === '[data-shop-status]' ? status : null); },
  };
  const select = new Element({
    selectedOptions: [optionA],
    matches(sel) { return sel === '[data-shop-add-form] select[name="variant"]'; },
    closest(sel) { return sel === 'form' ? form : null; },
  });
  const doc = {
    body: {}, cookie: '', getElementById() { return null; }, querySelector() { return null; },
    querySelectorAll(sel) { return sel === '[data-shop-add-form] select[name="variant"]' ? [select] : []; },
    addEventListener(name, fn) { if (!events.has(name)) events.set(name, []); events.get(name).push(fn); },
    dispatchEvent() { return true; },
  };
  const storage = { getItem() { return null; }, setItem() {}, removeItem() {} };
  const context = { document: doc, localStorage: storage, sessionStorage: storage, location: new URL('https://shop.example/'),
    URL, URLSearchParams, Intl, Date, JSON, Math, Element, HTMLElement: Element, HTMLInputElement: class extends Element {},
    MutationObserver: class { observe() {} }, CSS: { escape: x => x }, setTimeout, clearTimeout, console };
  context.window = context; vm.createContext(context); vm.runInContext(script, context);
  assert.equal(price.innerHTML, '10 zł');
  select.selectedOptions = [optionB];
  for (const fn of events.get('change')) fn({ target: select });
  assert.equal(price.innerHTML, '20 zł');
  assert.equal(omnibus.innerHTML, '');
  assert.equal(button.disabled, true);
  assert.match(status.textContent, /niedostępny/);
  select.selectedOptions = [optionA];
  for (const fn of events.get('change')) fn({ target: select });
  assert.equal(price.innerHTML, '10 zł');
  assert.equal(omnibus.innerHTML, 'Najniższa 9 zł');
  assert.equal(button.disabled, false);
});

test('a link with ?kod= keeps the code for checkout and removes it from the address', () => {
  const storage = new Map(), replaced = [];
  const doc = {
    body: {}, cookie: '', getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, dispatchEvent() { return true; },
  };
  const ls = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: (k) => storage.delete(k) };
  const location = new URL('https://shop.example/produkty?kod=lato10&strona=2');
  const history = { state: null, replaceState(_s, _t, url) { replaced.push(url); } };
  const context = { document: doc, localStorage: ls, sessionStorage: ls, location, history, URL, URLSearchParams, Intl, Date, JSON, Math,
    Element: class {}, HTMLElement: class {}, HTMLInputElement: class {}, MutationObserver: class { observe() {} }, CSS: { escape: (x) => x },
    setTimeout, clearTimeout, console };
  context.window = context; vm.createContext(context); vm.runInContext(script, context);
  assert.equal(storage.get('shopivo.pendingCode'), 'LATO10');
  assert.deepEqual(replaced, ['/produkty?strona=2']);
});

test('a malformed ?kod= is dropped from the address and not kept', () => {
  const storage = new Map(), replaced = [];
  const doc = { body: {}, cookie: '', getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {}, dispatchEvent() { return true; } };
  const ls = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: (k) => storage.delete(k) };
  const context = { document: doc, localStorage: ls, sessionStorage: ls, location: new URL('https://shop.example/?kod=%3Cb%3E'),
    history: { state: null, replaceState(_s, _t, url) { replaced.push(url); } }, URL, URLSearchParams, Intl, Date, JSON, Math,
    Element: class {}, HTMLElement: class {}, HTMLInputElement: class {}, MutationObserver: class { observe() {} }, CSS: { escape: (x) => x }, setTimeout, clearTimeout, console };
  context.window = context; vm.createContext(context); vm.runInContext(script, context);
  assert.equal(storage.has('shopivo.pendingCode'), false);
  assert.deepEqual(replaced, ['/']);
});
