const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { scanFile } = require("../../helpers/clamav");

/** A stand-in for clamd that reads the INSTREAM protocol and answers like it. */
const startClamd = (answer) =>
  new Promise((resolve) => {
    const received = [];
    const server = net.createServer((socket) => {
      let buffer = Buffer.alloc(0);
      let started = false;
      socket.on("error", () => {});
      socket.on("data", (data) => {
        buffer = Buffer.concat([buffer, data]);
        if (!started) {
          if (buffer.length < 10) return;
          expect(buffer.subarray(0, 10).toString()).toBe("zINSTREAM\0");
          buffer = buffer.subarray(10);
          started = true;
        }
        while (buffer.length >= 4) {
          const size = buffer.readUInt32BE(0);
          if (size === 0) return void socket.end(answer);
          if (buffer.length < 4 + size) return;
          received.push(buffer.subarray(4, 4 + size));
          buffer = buffer.subarray(4 + size);
        }
      });
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, received }));
  });

describe("ClamAV client", () => {
  const filePath = path.join(os.tmpdir(), `clamav-${process.pid}.bin`);
  const content = Buffer.alloc(300 * 1024, "a");
  let running;

  const scanWith = async (answer) => {
    running = await startClamd(answer);
    process.env.CLAMAV_HOST = "127.0.0.1";
    process.env.CLAMAV_PORT = String(running.server.address().port);
    return scanFile(filePath);
  };

  beforeAll(() => fs.writeFileSync(filePath, content));
  afterAll(() => fs.rmSync(filePath, { force: true }));
  afterEach(() => {
    running?.server.close();
    delete process.env.CLAMAV_HOST;
    delete process.env.CLAMAV_PORT;
  });

  it("sends the whole file and reads a clean answer", async () => {
    expect(await scanWith("stream: OK\0")).toBe("clean");
    expect(Buffer.concat(running.received).equals(content)).toBe(true);
  });

  it("reports a virus", async () => {
    expect(await scanWith("stream: Eicar-Test-Signature FOUND\0")).toBe("infected");
  });

  it("never takes an error or silence for a clean file", async () => {
    await expect(scanWith("INSTREAM size limit exceeded. ERROR\0")).rejects.toThrow("size limit");
    await expect(scanWith("")).rejects.toThrow("closed the connection");
  });

  it("fails when the scanner isn't there", async () => {
    process.env.CLAMAV_HOST = "127.0.0.1";
    process.env.CLAMAV_PORT = "1";
    await expect(scanFile(filePath)).rejects.toThrow();
  });
});
