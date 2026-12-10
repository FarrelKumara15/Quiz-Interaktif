# Quiz-Interaktif

**Adu Pintar** adalah kuis rebutan untuk empat kelompok dengan papan zigzag 30 petak, dioperasikan host dari satu layar.

## Menjalankan

Buka **index.html** di Chrome atau Edge. Tidak perlu instalasi, server, atau koneksi internet untuk bermain. Font daring memiliki cadangan font sistem.

## Penilaian otomatis

1. Host memilih kelompok yang mengangkat tangan dan tingkat soal.
2. Soal dan petunjuk kotak TTS muncul; timer 10 detik langsung berjalan.
3. Host mengetik jawaban kelompok, lalu menekan **Enter** atau **Kirim jawaban**.
4. Sistem mencocokkan jawaban dengan kunci di bank soal. Huruf besar/kecil, spasi awal/akhir, dan spasi berlebih diabaikan. Kata, angka, dan tanda baca lainnya tetap harus cocok; tidak menggunakan pencocokan samar atau AI.
5. Benar mudah: +1 poin/petak. Benar sulit: +3 poin/petak. Salah: −1 poin/petak, dengan minimum 0 poin dan petak 1.
6. Jika belum mengirim jawaban sampai timer habis, soal otomatis selesai; poin dan posisi tetap. Jawaban yang baru diketik tetapi belum dikirim tidak dinilai.
7. Kotak jawaban ditutup sepenuhnya sebelum animasi memukul/terpukul dan pergerakan bidak dimulai di papan. Hasil serta kunci jawaban tampil sebagai notifikasi setelah animasi selesai; kotak jawaban tidak dibuka kembali. Saat waktu habis, kotak langsung tertutup tanpa animasi tinju. Tidak ada tombol manual Benar, Salah, atau Waktu Habis.

Timer dapat dijeda oleh host. Host tetap dapat mengetik dan mengirim jawaban saat timer dijeda. Berpindah tab atau memuat ulang halaman tidak menambah waktu timer yang sedang berjalan.

## Bank soal

Klik **Bank soal**, isi **Tingkat**, **Pertanyaan**, dan **Jawaban**, lalu **Tambah soal**. Tersedia edit, hapus, impor JSON, dan ekspor JSON. Bank awal berisi **100 soal Error Correction** dari daftar pengguna: **50 Mudah** dan **50 Sulit**. Paket impor lengkap tersedia di [bank-soal-error-correction.json](bank-soal-error-correction.json). Kode dan angka, termasuk `P1`, `000`, dan `0110011`, disimpan sebagai teks.

Bank soal dan progres tersimpan **di browser/perangkat yang dipakai** melalui localStorage, bukan otomatis ke GitHub atau perangkat lain. Ekspor untuk mencadangkan/memindahkan bank soal. Mengimpor mengganti bank soal dan mereset permainan setelah konfirmasi.

```json
[
  { "level": "easy", "text": "Planet tempat manusia tinggal.", "answer": "BUMI" },
  { "level": "hard", "text": "Proses tumbuhan membuat makanan dengan bantuan cahaya.", "answer": "FOTOSINTESIS" }
]
```

Maksimal 1.000 soal, pertanyaan 500 karakter, kunci jawaban 60 karakter. **Edit file dist/questions.js** jika ingin mengganti bank awal yang dibagikan melalui repositori, kemudian bangun ulang index.html.

## Pengembangan

- `dist/`: sumber HTML, CSS, dan JavaScript yang juga siap dihosting sebagai situs statis.
- `dist/engine.js`: pencocokan jawaban, perhitungan poin, posisi, dan kemenangan.
- `tests/engine.test.cjs`: pengujian logika dengan test runner bawaan Node.js.
- `scripts/build-standalone.cjs`: menghasilkan index.html satu file dari dist/.

Setelah mengedit sumber di `dist/`, jalankan dengan Node.js:

```sh
npm test
npm run build
```

Tidak ada dependensi npm yang perlu diinstal. Lihat [PANDUAN.md](PANDUAN.md) untuk aturan dan kontrol host.

## Paket Error Correction

Paket ini membuka sesi penyimpanan browser baru agar seluruh 100 soal langsung aktif. Bank dan progres lama tetap tersimpan pada kunci penyimpanan sebelumnya. Setelah paket ini dibuka, perubahan soal dan progresnya tetap tersimpan otomatis pada sesi Error Correction. Tampilan Pixel F1 dan papan 30 petak mengikuti versi proyek yang ada.

Teks soal dan kunci diimpor sesuai daftar pengguna; beberapa pertanyaan merujuk pada PPT yang tidak disertakan.
