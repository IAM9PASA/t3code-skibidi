// Updates the running app through its own update bridge. Needs --remote-debugging-port=9333.
const expected = process.argv[2];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function evaluate(expression) {
  const targets = await (await fetch("http://127.0.0.1:9333/json")).json();
  for (const target of targets.filter(({ type }) => type === "page")) {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
    });
    const reply = new Promise((resolve) => {
      socket.onmessage = ({ data }) => resolve(JSON.parse(data));
      socket.onclose = () => resolve({ closed: true });
    });
    socket.send(
      JSON.stringify({
        id: 1,
        method: "Runtime.evaluate",
        params: {
          expression: `window.desktopBridge ? ${expression} : null`,
          awaitPromise: true,
          returnByValue: true,
        },
      }),
    );
    const message = await reply;
    socket.close();
    if (message.closed) return "closed";
    if (message.result?.exceptionDetails) throw new Error(JSON.stringify(message.result));
    if (message.result?.result?.value) return message.result.result.value;
  }
  return null;
}

async function until(label, step, seconds) {
  const deadline = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await step();
      if (last?.done) return last.value;
    } catch (error) {
      last = error;
    }
    await sleep(2000);
  }
  throw new Error(`${label} timed out. Last: ${last?.stack ?? JSON.stringify(last)}`);
}

const state = () => evaluate("window.desktopBridge.getUpdateState()");
await until("Starting", async () => ({ done: (await state()) !== null }), 90);
const offered = await until(
  "Finding the update",
  async () => {
    const value = await state();
    if (value.availableVersion === expected) return { done: true, value };
    await evaluate("window.desktopBridge.checkForUpdate()");
    return value;
  },
  90,
);
console.log("Offered:", offered.status, offered.availableVersion);
const started = Date.now();
if (offered.status === "available") await evaluate("window.desktopBridge.downloadUpdate()");
await until(
  "Downloading",
  async () => {
    const value = await state();
    return { done: value.status === "downloaded", value };
  },
  240,
);
console.log(`Downloaded in ${Math.round((Date.now() - started) / 1000)} s`);
console.log("Install:", JSON.stringify(await evaluate("window.desktopBridge.installUpdate()")));
