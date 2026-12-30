import { readFile, stat, open } from 'node:fs/promises';
import { mkdirSync, createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { dirname, resolve, join } from 'node:path';
import { prepareDatabase } from './storage.mjs';
import { need } from './scan.mjs';
import { createMailer, mails } from './mail.mjs';
import { openStore, Problem, secret } from '../store.mjs';
import { createCaptures, captureDays } from './captures.mjs';
import { plans } from './plans.mjs';
import { periods, suspect } from '../components/activity.mjs';
import { createYoutube } from './youtube.mjs';
import { createInstagram } from './instagram.mjs';
import { createX } from './x.mjs';
import { createSearchConsole } from './searchconsole.mjs';
import { createMcp } from './mcp.mjs';
import { cleanPage, sourceOf, vitalLimits } from './stats.mjs';
import { newSecret, check as checkTotp, uri as totpUri } from './totp.mjs';

const networks=['x','youtube','instagram','tiktok','discord','reddit','autre'];
const bots=/bot|crawl|spider|preview|facebookexternalhit|embedly|whatsapp|telegram|slack|discord/i;
const adminUnlock=12*36e5; // an admin unlock lasts 12 h, the player session 7 days
import { billingView, pickSubscription, prices, stripeClient, subscriptionState } from './billing.mjs';

const securityHeaders={'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'"};
// Download name of the Windows package, read from the ZIP itself: its first entry is the folder « GenshinTracker-KameraFR-x.y.z/ »,
// so the name follows whatever package DOWNLOAD_PATH points to (a hard-coded name went stale: 0.4.2 served for 1.0.0).
export function packageName(head) {
  const name=head.length>=30&&head.readUInt32LE(0)===0x04034b50?head.toString('utf8',30,30+head.readUInt16LE(26)):'';
  return (name.match(/^(GenshinTracker-KameraFR-\d+\.\d+\.\d+)\//)?.[1]??'GenshinTracker-KameraFR')+'.zip';
}
export function createApi({dbPath=resolve('data/tracker.sqlite'),publicUrl='',download=resolve('../dist/GenshinTracker-KameraFR-1.0.6.zip'),publicDirectory=resolve('public'),stripe=stripeClient(process.env.STRIPE_SECRET_KEY),mailer=createMailer(),publishableKey=process.env.STRIPE_PUBLISHABLE_KEY??'',adminEmails=process.env.ADMIN_EMAILS??'',internalEmails=process.env.INTERNAL_EMAILS??'',marketingEmails=process.env.MARKETING_EMAILS??'',google={},meta={},twitter={},supportEmail=process.env.SUPPORT_EMAIL??'contact@genshin-tracker.com'}={}) {
  const publicOrigin=publicUrl?new URL(publicUrl).origin:null;
  if(publicOrigin && !publicOrigin.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(publicOrigin))throw new Error('PUBLIC_URL doit utiliser HTTPS hors localhost.');
  mkdirSync(dirname(dbPath),{recursive:true,mode:0o700});
  const store=openStore(dbPath),captures=createCaptures({db:store.db,folder:join(dirname(dbPath),'captures')}),rates=new Map(),secure=publicOrigin?.startsWith('https:');
  // Connected social accounts shown on /market (read-only stats), keyed by the name used in their routes.
  const socials={youtube:createYoutube({store,...google}),instagram:createInstagram({store,...meta}),x:createX({store,...twitter}),search:createSearchConsole({store,...(publicOrigin&&{host:new URL(publicOrigin).hostname}),...google})};
  const socialSetup={youtube:'GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET',instagram:'INSTAGRAM_APP_ID et INSTAGRAM_APP_SECRET',x:'X_CLIENT_ID et X_CLIENT_SECRET',search:'GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET'};
  const json=(status,body,headers={})=>Response.json(body,{status,headers:{...securityHeaders,'Cache-Control':'no-store',...headers}});
  // Without a Stripe key (self-hosting, tests) every account has full access.
  async function refreshBilling(userId,subscriptionId) {
    store.checkedBilling(userId);
    const subscription=subscriptionId?await stripe('GET','subscriptions/'+encodeURIComponent(subscriptionId))
      :pickSubscription((await stripe('GET','subscriptions/search',{query:`metadata['user_id']:'${userId}'`,limit:10})).data);
    if(subscription)store.setBilling(userId,subscriptionState(subscription));
  }
  async function billing(userId) {
    if(!stripe)return {enabled:false,active:true};
    let row=store.billing(userId),view=billingView(row);
    const age=Date.now()-(row.sub_checked??0);
    // Re-check Stripe hourly once the trial is over, and sooner when a paid period has just ended.
    if(!view.trial&&(age>36e5||(row.sub_until&&row.sub_until<Date.now()&&age>3e5))){
      try{await refreshBilling(userId,row.stripe_subscription);row=store.billing(userId);view=billingView(row);}catch(error){console.error('[billing]',error.message);}
    }
    return view;
  }
  async function sendMail(to,mail) {
    // The panel's copy must never prevent or fail a mail.
    const keep=(status,error)=>{try{store.recordMail(to,mail,status,error);}catch(e){console.error('[mail] copie',e.message);}};
    if(!mailer){keep('off');console.info('[mail] SMTP non configuré, message non envoyé :',mail.subject);return false;}
    try{const info=await mailer({to,...mail});console.info('[mail] accepté par le SMTP :',mail.subject,'→ @'+String(to).split('@').pop(),info?.response??'',info?.rejected?.length?'refusé : '+info.rejected.length:'');keep('sent');return true;}catch(error){console.error('[mail]',error.message);keep('failed',error.message);return false;}
  }
  // Thanks the new subscriber, then tells the operator. A mail that could not leave is retried by the timer.
  async function greetSubscriber(userId) {
    const row=mailer&&store.claimSubscriber(userId);if(!row)return false;
    const plan=plans.find(p=>p.id===row.sub_plan),site=publicOrigin??'https://genshin-tracker.com';
    const first=row.sub_status==='trialing'?new Date(row.sub_until).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Paris'}):null;
    if(row.email&&!await sendMail(row.email,mails.subscribed(row.name,plan,first,site+'/parametres#abonnement'))){store.releaseSubscriber(userId);return false;}
    await sendMail(supportEmail,mails.newSubscriber(row.name,plan,first,site+'/admin'));
    return true;
  }
  const sendVerification=(user,email,origin,welcome)=>sendMail(email,mails.verify(user.name,origin+'/api/email/verify?token='+store.issueToken(user.id,'verify',2*864e5),welcome));
  const paid=async userId=>{const plan=await billing(userId);if(!plan.active)throw new Problem(store.sharedUid(userId)?'Ce compte Genshin est déjà relié à un autre compte Genshin Tracker : votre essai gratuit a été arrêté. Choisissez une formule pour continuer.':'Votre essai gratuit est terminé. Choisissez une formule pour continuer.',402);
    // One trial per real inbox (no throwaway-address trial farms); only enforced once mails can actually be sent.
    if(plan.trial&&mailer&&!store.profile(userId).emailVerified)throw new Problem('Confirmez votre adresse e-mail (lien reçu à l’inscription, renvoyable depuis votre compte) pour utiliser l’essai gratuit.',403);};
  // Admins are listed by e-mail and must have confirmed it: a pseudo could be registered by anyone first.
  const admins=new Set(adminEmails.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean));
  // Admins and test accounts (INTERNAL_EMAILS) are left out of the usage statistics.
  const internal=new Set([...admins,...internalEmails.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)]);
  // Marketing staff see /market only; admins see it too.
  const marketers=new Set([...admins,...marketingEmails.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)]);
  const isMarketer=u=>{if(!u)return false;const p=store.profile(u.id);return p.emailVerified&&marketers.has(p.email);};
  const isAdmin=u=>{if(!u||!admins.size)return false;const p=store.profile(u.id);return p.emailVerified&&admins.has(p.email);};
  const mcp=createMcp({overview:()=>store.adminOverview(internal),stats:days=>store.adminStats(internal,days),search:()=>socials.search.stats()});
  const cookie=(token,remove=false)=>`gt_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${remove?0:604800}${secure?'; Secure':''}`;
  async function route(request,ctx) {
    try {
      const path=new URL(request.url).pathname,method=request.method,host=request.headers.get('host')??new URL(request.url).host;
      if(!publicOrigin && !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host))throw new Problem('Configurer PUBLIC_URL avant un accès distant.',403);
      const origin=publicOrigin??`http://${host}`,requestOrigin=request.headers.get('origin');
      if(method==='POST'||method==='DELETE') {
        if(requestOrigin && requestOrigin!==origin)throw new Problem('Origine de requête refusée.',403);
        if(!['/api/device/pair','/api/device/login','/api/sync','/api/mcp'].includes(path) && !path.startsWith('/api/captures') && requestOrigin!==origin)throw new Problem('Origine de requête requise.',403);
      }
      const session=(request.headers.get('cookie')??'').split(';').map(x=>x.trim()).find(x=>x.startsWith('gt_session='))?.slice(11);
      const user=store.user(session);ctx.userId=user?.id;
      const requireUser=()=>{if(!user)throw new Problem('Connectez-vous pour accéder à votre compte.',401);return user;};
      // Pseudonymous visitor (daily salted IP+UA hash), computed once: keys the global/anonymous limits so one actor cannot lock everyone out.
      const ip=clientIp(request);
      const visitor=store.visitor(ip,request.headers.get('user-agent')??''),who=visitor??'anon';ctx.visitor=visitor;
      async function body() {
        if(!(request.headers.get('content-type')??'').startsWith('application/json'))throw new Problem('Format JSON requis.',415);
        const limit=16*1024*1024;
        if(Number(request.headers.get('content-length'))>limit)throw new Problem('Scan trop volumineux (16 Mo maximum).',413);
        const chunks=[];let size=0;const reader=request.body?.getReader();
        if(reader)try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Problem('Scan trop volumineux (16 Mo maximum).',413);}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
        try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new Problem('JSON illisible.');}
      }
      // Never trust a client-supplied proxy IP: limits are per route+visitor hash (best effort) and, for logins, per pseudo (the real brute-force guard).
      // ponytail: in-memory per-process map, cleared when large; move to SQLite if several instances run.
      const limit=(key,max)=>{const previous=rates.get(key),rate=previous&&previous.until>Date.now()?previous:{count:0,until:Date.now()+600000};
        if(++rate.count>max)throw new Problem('Trop de tentatives. Réessayez dans dix minutes.',429);if(rates.size>10000)rates.clear();rates.set(key,rate);};
      const limitLogin=input=>limit(path+':'+String(input?.name??'').trim().toLowerCase(),10);
      if(method==='POST' && ['/api/register','/api/login','/api/device/pair','/api/device/login','/api/password/forgot'].includes(path))limit(path+':'+who,path.endsWith('/login')?300:30);
      if(method==='POST' && ['/api/register','/api/login'].includes(path)) {
        const input=await body();if(path==='/api/login'){ctx.attempt=String(input?.name??'').slice(0,40);limitLogin(input);}
        if(path==='/api/register')need(input.terms===true,'Acceptez les conditions d’utilisation pour créer un compte.');
        if(path==='/api/register'&&admins.has(String(input.email??'').trim().toLowerCase()))store.releaseEmail(input.email);
        const account=path==='/api/register'?store.register(input.name,input.password,input.email,input.newsletter):store.login(input.name,input.password);
        ctx.userId=account.id;if(path==='/api/register'){store.acceptTerms(account.id);const ref=(request.headers.get('cookie')??'').match(/(?:^|;\s*)gt_ref=([a-z0-9-]{2,40})/)?.[1];if(ref)store.setRef(account.id,ref);store.setSource(account.id,visitor);}
        if(path==='/api/register')await sendVerification(account,store.profile(account.id).email,origin,true);
        return json(200,{user:{name:account.name}},{'Set-Cookie':cookie(store.session(account))});
      }
      if(method==='POST' && path==='/api/logout'){store.logout(session);return json(200,{ok:true},{'Set-Cookie':cookie('',true)});}
      if(method==='GET' && path==='/api/account'){const u=requireUser(),plan=await billing(u.id);const admin=isAdmin(u);if(!plan.active)return json(200,{user:{name:u.name,admin},billing:plan,locked:true,sharedUid:store.sharedUid(u.id)});const account=store.account(u);return json(200,{...account,user:{...account.user,admin},billing:plan});}
      if(method==='POST' && path==='/api/account/email') {
        const u=requireUser(),input=await body(),current=store.profile(u.id);
        if(typeof input.email==='string'&&input.email.trim().toLowerCase()!==current.email) {
          // A stolen session must not be enough to redirect password resets to another inbox.
          if(current.email)store.login(u.name,input.password??'');
          if(admins.has(input.email.trim().toLowerCase()))store.releaseEmail(input.email);
          await sendVerification(u,store.setEmail(u.id,input.email),origin);
        }
        if(typeof input.newsletter==='boolean')store.setNewsletter(u.id,input.newsletter);
        return json(200,{profile:store.profile(u.id)});
      }
      if(method==='POST' && path==='/api/account/name') {
        const u=requireUser(),input=await body();limit('name:'+u.id,10);
        return json(200,{name:store.rename(u.id,input.name)});
      }
      if(method==='POST' && path==='/api/account/sessions') {
        // Signs out every other browser; this one gets a fresh session.
        const u=requireUser();store.closeSessions(u.id);return json(200,{ok:true},{'Set-Cookie':cookie(store.session(u))});
      }
      if(method==='GET' && path==='/api/account/export') {
        const u=requireUser();
        return json(200,store.exportData(u),{'Content-Disposition':`attachment; filename="genshin-tracker-compte-${new Date().toISOString().slice(0,10)}.json"`});
      }
      if(method==='POST' && path==='/api/account/reset') {
        const u=requireUser(),input=await body();limit('reset:'+u.id,5);
        store.login(u.name,input.password??'');store.resetData(u.id);
        return json(200,{ok:true});
      }
      if(method==='POST' && path==='/api/account/delete') {
        const u=requireUser(),input=await body();limit('delete:'+u.id,5);
        store.login(u.name,input.password??'');
        const row=store.billing(u.id);
        // Stop billing before the data goes: a deleted account must never be charged again.
        if(stripe&&row.stripe_subscription&&['active','trialing','past_due','unpaid','incomplete'].includes(row.sub_status)) {
          try{await stripe('DELETE','subscriptions/'+encodeURIComponent(row.stripe_subscription));}
          catch(error){
            // Already cancelled on Stripe's side: nothing left to stop. Any other failure keeps the account, with a clear reason.
            if(!/No such subscription/i.test(error.message))throw new Problem('Votre abonnement n’a pas pu être résilié, le compte n’a pas été supprimé. Réessayez plus tard ou écrivez à '+supportEmail+'.',502);
          }
        }
        store.deleteUser(u.id);captures.purge();
        return json(200,{ok:true},{'Set-Cookie':cookie('',true)});
      }
      if(method==='POST' && path==='/api/account/password') {
        const u=requireUser(),input=await body();limit('password:'+u.id,10);
        store.login(u.name,input.current??'');store.resetPassword(u.id,input.password);
        // Every other session is closed; this browser gets a fresh one.
        return json(200,{ok:true},{'Set-Cookie':cookie(store.session(u))});
      }
      if(method==='POST' && path==='/api/email/resend') {
        const u=requireUser(),profile=store.profile(u.id);limit('resend:'+u.id,3);
        if(!profile.email||profile.emailVerified)throw new Problem('Aucune adresse à confirmer.',409);
        await sendVerification(u,profile.email,origin);return json(200,{ok:true});
      }
      if(method==='GET' && path==='/api/email/verify') {
        const userId=store.useToken(new URL(request.url).searchParams.get('token'),'verify');
        if(userId)store.verifyEmail(userId);
        return Response.redirect(origin+'/app?email='+(userId?'ok':'expire'),303);
      }
      if(method==='POST' && path==='/api/password/forgot') {
        const input=await body(),target=store.userByEmail(input.email);
        limit('forgot:'+String(input.email??'').trim().toLowerCase(),3);
        if(target)await sendMail(target.email,mails.reset(target.name,origin+'/mot-de-passe?token='+store.issueToken(target.id,'reset',36e5)));
        // Same answer whether or not the address exists.
        return json(200,{ok:true});
      }
      if(method==='POST' && path==='/api/password/reset') {
        const input=await body();
        need(typeof input.password==='string'&&input.password.length>=8&&input.password.length<=128,'Mot de passe : 8 à 128 caractères.');
        const userId=store.useToken(input.token,'reset');
        if(!userId)throw new Problem('Lien expiré ou déjà utilisé. Refaites une demande.',400);
        store.resetPassword(userId,input.password);return json(200,{ok:true});
      }
      if(method==='POST' && path.startsWith('/api/billing/')) {
        const u=requireUser(),input=await body();
        if(!stripe)throw new Problem('Le paiement n’est pas configuré sur ce serveur.',404);
        const row=store.billing(u.id);
        if(path==='/api/billing/checkout') {
          need(Object.hasOwn(prices,input.plan),'Formule inconnue.');
          if(billingView(row).subscribed)throw new Problem('Vous êtes déjà abonné. Gérez votre formule depuis votre compte.',409);
          // Embedded in the site once the publishable key is set; Stripe-hosted page otherwise.
          const embedded=/^pk_(live|test)_/.test(publishableKey);
          const session=await stripe('POST','checkout/sessions',{mode:'subscription',...(embedded?{ui_mode:'embedded_page',return_url:origin+'/app?abonnement=ok&session={CHECKOUT_SESSION_ID}'}:{success_url:origin+'/app?abonnement=ok&session={CHECKOUT_SESSION_ID}',cancel_url:origin+'/app'}),locale:'fr',line_items:[{price:prices[input.plan],quantity:1}],client_reference_id:u.id,customer:row.stripe_customer??undefined,customer_email:row.stripe_customer?undefined:store.profile(u.id).email??undefined,
            subscription_data:{metadata:{user_id:u.id},trial_end:Date.parse(row.trial_ends)-Date.now()>2*864e5?Math.floor(Date.parse(row.trial_ends)/1000):undefined},allow_promotion_codes:true,
            custom_text:{submit:{message:'Abonnement sans engagement, résiliable à tout moment depuis votre compte. En vous abonnant, vous acceptez les conditions d’utilisation de Genshin Tracker.'}}});
          return json(200,embedded?{clientSecret:session.client_secret,publishableKey}:{url:session.url});
        }
        if(path==='/api/billing/confirm') {
          need(typeof input.session==='string'&&/^cs_[A-Za-z0-9_]{1,200}$/.test(input.session),'Session de paiement invalide.');
          const session=await stripe('GET','checkout/sessions/'+input.session);
          if(session.client_reference_id!==u.id)throw new Problem('Session de paiement introuvable.',404);
          if(session.subscription){await refreshBilling(u.id,session.subscription);greetSubscriber(u.id).catch(error=>console.error('[subscriber]',error.message));}
          return json(200,{billing:await billing(u.id)});
        }
        if(path==='/api/billing/cancel') {
          // Résiliation en ligne (Code de la consommation, L215-1-1) : effective at period end, confirmed by e-mail.
          if(!row.stripe_subscription||!billingView(row).subscribed)throw new Problem('Aucun abonnement en cours à résilier.',409);
          const resume=input.resume===true;
          store.setBilling(u.id,subscriptionState(await stripe('POST','subscriptions/'+encodeURIComponent(row.stripe_subscription),{cancel_at_period_end:!resume})));
          const plan=await billing(u.id);
          if(!resume){const profile=store.profile(u.id);if(profile.email)await sendMail(profile.email,mails.cancel(u.name,new Date(plan.until).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}),origin+'/parametres#abonnement'));}
          return json(200,{billing:plan});
        }
        if(path==='/api/billing/portal') {
          if(!row.stripe_customer)throw new Problem('Aucun abonnement à gérer pour ce compte.',404);
          return json(200,{url:(await stripe('POST','billing_portal/sessions',{customer:row.stripe_customer,return_url:origin+'/app'})).url});
        }
        throw new Problem('Route introuvable.',404);
      }
      if(method==='POST' && path==='/api/pair'){const u=requireUser();await paid(u.id);return json(200,store.pair(u));}
      if(method==='DELETE' && /^\/api\/devices\/[^/]+$/.test(path)){store.revoke(requireUser(),decodeURIComponent(path.split('/').pop()));return json(200,{ok:true});}
      if(method==='POST' && path==='/api/device/login') {
        const input=await body();limitLogin(input);const account=store.login(input.name,input.password);
        const bearer=request.headers.get('authorization')??'';
        return json(200,store.connect(account,input.deviceName,bearer.startsWith('Bearer ')?bearer.slice(7):null));
      }
      if(method==='GET' && path==='/api/device/account') {
        const bearer=request.headers.get('authorization')??'',device=store.device(bearer.startsWith('Bearer ')?bearer.slice(7):null);
        if(!device)throw new Problem('Appareil non associé ou accès révoqué.',401);
        await paid(device.user_id);
        return json(200,store.account({id:device.user_id,name:store.db.prepare('SELECT name FROM users WHERE id=?').get(device.user_id).name}));
      }
      if(method==='POST' && path==='/api/device/pair'){const input=await body();return json(200,store.redeem(input.code,input.deviceName));}
      if(method==='POST' && path==='/api/sync') {
        const authorization=request.headers.get('authorization')??'',device=store.device(authorization.startsWith('Bearer ')?authorization.slice(7):null);
        if(!device)throw new Problem('Appareil non associé ou accès révoqué.',401);
        ctx.userId=device.user_id;await paid(device.user_id);
        const receipt=store.sync(device.user_id,device.name,await body(),device.id);
        // Not awaited: the scanner must not wait for the mail server. Nothing is claimed when no mail can leave.
        if(mailer&&!receipt.duplicate)try{const due=store.scanHelpDue(device.user_id,receipt.scanId);if(due)sendMail(due.email,mails.scanHelp(due.name,due.errors,due.resolution,(publicOrigin??'https://genshin-tracker.com')+'/sync'));}catch(error){console.error('[scan-help]',error.message);}
        return json(200,receipt);
      }
      // Diagnostic captures sent by Kamera with the player's consent, or a large ZIP joined to the help form (signed-in browser, open to unpaid accounts too): POST opens or resumes, POST /:id?offset= adds a piece, DELETE withdraws.
      if(path==='/api/captures'||path.startsWith('/api/captures/')) {
        const authorization=request.headers.get('authorization')??'',device=store.device(authorization.startsWith('Bearer ')?authorization.slice(7):null);
        if(!device&&(!user||requestOrigin!==origin))throw new Problem('Appareil non associé ou accès révoqué.',401);
        const owner=device?.user_id??user.id;ctx.userId=owner;const id=path.split('/')[3];
        if(method==='DELETE'&&id)return json(200,{ok:captures.remove(id,owner)});
        if(method==='POST'){
          if(device)await paid(owner);
          return json(200,id?await captures.append(owner,id,Number(new URL(request.url).searchParams.get('offset')),request.body):await captures.start(owner,await body()));
        }
      }
      if(method==='POST' && path==='/api/import'){const u=requireUser();await paid(u.id);const input=await body();input.scanId??=secret();input.capturedAt??=new Date().toISOString();return json(200,store.sync(u.id,'Import manuel',input,undefined,input.replaceInventory===true));}
      if(method==='POST'&&path==='/api/manual-artifacts'){const u=requireUser();await paid(u.id);const input=await body(),catalogue=JSON.parse(await readFile(join(publicDirectory,'assets/catalogue.json'),'utf8'));return json(200,store.saveArtifact(u,input,catalogue));}
      if(method==='DELETE'&&/^\/api\/manual-artifacts\/[^/]+$/.test(path)){const u=requireUser();await paid(u.id);return json(200,store.removeArtifact(u,decodeURIComponent(path.split('/').pop())));}
      if(method==='POST'&&path==='/api/prefs'){const u=requireUser();return json(200,store.savePrefs(u,await body()));}
      if(method==='POST'&&path==='/api/teams'){const u=requireUser();await paid(u.id);return json(200,store.saveTeam(u,await body()));}
      if(method==='DELETE'&&/^\/api\/teams\/[^/]+$/.test(path)){const u=requireUser();await paid(u.id);return json(200,store.removeTeam(u,decodeURIComponent(path.split('/').pop())));}
      if(method==='POST' && path==='/api/events') {
        const input=await body();limit('events:'+(user?.id??who),300);
        need(Array.isArray(input.events)&&input.events.length<=50,'Événements invalides.');
        const agent=request.headers.get('user-agent')??'',device=/Mobi|Android|iPhone|iPad/i.test(agent)?'mobile':'ordinateur';
        // Arrivals and speed measures: audience figures without robots, staff or test accounts.
        if(!bots.test(agent)&&!(user&&internal.has(store.profile(user.id).email)))for(const e of input.events){
          const page=cleanPage(e?.name);if(!page||/^\/(admin|market)(\/|$)/.test(page))continue;
          if(e.kind==='entry'){const source=sourceOf(e.detail);if(source)store.visit(visitor,source,page,device);}
          else if(e.kind==='vital'&&Object.hasOwn(vitalLimits,e.metric)&&Number.isFinite(e.value)&&e.value>=0&&e.value<6e5)store.vital(page,e.metric,e.value,device);
        }
        for(const e of input.events)if(['click','page','error'].includes(e?.kind)&&typeof e.name==='string'&&e.name){const detail=typeof e.detail==='string'?e.detail:null;store.record(user?.id,e.kind,e.name,null,detail,visitor,suspect({kind:e.kind,name:e.name,detail})?ip:null);}
        return json(200,{ok:true});
      }
      if(path==='/api/support' && method==='GET')return json(200,{tickets:store.tickets(requireUser().id)});
      if(path==='/api/support' && method==='POST') {
        const input=await body();limit('support:'+(user?.id??who),user?5:30);
        if(input.website)return json(200,{ok:true}); // honeypot field, invisible to people
        if(input.file!==undefined)limit('support-file:'+who,5);
        if(input.capture!==undefined)captures.ready(String(input.capture),requireUser().id);
        const ticket=store.openTicket({file:input.file,userId:user?.id??null,name:user?.name??input.name,email:(user&&store.profile(user.id).email)||input.email,subject:input.subject,body:input.body});
        if(input.capture!==undefined)captures.attach(input.capture,ticket.id);
        await sendMail(supportEmail,mails.ticket(ticket,input.body.trim()+(input.file||input.capture?'\n\nUn fichier ZIP est joint : à télécharger depuis le panel.':''),origin+'/admin?ticket='+ticket.id));
        return json(200,{ok:true,email:ticket.email});
      }
      if(method==='POST' && /^\/api\/support\/[^/]+$/.test(path)) {
        const u=requireUser(),input=await body(),ticket=store.ticket(decodeURIComponent(path.split('/').pop()));limit('support:'+u.id,10);
        if(ticket?.user_id!==u.id)throw new Problem('Demande introuvable.',404);
        store.reply(ticket.id,'user',input.body,'open');
        await sendMail(supportEmail,mails.ticket(ticket,String(input.body).trim(),origin+'/admin?ticket='+ticket.id));
        return json(200,{tickets:store.tickets(u.id)});
      }
      // Second factor for staff pages: the password plus the staff inbox are not enough. Returns a response for the 2FA route, throws while locked.
      async function secondFactor(u,base) {
        const f=store.twoFactor(u.id);
        if(method==='POST'&&path===base+'/2fa') {
          limit('2fa:'+u.id,10);const input=await body();
          if(input.action==='setup') {
            if(f.secret)throw new Problem('La double authentification est déjà active sur ce compte.',409);
            const pending=f.pending??newSecret();store.setTwoFactor(u.id,{pending});return json(200,{secret:pending,uri:totpUri(pending,store.profile(u.id).email)});
          }
          const key=f.secret??f.pending,matched=checkTotp(key,input.code,f.lastStep);
          if(matched===null)throw new Problem('Code incorrect ou déjà utilisé. Attendez le suivant et réessayez.');
          store.setTwoFactor(u.id,f.secret?{lastStep:matched}:{secret:key,pending:null,lastStep:matched});
          if(!f.secret)store.record(u.id,'admin','2fa:enable',null,null);
          store.unlockAdmin(session,Date.now()+adminUnlock);return json(200,{ok:true});
        }
        if(store.adminUntil(session)<Date.now()){const e=new Problem(f.secret?'Entrez le code de votre application d’authentification.':'Activez la double authentification pour ouvrir cette page.',403);e.twoFactor=f.secret?'code':'setup';throw e;}
        return null;
      }
      // Tracked short link: counts the click (bots and link previews excluded), remembers it for sign-up attribution, then redirects on this site only.
      if(method==='GET'&&path.startsWith('/go/')) {
        const slug=decodeURIComponent(path.slice(4)).toLowerCase(),link=store.link(slug);
        if(!link)return new Response(null,{status:302,headers:{Location:origin+'/','Cache-Control':'no-store'}});
        if(!bots.test(request.headers.get('user-agent')??''))store.click(slug,visitor);
        const to=new URL(link.target,origin);to.searchParams.set('utm_source',link.network);to.searchParams.set('utm_medium','social');to.searchParams.set('utm_campaign',slug);
        return new Response(null,{status:302,headers:{Location:to.href,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Set-Cookie':`gt_ref=${slug}; Path=/; Max-Age=2592000; SameSite=Lax${secure?'; Secure':''}`}});
      }
      const redirect=to=>new Response(null,{status:302,headers:{Location:to,'Cache-Control':'no-store'}});
      const social=path.match(/^\/api\/market\/(youtube|instagram|x|search)\/(connect|callback|disconnect)$/);
      if(method==='GET'&&social?.[2]==='callback') {
        const [,name]=social,params=new URL(request.url).searchParams,page=origin+(name==='search'?'/admin':'/market');
        try {
          if(params.get('error'))throw new Error('Connexion annulée.');
          const by=await socials[name].finish(params.get('code')??'',params.get('state')??'',origin+'/api/market/'+name+'/callback');
          store.record(by,'admin',name+':connect',null,null);return redirect(page+'?'+name+'=ok');
        }catch(error){console.error('['+name+']',error.message);return redirect(page+'?'+name+'='+encodeURIComponent(error.message));}
      }
      if(path==='/api/market'||path.startsWith('/api/market/')) {
        const u=requireUser();if(!isMarketer(u))throw new Problem('Accès réservé à l’équipe marketing.',403);
        const locked=await secondFactor(u,'/api/market');if(locked)return locked;
        if(method==='GET'&&path==='/api/market') {
          const force=new URL(request.url).searchParams.has('refresh');
          // ?refresh=youtube (or instagram, x) forces one network only: X reads are billed.
          const only=new URL(request.url).searchParams.get('refresh'),pull=name=>socials[name].stats({force:force&&(only===name||only==='1')});
          const [youtube,instagram,x]=await Promise.all([pull('youtube'),pull('instagram'),pull('x')]);
          return json(200,{...store.marketOverview(),networks,origin,youtube,instagram,x});
        }
        if(method==='GET'&&social?.[2]==='connect') {
          const [,name]=social;if(!socials[name].configured)throw new Problem('Pas configuré sur le serveur ('+socialSetup[name]+').',503);
          return redirect(socials[name].connectUrl(u.id,origin+'/api/market/'+name+'/callback',secret()));
        }
        if(method==='POST'&&social?.[2]==='disconnect'){const [,name]=social;await socials[name].disconnect();store.record(u.id,'admin',name+':disconnect',null,null);return json(200,{ok:true});}
        if(method==='POST'&&path==='/api/market/links') {
          const input=await body(),slug=String(input.slug??'').trim().toLowerCase(),target=String(input.target??'/').trim()||'/',label=String(input.label??'').trim().slice(0,80);
          need(/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug),'Nom du lien : 2 à 40 caractères, lettres minuscules, chiffres et tirets.');
          need(target.startsWith('/')&&!target.startsWith('//')&&!target.includes('\\')&&target.length<=300,'La destination doit être une page du site, par exemple / ou /app.');
          need(networks.includes(input.network),'Choisissez un réseau.');
          store.addLink({slug,target,network:input.network,label},u.id);store.record(u.id,'admin','link:create',null,slug);
          return json(200,store.marketOverview());
        }
        throw new Problem('Route introuvable.',404);
      }
      // Read-only MCP: a key created in the panel (behind the two-factor code), whose owner must still be an administrator.
      if(path==='/api/mcp') {
        if(method!=='POST')return json(405,{error:'Méthode non autorisée.'},{Allow:'POST'});
        limit('mcp:'+who,300);
        const bearer=request.headers.get('authorization')??'',owner=store.adminKeyUser(bearer.startsWith('Bearer ')?bearer.slice(7):null);
        if(!owner||!isAdmin(owner))return json(401,{error:'Clé d’accès invalide, expirée ou révoquée.'},{'WWW-Authenticate':'Bearer'});
        ctx.userId=owner.id;
        const message=await body(),answer=await mcp(message);if(message?.method==='tools/call')ctx.note='Outil : '+String(message.params?.name).slice(0,40);
        return answer?json(200,answer):new Response(null,{status:202,headers:securityHeaders});
      }
      if(path==='/api/admin'||path.startsWith('/api/admin/')) {
        const u=requireUser();if(!isAdmin(u))throw new Problem('Accès réservé à l’administration.',403);
        const locked=await secondFactor(u,'/api/admin');if(locked)return locked;
        if(method==='GET'&&path==='/api/admin') {
          // Pull payment failures from Stripe so the list is fresh even for users who have not come back.
          let stripeError=null;
          if(stripe)try{
            const seen=new Set(),bad=['past_due','unpaid','incomplete'];
            for(const status of bad)for(const s of (await stripe('GET','subscriptions',{status,limit:100})).data){const id=s.metadata?.user_id;if(id&&store.billing(id)){store.setBilling(id,subscriptionState(s));seen.add(id);}}
            for(const row of store.db.prepare(`SELECT id,stripe_subscription FROM users WHERE sub_status IN ('past_due','unpaid','incomplete')`).all())if(!seen.has(row.id))await refreshBilling(row.id,row.stripe_subscription);
          }catch(error){stripeError=error.message;}
          const asked=Number(new URL(request.url).searchParams.get('days')),days=periods.includes(asked)?asked:30;
          return json(200,{...store.adminOverview(internal),captures:captures.list(),captureDays,stats:store.adminStats(internal,days),search:await socials.search.stats(),keys:store.adminKeys(),origin,stripe:!!stripe,stripeError,mail:!!mailer});
        }
        const [,,,kind,id]=path.split('/'),target=decodeURIComponent(id??'');
        // Audit trail of every admin write (kept past the 90-day event purge).
        const audit=(action,detail)=>store.record(u.id,'admin',action,null,detail);
        if(kind==='tickets'&&id) {
          const ticket=store.ticket(target);if(!ticket)throw new Problem('Demande introuvable.',404);
          if(method==='GET')return json(200,ticket);
          const input=await body();
          if(input.body!==undefined){store.reply(target,'admin',input.body,'answered');audit('ticket:reply',target);await sendMail(ticket.email,mails.reply(ticket.name,ticket.subject,String(input.body).trim(),origin+'/aide'));}
          if(input.status!==undefined){store.setTicketStatus(target,input.status);audit('ticket:'+input.status,target);}
          return json(200,store.ticket(target));
        }
        if(kind==='ticket-files'&&id&&method==='GET') {
          const file=store.ticketFile(target);if(!file)throw new Problem('Fichier introuvable ou effacé (30 jours).',404);
          audit('ticket-file:download',target);
          return new Response(file,{headers:{...securityHeaders,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="rapport-joueur.zip"','Cache-Control':'no-store'}});
        }
        // Shown in a sandboxed frame of the panel: inline styles and our logo only, no script, and links do nothing.
        if(kind==='mails'&&id&&method==='GET') {
          const html=store.mailHtml(target);if(!html)throw new Problem('E-mail introuvable.',404);
          return new Response(html.replace('<head>','<head><base target="_blank">'),{headers:{...securityHeaders,'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
            'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src https://genshin-tracker.com; frame-ancestors 'self'; base-uri 'none'; form-action 'none'; sandbox"}});
        }
        if(kind==='captures'&&id) {
          if(method==='DELETE'){if(!captures.remove(target))throw new Problem('Captures introuvables.',404);audit('captures:delete',target);return json(200,{ok:true});}
          const found=captures.find(target);if(method!=='GET'||!found)throw new Problem('Captures introuvables.',404);
          // Range: a browser can resume a 5 GB download that was cut.
          const range=(request.headers.get('range')??'').match(/^bytes=(\d+)-(\d*)$/),start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),found.size-1):found.size-1;
          if(start>end)return new Response(null,{status:416,headers:{...securityHeaders,'Content-Range':'bytes */'+found.size}});
          if(!start)audit('captures:download',target);
          return new Response(Readable.toWeb(createReadStream(/* turbopackIgnore: true */ found.path,{start,end})),{status:range?206:200,headers:{...securityHeaders,'Content-Type':'application/zip','Content-Length':String(end-start+1),'Accept-Ranges':'bytes',
            ...(range&&{'Content-Range':`bytes ${start}-${end}/${found.size}`}),'Content-Disposition':`attachment; filename="captures-${(found.user??'compte').replace(/[^A-Za-z0-9_-]/g,'_')}-${new Date(found.created).toISOString().slice(0,10)}.zip"`,'Cache-Control':'no-store'}});
        }
        // The key is shown once; only its hash is stored.
        if(kind==='keys'&&!id&&method==='POST'){const input=await body(),key=store.addAdminKey(u.id,input.name);audit('key:create',input.name.trim());return json(200,{key});}
        if(kind==='keys'&&id&&method==='DELETE'){if(!store.dropAdminKey(target))throw new Problem('Clé introuvable.',404);audit('key:revoke',target);return json(200,{ok:true});}
        // Mark an error group as fixed (or reopen it). A fixed group that happens again shows as « réapparue ».
        if(kind==='errors'&&method==='POST') {
          const input=await body();need(typeof input.sig==='string'&&input.sig.length<=700,'Erreur introuvable.');
          store.setFix(input.sig,!!input.fixed);audit(input.fixed?'error:fixed':'error:reopened',input.sig.slice(0,200));
          return json(200,{ok:true});
        }
        if(kind==='users'&&id&&method==='POST') {
          const input=await body(),row=store.billing(target);if(!row)throw new Problem('Compte introuvable.',404);
          if(target===u.id&&['disable','delete'].includes(input.action))throw new Problem('Impossible sur votre propre compte.',409);
          const actions={extend:()=>store.extendTrial(target,input.months),disable:()=>store.setDisabled(target,true),enable:()=>store.setDisabled(target,false),logout:()=>store.closeSessions(target),
            verify:()=>store.verifyEmail(target),delete:()=>{store.deleteUser(target);captures.purge();},billing:async()=>{if(!stripe)throw new Problem('Stripe non configuré.',404);await refreshBilling(target,row.stripe_subscription);}};
          need(Object.hasOwn(actions,input.action),'Action inconnue.');
          const who=store.profile(target).email??target;await actions[input.action]();
          audit('user:'+input.action,input.action==='extend'?`${who} +${input.months} mois`:who);
          return json(200,{ok:true});
        }
        throw new Problem('Route introuvable.',404);
      }
      if(method==='GET' && path==='/api/catalogue')return new Response(await (new URL(request.url).searchParams.get('lang')==='en'?readFile(join(publicDirectory,'assets/catalogue.en.json')):readFile(join(publicDirectory,'assets/catalogue.json'))),{headers:{...securityHeaders,'Content-Type':'application/json','Cache-Control':'public,max-age=3600'}});
      if(method==='GET' && path==='/api/download') {
        const info=await stat(/* turbopackIgnore: true */ download).catch(()=>null);
        if(!info?.isFile())throw new Problem('Le paquet Windows n’est pas disponible sur ce serveur.',404);
        const file=await open(/* turbopackIgnore: true */ download),head=Buffer.alloc(200);await file.read(head,0,200,0).finally(()=>file.close());
        return new Response(Readable.toWeb(createReadStream(/* turbopackIgnore: true */ download)),{headers:{...securityHeaders,'Content-Type':'application/zip','Content-Length':String(info.size),
          'Content-Disposition':`attachment; filename="${packageName(head)}"`,'Cache-Control':'no-store'}});
      }
      throw new Problem('Route introuvable.',404);
    } catch(error) {
      ctx.error=error.message;if(error.status)return json(error.status,{error:error.message,...(error.twoFactor&&{twoFactor:error.twoFactor})});
      console.error('Erreur serveur',error.message);return json(500,{error:'Erreur interne. Vos données précédentes sont conservées.'});
    }
  }
  // Every write and every failure is logged as a usage event; reads that succeed (polling) are not.
  // Caddy replaces X-Forwarded-For from untrusted clients, so its first entry is the real client.
  const clientIp=request=>(request.headers.get('x-forwarded-for')??'').split(',')[0].trim()||request.headers.get('x-real-ip')||'';
  async function handle(request) {
    const ctx={},response=await route(request,ctx),{pathname}=new URL(request.url);
    // Admin reads are not logged when they succeed, but every refused attempt on them is.
    // One line per capture upload, not one per 8 MB piece.
    if(pathname!=='/api/events'&&!(pathname.startsWith('/api/captures/')&&response.status===200)&&response.status!==405&&(!pathname.startsWith('/api/admin')||response.status>=400)&&(request.method!=='GET'||response.status>=400))
      try{const name=request.method+' '+pathname.replace(/\/[A-Za-z0-9_-]{20,}/g,'/:id'),detail=ctx.attempt!=null&&response.status>=400?`Pseudo « ${ctx.attempt} » : ${ctx.error}`:ctx.error??ctx.note;
        store.record(ctx.userId,'api',name,response.status,detail,ctx.visitor,suspect({kind:'api',name,status:response.status,detail})?clientIp(request):null);}catch(error){console.error('[events]',error.message);}
    return response;
  }
  // Re-checks each candidate with Stripe first: a reminder must never announce a renewal that will not happen.
  async function sendRenewalReminders(now=Date.now()) {
    if(!stripe)return 0;
    let sent=0;const price=plans.find(plan=>plan.id==='year').price,origin=publicOrigin??'https://genshin-tracker.com';
    for(const row of store.renewalsDue(now))try{
      await refreshBilling(row.id,row.stripe_subscription);const fresh=store.billing(row.id);
      if(fresh.sub_plan!=='year'||fresh.sub_status!=='active'||fresh.sub_cancel===1||fresh.sub_until!==row.sub_until)continue;
      await sendMail(row.email,mails.renewal(row.name,new Date(row.sub_until).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}),price,origin+'/parametres#abonnement'));
      store.reminded(row.id,row.sub_until);sent++;
    }catch(error){console.error('[renewal]',error.message);}
    return sent;
  }
  // Catches subscribers the return from checkout missed (SMTP down, or subscribed before this mail existed).
  async function sendSubscriberMails(now=Date.now()) {
    if(!stripe||!mailer)return 0;
    let sent=0;
    for(const row of store.subscribersDue(now))try{await refreshBilling(row.id,row.stripe_subscription);if(await greetSubscriber(row.id))sent++;}catch(error){console.error('[subscriber]',error.message);}
    return sent;
  }
  // One nudge to sign-ups who never scanned; internal accounts are skipped.
  async function sendInactiveNudges(now=Date.now()) {
    if(!mailer)return 0; // never mark as nudged a mail that cannot leave
    let sent=0;const origin=publicOrigin??'https://genshin-tracker.com';
    for(const row of store.inactiveDue(now))try{
      if(internal.has(row.email.toLowerCase()))continue;
      await sendMail(row.email,mails.nudge(row.name,origin+'/app'));store.nudged(row.id);sent++;
    }catch(error){console.error('[nudge]',error.message);}
    return sent;
  }
  return {handle,store,captures,sendRenewalReminders,sendSubscriberMails,sendInactiveNudges,keepSocialsAlive:()=>socials.instagram.keepAlive(),close:()=>store.close()};
}
const key=Symbol.for('genshin.api');
export function getApi() {
  if(!globalThis[key]){
    globalThis[key]=createApi({dbPath:prepareDatabase(),publicUrl:process.env.PUBLIC_URL??'',download:process.env.DOWNLOAD_PATH??undefined});
    // ponytail: in-process timer, fine for one server; move to a cron if the site ever runs on several.
    const run=()=>{try{globalThis[key].store.purge();globalThis[key].captures.purge();}catch(error){console.error('[purge]',error.message);}globalThis[key].sendRenewalReminders().catch(error=>console.error('[renewal]',error.message));globalThis[key].sendSubscriberMails().catch(error=>console.error('[subscriber]',error.message));globalThis[key].sendInactiveNudges().catch(error=>console.error('[nudge]',error.message));globalThis[key].keepSocialsAlive().catch(error=>console.error('[instagram] refresh',error.message));};
    setTimeout(run,60e3).unref();setInterval(run,6*36e5).unref();
  }
  return globalThis[key];
}
