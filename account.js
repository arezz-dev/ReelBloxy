// Sign-in, plans, monthly usage and the AI story writer.
// Uses the UMD Supabase build (vendor/supabase.js) because the site has no build step.
import {SUPABASE_URL,SUPABASE_ANON_KEY,DISCORD,OWNER_EMAIL} from './supabase.js'
const $=id=>document.getElementById(id)
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}})

let me=null,info=null  // info: {plan, videos_per_month, period_start, used, user_email}

// ---- who am I
export const user=()=>me
export const plan=()=>info?.plan||null
export const isOwner=()=>!!me&&me.email?.toLowerCase()===OWNER_EMAIL
export function start(){
  db.auth.onAuthStateChange((_e,s)=>setUser(s?.user??null))
  db.auth.getUser().then(({data})=>setUser(data.user??null))
}
function setUser(u){me=u;paint();if(u)refresh()}
async function refresh(){
  const {data,error}=await db.rpc('claim_plan_row')
  if(error){console.error(error);return}
  info=data?.[0]??null;paint()
}
// ---- plans: Free 5 / Pro 50 (199 robux) / Ultra 120 (399 robux)
const PLANS=[['free','Free','5 videos a month','0'],['pro','Pro','50 videos a month','199'],['ultra','Ultra','120 videos a month','399']]
function paint(){
  for(const el of document.querySelectorAll('[data-auth]'))el.hidden=!me
  for(const el of document.querySelectorAll('[data-guest]'))el.hidden=!!me
  if($('who'))$('who').textContent=me?me.email:''
  if($('chip')){$('chip').hidden=!me;$('chip').textContent=me?`${(info?.plan||'free').toUpperCase()} · ${info?Math.max((info.videos_per_month||5)-(info.used||0),0):5} left`:''}
  // make page usage line
  if($('left')&&info)$('left').textContent=me?`${Math.max(info.videos_per_month-info.used,0)} of ${info.videos_per_month} videos left this month (${info.plan}).`:''
  // plans grid
  const grid=$('planlist');if(grid){grid.replaceChildren();for(const [id,name,desc,price] of PLANS){
    const card=document.createElement('div');card.className='plan'+(id===info?.plan?' mine':'')
    const h=document.createElement('h3');h.textContent=name+(id===info?.plan?' — your plan':'')
    const p=document.createElement('p');p.className='price';p.textContent=price==='0'?'Free':price+' Robux / month'
    const d=document.createElement('p');d.className='small';d.textContent=desc
    card.append(h,p,d)
    if(id!=='free'&&id!==info?.plan){const b=document.createElement('button');b.className='btn main';b.type='button';b.textContent='Get '+name
      b.onclick=()=>{if(!me){openAuth();return}buy(id)};card.append(b)}
    if(id===info?.plan&&id!=='free'){const s=document.createElement('p');s.className='small';s.textContent='Active. Thanks for supporting the site!';card.append(s)}
    grid.append(card)}}
}
function buy(id){const d=$('buy');if(!d)return
  $('buy-plan').textContent=id==='pro'?'Pro — 199 Robux a month':'Ultra — 399 Robux a month'
  d.showModal()}
$('buyclose')&&( $('buyclose').onclick=()=>$('buy').close())
$('buysave')&&($('buysave').onclick=async()=>{const v=$('buy-discord').value.trim().slice(0,40)
  try{await db.from('plans').update({discord:v}).eq('id',me.id)}catch{}
  $('buy').close();window.open(DISCORD,'_blank','noopener')
  sayBuy(`Join the Discord and tell the owner: “I am ${me.email} on the site, my Discord is ${v||'…'}, and I want the plan above.”`)})
function sayBuy(t){const el=$('buynote');if(el){el.textContent=t;el.hidden=false}}
$('signout')&&($('signout').onclick=()=>db.auth.signOut())
// ---- auth dialog
export function openAuth(){$('auth').showModal()}
$('authclose')&&($('authclose').onclick=()=>$('auth').close())
$('authform')&&($('authform').onsubmit=async e=>{
  e.preventDefault();const btn=$('authgo');btn.disabled=true
  const email=$('authemail').value.trim(),pw=$('authpass').value
  const {error}=e.submitter?.id==='signup'
    ?await db.auth.signUp({email,password:pw})
    :await db.auth.signInWithPassword({email,password:pw})
  btn.disabled=false
  if(error){$('autherr').textContent=error.message==='Invalid login credentials'?'Wrong email or password.':'Could not sign you in. Try again.';return}
  $('autherr').textContent='';$('auth').close()})
$('google')&&($('google').onclick=async()=>{
  const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}})
  if(error)$('autherr').textContent='Could not start Google sign-in. Try again.'})
// ---- owner panel (hidden unless you are the owner; press O five times in the footer)
let taps=0
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='o'&&isOwner()&&e.altKey&&e.shiftKey){$('owner').showModal();ownerPaint()}})
function ownerPaint(){
  db.rpc('get_ai_key').then(({data})=>{$('okey').value=data||''})
  $('owho').textContent=OWNER_EMAIL
  db.rpc('claim_plan_row').then(()=>{}) // warm
  db.from('plans').select('email,plan,discord,granted_at').order('granted_at',{ascending:false}).limit(100)
    .then(({data})=>{const l=$('ousers');l.replaceChildren();for(const r of data||[]){const li=document.createElement('li')
      const t=document.createElement('span');t.textContent=`${r.email||'?'} — ${r.plan}${r.discord?' (Discord: '+r.discord+')':''}`
      const sel=document.createElement('select')
      for(const p of ['free','pro','ultra'])sel.add(new Option(p,p))
      sel.value=r.plan
      const b=document.createElement('button');b.type='button';b.className='btn slim';b.textContent='Grant'
      b.onclick=async()=>{b.disabled=true;const {error}=await db.rpc('grant_plan',{p_email:r.email,p_plan:sel.value})
        b.textContent=error?'Failed':'Done';b.disabled=false;if(error)console.error(error)}
      li.append(t,sel,b);l.append(li)}})
}
$('osave')&&($('osave').onclick=async()=>{const {error}=await db.rpc('set_ai_key',{p_key:$('okey').value.trim()})
  $('osay').textContent=error?'Could not save. Are you signed in as the owner?':'Saved.';if(error)console.error(error)})
$('oclose')&&($('oclose').onclick=()=>$('owner').close())
// ---- AI story writer button (owner sets the key in the owner panel)
export async function aiWrite(idea){
  if(!me){openAuth();throw Error('Sign in to use the AI story writer.')}
  const {data:{session}}=await db.auth.getSession()
  const r=await fetch(`${SUPABASE_URL}/functions/v1/ai-story`,{method:'POST',
    headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token??''}`},
    body:JSON.stringify({idea:String(idea).slice(0,600)})})
  const out=await r.json().catch(()=>({}))
  if(!r.ok||!out.story)throw Error(out.error||'The story writer is busy. Try again in a minute.')
  return out.story
}
start()
