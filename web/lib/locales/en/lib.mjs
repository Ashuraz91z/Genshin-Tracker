// English for French text produced by lib/*.mjs and the server (see lib/locales/en/index.mjs). Keys are the exact French text.
// Sentences the libs assemble from pieces (advice, team analysis, team summaries) are covered by pattern keys generated below;
// patterns are sorted so that the one with the most placeholders (the most specific) is tried first.
const exact = {
  // ---- planner.mjs: days, goals, farm sources
  'Dimanche': 'Sunday', 'Lundi': 'Monday', 'Mardi': 'Tuesday', 'Mercredi': 'Wednesday', 'Jeudi': 'Thursday', 'Vendredi': 'Friday', 'Samedi': 'Saturday',
  'Lundi / Jeudi / Dimanche': 'Monday / Thursday / Sunday', 'Mardi / Vendredi / Dimanche': 'Tuesday / Friday / Sunday', 'Mercredi / Samedi / Dimanche': 'Wednesday / Saturday / Sunday',
  'Tous mes personnages': 'All my characters', 'Histoire': 'Story', 'Abysse': 'Abyss', 'Théâtre': 'Theater',
  'une équipe principale, niveau 80 à 90 et aptitudes 6': 'one main team, level 80 to 90 and talents at 6',
  'deux équipes complètes, compétence et déchaînement à 9': 'two full teams, skill and burst at 9',
  'beaucoup de personnages utilisables, niveau 80 et aptitudes 6': 'lots of usable characters, level 80 and talents at 6',

  // ---- primos.mjs
  'Quêtes quotidiennes': 'Daily Commissions', 'Récompense quotidienne': 'Daily Reward', 'Bénédiction de la lune': 'Blessing of the Welkin Moon', 'Profondeurs spiralées (36 étoiles)': 'Spiral Abyss (36 stars)',
  'Théâtre imaginarium': 'Imaginarium Theater', 'Assaut stygien': 'Stygian Onslaught', 'Maintenance et codes du live': 'Maintenance and livestream codes',
  'Événements et quêtes de version': 'Events and version quests', 'Passe de combat (Hymne gnostique)': 'Battle Pass (Gnostic Hymn)', 'Boutique de Paimon (poussière)': 'Paimon’s Bargains (Stardust)',
  'Nouvelle version': 'New version', 'Phase 2': 'Phase 2', '7.2 · Phase 2': '7.2 · Phase 2', '7.3 · Phase 1': '7.3 · Phase 1',
  'Un 5★ sur deux est le personnage à l’affiche ; si on perd, le suivant est garanti.': 'Half of 5★ pulls are the featured character; if you lose the 50/50, the next one is guaranteed.',
  '24 novembre 2026, guides communautaires': 'November 24, 2026, community guides',
  '30 décembre 2026, guides communautaires': 'December 30, 2026, community guides',
  'presque 100 %': 'almost 100%', 'moins de 1 %': 'under 1%',

  // ---- advice.mjs
  'Réserve de moras basse': 'Low Mora reserve', 'Nouveau mois': 'New month', 'À échanger à la Boutique de Paimon': 'To trade at Paimon’s Bargains',
  '0 vœu sur les bannières événement': '0 wishes on the event banners',
  'Indiquez votre pity dans la prévision de primogemmes pour voir vos chances.': 'Enter your pity in the Primogem forecast to see your odds.',

  // ---- insights.mjs / collection.mjs
  'Exceptionnel': 'Exceptional', 'Excellent': 'Excellent', 'Bon': 'Good', 'Correct': 'Fair', 'Faible': 'Low',

  // ---- upgradeGuide areas and fixed steps
  'Niveau': 'Level', 'Aptitudes': 'Talents', 'Artéfacts': 'Artifacts', 'Set': 'Set', 'Statistiques': 'Stats', 'Farm': 'Farm', 'Arme': 'Weapon',
  'Le niveau 80 débloque l’essentiel des statistiques de base : priorité haute.': 'Level 80 unlocks most of the base stats: high priority.',
  'Le niveau 90 apporte un petit gain : à faire quand le reste est prêt.': 'Level 90 brings a small gain: do it once everything else is ready.',
  'Monter compétence et déchaînement à 8 ou plus': 'Raise Elemental Skill and Burst to 8 or more',
  'Chaque emplacement vide fait perdre beaucoup de statistiques. Vérifiez aussi le scan des artéfacts.': 'Every empty slot costs a lot of stats. Also check your artifact scan.',
  'Aucun bonus 4 pièces ni double 2 pièces': 'No 4-piece bonus or double 2-piece bonus',
  'Visez 4 pièces d’un même set, ou au moins deux bonus 2 pièces.': 'Aim for 4 pieces from the same set, or at least two 2-piece bonuses.',
  'Pas assez de taux CRIT': 'Not enough CRIT Rate', 'Pas assez de DGT CRIT': 'Not enough CRIT DMG',
  'Statistique principale inhabituelle': 'Unusual main stat', 'Pièce la plus faible à remplacer': 'Weakest piece to replace',
  'Arme non identifiée': 'Weapon not identified', 'Refaites le scan des armes avec « Lier les armes » coché.': 'Run the weapon scan again with “Link weapons” ticked.',
  'L’ATQ de base de l’arme compte beaucoup.': 'The weapon’s base ATK matters a lot.',

  // ---- progression tips (insights.mjs)
  // ---- team.mjs
  'Quatre éléments différents : résonance Protection (+15 % RÉS à tous les éléments).': 'Four different elements: Protective Canopy resonance (+15% RES to all elements).',
  'Fervent Flammes : +25 % ATQ': 'Fervent Flames: +25% ATK', 'Cœur d’eau : +25 % PV max': 'Soothing Water: +25% max HP',
  'Glace pénétrante : +15 % taux CRIT contre les ennemis Cryo/gelés': 'Shattering Ice: +15% CRIT Rate against Cryo-affected or Frozen enemies',
  'Électricité surchargée : particules d’énergie en plus': 'High Voltage: extra Energy particles',
  'Vent porteur : −5 % TdR, endurance réduite': 'Impetuous Winds: −5% cooldowns, reduced Stamina consumption',
  'Roc inébranlable : boucliers renforcés, +15 % DGT sous bouclier': 'Enduring Rock: stronger shields, +15% DMG under a shield',
  'Vigueur luxuriante : +50 à +100 de maîtrise élémentaire': 'Sprawling Greenery: +50 to +100 Elemental Mastery',
  'Fervent Flammes': 'Fervent Flames', 'Cœur d’eau': 'Soothing Water', 'Glace pénétrante': 'Shattering Ice', 'Électricité surchargée': 'High Voltage',
  'Vent porteur': 'Impetuous Winds', 'Roc inébranlable': 'Enduring Rock', 'Vigueur luxuriante': 'Sprawling Greenery',
  'Vaporisation (×1,5 à ×2)': 'Vaporize (×1.5 to ×2)', 'Fonte (×1,5 à ×2)': 'Melt (×1.5 to ×2)', 'Gel (contrôle)': 'Freeze (crowd control)', 'Catalyse / Aggravation': 'Quicken / Aggravate / Spread',
  'Floraison': 'Bloom', 'Électrocharge': 'Electro-Charged', 'Surcharge': 'Overloaded', 'Supraconduction': 'Superconduct', 'Combustion': 'Burning',
  'Dispersion (réduction de RÉS avec Viridescent)': 'Swirl (RES shred with Viridescent)', 'Cristallisation (boucliers)': 'Crystallize (shields)',
  'Vaporisation': 'Vaporize', 'Fonte': 'Melt', 'Gel': 'Freeze', 'Dispersion': 'Swirl', 'Cristallisation': 'Crystallize',
  'Aucune réaction élémentaire forte : les dégâts reposent uniquement sur les statistiques brutes.': 'No strong elemental reaction: damage relies only on raw stats.',
  'Pas de soigneur ni de bouclier identifié : l’équipe peut manquer de confort dans les Abysses.': 'No healer or shield identified: the team may feel fragile in the Abyss.',
  'Les rôles (soin, bouclier) viennent d’une liste interne : un personnage récent peut manquer.': 'Roles (healing, shield) come from an internal list: a recent character may be missing.',

  // ---- recommend.mjs archetypes (tags, names, texts)
  'Polyvalente': 'Versatile', 'Monocible': 'Single target', 'Contrôle': 'Control', 'Zone': 'AoE', 'Natlan': 'Natlan', 'Nod-Krai': 'Nod-Krai', 'Gratuite': 'Free-to-play',
  'Vaporisation « National »': 'Vaporize “National”', 'Xiangling et Bennett boostés par un Hydro hors champ : très forte et accessible.': 'Xiangling and Bennett boosted by an off-field Hydro: very strong and accessible.',
  'Raiden National': 'Raiden National', 'Raiden recharge l’équipe et déclenche les réactions des soutiens hors champ.': 'Raiden recharges the team and triggers the reactions of the off-field supports.',
  'Raiden hypercarry': 'Raiden hypercarry', 'Raiden au centre, buffée par Sara, Bennett et une dispersion.': 'Raiden at the center, buffed by Sara, Bennett and a Swirl unit.',
  'Hu Tao Vaporisation': 'Hu Tao Vaporize', 'Hu Tao vaporise grâce à un Hydro hors champ, protégée par un bouclier.': 'Hu Tao vaporizes thanks to an off-field Hydro, protected by a shield.',
  'Skirk Cryo/Hydro': 'Skirk Cryo/Hydro', 'Skirk avec des soutiens uniquement Cryo et Hydro.': 'Skirk with Cryo and Hydro supports only.',
  'Ayaka Gel': 'Ayaka Freeze', 'Gel permanent : sûr dans les Abysses et très fort contre les groupes.': 'Permafreeze: safe in the Abyss and very strong against groups.',
  'Ganyu Fonte': 'Ganyu Melt', 'Ganyu fait fondre avec l’application Pyro de Xiangling et Bennett.': 'Ganyu melts with the Pyro application of Xiangling and Bennett.',
  'Neuvillette Hydro': 'Neuvillette Hydro', 'Neuvillette porté par Furina et une dispersion, avec un soigneur ou un bouclier.': 'Neuvillette backed by Furina and a Swirl unit, with a healer or a shield.',
  'Mavuika Fonte': 'Mavuika Melt', 'Mavuika et ses soutiens de Natlan pour une fonte surpuissante.': 'Mavuika and her Natlan supports for an overpowered Melt.',
  'Arlecchino Vaporisation': 'Arlecchino Vaporize', 'Arlecchino vaporise avec un Hydro hors champ et Bennett.': 'Arlecchino vaporizes with an off-field Hydro and Bennett.',
  'Hyperfloraison': 'Hyperbloom', 'Graines de Floraison transformées par l’Électro : très peu dépendante des artéfacts.': 'Dendro Cores turned by Electro: barely dependent on artifacts.',
  'Floraison Nilou': 'Nilou Bloom', 'Nilou transforme la Floraison en Bourgeons de Dendro très puissants.': 'Nilou turns Bloom into very powerful Bountiful Cores.',
  'Cyno Aggravation': 'Cyno Aggravate', 'Cyno et Fischl exploitent la Catalyse de Nahida.': 'Cyno and Fischl exploit Nahida’s Quicken.',
  'Électrocharge lunaire': 'Lunar-Charged', 'Flins et Ineffa déclenchent l’Électrocharge lunaire avec un Hydro de Nod-Krai.': 'Flins and Ineffa trigger Lunar-Charged with a Nod-Krai Hydro unit.',
  'Floraison lunaire': 'Lunar-Bloom', 'Lauma et Nefer autour de la Floraison lunaire.': 'Lauma and Nefer built around Lunar-Bloom.',
  'Navia Cristallisation': 'Navia Crystallize', 'Navia consomme les fragments de Cristallisation.': 'Navia consumes Crystallize shards.',
  'Mono Géo': 'Mono Geo', 'Itto ou Chiori avec Gorou et une résonance Géo.': 'Itto or Chiori with Gorou and Geo resonance.',
  'Plongée Xianyun': 'Xianyun Plunge', 'Xiao enchaîne les attaques plongeantes grâce à Xianyun.': 'Xiao chains plunging attacks thanks to Xianyun.',
  'Électrocharge accessible': 'Accessible Electro-Charged', 'Beidou, Fischl et Xingqiu : simple, solide et avec des 4★.': 'Beidou, Fischl and Xingqiu: simple, solid and built with 4★ characters.',
  'Floraison accessible': 'Accessible Bloom', 'Floraison avec des personnages faciles à obtenir.': 'Bloom with easy-to-get characters.',

  // ---- plans.mjs
  'Annuel': 'Annual', 'Mensuel': 'Monthly', '14,99 €': '€14.99', '1,99 €': '€1.99', 'par an': 'per year', 'par mois': 'per month', '/an': '/year', '/mois': '/month',
  '1,25 € par mois': '€1.25 per month', 'Sans engagement': 'No commitment', '−37 %': '−37%',
  'Soit 1,25 € par mois : 37 % moins cher que le mensuel.': 'That is €1.25 a month: 37% cheaper than monthly.',
  'Sans engagement. Résiliable en deux clics.': 'No commitment. Cancel in two clicks.',
  'Synchronisation automatique des scans Kamera FR': 'Automatic syncing of your Kamera FR scans',
  'Inventaire conservé et corrigible sur le serveur': 'Inventory kept on the server, with manual corrections',
  'Équipes, rotations et estimations de dégâts': 'Teams, rotations and damage estimates',
  'Conseils de progression et matériaux à farmer': 'Progression tips and materials to farm',
  'Export de vos données au format GOOD, à tout moment': 'Export your data in GOOD format, any time',

  // ---- simulation.mjs (fixed)
  'Vérifiez la durée, le niveau, les résistances et le nombre de simulations.': 'Check the duration, level, resistances and number of simulations.',
  'Choisissez au moins un personnage.': 'Choose at least one character.',
  'La rotation doit contenir les actions uniquement ; utilisez les champs d’hypothèses pour la configuration.': 'The rotation must contain actions only; use the assumption fields for the setup.',

  // ---- customization.mjs / scan.mjs validation errors
  'Réglages invalides.': 'Invalid settings.', 'Pity : un nombre entre 0 et 89.': 'Pity: a number between 0 and 89.', 'Garantie invalide.': 'Invalid guarantee.', 'Mois invalide.': 'Invalid month.',
  'Date visée invalide.': 'Invalid target date.', 'Sources invalides.': 'Invalid sources.', 'Source inconnue.': 'Unknown source.', 'Source invalide.': 'Invalid source.',
  'Montant : entier entre 0 et 100 000.': 'Amount: a whole number between 0 and 100,000.', 'Priorités invalides.': 'Invalid priorities.', 'Aucun réglage reçu.': 'No setting received.',
  'Correction invalide.': 'Invalid correction.', 'Personnage absent de ce compte.': 'Character not found on this account.', 'Choisissez une pièce du catalogue.': 'Choose a piece from the catalogue.',
  'Rareté indisponible pour ce set.': 'Rarity not available for this set.', 'Niveau trop élevé pour cette rareté.': 'Level too high for this rarity.',
  'Statistique principale incompatible avec cette pièce.': 'Main stat not compatible with this piece.', 'Renseignez toutes les sous-statistiques de cette pièce.': 'Fill in all the substats of this piece.',
  'Sous-statistique incompatible ou valeur trop élevée.': 'Incompatible substat or value too high.', 'Objet source invalide.': 'Invalid source item.',
  'L’objet source a changé. Actualisez le compte.': 'The source item has changed. Refresh the account.',
  'Équipe invalide.': 'Invalid team.', 'Nom d’équipe : 1 à 60 caractères.': 'Team name: 1 to 60 characters.',
  'Choisissez de 1 à 4 personnages distincts de votre compte.': 'Choose 1 to 4 different characters from your account.',
  'Durée : 5 à 120 secondes.': 'Duration: 5 to 120 seconds.', 'Niveau ennemi invalide.': 'Invalid enemy level.', 'Résistance ennemie invalide.': 'Invalid enemy resistance.',
  'Nombre de simulations invalide.': 'Invalid number of simulations.', 'Rotation trop longue.': 'Rotation too long.',
  'Scan invalide.': 'Invalid scan.', 'Identifiant du scan invalide.': 'Invalid scan ID.', 'Date du scan invalide ou horloge du PC en avance.': 'Invalid scan date, or your PC clock is ahead.',
  'Choisissez un fichier d’inventaire .json exporté par Kamera FR ou un scanner compatible avec le format GOOD, et non son rapport de scan.': 'Choose an inventory .json file exported by Kamera FR or a GOOD-compatible scanner, not its scan report.',
  'Objet invalide.': 'Invalid item.', 'Personnage invalide.': 'Invalid character.', 'Aptitudes invalides.': 'Invalid talents.', 'Équipement associé invalide.': 'Invalid linked equipment.',
  'Niveau ou rareté invalide.': 'Invalid level or rarity.', 'Arme invalide.': 'Invalid weapon.', 'Artéfact invalide.': 'Invalid artifact.', 'Statistique principale invalide.': 'Invalid main stat.',
  'Statistiques secondaires invalides.': 'Invalid substats.', 'Statistiques secondaires en double.': 'Duplicate substats.', 'Personnages en double.': 'Duplicate characters.',
  'Matériaux invalides.': 'Invalid materials.', 'Quantité de matériau invalide.': 'Invalid material quantity.', 'Le scan ne contient aucune catégorie exploitable.': 'The scan contains no usable category.',
  'Rapport invalide.': 'Invalid report.',

  // ---- store.mjs / api.mjs: account, sync, customizations, billing, 2FA
  'Adresse e-mail invalide.': 'Invalid email address.', 'Pseudo : 3 à 32 lettres, chiffres, espaces ou tirets.': 'Username: 3 to 32 letters, digits, spaces or hyphens.',
  'Mot de passe : 8 à 128 caractères.': 'Password: 8 to 128 characters.', 'Ce pseudo est déjà utilisé.': 'This username is already taken.',
  'Cette adresse e-mail est déjà utilisée par un autre compte.': 'This email address is already used by another account.', 'Identifiants invalides.': 'Invalid credentials.',
  'Pseudo ou mot de passe incorrect.': 'Incorrect username or password.', 'Ce compte est suspendu. Écrivez-nous depuis la page Aide et contact.': 'This account is suspended. Write to us from the Help and contact page.',
  'Code ou nom du PC invalide.': 'Invalid code or PC name.', 'Code expiré ou déjà utilisé. Générez-en un nouveau sur le site.': 'Code expired or already used. Generate a new one on the website.',
  'Nom du PC invalide.': 'Invalid PC name.', 'Sujet : 3 à 120 caractères.': 'Subject: 3 to 120 characters.', 'Message : 10 à 5000 caractères.': 'Message: 10 to 5000 characters.',
  'Indiquez votre nom ou pseudo.': 'Enter your name or username.', 'Message : 1 à 5000 caractères.': 'Message: 1 to 5000 characters.', 'Statut inconnu.': 'Unknown status.',
  'Limite de corrections atteinte.': 'Correction limit reached.', 'Correction introuvable.': 'Correction not found.', 'Équipe introuvable.': 'Team not found.', '50 équipes maximum.': '50 teams maximum.',
  'Ce compte Genshin est déjà relié à un autre compte Genshin Tracker : votre essai gratuit a été arrêté. Choisissez une formule pour continuer.': 'This Genshin account is already linked to another Genshin Tracker account: your free trial has been stopped. Choose a plan to continue.',
  'Votre essai gratuit est terminé. Choisissez une formule pour continuer.': 'Your free trial has ended. Choose a plan to continue.',
  'Confirmez votre adresse e-mail (lien reçu à l’inscription, renvoyable depuis votre compte) pour utiliser l’essai gratuit.': 'Confirm your email address (link sent when you signed up, can be resent from your account) to use the free trial.',
  'Configurer PUBLIC_URL avant un accès distant.': 'Set PUBLIC_URL before allowing remote access.', 'Origine de requête refusée.': 'Request origin refused.', 'Origine de requête requise.': 'Request origin required.',
  'Connectez-vous pour accéder à votre compte.': 'Sign in to access your account.', 'Format JSON requis.': 'JSON format required.', 'Scan trop volumineux (16 Mo maximum).': 'Scan too large (16 MB maximum).',
  'JSON illisible.': 'Unreadable JSON.', 'Trop de tentatives. Réessayez dans dix minutes.': 'Too many attempts. Try again in ten minutes.',
  'Acceptez les conditions d’utilisation pour créer un compte.': 'Accept the terms of use to create an account.', 'Aucune adresse à confirmer.': 'No address to confirm.',
  'Lien expiré ou déjà utilisé. Refaites une demande.': 'Link expired or already used. Make a new request.', 'Le paiement n’est pas configuré sur ce serveur.': 'Payment is not set up on this server.',
  'Formule inconnue.': 'Unknown plan.', 'Vous êtes déjà abonné. Gérez votre formule depuis votre compte.': 'You are already subscribed. Manage your plan from your account.',
  'Session de paiement invalide.': 'Invalid payment session.', 'Session de paiement introuvable.': 'Payment session not found.', 'Aucun abonnement en cours à résilier.': 'No active subscription to cancel.',
  'Aucun abonnement à gérer pour ce compte.': 'No subscription to manage for this account.', 'Route introuvable.': 'Route not found.', 'Appareil non associé ou accès révoqué.': 'Device not paired or access revoked.',
  'Événements invalides.': 'Invalid events.', 'Demande introuvable.': 'Request not found.', 'La double authentification est déjà active sur ce compte.': 'Two-factor authentication is already enabled on this account.',
  'Code incorrect ou déjà utilisé. Attendez le suivant et réessayez.': 'Incorrect or already used code. Wait for the next one and try again.',
  'Entrez le code de votre application d’authentification.': 'Enter the code from your authenticator app.', 'Activez la double authentification pour ouvrir cette page.': 'Enable two-factor authentication to open this page.',
  'Erreur interne. Vos données précédentes sont conservées.': 'Internal error. Your previous data is kept.',
  'Le paquet Windows n’est pas disponible sur ce serveur.': 'The Windows package is not available on this server.', 'Connexion annulée.': 'Sign-in cancelled.',
};

