# Debug script to inspect Argos Translate translation outputs
# Usage: python test_argos_translate_debug.py

import argostranslate.translate as at

text = "اختبار النظام"
print("Loaded argostranslate version and languages")
langs = at.get_installed_languages()
for i, l in enumerate(langs):
    print(f'[{i}] code={getattr(l, "code", None)} name={getattr(l, "name", None)}')
    # show translations_to codes
    try:
        codes = [t.to_language.code for t in getattr(l, "translations_to", [])]
        print("   translations_to ->", codes)
    except Exception as e:
        print("   translations_to error", e)

# Find ar and en
from_lang = next((l for l in langs if getattr(l, "code", None) == "ar"), None)
to_lang = next((l for l in langs if getattr(l, "code", None) == "en"), None)
print("\nfrom_lang", from_lang)
print("to_lang", to_lang)
if not from_lang or not to_lang:
    print("Required languages not found, aborting")
    raise SystemExit(1)

print("\nAttempting translation via get_translation")
try:
    tr = from_lang.get_translation(to_lang)
    out = tr.translate(text)
    print("translate() returned type:", type(out))
    print("repr(out):", repr(out)[:1000])
    print("len:", len(out))
    print("first 60 char codes:", [ord(c) for c in out[:60]])
except Exception as e:
    print("Translation call failed:", e)

print("\nAttempting reverse (en->ar)")
try:
    tr2 = to_lang.get_translation(from_lang)
    out2 = tr2.translate("test")
    print("en->ar repr:", repr(out2))
except Exception as e:
    print("Reverse translation failed:", e)
