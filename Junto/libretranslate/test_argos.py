# Small diagnostic script to inspect installed Argos Translate languages and run sample translations
import argostranslate.translate as at


def main():
    try:
        langs = at.get_installed_languages()
        print("Installed languages and available translations:")
        for l in langs:
            targets = [t.to_language.code for t in l.translations]
            print(f" - {l.code} -> {targets}")

        sample = "اختبار النظام"
        print("\nAttempting sample translations:")
        for l in langs:
            for t in l.translations:
                try:
                    print(
                        f"[{l.code} -> {t.to_language.code}] ->",
                        repr(t.translate(sample)),
                    )
                except Exception as e:
                    print(f"[{l.code} -> {t.to_language.code}] ERROR:", e)
    except Exception as e:
        print("Failed to inspect Argos languages:", e)


if __name__ == "__main__":
    main()
