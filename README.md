# Sinkron data tim (Netlify Function + Blobs)

Struktur:
- `public/index.html`  : halaman (sudah ditambal: sinkron foto, tugas, tahap, pengaturan, lampiran)
- `netlify/functions/sync.mjs` : API `/api/sync/*` (state + file), PIN tulis dicek di server
- `netlify.toml`, `package.json` : konfigurasi build

## Deploy (Git atau CLI, bukan drag-drop)
Lewat Git: push folder ini ke GitHub, lalu Netlify > Add new site > Import from Git. Setelan build terbaca dari `netlify.toml`.
Lewat CLI:  `npm install`  lalu  `npx netlify-cli deploy --prod`

## Wajib: atur PIN tulis
Netlify > Site configuration > Environment variables > tambah `SYNC_PIN` = PIN mode edit kamu (sama persis), lalu deploy ulang.
Tanpa ini, halaman hanya bisa dibaca dan tidak ada yang tersimpan ke cloud.

## Pertama kali (cloud masih kosong)
1. Buka situs di laptop yang datanya sudah lengkap.
2. Ketuk judul bagian tim 5x, masukkan PIN.
3. Klik tombol "☁ Kirim". Status berubah menjadi "Tersimpan (rev 1)".
Setelah itu setiap perubahan saat mode edit aktif terkirim otomatis (jeda ~1,5 detik).

## Laptop lain
Cukup buka link Netlify. Data, foto, dan lampiran ditarik otomatis. Perangkat lain perlu refresh untuk melihat perubahan baru.

## Catatan
- Pembaca tanpa PIN tidak bisa menulis ke cloud. Foto yang mereka ganti hanya di browser mereka dan akan diganti data cloud saat halaman dibuka lagi.
- Jika dua perangkat mengedit dari versi yang sama, muncul dialog konflik (pakai cloud atau timpa cloud).
- File lampiran tetap dibatasi 32 MB (dipotong 4 MB per permintaan). Versi lama foto/file di cloud tidak dihapus otomatis.
- `data.json` lama masih jadi cadangan bila cloud tidak terjangkau; ekspor/impor tetap ada.
