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
});
