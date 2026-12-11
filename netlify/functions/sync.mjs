// Sinkron data tim lewat Netlify Blobs. Kunci/PIN tidak pernah dikirim ke browser:
// PIN tulis disimpan sebagai environment variable SYNC_PIN di Netlify.
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

const STATE_KEY = "state";
const MAX_STATE = 2 * 1024 * 1024;   // batas JSON state
const MAX_PART = 4.5 * 1024 * 1024;  // batas satu potongan file (limit body fungsi Netlify ~6 MB)
const MAX_PARTS = 12;                // 12 x 4 MB ~ 48 MB, di atas batas 32 MB aplikasi

const json = (o, s = 200) =>
  new Response(JSON.stringify(o), {
    status: s,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const sha = (s) => createHash("sha256").update(String(s)).digest();
const pinOk = (got) => {
  const p = process.env.SYNC_PIN;
  return !!p && timingSafeEqual(sha(got), sha(p));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function guard(req) {
  if (!process.env.SYNC_PIN) return json({ error: "SYNC_PIN belum diatur di Netlify (Site settings > Environment variables)." }, 503);
  if (!pinOk(req.headers.get("x-sync-pin") || "")) {
    await sleep(500); // perlambat tebak-tebakan PIN
    return json({ error: "PIN salah." }, 401);
  }
  return null;
}

const blobKey = (name, part) => `${sha(name).toString("hex")}.${part}`;
const validName = (n) => typeof n === "string" && n.length > 0 && n.length <= 300 && !/[\u0000-\u001f]/.test(n);

export default async (req) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/sync\/?/, "");
  const store = getStore({ name: "tim-sync", consistency: "strong" });

  try {
    // ── cek PIN tulis ──
    if (route === "auth" && req.method === "GET") {
      const g = await guard(req);
      return g || json({ ok: true });
    }

    // ── state (tugas, tahap, daftar versi foto/pengaturan) ──
    if (route === "state") {
      if (req.method === "GET") {
        const cur = await store.get(STATE_KEY, { type: "json" });
        return json(cur || { rev: 0 });
      }
      if (req.method === "PUT") {
        const g = await guard(req);
        if (g) return g;
        const text = await req.text();
        if (text.length > MAX_STATE) return json({ error: "State terlalu besar." }, 413);
        let b;
        try { b = JSON.parse(text); } catch { return json({ error: "JSON tidak valid." }, 400); }
        if (!Array.isArray(b.tg) || !Array.isArray(b.tk) || typeof b.kv !== "object" || b.kv === null)
          return json({ error: "Format state salah." }, 400);

        const cur = await store.getWithMetadata(STATE_KEY, { type: "json" });
        const curRev = cur?.data?.rev || 0;
        if (curRev !== (b.baseRev || 0)) return json({ error: "konflik", rev: curRev }, 409);

        const next = { rev: curRev + 1, ts: Date.now(), tg: b.tg, tk: b.tk, kv: b.kv };
        const r = cur
          ? await store.setJSON(STATE_KEY, next, { onlyIfMatch: cur.etag })
          : await store.setJSON(STATE_KEY, next, { onlyIfNew: true });
        if (!r.modified) return json({ error: "konflik", rev: curRev }, 409);
        return json({ rev: next.rev });
      }
    }

    // ── blob (foto & file), dipotong per ~4 MB ──
    if (route === "blob") {
      const name = url.searchParams.get("name");
      const part = Number(url.searchParams.get("part") || 0);
      if (!validName(name) || !Number.isInteger(part) || part < 0 || part >= MAX_PARTS)
        return json({ error: "Parameter salah." }, 400);

      if (req.method === "GET") {
        const r = await store.getWithMetadata(blobKey(name, part), { type: "arrayBuffer" });
        if (!r) return json({ error: "tidak ada" }, 404);
        const m = r.metadata || {};
        return new Response(r.data, {
          headers: {
            "content-type": "application/octet-stream",
            "cache-control": "no-store",
            "x-parts": String(m.parts || 1),
            "x-type": String(m.type || ""),
            "x-size": String(m.size || r.data.byteLength),
          },
        });
      }
      if (req.method === "PUT") {
        const g = await guard(req);
        if (g) return g;
        const parts = Number(url.searchParams.get("parts") || 1);
        if (!Number.isInteger(parts) || parts < 1 || parts > MAX_PARTS || part >= parts)
          return json({ error: "Jumlah bagian salah." }, 400);
        const buf = await req.arrayBuffer();
        if (buf.byteLength > MAX_PART) return json({ error: "Potongan terlalu besar." }, 413);
        await store.set(blobKey(name, part), buf, {
          metadata: {
            parts,
            type: (url.searchParams.get("type") || "").slice(0, 100),
            size: Number(url.searchParams.get("size") || buf.byteLength),
          },
        });
        return json({ ok: true });
      }
    }

    return json({ error: "Tidak ditemukan." }, 404);
  } catch (e) {
    return json({ error: "Kesalahan server: " + (e && e.message ? e.message : e) }, 500);
  }
};

export const config = { path: ["/api/sync", "/api/sync/*"] };