const patterns = [];
const add = (fr, en) => patterns.push([fr, en]);

// ---- percentages written by advice.mjs (pct): 0 % … 100 %
for (let n = 0; n <= 100; n++) exact[`${n} %`] = `${n}%`;

// ---- advice.mjs
add('{a} moras sur {b} conseillés. Dépensez de la résine aux Fleurs de richesse (Flux de mora).', '{a} Mora out of the {b} recommended. Spend resin on Blossoms of Wealth (Mora Ley Line Outcrops).');
add('{n} vœu sur les bannières événement', '{n} wish on the event banners');
add('{n} vœux sur les bannières événement', '{n} wishes on the event banners');
for (const [fr, en] of [['Pierre', 'Fate'], ['Pierres', 'Fates']]) {
  add(`{p} primogemmes (160 par vœu) + {f} ${fr} de la fatalité. 90 vœux garantissent un 5★, 180 celui de la bannière. Indiquez votre pity dans la prévision de primogemmes pour voir vos chances.`,
    `{p} Primogems (160 per wish) + {f} Intertwined ${en}. 90 wishes guarantee a 5★, 180 the featured one. Enter your pity in the Primogem forecast to see your odds.`);
  add(`{o} Astrions libres → {f} ${fr} de la fatalité`, `{o} Masterless Stardust → {f} Intertwined ${en}`);
  add(`{o} Astéries libres → {f} ${fr} de la fatalité`, `{o} Masterless Starglitter → {f} Intertwined ${en}`);
}
add('{a} · {b}. Stock remis à zéro chaque 1er du mois.', '{a} · {b}. Stock resets on the 1st of every month.');
add('{a}. Stock remis à zéro chaque 1er du mois.', '{a}. Stock resets on the 1st of every month.');
// wish tip once the pity is known: state + odds + worst case, glued together by the lib.
for (const soft of [true, false]) for (const g of [false, true]) for (const odds of ['none', 'many', 'one']) for (const plural of [false, true]) {
  const state = [`Pity {p}${soft ? ' (pity douce)' : ''}, ${g ? 'prochain 5★ garanti' : '50/50 en jeu'}.`, `Pity {p}${soft ? ' (soft pity)' : ''}, ${g ? 'next 5★ guaranteed' : '50/50 still on'}.`];
  const o = odds === 'none' ? ['', ''] : [` Avec ${odds === 'many' ? 'vos {w} vœux' : 'votre vœu'} : {a} de chance d’un 5★${g ? '' : ', {f} pour celui de la bannière'}.`,
    ` With ${odds === 'many' ? 'your {w} wishes' : 'your wish'}: {a} chance of a 5★${g ? '' : ', {f} for the featured one'}.`];
  const w = g ? [` Au pire encore {l} vœu${plural ? 'x' : ''} pour le 5★ de la bannière.`, ` At worst, {l} more wish${plural ? 'es' : ''} for the featured 5★.`]
    : [` Au pire encore {l} vœu${plural ? 'x' : ''} pour un 5★, {b} pour celui de la bannière.`, ` At worst, {l} more wish${plural ? 'es' : ''} for a 5★, {b} for the featured one.`];
  add(state[0] + o[0] + w[0], state[1] + o[1] + w[1]);
}

