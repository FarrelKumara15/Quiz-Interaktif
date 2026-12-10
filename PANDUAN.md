# Adu Pintar — Arena Kuis

Buka `index.html` di browser modern (Chrome atau Edge). Tidak perlu menginstal aplikasi atau menjalankan server. Sumber yang dapat diedit tersedia di `dist/`.

## Mulai bermain

1. Sambungkan laptop host ke proyektor/TV. Gunakan tombol layar penuh atau F11.
2. Pilih **Bank soal** untuk menambah/mengedit soal. Tersedia 100 soal Error Correction: 50 Mudah dan 50 Sulit. Kunci mengikuti daftar yang diberikan. Cadangan impor tersedia di `bank-soal-error-correction.json`.
3. Tawarkan tingkat soal secara lisan. Pilih kelompok yang mengangkat tangan terlebih dahulu, lalu klik **Soal Mudah** atau **Soal Sulit**.
4. Timer 10 detik langsung berjalan. **Pause** memberi host waktu untuk membaca atau mencatat jawaban; saat dijeda, host tetap dapat mengetik dan mengirim jawaban. Timer yang sedang berjalan tetap dihitung saat pindah tab atau memuat ulang halaman.
5. Host mengetik jawaban kelompok lalu menekan **Enter** atau **Kirim jawaban**. Sistem otomatis mencocokkannya dengan kunci jawaban; huruf besar/kecil dan spasi berlebih diabaikan. Input kosong tidak dikirim.
6. Kotak jawaban tertutup sepenuhnya, kemudian animasi memukul/terpukul dan pergerakan bidak ditampilkan di papan. Hasil dan kunci jawaban muncul sebagai notifikasi setelah animasi, tanpa membuka kembali kotak jawaban. Saat waktu habis, kotak langsung tertutup tanpa animasi tinju. Tidak ada tombol manual Benar, Salah, atau Waktu Habis.

## Aturan

- Empat kelompok mulai di petak 1 dengan 0 poin, tanpa urutan giliran.
- Benar mudah: +1 poin dan maju 1 petak. Benar sulit: +3 poin dan maju 3 petak.
- Salah: −1 poin dan mundur 1 petak. Posisi minimum 1; poin minimum 0.
- Waktu habis sebelum jawaban dikirim: soal otomatis selesai, poin dan posisi tetap. Teks yang baru diketik tetapi belum dikirim tidak dinilai. Tidak ada bonus kecepatan.
- Gerakan mengikuti nomor petak zigzag. Tidak ada ular/tangga tetap yang memicu lompatan tambahan.
- Poin dihitung sesuai hasil; posisi dibatasi di petak 30. Contoh dari petak 29, benar sulit memberi +3 poin dan berhenti di petak 30.
- Kelompok pertama yang mencapai/melewati petak 30 menang. Jika soal habis, poin tertinggi menang. Poin seri berarti kemenangan bersama.
- Soal dipilih secara acak tanpa pengulangan dalam satu permainan. Soal baru dihitung terpakai setelah dinilai atau waktu habis.

## Kendali host

- **Batalkan aksi terakhir** mengembalikan poin, posisi, dan penggunaan soal dari aksi sebelumnya. Tersedia setelah kembali ke papan, termasuk sesudah permainan berakhir.
- **Koreksi posisi manual**: pilih kelompok, lalu −1, +1, atau +3. Poin ikut berubah dan mencapai Finish mengakhiri permainan.
- **Batalkan soal** menutup soal tanpa mengurangi persediaan soal atau mengubah poin.
- **Permainan baru** mereset permainan tetapi mempertahankan bank soal.

## Bank soal & penyimpanan

Poin, posisi, dan soal tersimpan otomatis di penyimpanan lokal browser. Data tidak disinkronkan antarperangkat, browser, domain, atau antara versi file dan versi online. Mode privat, pembersihan data browser, dan pembatasan file lokal dapat menghapus/mencegah penyimpanan. Gunakan **Ekspor JSON** untuk mencadangkan bank soal.

**Impor JSON** mengganti seluruh bank dan mereset permainan setelah konfirmasi. Format contoh:

```json
[
  { "level": "easy", "text": "Planet tempat manusia tinggal.", "answer": "BUMI" },
  { "level": "hard", "text": "Proses tumbuhan membuat makanan dengan bantuan cahaya.", "answer": "FOTOSINTESIS" }
]
```

Maksimal 1.000 soal, pertanyaan 500 karakter, jawaban 60 karakter. Spasi memisahkan kelompok kotak TTS. Editor dan impor menampilkan teks sebagai teks biasa.

Permainan dapat berjalan offline. Font daring bersifat opsional dan akan memakai font sistem saat internet tidak tersedia.

