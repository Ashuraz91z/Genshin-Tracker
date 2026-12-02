'use client';
import Link from 'next/link';
import { useState } from 'react';
import Icon from './Icon';
import LegalLinks from './LegalLinks';
import { useT } from './useLocale';

const benefits=[['users','Vos personnages en détail','Niveaux, talents, constellations et équipement.'],['refresh','Synchronisé avec Kamera','Un scan sur PC, et votre carnet se met à jour.'],['sword','Des équipes à votre image','Composez et estimez vos rotations.']];

// Focused entry screen: no app chrome until there is an account to show.
export default function AuthScreen({signup,setSignup,consent,setConsent,busy,error,onSubmit,onForgot}) {
  const t=useT(),[showPassword,setShowPassword]=useState(false);
  const mode=next=>{if(next!==signup)setSignup(next);};
  return <div className="auth-screen">
    <a className="skip" href="#auth-title">{t('Aller au formulaire')}</a>
    <header className="auth-top"><Link className="brand" href={t.L('/')}><img src="/assets/mark.svg" width="38" height="38" alt=""/><span>GENSHIN<span className="brand-small">TRACKER</span></span></Link><Link className="text-button" href={t.L('/')}>{t('← Retour au site')}</Link></header>
    <main className="auth-main">
      <section className="auth-pitch" aria-label={t('Pourquoi Genshin Tracker')}>
        <span className="eyebrow">{t('VOTRE CARNET D’AVENTURE')}</span>
        <h1>{t('Tout votre compte Genshin, au même endroit.')}</h1>
        <p>{t('Retrouvez vos personnages, vos équipements et vos prochaines priorités, sans tableur ni captures à la main.')}</p>
        <ul className="auth-benefits">{benefits.map(([icon,title,text])=><li key={title}><span><Icon name={icon}/></span><div><strong>{t(title)}</strong><small>{t(text)}</small></div></li>)}</ul>
        <p className="auth-trust"><Icon name="shield"/>{t('Aucun identifiant HoYoverse demandé · Non affilié à HoYoverse')}</p>
      </section>

      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-switch" data-mode={signup?'signup':'login'} role="tablist" aria-label={t('Choisir une action')}>
          <button type="button" role="tab" aria-selected={signup} onClick={()=>mode(true)}>{t('Créer un compte')}</button>
          <button type="button" role="tab" aria-selected={!signup} onClick={()=>mode(false)}>{t('Se connecter')}</button>
        </div>
        <h2 id="auth-title" key={`t${signup}`} className="auth-swap">{signup?t('Commencez votre essai gratuit'):t('Bon retour, voyageur')}</h2>
        <p className="auth-lead auth-swap" key={`l${signup}`}>{signup?t('14 jours d’accès complet, sans carte bancaire.'):t('Votre carnet vous attend.')}</p>
        {error&&<div className="auth-error" role="alert"><Icon name="shield"/>{t(error)}</div>}
        <form id="auth-form" onSubmit={onSubmit} noValidate={false}>
          <div className="auth-field"><label htmlFor="username">{t('Pseudo')}</label><input id="username" name="username" autoComplete="username" minLength="3" maxLength="32" required placeholder={t('Votre nom de voyageur')} aria-describedby={signup?'username-help':undefined}/>{signup&&<small id="username-help" className="auth-reveal">{t('3 à 32 caractères. Il servira à vous connecter.')}</small>}</div>
          {signup&&<div className="auth-field auth-reveal"><label htmlFor="email">{t('Adresse e-mail')}</label><input id="email" name="email" type="email" autoComplete="email" maxLength="254" required placeholder={t('vous@exemple.fr')} aria-describedby="email-help"/><small id="email-help">{t('Pour confirmer votre compte et récupérer votre mot de passe.')}</small></div>}
          <div className="auth-field"><div className="auth-label-row"><label htmlFor="password">{t('Mot de passe')}</label>{!signup&&<button type="button" className="text-button auth-reveal" onClick={onForgot}>{t('Mot de passe oublié ?')}</button>}</div>
            <div className="password-field"><input id="password" name="password" type={showPassword?'text':'password'} autoComplete={signup?'new-password':'current-password'} minLength={signup?8:1} maxLength="128" required aria-describedby={signup?'password-help':undefined}/>
              <button type="button" className="password-toggle" aria-label={showPassword?t('Masquer le mot de passe'):t('Afficher le mot de passe')} aria-pressed={showPassword} onClick={()=>setShowPassword(!showPassword)}><Icon name={showPassword?'eyeOff':'eye'}/><span>{showPassword?t('Masquer'):t('Afficher')}</span></button></div>
            {signup&&<small id="password-help" className="auth-reveal">{t('8 caractères minimum. Choisissez-en un différent de celui de votre compte HoYoverse.')}</small>}</div>
          {signup&&<div className="auth-consents auth-reveal">
            <label className="check"><input type="checkbox" required checked={consent.terms} onChange={e=>setConsent({...consent,terms:e.target.checked})}/><span>{t.rich('J’accepte les {terms} et j’ai lu la {privacy}.',{terms:<Link href={t.L('/conditions-utilisation')} target="_blank">{t('conditions d’utilisation')}</Link>,privacy:<Link href={t.L('/confidentialite')} target="_blank">{t('politique de confidentialité')}</Link>})}</span></label>
            <label className="check"><input type="checkbox" checked={consent.newsletter} onChange={e=>setConsent({...consent,newsletter:e.target.checked})}/><span>{t('Recevoir la newsletter (facultatif, désinscription en un clic).')}</span></label>
          </div>}
          <button className="button primary full auth-submit" disabled={busy}>{busy?(signup?t('Création du compte…'):t('Connexion…')):signup?t('Créer mon compte gratuitement'):t('Se connecter')}</button>
        </form>
      </section>
    </main>
    <footer className="auth-footer"><LegalLinks locale={t.locale}/></footer>
  </div>;
}