// ---- planner.mjs: upgrade guide
add('Élever au-delà du niveau {cap}', 'Ascend past level {cap}');
add('Monter au niveau {cap}', 'Level up to {cap}');
const book = ['Livres : {d}, {days}', 'Books: {d}, {days}'], open = [' — ouvert aujourd’hui.', ' — open today.'];
add(`Actuellement {t}. Ce sont généralement les plus rentables ; l’attaque normale dépend du personnage. ${book[0]}${open[0]}`, `Currently {t}. These are usually the most worthwhile; the normal attack depends on the character. ${book[1]}${open[1]}`);
add(`Actuellement {t}. Ce sont généralement les plus rentables ; l’attaque normale dépend du personnage. ${book[0]}.`, `Currently {t}. These are usually the most worthwhile; the normal attack depends on the character. ${book[1]}.`);
add('Actuellement {t}. Ce sont généralement les plus rentables ; l’attaque normale dépend du personnage.', 'Currently {t}. These are usually the most worthwhile; the normal attack depends on the character.');
add('Équiper {n} pièce(s) manquante(s)', 'Equip {n} missing piece(s)');
add('Renforcer {n} pièce(s)', 'Upgrade {n} piece(s)');
add('{list}. La statistique principale grimpe à chaque niveau.', '{list}. The main stat rises with every level.');
add('Visez 4 pièces d’un même set, ou au moins deux bonus 2 pièces. Set principal : {s}.', 'Aim for 4 pieces from the same set, or at least two 2-piece bonuses. Main set: {s}.');
add('≈ {a} % / {b} % (hors arme et passifs). Visez un ratio proche de 1:2, par exemple avec une couronne Taux CRIT.', '≈ {a}% / {b}% (excluding weapon and passives). Aim for a ratio close to 1:2, for example with a CRIT Rate Circlet.');
add('≈ {a} % / {b} % (hors arme et passifs). Visez un ratio proche de 1:2, par exemple avec une couronne DGT CRIT.', '≈ {a}% / {b}% (excluding weapon and passives). Aim for a ratio close to 1:2, for example with a CRIT DMG Circlet.');
add('sands en {s}.', 'Sands with {s}.');
add('circlet en {s}.', 'Circlet with {s}.');
add('{n} (CV {cv}). Donjon : {d}.', '{n} (CV {cv}). Domain: {d}.');
add('{n} (CV {cv}).', '{n} (CV {cv}).');
add('Monter {w} (niveau {n})', 'Level up {w} (level {n})');
for (const [fr, en] of [[` Matériaux : {d}, {days}${open[0]}`, ` Materials: {d}, {days}${open[1]}`], [' Matériaux : {d}, {days}.', ' Materials: {d}, {days}.']])
  add('L’ATQ de base de l’arme compte beaucoup.' + fr, 'The weapon’s base ATK matters a lot.' + en);
