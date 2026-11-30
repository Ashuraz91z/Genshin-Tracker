// Server-side storage for third-party tokens (meta table), sealed with AES-256-GCM.
// The key comes from the provider's app secret: a copied database alone does not give the token away. Changing the secret means reconnecting.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export function createVault(store,name,appSecret) {
  const key=createHash('sha256').update(name+'-token:'+appSecret).digest();
  const get=k=>store.db.prepare('SELECT value FROM meta WHERE key=?').get(name+'_'+k)?.value;
  const set=(k,v)=>store.db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(name+'_'+k,v);
  const drop=k=>store.db.prepare('DELETE FROM meta WHERE key=?').run(name+'_'+k);
  return {
    get:k=>JSON.parse(get(k)??'null'),set:(k,v)=>set(k,JSON.stringify(v)),drop,
    seal:v=>{const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([c.update(JSON.stringify(v)),c.final()]);set('token',[iv,c.getAuthTag(),data].map(b=>b.toString('base64url')).join('.'));},
    token:()=>{const raw=get('token');if(!raw)return null;try{const [iv,tag,data]=raw.split('.').map(x=>Buffer.from(x,'base64url')),d=createDecipheriv('aes-256-gcm',key,iv);d.setAuthTag(tag);return JSON.parse(Buffer.concat([d.update(data),d.final()]).toString());}catch{return null;}},
    // Single-use OAuth state, created by a signed-in staff member and checked on the provider's callback (which arrives without the session cookie).
    startState:(state,userId,extra={})=>set('state',JSON.stringify({...extra,state,userId,until:Date.now()+6e5})),
    takeState:state=>{const saved=JSON.parse(get('state')??'null');drop('state');if(!saved||saved.state!==state||saved.until<Date.now())throw new Error('Lien de connexion expiré. Recommencez depuis /market.');return saved;},
  };
}
