'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import styles from './support.module.css';
import { localePath } from '../lib/i18n.mjs';
import { discordUrl } from '../lib/links.mjs';

const T = {
  fr: {
    faq: [
      ['Mon import ne fonctionne pas', 'Vérifiez que le fichier est un export au format GOOD (.json) de moins de 16 Mo. Si Kamera affiche des erreurs de lecture, relancez le scan avec le jeu en 1920×1080, en français, et sans fenêtre par-dessus. Le journal de la page Synchronisation détaille ce qui a été reçu ou conservé.'],
      ['Kamera n’arrive pas à se connecter', 'Générez un nouveau code dans Synchronisation (il expire après 10 minutes), ou connectez-vous directement avec votre pseudo et votre mot de passe dans l’onglet Connexion de l’application.'],
      ['Mon paiement a échoué', 'Ouvrez Paramètres › Abonnement › « Moyen de paiement et factures » pour mettre à jour votre carte. Votre carnet reste conservé pendant ce temps.'],
      ['Comment résilier ?', 'Paramètres › Abonnement › « Résilier mon abonnement », puis confirmez. La résiliation est sans frais, prend effet à la fin de la période déjà payée et vous est confirmée par e-mail.'],
      ['Je n’ai pas reçu l’e-mail de confirmation', 'Regardez dans les indésirables, puis utilisez « Renvoyer le lien de confirmation » dans Paramètres › Profil.'],
    ],
    dateLocale: 'fr-FR', statusLabel: { open: 'En attente de réponse', answered: 'Répondu', closed: 'Fermé' },
    error: 'Une erreur est survenue.', sentTo: e => `Message envoyé. Nous vous répondrons à ${e}.`, sent: 'Réponse envoyée.',
    signedInNote: 'Vous avez un compte ?', signIn: 'Connectez-vous', signedInTail: 'pour suivre vos demandes et nos réponses', inAid: 'dans', aidLink: 'Aide et contact', here: 'ici', otherwise: 'Sinon, nous vous répondrons par e-mail.',
    name: 'Nom ou pseudo', email: 'Adresse e-mail', subject: 'Sujet', ideaSubject: 'Fonctionnalité souhaitée', ideaPlaceholder: 'Ex. : comparer deux artéfacts', subjectPlaceholder: 'Ex. : mon import ne passe pas',
    message: 'Message', ideaMessage: 'À quoi elle vous servirait', ideaBodyPlaceholder: 'Décrivez ce que vous aimeriez faire et dans quelle situation de jeu.', bodyPlaceholder: 'Décrivez ce que vous faisiez et ce qui s’est passé.',
    sending: 'Envoi…', proposeIdea: 'Proposer cette idée', send: 'Envoyer', ideaPrefix: 'Idée : ',
    title: 'Aide et contact', intro: 'Les réponses aux questions fréquentes, et un formulaire pour nous écrire si quelque chose ne fonctionne pas.', faqTitle: 'Questions fréquentes',
    file: 'Fichier ZIP (facultatif)', fileHint: 'Bug dans Kamera ? Joignez le fichier « Kamera-rapport-… » créé sur votre Bureau. Avec beaucoup d’images, connectez-vous d’abord : 5 Go maximum avec un compte, 10 Mo sans compte. Effacé après 30 jours.', fileTooBig: 'Fichier trop volumineux (5 Go maximum).', fileNeedsAccount: 'Au-delà de 10 Mo, connectez-vous à votre compte pour envoyer le fichier.', uploading: n => `Envoi du fichier : ${n} %. Gardez cette page ouverte.`, uploadCut: 'Envoi interrompu. Cliquez de nouveau sur Envoyer pour reprendre où il s’est arrêté.', fileUnreadable: 'Impossible de lire le fichier.', bugSubject: v => `Bug dans Kamera ${v}`,
    yourRequests: 'Vos demandes', team: 'Genshin Tracker', you: 'Vous', reply: 'Répondre', sendReply: 'Envoyer la réponse', writeUs: 'Nous écrire',
    discordText: 'Une petite question, ou envie d’échanger avec d’autres joueurs ? Rejoignez-nous sur Discord.', discordCta: 'Rejoindre le Discord ↗',
  },
  en: {
    faq: [
      ['My import does not work', 'Check that the file is a GOOD (.json) export under 16 MB. If Kamera shows reading errors, run the scan again with the game at 1920×1080, in French, and with no window on top. The log on the Sync page details what was received or kept.'],
      ['Kamera cannot connect', 'Generate a new code in Sync (it expires after 10 minutes), or sign in directly with your username and password in the app’s Sign in tab.'],
      ['My payment failed', 'Open Settings › Subscription › “Payment method and invoices” to update your card. Your notebook is kept in the meantime.'],
      ['How do I cancel?', 'Settings › Subscription › “Cancel my subscription”, then confirm. Cancellation is free, takes effect at the end of the period already paid, and is confirmed by email.'],
      ['I did not get the confirmation email', 'Check your spam folder, then use “Resend the confirmation link” in Settings › Profile.'],
    ],
    dateLocale: 'en-GB', statusLabel: { open: 'Awaiting reply', answered: 'Answered', closed: 'Closed' },
    error: 'Something went wrong.', sentTo: e => `Message sent. We will reply to ${e}.`, sent: 'Reply sent.',
    signedInNote: 'Do you have an account?', signIn: 'Sign in', signedInTail: 'to follow your requests and our replies', inAid: 'in', aidLink: 'Help and contact', here: 'here', otherwise: 'Otherwise, we will reply by email.',
    name: 'Name or username', email: 'Email address', subject: 'Subject', ideaSubject: 'Feature you would like', ideaPlaceholder: 'E.g. compare two artifacts', subjectPlaceholder: 'E.g. my import does not go through',
    message: 'Message', ideaMessage: 'What would you use it for', ideaBodyPlaceholder: 'Describe what you would like to do and in which game situation.', bodyPlaceholder: 'Describe what you were doing and what happened.',
    sending: 'Sending…', proposeIdea: 'Suggest this idea', send: 'Send', ideaPrefix: 'Idea: ',
    title: 'Help and contact', intro: 'Answers to frequently asked questions, and a form to write to us if something does not work.', faqTitle: 'Frequently asked questions',
    file: 'ZIP file (optional)', fileHint: 'Bug in Kamera? Attach the “Kamera-rapport-…” file created on your Desktop. With many images, sign in first: 5 GB maximum with an account, 10 MB without. Erased after 30 days.', fileTooBig: 'File too large (5 GB maximum).', fileNeedsAccount: 'Above 10 MB, sign in to your account to send the file.', uploading: n => `Sending the file: ${n}%. Keep this page open.`, uploadCut: 'Upload interrupted. Click Send again to resume where it stopped.', fileUnreadable: 'The file could not be read.', bugSubject: v => `Bug in Kamera ${v}`,
    yourRequests: 'Your requests', team: 'Genshin Tracker', you: 'You', reply: 'Reply', sendReply: 'Send reply', writeUs: 'Write to us',
    discordText: 'Got a quick question, or want to chat with other players? Join us on Discord.', discordCta: 'Join the Discord ↗',
  },
};

