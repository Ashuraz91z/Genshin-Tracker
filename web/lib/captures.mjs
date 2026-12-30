import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { open, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Problem, need } from './scan.mjs';

const GB=1024**3,day=864e5;
export const chunkSize=8*1024*1024,maxCapture=5*GB,captureDays=30;
const maxTotal=25*GB,perWeek=3;

// ZIPs of game captures that a player agreed to send after a bad scan (up to 5 GB, so sent in pieces that can resume).
// The file on disk is the only truth for what has arrived; the table keeps who sent it and why.
export function createCaptures({db,folder,total=maxTotal}) {
  db.exec('CREATE TABLE IF NOT EXISTS captures(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),created INTEGER,completed INTEGER,size INTEGER,kamera TEXT,resolution TEXT,language TEXT,errors INTEGER)');
  // Set when the ZIP was joined to a support request from the site.
  try{db.exec('ALTER TABLE captures ADD COLUMN ticket_id TEXT');}catch(error){if(!/duplicate column/.test(error.message))throw error;}
  mkdirSync(folder,{recursive:true,mode:0o700});
  const path=id=>join(folder,id+'.zip'),writing=new Set();
  const received=id=>stat(path(id)).then(s=>s.size,()=>0);
  const row=(userId,id)=>{const found=db.prepare('SELECT * FROM captures WHERE id=? AND user_id=?').get(id,userId);if(!found)throw new Problem('Envoi introuvable ou expiré.',404);return found;};
  // Also removes the files of deleted accounts: their row is gone.
  function purge(now=Date.now()) {
    db.prepare('DELETE FROM captures WHERE created<? OR (completed IS NULL AND created<?)').run(now-captureDays*day,now-7*day);
    const known=new Set(db.prepare('SELECT id FROM captures').all().map(c=>c.id+'.zip'));
    for(const file of readdirSync(folder))if(/^[a-f0-9]{32}\.zip$/.test(file)&&!known.has(file))rmSync(join(folder,file),{force:true});
  }
  return {
    purge,
    // Same id again = resume: answers how much has already arrived.
    async start(userId,input,now=Date.now()) {
      need(typeof input?.id==='string'&&/^[a-f0-9]{32}$/.test(input.id),'Identifiant d’envoi invalide.');
      need(Number.isInteger(input.size)&&input.size>0,'Taille invalide.');
      if(input.size>maxCapture)throw new Problem('Envoi trop volumineux (5 Go maximum).',413);
      purge(now);
      const known=db.prepare('SELECT user_id,size,completed FROM captures WHERE id=?').get(input.id);
      if(known){need(known.user_id===userId&&known.size===input.size,'Identifiant d’envoi déjà utilisé.');return {received:await received(input.id),chunk:chunkSize,done:!!known.completed};}
      if(db.prepare('SELECT COUNT(*) n FROM captures WHERE user_id=? AND created>?').get(userId,now-7*day).n>=perWeek)throw new Problem('Vous avez déjà envoyé plusieurs diagnostics cette semaine. Merci, nous avons de quoi travailler !',403);
      if(db.prepare('SELECT COALESCE(SUM(size),0) n FROM captures').get().n+input.size>total)throw new Problem('L’espace réservé aux diagnostics est plein pour le moment. Réessayez dans quelques jours.',403);
      const text=(value,pattern)=>pattern.test(value)?value:null;
      db.prepare('INSERT INTO captures(id,user_id,created,completed,size,kamera,resolution,language,errors) VALUES(?,?,?,NULL,?,?,?,?,?)').run(input.id,userId,now,input.size,text(input.kamera,/^\d+\.\d+\.\d+$/),text(input.resolution,/^\d{3,5}x\d{3,5}$/),text(input.language,/^(FR|EN)$/),Number.isInteger(input.errors)&&input.errors>=0?input.errors:null);
      return {received:0,chunk:chunkSize,done:false};
    },
    // A piece must start exactly where the file ends; otherwise the caller is told where to resume and nothing is written.
    async append(userId,id,offset,stream) {
      const capture=row(userId,id);
      if(writing.has(id))throw new Problem('Un morceau de cet envoi est déjà en cours.',429);
      writing.add(id);
      try {
        const start=await received(id);
        if(capture.completed||offset!==start)return {received:start,done:!!capture.completed};
        const parts=[];let size=0;
        for await(const part of stream??[]){size+=part.byteLength;if(size>chunkSize||start+size>capture.size)throw new Problem('Morceau trop volumineux.',413);parts.push(part);}
        const data=Buffer.concat(parts);need(data.length>0,'Morceau vide.');
        if(start===0)need(data.length>=4&&data.readUInt32LE(0)===0x04034b50,'Le fichier envoyé n’est pas un ZIP.');
        const file=await open(path(id),'a',0o600);
        try{await file.writeFile(data);}catch(error){await file.truncate(start);throw error;}finally{await file.close();}
        const done=start+data.length===capture.size;
        if(done)db.prepare('UPDATE captures SET completed=? WHERE id=?').run(Date.now(),id);
        return {received:start+data.length,done};
      } finally {writing.delete(id);}
    },
    ready(id,userId) {const found=row(userId,id);need(found.completed&&!found.ticket_id,'L’envoi du fichier n’est pas terminé.');},
    attach(id,ticketId) {db.prepare('UPDATE captures SET ticket_id=? WHERE id=?').run(ticketId,id);},
    remove(id,userId) {
      const gone=userId?db.prepare('DELETE FROM captures WHERE id=? AND user_id=?').run(id,userId):db.prepare('DELETE FROM captures WHERE id=?').run(id);
      if(gone.changes)rmSync(path(id),{force:true});
      return gone.changes>0;
    },
    list:()=>db.prepare('SELECT c.*,u.name user FROM captures c LEFT JOIN users u ON u.id=c.user_id ORDER BY c.created DESC').all(),
    find(id) {const found=db.prepare('SELECT c.*,u.name user FROM captures c LEFT JOIN users u ON u.id=c.user_id WHERE c.id=? AND c.completed IS NOT NULL').get(id);return found&&{...found,path:path(id)};}
  };
}
