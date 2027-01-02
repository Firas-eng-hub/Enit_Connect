const fs = require("fs");
const net = require("net");

const CHUNK_BYTES = 64 * 1024;
const TIMEOUT_MS = 60 * 1000;

/**
 * Ask a ClamAV server (clamd, env CLAMAV_HOST and CLAMAV_PORT) about a file. The bytes are sent
 * over the connection (INSTREAM), so it needs no access to the uploads folder.
 * Resolves to "clean" or "infected"; rejects when there is no clear answer.
 */
const scanFile = (filePath) =>
  new Promise((resolve, reject) => {
    const socket = net.connect({ host: process.env.CLAMAV_HOST, port: Number(process.env.CLAMAV_PORT || 3310) });
    const file = fs.createReadStream(filePath, { highWaterMark: CHUNK_BYTES });
    let answer = "";
    const fail = (err) => {
      file.destroy();
      socket.destroy();
      reject(err);
    };

    socket.setTimeout(TIMEOUT_MS, () => fail(new Error("The virus scanner didn't answer in time.")));
    socket.on("error", fail);
    file.on("error", fail);
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      file.on("data", (chunk) => {
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        socket.write(size);
        if (!socket.write(chunk)) {
          file.pause();
          socket.once("drain", () => file.resume());
        }
      });
      file.on("end", () => socket.write(Buffer.alloc(4))); // an empty chunk ends the stream
    });
    socket.on("data", (data) => {
      answer += data.toString("utf8");
    });
    socket.on("close", () => {
      const text = answer.replace(/\0/g, "").trim();
      if (/: OK$/.test(text)) resolve("clean");
      else if (/ FOUND$/.test(text)) resolve("infected");
      else reject(new Error(text || "The virus scanner closed the connection."));
    });
  });

module.exports = { scanFile };