// farm estimates (planner.mjs)
add('Boss hebdomadaire : {s}', 'Weekly Boss: {s}');
add('Boss : {s}', 'Boss: {s}');
add('Ennemis : {s}', 'Enemies: {s}');

// ---- insights.mjs: progression tips
add('Niveau {l} mais meilleure aptitude au niveau {t} : ses aptitudes sont en retard.', 'Level {l} but best talent at level {t}: its talents are lagging behind.');
add('{n} emplacement(s) d’artéfact non identifié(s) sur un personnage niveau {l}.', '{n} artifact slot(s) not identified on a level {l} character.');
add('{n} artéfact(s) 5★ équipé(s) sous +16 à monter.', '{n} equipped 5★ artifact(s) below +16 to upgrade.');
add('Bloqué au niveau {l} : prochaine élévation disponible.', 'Stuck at level {l}: next ascension available.');

// ---- team.mjs: analysis
add('Équipe incomplète : {n}/4. Les résonances élémentaires demandent 4 membres.', 'Incomplete team: {n}/4. Elemental resonances need 4 members.');
// full resonance texts: exact keys (one or two of them, in any order) so the short-name patterns of teamSummary never catch them
{ const full = Object.entries(exact).filter(([fr]) => / : /.test(fr) && /^(Fervent Flammes|Cœur d’eau|Glace pénétrante|Électricité surchargée|Vent porteur|Roc inébranlable|Vigueur luxuriante) : /.test(fr));
  for (const [a, x] of full) { exact['Résonance : ' + a] = 'Resonance: ' + x; for (const [b, y] of full) if (a !== b) exact[`Résonance : ${a} · ${b}`] = `Resonance: ${x} · ${y}`; } }
