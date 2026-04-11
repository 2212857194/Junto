#!/usr/bin/env python
# -*- coding: utf-8 -*-
import sys
import json

try:
    import argostranslate.translate as at
    import argostranslate.package as ap
except Exception:
    at = None


def find_lang(languages, code):
    if not code:
        return None
    code = code.split("-")[0].lower()
    for l in languages:
        if getattr(l, "code", "").lower() == code:
            return l
    # fallback: try startswith
    for l in languages:
        if getattr(l, "code", "").lower().startswith(code):
            return l
    return None


def main():
    try:
        data = json.load(sys.stdin)
    except Exception:
        data = {}

    text = data.get("text", "") if isinstance(data, dict) else ""
    source = data.get("source", None)
    target = data.get("target", None)

    translated = text

    try:
        if at:
            langs = at.get_installed_languages()
            to_lang = find_lang(langs, target) if target else None
            from_lang = None
            if source and source != "auto":
                from_lang = find_lang(langs, source)

            # If we have explicit from->to
            if from_lang and to_lang:
                try:
                    trans = from_lang.get_translation(to_lang)
                    maybe = trans.translate(text)
                    if isinstance(maybe, str) and maybe:
                        translated = maybe
                        raise StopIteration
                except StopIteration:
                    pass
                except Exception:
                    pass

            # If source is auto or above failed, try to find any language that can translate to target
            if (not from_lang) and to_lang:
                for fl in langs:
                    try:
                        tr = fl.get_translation(to_lang)
                        maybe = tr.translate(text)
                        if isinstance(maybe, str) and maybe:
                            translated = maybe
                            break
                    except Exception:
                        continue

            # If no target provided, try best-effort: find any translation for common pairs
            if not to_lang:
                # try en->ar and ar->en pairs
                codes = ["en", "ar"]
                for a in codes:
                    for b in codes:
                        if a == b:
                            continue
                        la = find_lang(langs, a)
                        lb = find_lang(langs, b)
                        if not la or not lb:
                            continue
                        try:
                            tr = la.get_translation(lb)
                            maybe = tr.translate(text)
                            if isinstance(maybe, str) and maybe:
                                translated = maybe
                                raise StopIteration
                        except StopIteration:
                            break
                        except Exception:
                            continue
    except Exception:
        # any error, keep translated as original
        translated = text

    # Always output JSON with translated field and no extra logging
    # include both keys for compatibility with different consumers
    out = {"translated_text": translated, "translated": translated}
    try:
        raw = json.dumps(out, ensure_ascii=False)
        # write UTF-8 bytes explicitly and flush to avoid platform encoding issues
        sys.stdout.buffer.write(raw.encode("utf-8") + b"\n")
        sys.stdout.buffer.flush()
    except Exception:
        try:
            # fallback to text write
            sys.stdout.write(json.dumps(out, ensure_ascii=False))
        except Exception:
            pass


if __name__ == "__main__":
    main()
