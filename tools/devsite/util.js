// The review page's helpers: the DOM, remembered settings, the server, what went wrong.
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const NO_SERVER = "The review server is not answering (node pipeline/run/cli.ts serve).";

/** a remembered setting: read, or with v written */
export function pref(k, v) {
  try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; }
}

/** the JSON at url; a file that is not there gives `empty`, or without one an error saying so */
export async function json(url, empty) {
  const res = await fetch(url).catch(() => { throw new Error(NO_SERVER); });
  if (res.ok) return res.json();
  if (empty !== undefined) return empty;
  throw new Error(`${url}: ${res.status} ${await res.text()}`);
}

/** what went wrong, in the band under the top bar; "" clears it */
export function report(message) {
  const band = $("alert");
  band.textContent = message;
  band.hidden = !message;
}

// What is being saved goes out in order and is tried until the server has it: a verdict given while the server
// restarts is kept, and the page says so. Leaving with anything unsaved asks first.
const outbox = [];
let sending = false;

export const post = (url, body) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export function save(url, body) {
  outbox.push({ url, body });
  flush();
}

async function flush() {
  if (sending) return;
  sending = true;
  while (outbox.length) {
    const { url, body } = outbox[0];
    try {
      const res = await post(url, body);
      if (res.status >= 500) throw new Error(`server: ${res.status}`);
      outbox.shift();
      report(res.ok ? "" : `Not saved: ${await res.text()}`);       // (the server refused it: trying again would not help)
    } catch {
      report(`${outbox.length} not saved yet. ${NO_SERVER} Trying again.`);
      await sleep(2000);
    }
  }
  sending = false;
}

addEventListener("beforeunload", e => { if (outbox.length) e.preventDefault(); });
