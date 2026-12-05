// Guide « Bien démarrer » des comptes neufs : 4 étapes expliquées en détail, cochées d'après le compte (e-mail, PC relié, premier relevé).
// Il disparaît au premier relevé ; « Masquer » le range (réglage firstStepsHidden). Contenu tiré de docs/SCANNER.md.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import { useT } from './useLocale';
import s from './FirstSteps.module.css';

export default function FirstSteps({account,data,devices,origin,pair,resend,importGood,onHide}) {
  const t=useT(),user=account.user,linked=devices.length>0,scanned=data.characters.length>0;
  const steps=[
    {key:'email',icon:'mail',done:!!user.emailVerified,time:t('1 min'),title:t('Confirmer votre adresse e-mail'),
      why:t('C’est elle qui débloque vos 14 jours d’essai gratuit et qui vous permettra de récupérer votre compte si vous oubliez votre mot de passe.'),
      how:user.email?[t('Ouvrez votre boîte mail : {email}',{email:user.email}),t('Cherchez le message « Confirmez votre adresse e-mail » envoyé par Genshin Tracker.'),t('Cliquez sur « Confirmer mon adresse ». Cette étape se coche toute seule.')]
        :[t('Ouvrez Paramètres › Profil.'),t('Ajoutez votre adresse e-mail et enregistrez.'),t('Ouvrez le lien reçu par e-mail pour la confirmer.')],
      tip:t('Le lien reste valable 48 heures.'),
      actions:user.email?<button type="button" className="button secondary" onClick={resend}><Icon name="mail"/>{t('Renvoyer le lien')}</button>:<Link className="button primary" href={t.L('/parametres')}><Icon name="settings"/>{t('Ajouter mon e-mail')}</Link>,
      help:[[t('Je ne trouve pas l’e-mail'),t('Regardez dans les indésirables et les promotions, puis renvoyez le lien avec le bouton ci-dessus.')],[t('L’adresse est fausse'),t('Corrigez-la dans Paramètres › Profil : un nouveau lien part à la nouvelle adresse.')]]},
    {key:'install',icon:'download',done:linked,time:t('3 min'),title:t('Installer Kamera FR sur votre PC'),
      why:t('Kamera FR lit les menus de Genshin Impact sur votre écran, comme vous le feriez à la main. Il ne demande ni votre compte HoYoverse ni votre mot de passe du jeu.'),
      how:[t('Téléchargez le ZIP de Kamera FR avec le bouton ci-dessous.'),t('Extrayez tout le ZIP dans un dossier (clic droit › Extraire tout). Gardez les fichiers ensemble, à côté de InventoryKamera.FR.exe.'),t('Si Windows le demande, installez .NET Framework 4.7.2 et Microsoft Visual C++ Redistributable 2015–2022.'),t('Lancez InventoryKamera.FR.exe et acceptez les droits administrateur : il en a besoin pour piloter le jeu.')],
      tip:t('L’application n’est pas signée : Windows peut afficher « Windows a protégé votre ordinateur ». Cliquez sur « Informations complémentaires » puis « Exécuter quand même ».'),
      actions:<a className="button primary" href="/api/download"><Icon name="download"/>{t('Télécharger Kamera FR')}</a>,
      help:[[t('Je n’ai pas de PC Windows'),t('Passez à l’étape 4 : vous pouvez importer un fichier GOOD créé par un autre scanner.')],[t('Kamera ne démarre pas'),t('Vérifiez que tout le ZIP est extrait (pas lancé depuis l’archive) et que .NET et Visual C++ sont installés.')]]},
    {key:'link',icon:'link',done:linked,time:t('1 min'),title:t('Relier Kamera à votre compte'),
      why:t('Une fois relié, chaque scan arrive dans votre carnet sans rien importer à la main.'),
      how:[t('Dans Kamera FR, ouvrez l’onglet Connexion.'),t('Adresse du site : {site}',{site:origin||'https://genshin-tracker.com'}),t('Entrez votre pseudo et votre mot de passe du tracker (pas celui de HoYoverse), puis validez.')],
      tip:t('Kamera ne garde pas votre mot de passe : il mémorise une clé d’appareil, que vous pouvez révoquer dans Synchronisation.'),
      actions:<button type="button" className="button secondary" onClick={()=>pair()}><Icon name="link"/>{t('Utiliser plutôt un code')}</button>,
      live:linked?t('PC relié : {name}',{name:devices[0].name}):t('En attente de votre PC…'),
      help:[[t('Kamera refuse la connexion'),t('Vérifiez l’adresse du site et votre pseudo, ou utilisez un code à usage unique (valable 10 minutes).')]]},
    {key:'scan',icon:'upload',done:scanned,time:t('5 à 10 min'),title:t('Lancer votre premier scan'),
      why:t('Kamera parcourt vos personnages, armes, artéfacts et matériaux, puis envoie le relevé ici.'),
      prep:[t('Jeu en français'),t('1920 × 1080'),t('HDR désactivé'),t('Clavier et souris'),t('Touches B, C et 1 par défaut')],
      how:[t('Dans Genshin, ouvrez le menu Paimon (Échap).'),t('Dans Kamera FR, cliquez sur « Scanner Genshin ».'),t('Laissez le jeu au premier plan et ne touchez ni la souris ni le clavier : Kamera s’en sert pour naviguer.'),t('Pour arrêter à tout moment, appuyez sur Entrée.')],
      tip:t('Le relevé reste aussi enregistré sur votre PC : si l’envoi échoue, utilisez « Réessayer l’envoi » dans Kamera sans refaire le scan.'),
      actions:<button type="button" className="button secondary" onClick={importGood}><Icon name="upload"/>{t('Importer un fichier GOOD')}</button>,
      live:scanned?t('Premier relevé reçu'):t('En attente du premier relevé…'),
      help:[[t('Des objets sont mal lus'),t('Vérifiez la langue, la résolution, le HDR et les noms personnalisés du Voyageur dans les options de Kamera, puis relancez la catégorie concernée.')],[t('Je n’ai pas de PC Windows'),t('Importez un fichier GOOD (.json) créé par un autre scanner compatible.')]]},
  ];
  const doneCount=steps.filter(x=>x.done).length,firstOpen=Math.max(0,steps.findIndex(x=>!x.done));
  const [active,setActive]=useState(firstOpen);
  // Quand l'étape affichée se coche (e-mail confirmé, PC relié), on passe à la prochaine étape non faite.
  useEffect(()=>{if(!steps[active].done)return;const next=steps.findIndex((x,i)=>i>active&&!x.done);setActive(next>=0?next:firstOpen);},[doneCount]);
  const step=steps[active];
  return <section className={s.guide} aria-labelledby="first-steps-title">
    <header className={s.head}>
      <div><span className="eyebrow">{t('BIEN DÉMARRER')}</span><h2 id="first-steps-title">{t('Votre carnet en 4 étapes')}</h2><p>{t('Une dizaine de minutes, une seule fois. Ensuite, chaque scan met votre carnet à jour tout seul.')}</p></div>
      <div className={s.score}><strong>{doneCount}<small>/{steps.length}</small></strong><span>{t('étapes faites')}</span><button type="button" className="text-button" onClick={onHide}>{t('Masquer le guide')}</button></div>
    </header>
    <div className={s.bar} role="progressbar" aria-valuemin="0" aria-valuemax={steps.length} aria-valuenow={doneCount} aria-label={t('Progression du guide')}><i style={{width:`${doneCount/steps.length*100}%`}}/></div>
    <div className={s.body}>
      <ol className={s.rail}>{steps.map((x,i)=><li key={x.key}><button type="button" className={s.railItem} data-done={x.done||undefined} aria-current={i===active?'step':undefined} onClick={()=>setActive(i)}>
        <span className={s.num}>{x.done?<Icon name="check"/>:i+1}</span><span className={s.railText}><strong>{x.title}</strong><small>{x.done?t('Fait'):x.time}</small></span></button></li>)}</ol>
      <article className={s.detail} key={step.key}>
        <div className={s.detailHead}><span className={s.icon}><Icon name={step.icon}/></span><div><span className={s.kicker}>{t('Étape {n} sur {total} · {time}',{n:active+1,total:steps.length,time:step.time})}</span><h3>{step.title}</h3></div>{step.done&&<span className={s.donePill}><Icon name="check"/>{t('Fait')}</span>}</div>
        <p className={s.why}>{step.why}</p>
        {step.live&&!step.done&&<p className={s.live} role="status"><i/>{step.live}</p>}
        {step.live&&step.done&&<p className={s.live} data-ok role="status"><Icon name="check"/>{step.live}</p>}
        {step.prep&&<div className={s.prep}><span>{t('Avant de lancer')}</span><ul>{step.prep.map(p=><li key={p}>{p}</li>)}</ul></div>}
        <h4>{t('Comment faire')}</h4>
        <ol className={s.how}>{step.how.map((h,i)=><li key={i}><span>{i+1}</span><p>{h}</p></li>)}</ol>
        <p className={s.tip}><Icon name="info"/><span>{step.tip}</span></p>
        <div className={s.actions}>{step.actions}{active<steps.length-1&&<button type="button" className="text-button" onClick={()=>setActive(active+1)}>{t('Étape suivante')} <span aria-hidden="true">→</span></button>}</div>
        <details className={s.help}><summary>{t('Un souci ?')}</summary><dl>{step.help.map(([q,a])=><div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl></details>
      </article>
    </div>
  </section>;
}
