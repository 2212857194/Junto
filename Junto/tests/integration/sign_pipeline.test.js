import assert from "assert";
import { AIService } from "../../server/src/services/ai/AIService.js";

describe("Sign pipeline integration", function () {
  this.timeout(10000);

  it("classifies a synthetic open-hand landmark set", async () => {
    // synthetic landmarks: wrist at 0,0 and tips far away to simulate open hand
    const landmarks = Array(21)
      .fill(0)
      .map((_, i) => ({ x: 0, y: 0, z: 0 }));

    landmarks[0] = { x: 0.5, y: 0.5, z: 0 };
    landmarks[8] = { x: 0.2, y: 0.2, z: 0 };
    landmarks[12] = { x: 0.1, y: 0.1, z: 0 };
    landmarks[16] = { x: 0.0, y: 0.1, z: 0 };
    landmarks[20] = { x: -0.1, y: 0.05, z: 0 };

    const res = await AIService.prototype.classifySign.call(
      new AIService(),
      landmarks,
      {
        roomId: null,
        userId: null,
      }
    );

    assert.ok(
      res && typeof res === "object",
      "Expected classification result object"
    );
    // We allow null label but confidence must be a number
    assert.strictEqual(typeof res.confidence, "number");
  });
});
