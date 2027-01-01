import nodemailer from 'nodemailer';
import { discordUrl } from './links.mjs';
// SMTP of the noreply mailbox (Hostinger by default). Without credentials, mails are only logged.
export function createMailer(env=process.env) {
  if(!env.SMTP_USER||!env.SMTP_PASS)return null;
  const port=Number(env.SMTP_PORT??465);
  const transport=nodemailer.createTransport({host:env.SMTP_HOST??'smtp.hostinger.com',port,secure:port===465,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS}});
  const from=env.MAIL_FROM??`Genshin Tracker <${env.SMTP_USER}>`;
  return ({to,subject,text,html,replyTo})=>transport.sendMail({from,to,subject,text,html,replyTo});
}
const sign='\n\n— Genshin Tracker\nhttps://genshin-tracker.com';
const esc=v=>String(v).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
// Table layout + inline styles: the only thing every mail client renders the same way.
const font='font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif';
// Same look as the site's light theme. `stats` ([value,label]) and `steps` ([title,detail]) are plain text, escaped here; intro and note are HTML.
export function layout({title,badge,stats=[],intro,steps=[],cta,link,note}) {
  const table='role="presentation" cellpadding="0" cellspacing="0"';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#edf1fa;${font}">
<table ${table} width="100%" style="background:#edf1fa;background-image:linear-gradient(180deg,#dcdff6 0,#edf1fa 320px)"><tr><td align="center" style="padding:32px 12px">
<table ${table} width="100%" style="max-width:560px">
<tr><td style="padding:0 8px 20px"><table ${table}><tr><td width="44"><img src="https://genshin-tracker.com/assets/mark.png" width="44" height="44" alt="" style="display:block;border:0"></td>
<td style="padding-left:12px;color:#202c48;font-size:17px;font-weight:700;letter-spacing:.08em;line-height:1.2">GENSHIN<br><span style="color:#5765c9;font-size:10px;font-weight:600;letter-spacing:.42em">TRACKER</span></td></tr></table></td></tr>
<tr><td style="background:#ffffff;border:1px solid #dfe5f1;border-radius:24px;padding:32px 28px 12px;color:#202c48">
${badge?`<span style="display:inline-block;margin:0 0 14px;padding:5px 12px;border-radius:999px;background:#fbeaee;color:#ab304c;font-size:12px;font-weight:600">${esc(badge)}</span>`:''}
<h1 style="margin:0 0 18px;font-size:26px;line-height:1.25;letter-spacing:-.6px;font-weight:700">${esc(title)}</h1>
${intro.map(t=>`<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#46546e">${t}</p>`).join('')}
${stats.length?`<table ${table} width="100%" style="margin:8px 0 22px;background:#f4f6fd;border-radius:16px"><tr>${stats.map(([value,label])=>`<td align="center" width="${Math.floor(100/stats.length)}%" style="padding:18px 10px"><div style="font-size:${stats.length>1?24:34}px;line-height:1.1;font-weight:700;color:#5765c9">${esc(value)}</div><div style="padding-top:4px;font-size:13px;color:#586780">${esc(label)}</div></td>`).join('')}</tr></table>`:''}
${steps.length?`<h2 style="margin:0 0 6px;font-size:17px;line-height:1.4">En résumé</h2><table ${table} width="100%">${steps.map(([head,detail],i)=>`<tr><td width="34" valign="top" style="padding:12px 0"><div style="width:34px;height:34px;border-radius:11px;background:#e9ebfa;color:#5765c9;font-size:15px;line-height:34px;font-weight:700;text-align:center">${i+1}</div></td><td style="padding:12px 0 12px 14px;font-size:14px;line-height:1.5;color:#586780"><strong style="color:#202c48;font-size:15px">${esc(head)}</strong><br>${esc(detail)}</td></tr>`).join('')}</table>`:''}
<table ${table} style="margin:22px 0 24px"><tr><td style="border-radius:14px;background:#5765c9"><a href="${esc(link)}" style="display:inline-block;padding:15px 28px;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;border-radius:14px">${esc(cta)}</a></td></tr></table>
<p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#586780">${note}</p>
<p style="margin:0 0 20px;font-size:12px;line-height:1.5;color:#586780;word-break:break-all">Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :<br><a href="${esc(link)}" style="color:#5765c9">${esc(link)}</a></p>
</td></tr>
<tr><td align="center" style="padding:20px 8px 0;font-size:12px;line-height:1.6;color:#586780"><a href="https://genshin-tracker.com" style="color:#586780">genshin-tracker.com</a> · Non affilié à HoYoverse</td></tr>
</table></td></tr></table></body></html>`;
}
export const mails={
  // welcome: true only right after sign-up (not for an address change or a resend).
  verify:(name,link,welcome=false)=>{
    const thanks='Merci de vous être inscrit sur Genshin Tracker ! ';
    return {subject:welcome?'Bienvenue ! Confirmez votre adresse e-mail':'Confirmez votre adresse e-mail',
      text:`Bonjour ${name},\n\n${welcome?thanks:''}Confirmez l’adresse e-mail de votre compte Genshin Tracker en ouvrant ce lien :\n${link}\n\nLe lien est valable 48 heures. Si vous n’avez pas créé ce compte, ignorez ce message.${sign}`,
      html:layout({title:welcome?'Merci de vous être inscrit !':'Confirmez votre adresse e-mail',link,cta:'Confirmer mon adresse',
        intro:[`Bonjour ${esc(name)},`,welcome?'Merci de vous être inscrit sur Genshin Tracker. Il ne reste qu’une étape : confirmer votre adresse e-mail pour sécuriser votre compte.':'Confirmez l’adresse e-mail de votre compte Genshin Tracker.'],
        note:'Le lien est valable 48 heures. Si vous n’avez pas créé ce compte, ignorez ce message.'})};
  },
  reset:(name,link)=>({subject:'Réinitialiser votre mot de passe',text:`Bonjour ${name},\n\nVous avez demandé à changer le mot de passe de votre compte Genshin Tracker. Choisissez-en un nouveau ici :\n${link}\n\nLe lien est valable 1 heure et ne sert qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.${sign}`,
    html:layout({title:'Réinitialiser votre mot de passe',link,cta:'Choisir un nouveau mot de passe',
      intro:[`Bonjour ${esc(name)},`,'Vous avez demandé à changer le mot de passe de votre compte Genshin Tracker.'],
      note:'Le lien est valable 1 heure et ne sert qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.'})}),
  ticket:(t,body,link)=>({subject:'[Support] '+t.subject,replyTo:t.email,text:`Nouvelle demande de ${t.name} <${t.email}> :\n\n${body}\n\nRépondre depuis le panel : ${link}`}),
  cancel:(name,until,link)=>({subject:'Confirmation de résiliation de votre abonnement',text:`Bonjour ${name},\n\nNous confirmons la résiliation de votre abonnement Genshin Tracker, demandée le ${new Date().toLocaleDateString('fr-FR')}.\n\nElle prend effet le ${until} : vous gardez l’accès jusqu’à cette date et aucun autre paiement ne sera prélevé. Vos données restent conservées.\n\nVous avez changé d’avis ? Reprenez votre abonnement à tout moment avant cette date depuis vos paramètres : ${link}${sign}`}),
  // Legal notice before tacit renewal (art. L215-1): renewal date, price, and how to stop it.
  renewal:(name,date,price,link)=>({subject:`Votre abonnement annuel sera renouvelé le ${date}`,
    text:`Bonjour ${name},\n\nVotre abonnement annuel Genshin Tracker sera renouvelé automatiquement le ${date}, pour un an, au prix de ${price} (TVA non applicable).\n\nVous pouvez refuser ce renouvellement : résiliez avant le ${date} depuis vos paramètres, en deux clics. Vous garderez l’accès jusqu’à cette date et rien ne sera prélevé.\n${link}\n\nSans action de votre part, l’abonnement sera reconduit pour un an et vous resterez libre de le résilier à tout moment.${sign}`,
    html:layout({title:`Renouvellement de votre abonnement le ${date}`,link,cta:'Gérer mon abonnement',
      intro:[`Bonjour ${esc(name)},`,`Votre abonnement annuel Genshin Tracker sera <strong>renouvelé automatiquement le ${esc(date)}</strong>, pour un an, au prix de <strong>${esc(price)}</strong>.`,`<strong>Vous pouvez refuser ce renouvellement</strong> : résiliez avant le ${esc(date)} depuis vos paramètres. Vous garderez l’accès jusqu’à cette date et rien ne sera prélevé.`],
      note:'Sans action de votre part, l’abonnement sera reconduit pour un an et vous resterez libre de le résilier à tout moment.'})}),
  // plan: an entry of plans.mjs. first: date of the first charge when the free trial is still running, null when already charged.
  subscribed:(name,plan,first,link)=>{
    const yearly=plan.id==='year',formula=yearly?'annuelle':'mensuelle';
    const when=first?`Rien n’est prélevé aujourd’hui : votre essai gratuit continue. Le premier paiement aura lieu le ${first}.`:'Votre abonnement est actif dès maintenant.';
    const note=`Abonnement renouvelé automatiquement chaque ${yearly?'année':'mois'}, résiliable à tout moment depuis vos paramètres. ${first?`Si vous résiliez avant le ${first}, vous ne payez rien. `:''}Prix hors code promotionnel, TVA non applicable. Une question ? Écrivez à contact@genshin-tracker.com.`;
    return {subject:'Merci ! Votre abonnement Genshin Tracker est confirmé',replyTo:'contact@genshin-tracker.com',
      text:`Bonjour ${name},\n\nMerci de soutenir Genshin Tracker ! Votre formule ${formula} est bien enregistrée : ${plan.price} ${plan.period}.\n\n${when}\n\nGérer mon abonnement : ${link}\n\n${note}${sign}`,
      html:layout({title:'Merci, votre abonnement est confirmé !',link,cta:'Gérer mon abonnement',stats:[[plan.price,plan.period],...(first?[[first.replace(/ \d{4}$/,''),'premier paiement']]:[])],
        intro:[`Bonjour ${esc(name)},`,`Merci de soutenir Genshin Tracker ! Votre <strong>formule ${formula}</strong> est bien enregistrée.`,esc(when)],note:esc(note)})};
  },
  newSubscriber:(name,plan,first,link)=>{
    const state=first?`Premier paiement prévu le ${first}, à la fin de l’essai gratuit.`:'Abonnement actif dès maintenant.';
    return {subject:`Nouvel abonné : ${name} (${plan.name.toLowerCase()})`,
      text:`${name} vient de choisir la formule ${plan.id==='year'?'annuelle':'mensuelle'} : ${plan.price} ${plan.period}.\n\n${state}\n\nVoir dans le panel : ${link}`,
      html:layout({title:'Nouvel abonné !',link,cta:'Ouvrir le panel',stats:[[plan.price,plan.period],...(first?[[first.replace(/ \d{4}$/,''),'premier paiement']]:[])],
        intro:[`<strong>${esc(name)}</strong> vient de choisir la formule ${plan.id==='year'?'annuelle':'mensuelle'}.`,esc(state)],note:'Prix affiché hors code promotionnel et avant les frais Stripe.'})};
  },
  nudge:(name,link)=>({subject:'Il vous reste une étape pour suivre votre compte',
    text:`Bonjour ${name},\n\nVotre compte Genshin Tracker est prêt, mais il est encore vide : il ne connaît pas encore vos personnages.\n\nLe guide « Bien démarrer » vous accompagne pas à pas : relier votre PC, lancer un premier scan, et vos personnages, armes et artefacts apparaissent tout seuls.\n${link}\n\nUne question ou un blocage ? Répondez depuis la page Aide et contact, on vous aide.\n\nC’est le seul rappel que nous vous enverrons.${sign}`,
    html:layout({title:'Il vous reste une étape',link,cta:'Ouvrir le guide « Bien démarrer »',
      intro:[`Bonjour ${esc(name)},`,'Votre compte Genshin Tracker est prêt, mais il est encore vide : il ne connaît pas encore vos personnages.','Le guide <strong>« Bien démarrer »</strong> vous accompagne pas à pas : relier votre PC, lancer un premier scan, et vos personnages, armes et artefacts apparaissent tout seuls.'],
      note:'Une question ou un blocage ? Écrivez-nous depuis la page Aide et contact. C’est le seul rappel que nous vous enverrons.'})}),
  scanHelp:(name,errors,resolution,link)=>{
    const video='https://youtu.be/C-nVFi8LKV0',tuto='https://youtu.be/vw5h-ACJj8s';
    const intro=`Votre dernier scan Kamera a rencontré beaucoup d’erreurs de lecture (${errors}), et une partie de votre inventaire manque peut-être dans votre carnet. Désolé pour ça : Kamera se trompe encore parfois en lisant l’écran, et on travaille dessus.`;
    const ask='Pour corriger, on a besoin de voir ce que Kamera a vu chez vous. Une vidéo de 2 minutes vous montre comment nous l’envoyer.';
    const steps=[['Mettez Kamera à jour','Installez la dernière version.'],['Vérifiez les réglages','Genshin en 1920 × 1080, HDR coupé, et la même langue dans Genshin et dans Kamera.'+(resolution&&resolution!=='1920x1080'?` Votre dernier scan : ${resolution.replace('x',' × ')}.`:'')],['Gardez les captures','Dans Options, activez « Garder les captures ».'],['Refaites un scan complet','Laissez tout coché, et ne touchez ni la souris ni le clavier pendant le scan.'],['Envoyez le rapport','S’il reste des erreurs, cliquez sur « Signaler un bug », connectez-vous au site et joignez le fichier ZIP créé sur votre Bureau.']];
    const file='Le fichier peut peser plusieurs Go, donc l’envoi peut être long. Il contient les photos du scan, où votre pseudo peut apparaître. Elles nous servent à corriger vos erreurs et à améliorer la lecture de Kamera. Le fichier est effacé du site au plus tard 30 jours après l’envoi.';
    const chat='Besoin d’aide plus vite ? Rejoignez-nous sur Discord';
    const end='Une question ? Répondez simplement à ce mail. Nous n’envoyons pas ce message plus d’une fois par mois. Merci pour votre aide !';
    const a=(url,label)=>`<a href="${esc(url)}" style="color:#5765c9;font-weight:600">${label}</a>`;
    return {subject:'Des erreurs dans votre scan Kamera ? Aidez-nous à les corriger',replyTo:'contact@genshin-tracker.com',
      text:`Bonjour ${name},\n\n${intro}\n\n${ask}\n${video}\n\nEn résumé :\n${steps.map(([head,detail],i)=>`${i+1}. ${head} : ${detail}`).join('\n')}\n\nLe tuto Kamera pas à pas : ${tuto}\nLe détail de vos scans : ${link}\n${chat} : ${discordUrl}\n\n${file}\n\n${end}${sign}`,
      html:layout({badge:'Scan à vérifier',title:'Aidez-nous à corriger votre scan',stats:[[errors,'erreurs de lecture au dernier scan']],steps,link:video,cta:'▶ Voir la vidéo (2 min)',intro:[`Bonjour ${esc(name)},`,esc(intro),esc(ask)],
        note:`Un doute sur l’installation ou les réglages ? ${a(tuto,'Voir le tuto Kamera pas à pas')}.<br>${a(link,'Voir le détail de vos scans')}<br>${a(discordUrl,chat)}<br><br>${esc(file)}<br><br>${esc(end)}`})};
  },
  reply:(name,subject,body,link)=>({subject:'Re : '+subject,text:`Bonjour ${name},\n\nVoici la réponse à votre demande « ${subject} » :\n\n${body}\n\nPour répondre, ouvrez la page Aide et contact en étant connecté : ${link}\nSans compte, écrivez à contact@genshin-tracker.com.${sign}`})
};