const api = async (path, options = {}, error) => {
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json' } });
  const result = await response.json();
  if (!response.ok) { const failure = new Error(result.error ?? error); failure.status = response.status; throw failure; }
  return result;
};

const base64 = (file, error) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.onerror = () => fail(new Error(error)); r.readAsDataURL(file); });

export default function Help({ idea = false, locale = 'fr', kamera }) {
  const t = T[locale], href = path => localePath(locale, path);
  const when = value => new Date(value).toLocaleString(t.dateLocale, { dateStyle: 'medium', timeStyle: 'short' });
  const [tickets, setTickets] = useState(null), [signedIn, setSignedIn] = useState(false), [busy, setBusy] = useState(false), [notice, setNotice] = useState(null);
  const load = () => api('/api/support', {}, t.error).then(r => { setTickets(r.tickets); setSignedIn(true); }).catch(() => setSignedIn(false));
  useEffect(() => { load(); }, []);
  // Large ZIP: same upload in pieces as Kamera. Clicking Send again with the same file resumes it.
  const pending = useRef(null);
  async function upload(file) {
    const key = [file.name, file.size, file.lastModified].join();
    if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID().replaceAll('-', '') };
    const { id } = pending.current, path = '/api/captures/' + id;
    let state = await api('/api/captures', { method: 'POST', body: JSON.stringify({ id, size: file.size, kamera }) }, t.error);
    const { chunk } = state;
    for (let failures = 0; !state.done;) {
      setNotice({ text: t.uploading(Math.floor(100 * state.received / file.size)) });
      try { state = await api(`${path}?offset=${state.received}`, { method: 'POST', body: file.slice(state.received, state.received + chunk) }, t.error); failures = 0; }
      catch (error) {
        if (error.status < 500 && error.status !== 429) throw error;
        if (++failures > 5) throw new Error(t.uploadCut);
        await new Promise(done => setTimeout(done, 2000 * failures));
      }
    }
    return id;
  }
  async function contact(f) {
    const { file, ...fields } = Object.fromEntries(f);
    if (idea) fields.subject = t.ideaPrefix + fields.subject;
    if (!file?.size) return fields;
    if (file.size > 5 * 1024 ** 3) throw new Error(t.fileTooBig);
    if (file.size > 10 * 1024 * 1024) {
      if (!signedIn) throw new Error(t.fileNeedsAccount);
      return { ...fields, capture: await upload(file) };
    }
    return { ...fields, file: await base64(file, t.fileUnreadable) };
  }
  async function send(event, path, payload) {
    event.preventDefault(); const form = event.currentTarget; setBusy(true); setNotice(null);
    try {
      const result = await api(path, { method: 'POST', body: JSON.stringify(await payload(new FormData(form))) }, t.error); form.reset(); pending.current = null;
      if (result.tickets) setTickets(result.tickets); else await load();
      setNotice({ text: result.email ? t.sentTo(result.email) : t.sent });
    } catch (error) { setNotice({ text: error.message, error: true }); } finally { setBusy(false); }
  }
  const form = <>
    {!signedIn && <p>{t.signedInNote} <Link href={href('/app')}>{t.signIn}</Link> {t.signedInTail} {idea ? <>{t.inAid} <Link href={href('/aide')}>{t.aidLink}</Link></> : t.here}. {t.otherwise}</p>}
    <form className={styles.form} onSubmit={e => send(e, '/api/support', contact)}>
      {!signedIn && <div className={styles.row}><div><label htmlFor="help-name">{t.name}</label><input id="help-name" name="name" autoComplete="nickname" maxLength="64" required /></div>
        <div><label htmlFor="help-email">{t.email}</label><input id="help-email" name="email" type="email" autoComplete="email" maxLength="254" required /></div></div>}
      <label htmlFor="help-subject">{idea ? t.ideaSubject : t.subject}</label><input id="help-subject" name="subject" minLength="3" maxLength={idea ? 113 : 120} defaultValue={kamera && t.bugSubject(kamera)} required placeholder={idea ? t.ideaPlaceholder : t.subjectPlaceholder} />
      <label htmlFor="help-body">{idea ? t.ideaMessage : t.message}</label><textarea id="help-body" name="body" rows="6" minLength="10" maxLength="5000" required placeholder={idea ? t.ideaBodyPlaceholder : t.bodyPlaceholder} />
      {!idea && <><label htmlFor="help-file">{t.file}</label><input id="help-file" name="file" type="file" accept=".zip,application/zip" aria-describedby="help-file-hint" /><small id="help-file-hint" className={styles.muted}>{t.fileHint}</small></>}
      <input className={styles.trap} name="website" tabIndex="-1" autoComplete="off" aria-hidden="true" />
      <button className="button primary" disabled={busy}>{busy ? t.sending : idea ? t.proposeIdea : t.send}</button>
    </form>
    {notice && <p role="status" className={notice.error ? styles.error : styles.ok}>{notice.text}</p>}
  </>;
  if (idea) return form;
  return <>
    <h1>{t.title}</h1>
    <p>{t.intro}</p>
    <h2>{t.faqTitle}</h2>
    <div className={styles.faq}>{t.faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>

    {signedIn && tickets?.length > 0 && <><h2>{t.yourRequests}</h2><div className={styles.threads}>{tickets.map(ticket => <details key={ticket.id} className={styles.thread} open={ticket.status === 'answered'}>
      <summary><strong>{ticket.subject}</strong><span className={`${styles.badge} ${styles[ticket.status]}`}>{t.statusLabel[ticket.status]}</span></summary>
      {ticket.messages.map((m, i) => <div key={i} className={`${styles.message} ${m.author === 'admin' ? styles.fromAdmin : ''}`}><small>{m.author === 'admin' ? t.team : t.you} · {when(m.at)}</small><p>{m.body}</p></div>)}
      <form onSubmit={e => send(e, '/api/support/' + encodeURIComponent(ticket.id), f => ({ body: f.get('body') }))}><label htmlFor={'reply-' + ticket.id}>{t.reply}</label><textarea id={'reply-' + ticket.id} name="body" rows="3" maxLength="5000" required />
        <button className="button secondary" disabled={busy}>{t.sendReply}</button></form>
    </details>)}</div></>}

    <h2>Discord</h2>
    <p>{t.discordText}</p>
    <a className="button secondary" href={discordUrl} target="_blank" rel="noreferrer">{t.discordCta}</a>

    <h2 id="contact">{t.writeUs}</h2>
    {form}
  </>;
}
