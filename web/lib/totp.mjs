// TOTP (RFC 6238: SHA-1, 30 s, 6 digits), the format every authenticator app reads.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const encode=bytes=>{let bits='',out='';for(const b of bytes)bits+=b.toString(2).padStart(8,'0');for(let i=0;i<bits.length;i+=5)out+=alphabet[parseInt(bits.slice(i,i+5).padEnd(5,'0'),2)];return out;};
const decode=text=>{let bits='';for(const c of text.replace(/=+$/,''))bits+=alphabet.indexOf(c).toString(2).padStart(5,'0');const out=[];for(let i=0;i+8<=bits.length;i+=8)out.push(parseInt(bits.slice(i,i+8),2));return Buffer.from(out);};

export const newSecret=()=>encode(randomBytes(20));
export const step=(at=Date.now())=>Math.floor(at/30000);
export function code(secret,counter=step()) {
  const message=Buffer.alloc(8);message.writeBigUInt64BE(BigInt(counter));
  const mac=createHmac('sha1',decode(secret)).update(message).digest(),offset=mac[mac.length-1]&15;
  return String((mac.readUInt32BE(offset)&0x7fffffff)%1e6).padStart(6,'0');
}
// Returns the matching time step (to refuse its reuse), or null. Accepts one step of clock drift either way.
export function check(secret,input,lastUsed=0,at=Date.now()) {
  const given=Buffer.from(String(input??'').replace(/\s/g,''));
  if(!secret||!/^\d{6}$/.test(given.toString()))return null;
  for(const counter of [step(at)-1,step(at),step(at)+1])
    if(counter>lastUsed&&timingSafeEqual(Buffer.from(code(secret,counter)),given))return counter;
  return null;
}
export const uri=(secret,account)=>`otpauth://totp/${encodeURIComponent('Genshin Tracker:'+account)}?secret=${secret}&issuer=${encodeURIComponent('Genshin Tracker')}`;
