import { spawn } from "node:child_process";
import { mkdtempDisposable, readFile } from "node:fs/promises";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const chromeBin = process.env.CHROME_BIN;
if (!chromeBin) throw new Error("Set CHROME_BIN to the path to Chrome or Chromium.");
await using profile = await mkdtempDisposable(join(tmpdir(), "quipu-browser-"));
const chrome = spawn(
  chromeBin,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile.path,
    "--no-first-run",
    "--disable-background-networking",
    "--enable-unsafe-swiftshader",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--window-size=1400,900",
    "about:blank",
  ],
  { windowsHide: true, stdio: "ignore" },
);
const exited = once(chrome, "close");
let socket;
async function until(read, name, seconds = 18) {
  for (let i = 0; i < seconds * 5; i++) {
    const value = await read().catch(() => null);
    if (value) return value;
    await delay(200);
  }
  throw Error("Timed out: " + name);
}
try {
  const port = await until(
    async () => (await readFile(join(profile.path, "DevToolsActivePort"), "utf8")).split("\n")[0],
    "Chrome",
  );
  const pages = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
  socket = new WebSocket(pages.find((p) => p.type === "page").webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  let id = 0;
  const pending = new Map();
  const exceptions = [];
  const loads = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const cb = pending.get(message.id);
      if (cb) {
        pending.delete(message.id);
        cb(message);
      }
    }
    if (message.method === "Runtime.exceptionThrown")
      exceptions.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === "Network.responseReceived") {
      const { url, status, mimeType } = message.params.response;
      if (url.startsWith("http://127.0.0.1:5173/")) loads.set(url, { status, mimeType });
    }
  };
  function send(method, params = {}) {
    return new Promise((done, fail) => {
      const current = ++id;
      pending.set(current, (message) => (message.error ? fail(message.error) : done(message.result)));
      socket.send(JSON.stringify({ id: current, method, params }));
    });
  }
  async function page(expression) {
    const response = await send("Runtime.evaluate", { expression, returnByValue: true });
    if (response.exceptionDetails) throw Error(response.exceptionDetails.text);
    return response.result.value;
  }
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Page.navigate", { url: "http://127.0.0.1:5173/#/QU0124_KH0127" });
  const group = await until(
    () =>
      page(`(() => {
    const button = document.querySelector('.hud-groups button[title^="Catalog group 1002199 "]');
    if (!button) return null;
    if (button.getAttribute('aria-pressed') !== 'true') { button.click(); return null; }
    return button.innerText.trim();
  })()`),
    "KH0127 group G8",
  );
  await until(
    () =>
      page(`(() => {
    const button = [...document.querySelectorAll('.similar-panel button')].find(b => b.textContent.includes('Compare side by side'));
    if (!button) return null;
    button.click();
    return true;
  })()`),
    "cross-quipu comparison button",
    30,
  );
  const pair = await until(
    () =>
      page(
        `[...document.querySelectorAll('.cmp [role="table"], .cmp canvas')].length >= 3 && [...document.querySelectorAll('.cmp h3')].map(h => h.textContent.trim()).join(' vs ') `,
      ),
    "side-by-side canvases and values",
  );
  console.log("KH0127:", group, "| comparison:", pair);
  await page(
    `[...document.querySelectorAll('.cmp button')].find(button => button.textContent.includes('Back to the quipu')).click()`,
  );
  await page(
    `[...document.querySelectorAll('.drawer-tabs button')].find(button => button.textContent === 'Record').click()`,
  );
  await until(
    () => page("document.querySelector('.drawer-body')?.innerText.includes('1002199')"),
    "selected group record tab",
  );
  await page("location.hash = '/huanuco'");
  try {
    await until(
      () =>
        page(
          "document.querySelector('.hv-groups button[aria-pressed=true]') && !!document.querySelector('.hv .sim-open')",
        ),
      "Huanuco comparison data",
    );
  } catch (error) {
    console.error(
      await page(
        "({ url: location.href, body: document.body.innerText.slice(0,1000), css: !!document.querySelector('.hv'), href: document.querySelector('.hv .sim-open')?.href })",
      ),
      exceptions,
      [...loads].filter(([url]) => url.includes("huanuco")),
    );
    throw error;
  }
  const before = await page("document.querySelector('.hv .sim-open').getAttribute('href')");
  await page(`document.querySelector('.hv button[aria-label="Next match"]').click()`);
  const after = await until(
    () =>
      page(
        `(() => { const link = document.querySelector('.hv .sim-open')?.getAttribute('href'); return link && link !== ${JSON.stringify(before)} && link; })()`,
      ),
    "Huanuco carousel",
  );
  await until(
    async () =>
      [...loads].some(
        ([url, r]) => url.includes("/huanuco-all.glb") && r.status === 200 && r.mimeType === "model/gltf-binary",
      ),
    "Huanuco full GLB",
  );
  const wrong = [...loads].filter(
    ([url, r]) => (url.endsWith(".json") || url.includes(".glb")) && (r.status >= 400 || r.mimeType === "text/html"),
  );
  if (wrong.length || exceptions.length) throw Error(JSON.stringify({ wrong, exceptions }));
  console.log("Huanuco carousel:", before, "->", after);
  console.log(
    "Local API/model responses:",
    [...loads].filter(([url]) => url.endsWith(".json") || url.includes(".glb")).length,
  );
} finally {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ id: 0, method: "Browser.close" }));
  } else {
    chrome.kill();
  }
  const closed = await Promise.race([exited.then(() => true), delay(5000, false, { ref: false })]);
  if (!closed) {
    chrome.kill();
    await exited;
  }
  socket?.close();
}