for (let n = 1; n <= 8; n++) { const ph = Array.from({ length: n }, (_, i) => `{r${i}}`).join(', '); add(`Réactions possibles : ${ph}.`, `Possible reactions: ${ph}.`); }
for (let n = 1; n <= 4; n++) { const ph = Array.from({ length: n }, (_, i) => `{s${i}}`).join(', '); add(`Survie assurée par ${ph}.`, `Survivability covered by ${ph}.`); }
add('{n} : artéfacts solides (CV {cv}).', '{n}: solid artifacts (CV {cv}).');
for (let n = 2; n <= 4; n++) { const ph = Array.from({ length: n }, (_, i) => `{w${i}}`); const j = (sep, last) => ph.slice(0, -1).join(sep) + last + ph.at(-1);
  add(`{set} 4 pièces porté par ${j(' et ', ' et ')} : le bonus d’équipe ne se cumule pas.`, `{set} 4-piece worn by ${j(' and ', ' and ')}: the team bonus does not stack.`); }
// per-member issues: any subset of [level, weapon, artifacts, talents], joined by ', '
{ const parts = [[['niveau {lv} (visez 80+)', 'level {lv} (aim for 80+)']], [['aucune arme identifiée', 'no weapon identified'], ['{w} niveau {wl}', '{w} level {wl}']],
    [['{k} artéfact(s) non identifié(s)', '{k} artifact(s) not identified']], [['aptitudes basses ({ta}/{ts}/{tb})', 'low talents ({ta}/{ts}/{tb})']]];
  const walk = (i, fr, en) => { if (i === parts.length) { if (fr.length) add(`{name} : ${fr.join(', ')}.`, `{name}: ${en.join(', ')}.`); return; }
    walk(i + 1, fr, en); for (const [f, e] of parts[i]) walk(i + 1, [...fr, f], [...en, e]); };
  walk(0, [], []); }
