# Spesifikasi Keamanan Firestore — Lentera Akademik 97

## 1. Invarian Data Utama
1. **Pemisahan Publik vs Internal**: Pengunjung tanpa login hanya dapat membaca `/public_publications` dengan `status == 'diterbitkan'`. Semua koleksi lain wajib autentikasi Google dengan `email_verified == true` dan keanggotaan aktif (`users/{uid}.active == true` atau pemilik aplikasi).
2. **Akses Khusus Data Sensitif**:
   - `/supervisions` (catatan pemantauan guru individual) hanya dapat dibaca/ditulis oleh `owner`, `admin`, atau pembuat dokumen.
   - `/journals` dengan `isPrivate == true` hanya dapat dibaca oleh `ownerId` (pemilik catatan) dan `owner` aplikasi.
   - `/users/{uid}` (mengandung email/PII) hanya dapat dibaca oleh pemilik akun sendiri atau `owner`/`admin`.
3. **Integritas Identitas & Waktu**:
   - Setiap pembuatan dokumen wajib `ownerId == request.auth.uid` dan `createdAt == request.time`, `updatedAt == request.time`.
   - Tidak ada eskalasi hak akses: pengguna non-owner tidak dapat mengubah field `role` atau `active` pada `/users/{uid}`.
   - Semua dokumen yang tidak terdaftar dalam aturan eksplisit ditolak oleh aturan default-deny.
4. **Anti Shadow-Update & ID Poisoning**:
   - Setiap `get`, `create`, `update`, `delete` memeriksa `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128).
   - Setiap `create` dan `update` wajib lolos helper `isValid[Entity](incoming())` dengan `hasAll` dan `hasOnly`.

## 2. Dirty Dozen Payloads (Pengujian Penolakan)
1. **Anonim membaca program internal**: `GET /programs/p1` tanpa auth -> `PERMISSION_DENIED`.
2. **Anonim membaca draf publikasi belum terbit**: `GET /public_publications/d1` (`status: "draf"`) -> `PERMISSION_DENIED`.
3. **Email admin tidak terverifikasi (spoofing)**: `PUT /programs/p1` dengan `email == "muhammaddarmawan602@guru.smp.belajar.id"`, `email_verified: false` -> `PERMISSION_DENIED`.
4. **Eskalasi peran sendiri**: `UPDATE /users/{uid}` dengan `{ role: "owner" }` oleh `viewer` -> `PERMISSION_DENIED`.
5. **Shadow field injection**: `CREATE /programs/p1` dengan field tersembunyi `{ isVerified: true }` -> `PERMISSION_DENIED`.
6. **Owner spoofing**: `CREATE /tasks/t1` dengan `ownerId: "other-uid"` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: `CREATE /programs/<string 500 karakter>` -> `PERMISSION_DENIED`.
8. **Pembaca (viewer) menghapus program**: `DELETE /programs/p1` oleh role `viewer` -> `PERMISSION_DENIED`.
9. **Membaca catatan pribadi orang lain**: `GET /journals/j1` (`isPrivate: true`) oleh pengguna lain -> `PERMISSION_DENIED`.
10. **Pembaca mengakses supervisi guru**: `GET /supervisions/s1` oleh role `viewer` -> `PERMISSION_DENIED`.
11. **Timestamp palsu dari klien**: `CREATE /quick_notes/n1` dengan `createdAt: "2020-01-01"` (bukan `request.time`) -> `PERMISSION_DENIED`.
12. **Mengubah `ownerId` saat update**: `UPDATE /tasks/t1` dengan `ownerId: "new-owner"` -> `PERMISSION_DENIED`.
