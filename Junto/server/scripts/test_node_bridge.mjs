import translate from "../src/services/ai/translate.js";

(async function () {
  try {
    const res = await translate("اختبار", "ar", "en");
    console.log("BRIDGE_OUTPUT:", res);
  } catch (e) {
    console.error("BRIDGE_ERROR", e && e.message);
  }
})();
