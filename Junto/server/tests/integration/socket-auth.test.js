import assert from "assert";
import io from "socket.io-client";

describe("integration: socket auth enforcement", function () {
  this.timeout(5000);

  if (process.env.INTEGRATION_TESTS !== "1") {
    it("skipped (set INTEGRATION_TESTS=1 to enable)", function () {
      this.skip();
    });
    return;
  }

  it("should reject unauthenticated socket connection with connect_error", (done) => {
    const socket = io("http://localhost:3000", {
      transports: ["websocket"],
      reconnection: false,
    });

    socket.on("connect_error", (err) => {
      try {
        assert(err && /Unauthorized/.test(err.message));
        socket.close();
        done();
      } catch (e) {
        socket.close();
        done(e);
      }
    });

    // fallback timeout
    setTimeout(() => {
      try {
        socket.close();
        done(new Error("connect_error not received in time"));
      } catch (e) {
        done(e);
      }
    }, 3000);
  });
});
