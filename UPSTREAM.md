# Provenance

Origines des composants et versions de départ. Les mentions de versions ci-dessous sont historiques ; le [README](README.md) décrit le projet actuel.

- Inventory Kamera : https://github.com/Andrewthe13th/Inventory_Kamera
- Commit de départ : `01e08c0527149ef40083608f50f16a2963293285`.
- Code importé dans `InventoryKamera-FR/` ; auteur et licence MIT d'origine conservés.
- Adaptations locales françaises : 15 novembre 2026, version 0.1.0 expérimentale.
- genshin-db : https://github.com/theBowja/genshin-db ; commit `8fe27b7425891d567ec8b7378fb8d59aa913cce4` (Genshin 7.3) ; données FR/EN appariées par identifiant.
- OCR : Tesseract, modèles préentraînés fra/eng de tessdata_fast, téléchargés le 15 novembre 2026. Empreintes exactes dans le paquet.
- Les rapports de cadrage restent dans `reports/`.

- Version 0.2.2 : site Node/SQLite, synchronisation par appareil, interface WinForms revue et direction UI/UX Pro Max. Aucun hébergement de production configuré.

- Version 0.3.0 : connexion directe au compte du tracker avec clé Windows persistante, lecture du compte distant, bilans par catégorie et journal des étapes. Site 0.4.0 avec diagnostics d’import et remplacement manuel explicite.
- gcsim : https://github.com/genshinsim/gcsim ; v2.50.0, commit `b107b5dc5cb88977bed5270e5d83e64934730d4d`, compilé sans modification en WebAssembly (Go 1.27.4). AGPL-3.0 depuis le 19/09/2026 ; v2.47.2 et antérieures sous MIT (notice conservée).
