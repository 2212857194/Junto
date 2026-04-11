import argostranslate.package
import os

# مسار مجلد النماذج
models_dir = r"D:\Junto-project\Junto\libretranslate\models"
models = ["translate-ar_en-1_0.argosmodel", "translate-en_ar-1_0.argosmodel"]

for model in models:
    full_path = os.path.join(models_dir, model)
    if os.path.exists(full_path):
        argostranslate.package.install_from_path(full_path)
        print(f"✅ Installed: {model}")
    else:
        print(f"❌ File not found: {full_path}")