// ---- team.mjs: teamSummary, e.g. "Résonance : Pyro · Réactions : Fonte, Gel · Survie : Bennett"
{ const list = (p, n) => Array.from({ length: n }, (_, i) => `{${p}${i}}`).join(', ');
  for (let res = 0; res <= 1; res++) for (let rea = 0; rea <= 8; rea++) for (let sur = 0; sur <= 4; sur++) { if (!res && !rea && !sur) continue;
    const seg = (a, b, c, sp = ' ') => [res && `${a}${sp}: ${list('x', res)}`, rea && `${b}${sp}: ${list('y', rea)}`, sur && `${c}${sp}: ${list('z', sur)}`].filter(Boolean).join(' · ');
    add(seg('Résonance', 'Réactions', 'Survie'), seg('Resonance', 'Reactions', 'Support', '')); }
  // two resonances are listed with ', ' too (Résonance : A, B)
  for (let rea = 0; rea <= 8; rea++) for (let sur = 0; sur <= 4; sur++) { const seg = (a, b, c, sp = ' ') => [`${a}${sp}: {x0}, {x1}`, rea && `${b}${sp}: ${list('y', rea)}`, sur && `${c}${sp}: ${list('z', sur)}`].filter(Boolean).join(' · ');
    add(seg('Résonance', 'Réactions', 'Survie'), seg('Resonance', 'Reactions', 'Support', '')); } }

