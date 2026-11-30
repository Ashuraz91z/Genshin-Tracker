'use client';
// Shared by the staff pages (/admin, /market): JSON fetch helper and the two-factor screen.
import { useEffect, useState } from 'react';
import qrcode from 'qrcode-generator';
import styles from './support.module.css';

export async function api(path,options={}) {
  const response=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{'Content-Type':'application/json'}});
  const result=await response.json();if(!response.ok){const error=new Error(result.error??'Une erreur est survenue.');error.status=response.status;error.twoFactor=result.twoFactor;throw error;}return result;
}

// Shown instead of the panel until this session has entered a TOTP code (first visit: the app is paired here).
// Drawn in the browser: the secret never goes to a QR service.
function qr(text){const q=qrcode(0,'M');q.addData(text);q.make();return q.createDataURL(6,4);}

export function TwoFactor({base,mode,onDone}) {
  const [setup,setSetup]=useState(null),[message,setMessage]=useState(null),[busy,setBusy]=useState(false);
  useEffect(()=>{if(mode==='setup')api(base+'/2fa',{method:'POST',body:JSON.stringify({action:'setup'})}).then(setSetup).catch(e=>setMessage(e.message));},[mode]);
  async function submit(event) {
    event.preventDefault();setBusy(true);setMessage(null);
    try{await api(base+'/2fa',{method:'POST',body:JSON.stringify({code:new FormData(event.currentTarget).get('code')})});onDone();}
    catch(e){setMessage(e.message);event.currentTarget?.reset?.();}finally{setBusy(false);}
  }
  return <div className={styles.adminShell}><div className={styles.gate}>
    <h1>{mode==='setup'?'Activer la double authentification':'Code de vérification'}</h1>
    {mode==='setup'?<>
      <p>Cette page demande un code à 6 chiffres en plus du mot de passe. Dans votre application d’authentification (Proton Pass, Google Authenticator, 2FAS…), scannez ce QR code (ou saisissez la clé), puis entrez le code affiché.</p>
      {setup?<><img src={qr(setup.uri)} alt="QR code de la double authentification" width={240} height={240} style={{alignSelf:'center',borderRadius:8,imageRendering:'pixelated'}}/>
        <code style={{fontSize:18,letterSpacing:2,wordBreak:'break-all'}}>{setup.secret.match(/.{1,4}/g).join(' ')}</code>
        <a className="button secondary" href={setup.uri}>Ouvrir dans l’application (sur téléphone)</a>
        <p><small>Cette clé ne sera plus affichée une fois activée. Gardez-la dans votre gestionnaire de mots de passe si vous voulez une sauvegarde.</small></p></>
        :!message&&<p role="status">Préparation de la clé…</p>}
    </>:<p>Entrez le code à 6 chiffres de votre application d’authentification. Il est redemandé toutes les 12 heures et à chaque nouvelle connexion.</p>}
    <form className={styles.form} onSubmit={submit}>
      <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required aria-label="Code à 6 chiffres" placeholder="123 456" autoFocus/>
      <button className="button primary" disabled={busy}>{busy?'Vérification…':'Valider'}</button>
    </form>
    {message&&<p role="alert">{message}</p>}
  </div></div>;
}

