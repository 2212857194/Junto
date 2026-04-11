#!/usr/bin/env python
"""Inspect installed Argos Translate packages and language object shapes.
Run from project root:
  python ./libretranslate/test_argos_inspect.py
"""
import json
import traceback


def safe_str(x):
    try:
        return str(x)
    except Exception:
        return repr(x)


out = {"packages": None, "languages": []}

try:
    import argostranslate.package as ap

    pkgs = ap.get_installed_packages()
    out["packages"] = [
        {
            "name": safe_str(p.name if hasattr(p, "name") else p),
            "path": safe_str(getattr(p, "path", None)),
            "version": safe_str(getattr(p, "version", None)),
        }
        for p in pkgs
    ]
except Exception as e:
    out["packages_error"] = safe_str(e)

try:
    import argostranslate.translate as at

    langs = at.get_installed_languages()
    for i, l in enumerate(langs):
        info = {"index": i}
        try:
            info["repr"] = safe_str(repr(l))
        except Exception:
            info["repr_error"] = traceback.format_exc()

        # basic attrs
        for a in ("code", "name", "english_name", "display_name"):
            try:
                info[a] = safe_str(getattr(l, a))
            except Exception:
                info[f"{a}_error"] = True

        # list public attributes and whether callable
        try:
            public = [x for x in dir(l) if not x.startswith("_")]
            attrs = {}
            for a in public:
                try:
                    v = getattr(l, a)
                    attrs[a] = {"callable": callable(v), "type": safe_str(type(v))}
                except Exception as e:
                    attrs[a] = {"error": safe_str(e)}
            info["attributes"] = attrs
        except Exception as e:
            info["attributes_error"] = safe_str(e)

        out["languages"].append(info)
except Exception as e:
    out["languages_error"] = safe_str(e)

print(json.dumps(out, ensure_ascii=False, indent=2))
