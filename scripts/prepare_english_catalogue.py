"""Génère web/public/assets/catalogue.en.json : le catalogue français avec les noms et effets anglais de genshin-db.
Les champs element et weapon restent en français : le code s'en sert comme identifiants, l'interface les traduit.
Usage : python3 scripts/prepare_english_catalogue.py /chemin/vers/genshin-db"""
import importlib.util
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('reference', root / 'scripts/prepare_french_data.py')
ref = importlib.util.module_from_spec(spec); spec.loader.exec_module(ref)
source, assets = Path(sys.argv[1]) / 'src/data/English', root / 'web/public/assets'
catalog = json.loads((assets / 'catalogue.json').read_text())
for category, rows in catalog.items():
    english = {ref.good(e['name']): e for e in (json.loads(f.read_text()) for f in sorted((source / category).glob('*.json')))}
    for key, row in rows.items():
        en = english.get(key)
        if not en:
            continue  # entrée ajoutée à la main (voyageurs par élément) : traitée plus bas
        row['name'] = en['name']
        if category == 'artifacts':
            row['effect2Pc'], row['effect4Pc'] = en.get('effect2Pc', row['effect2Pc']), en.get('effect4Pc', row['effect4Pc'])
            for slot, piece in row.get('pieces', {}).items():
                piece['name'] = en.get(slot, {}).get('name', piece['name'])
for key, row in catalog['characters'].items():
    if key.startswith('Traveler') and row['name'].startswith('Voyageur'):
        row['name'] = row['name'].replace('Voyageur', 'Traveler')
(assets / 'catalogue.en.json').write_text(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')))
print('catalogue.en.json :', sum(len(v) for v in catalog.values()), 'entrées')
