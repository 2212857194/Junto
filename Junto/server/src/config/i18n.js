import path from "path";
import { fileURLToPath } from "url";
import i18n from "i18n";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

i18n.configure({
  locales: ["en", "ar"],
  defaultLocale: "en",
  directory: path.join(__dirname, "..", "..", "locales"),
  cookie: "lang",
  objectNotation: true,
  autoReload: false,
  updateFiles: false,
  syncFiles: false,
});

export default i18n;