// ---- recommend.mjs
add('L’archétype « {a} » prévoit {c} à cette place, et vous l’avez.', 'The “{a}” archetype plans {c} for this spot, and you own them.');

// ---- simulation.mjs
add('{n} : personnage non pris en charge par ce moteur.', '{n}: character not supported by this engine.');
add('{n} : identifiez une seule arme.', '{n}: identify exactly one weapon.');
add('{n} : complétez les cinq artéfacts et résolvez les associations multiples.', '{n}: complete all five artifacts and resolve multiple matches.');
add('{n} : arme absente ou non prise en charge.', '{n}: weapon missing or not supported.');
add('{n} : niveau ou ascension non pris en charge.', '{n}: level or ascension not supported.');
add('{n} : des sous-statistiques d’artéfact manquent.', '{n}: some artifact substats are missing.');
add('{n} : vérifiez les statistiques d’artéfact incohérentes avant de simuler.', '{n}: check the inconsistent artifact stats before simulating.');
add('{n} : valeur principale d’artéfact inconnue.', '{n}: unknown artifact main stat value.');
add('{n} : bonus du set {s} non pris en charge.', '{n}: {s} set bonus not supported.');

// ---- scan.mjs / store.mjs / api.mjs templates
add('Liste {c} invalide.', 'Invalid {c} list.');
add('Artéfact #{n} exclu : {m}', 'Artifact #{n} excluded: {m}');
add('Votre abonnement n’a pas pu être résilié, le compte n’a pas été supprimé. Réessayez plus tard ou écrivez à {mail}.', 'Your subscription could not be cancelled, so the account was not deleted. Try again later or write to {mail}.');
add('Ce compte Genshin (UID {uid}) est déjà relié à un autre compte Genshin Tracker : l’essai gratuit n’est accordé qu’une fois par compte Genshin. Connectez-vous à votre premier compte, ou choisissez une formule pour continuer ici.',
  'This Genshin account (UID {uid}) is already linked to another Genshin Tracker account: the free trial is only granted once per Genshin account. Sign in to your first account, or choose a plan to continue here.');

// Most specific first: most placeholders, then most fixed text.
const count = ([fr]) => (fr.match(/\{\w+\}/g) ?? []).length;
export default Object.assign(exact, Object.fromEntries([...patterns].sort((a, b) => count(b) - count(a) || b[0].length - a[0].length)));
