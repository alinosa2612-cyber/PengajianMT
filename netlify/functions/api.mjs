import { getStore } from "@netlify/blobs";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const config = { path: "/api/*" };

const DESA = ["BM1", "BM2", "Takengon"];
const STATUS = ["MT", "MS"];
const SEMANGAT = [1, 2, 3, 4];
const DEFAULTS = { kegiatan: "Pengajian MT/MS", jam_batas: "20:00", target: 0 };
const SESI = 8 * 3600; // detik

const sha = (s) => createHash("sha256").update(s).digest("hex");
const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
const fail = (error, status = 400) => json({ error }, status);

function now() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { tanggal: `${p.year}-${p.month}-${p.day}`, jam: `${p.hour}:${p.minute}` };
}

/* ---------- sesi admin (cookie bertanda tangan) ---------- */
const password = () => process.env.ADMIN_PASSWORD || "";
const sign = (exp) => createHmac("sha256", sha("sesi:" + password())).update(String(exp)).digest("hex");
const equal = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
function loggedIn(req) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)sesi=(\d+)\.([a-f0-9]{64})/);
  return !!m && password().length >= 8 && +m[1] > Date.now() / 1000 && equal(m[2], sign(m[1]));
}
const cookie = (value, age) => `sesi=${value}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

export default async (req, context) => {
  const store = getStore({ name: "absensi", consistency: "strong" });
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\//, "");
  const settings = async () => ({ ...DEFAULTS, ...(await store.get("pengaturan", { type: "json" })) });

  let body = {};
  if (req.method === "POST") {
    // hanya menerima JSON, sehingga form dari situs lain tertolak
    if (!(req.headers.get("content-type") || "").startsWith("application/json")) return fail("Permintaan ditolak.", 415);
    try { body = (await req.json()) || {}; } catch { return fail("Data tidak terbaca."); }
  }

  try {
    if (route === "info" && req.method === "GET") {
      const s = await settings();
      return json({ kegiatan: s.kegiatan, now: Date.now() });
    }

    if (route === "absen" && req.method === "POST") {
      const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
      const r = {
        nama: clean(body.nama), kelompok: clean(body.kelompok), desa: body.desa,
        status: body.status, semangat: Number(body.semangat), catatan: clean(body.catatan),
      };
      if (body.website) return fail("Data ditolak.");
      if (r.nama.length < 2 || r.nama.length > 60) return fail("Nama diisi 2-60 huruf.");
      if (!r.kelompok || r.kelompok.length > 40) return fail("Kelompok wajib diisi (maks. 40 huruf).");
      if (!DESA.includes(r.desa)) return fail("Pilih Desa.");
      if (!STATUS.includes(r.status)) return fail("Pilih status MT atau MS.");
      if (!SEMANGAT.includes(r.semangat)) return fail("Pilih tingkat kesemangatan.");
      if (r.catatan.length > 200) return fail("Catatan maksimal 200 huruf.");

      const { tanggal, jam } = now();
      // satu kunci per orang per hari: absen ganda otomatis tertolak
      const id = `absen/${tanggal}/${sha([r.desa, r.kelompok, r.nama].join("|").toLowerCase())}`;
      const row = { id, tanggal, jam, terlambat: jam > (await settings()).jam_batas, ...r };
      const { modified } = await store.setJSON(id, row, { onlyIfNew: true });
      if (!modified) return fail("Nama ini sudah absen hari ini. Alhamdulillah.", 409);
      return json({ row });
    }

    if (route === "login" && req.method === "POST") {
      if (password().length < 8) return fail("ADMIN_PASSWORD belum diatur di Netlify (minimal 8 karakter).", 503);
      const key = `login/${sha(context.ip || "")}`;
      let log = await store.get(key, { type: "json" });
      if (!log || log.t < Date.now() - 300000) log = { n: 0 };
      if (log.n >= 5) return fail("Terlalu banyak percobaan. Coba lagi 5 menit lagi.", 429);
      if (!equal(String(body.password ?? ""), password())) {
        await store.setJSON(key, { n: log.n + 1, t: Date.now() });
        return fail("Kata sandi salah.", 401);
      }
      await store.delete(key);
      const exp = Math.floor(Date.now() / 1000) + SESI;
      return json({ ok: true }, 200, { "Set-Cookie": cookie(`${exp}.${sign(exp)}`, SESI) });
    }

    if (route === "logout" && req.method === "POST") return json({ ok: true }, 200, { "Set-Cookie": cookie("", 0) });

    /* ---------- di bawah ini khusus admin ---------- */
    if (!loggedIn(req)) return fail("Silakan login.", 401);

    if (route === "data" && req.method === "GET") {
      const dari = url.searchParams.get("dari") || "0000-00-00";
      const sampai = url.searchParams.get("sampai") || "9999-99-99";
      const { blobs } = await store.list({ prefix: "absen/" });
      const keys = blobs.map((b) => b.key).filter((k) => {
        const tgl = k.split("/")[1];
        return tgl >= dari && tgl <= sampai;
      });
      const rows = [];
      for (let i = 0; i < keys.length; i += 40) {
        rows.push(...await Promise.all(keys.slice(i, i + 40).map((k) => store.get(k, { type: "json" }))));
      }
      return json({ rows: rows.filter(Boolean), tersimpan: blobs.length, settings: await settings(), now: Date.now() });
    }

    if (route === "hapus" && req.method === "POST") {
      if (!/^absen\/\d{4}-\d\d-\d\d\/[a-f0-9]{64}$/.test(body.id)) return fail("Data tidak dikenal.");
      await store.delete(body.id);
      return json({ ok: true });
    }

    if (route === "pengaturan" && req.method === "POST") {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.jam_batas)) return fail("Jam tidak valid.");
      await store.setJSON("pengaturan", {
        jam_batas: body.jam_batas,
        target: Math.max(0, Math.floor(Number(body.target)) || 0),
        kegiatan: String(body.kegiatan || "").trim().slice(0, 100) || DEFAULTS.kegiatan,
      });
      return json({ ok: true });
    }

    return fail("Tidak ditemukan.", 404);
  } catch (err) {
    console.error(err);
    return fail("Server sedang bermasalah. Coba lagi.", 500);
  }
};
