# Arsitektur SIM Sekolah

## Gambaran Umum

```
┌──────────────────────────┐        HTTPS/JSON        ┌───────────────────────────┐
│  Frontend (React + Vite) │ ───────────────────────▶ │  Backend (Express, MVC)   │
│  Web  +  Android (APK    │ ◀─────────────────────── │  /api/v1/*                │
│  via Capacitor)          │        JWT Bearer        │                           │
└──────────────────────────┘                          │  Route → Middleware →     │
                                                      │  Controller → Service →   │
                                                      │  Model → PostgreSQL       │
                                                      └─────┬───────────┬─────────┘
                                                            │           │
                                                  Whacenter API   Payment Gateway
                                                  (WhatsApp)      (Midtrans/Xendit/Tripay)
```

Role: **admin**, **guru**, **siswa**, **orang_tua**. Semua akun ada di tabel `users`;
data khusus tiap role ada di tabel profil `teachers`, `students`, `parents`.

### Alur request backend

| Lapisan       | Tanggung jawab                                                        | Contoh file                                   |
|---------------|-----------------------------------------------------------------------|-----------------------------------------------|
| Route         | Peta URL → middleware → controller                                    | `routes/attendance.routes.js`                 |
| Middleware    | Auth JWT, RBAC (role), validasi Zod, error handling                   | `middlewares/*.js`                            |
| Controller    | Urusan HTTP saja: baca `req.validated`, panggil service, kirim JSON   | `controllers/attendance.controller.js`        |
| Service       | Aturan bisnis, transaksi, otorisasi level data, trigger notifikasi    | `services/attendance.service.js`              |
| Model         | SQL murni (parameterized query, tanpa logika bisnis)                  | `models/attendance.model.js`                  |

> Service layer adalah tambahan dari MVC klasik supaya controller tetap tipis dan
> logika bisnis bisa dipakai ulang oleh cron job, worker antrean, import Excel, dll.

---

## Struktur Folder Backend

```
backend/
├── package.json
├── .env.example
├── scripts/
│   └── dev-token.js              # generate access token untuk testing lokal
└── src/
    ├── server.js                 # entry point: cek DB, listen, graceful shutdown
    ├── app.js                    # konfigurasi express (helmet, cors, rate limit, routes)
    ├── config/
    │   ├── env.js                # validasi .env (fail-fast) dengan Zod
    │   └── database.js           # pg Pool, query(), withTransaction()
    ├── routes/
    │   ├── index.js              # registry semua modul → /api/v1
    │   ├── auth.routes.js        # + rate limiter login/refresh
    │   ├── attendance.routes.js
    │   ├── schedule.routes.js    # GET /schedules?date= (jadwal + progres presensi)
    │   ├── attendanceSession.routes.js  # sesi QR presensi (guru)
    │   ├── payment.routes.js     # /invoices & /payments (QRIS, webhook)
    │   └── grade.routes.js       # /grades & /assessments (input nilai, rekap, rapor)
    ├── middlewares/
    │   ├── auth.middleware.js    # verifikasi JWT → req.user
    │   ├── role.middleware.js    # authorize('admin','guru')
    │   ├── validate.middleware.js# validasi Zod → req.validated
    │   └── error.middleware.js   # 404 + error handler terpusat
    ├── validators/
    │   ├── auth.validator.js
    │   ├── attendance.validator.js
    │   └── schedule.validator.js
    ├── controllers/
    │   ├── auth.controller.js
    │   ├── attendance.controller.js
    │   └── schedule.controller.js
    ├── services/
    │   ├── auth.service.js                     # login, rotasi refresh token, lockout, ganti password
    │   ├── attendance.service.js               # logika bisnis presensi
    │   ├── schedule.service.js                 # jadwal per tanggal
    │   ├── checkIn.service.js                  # sesi QR & presensi mandiri (QR + geofence)
    │   ├── payment.service.js                  # tagihan, QRIS, webhook idempoten, bukti bayar WA
    │   ├── grade.service.js                    # penilaian, input nilai, rekap + CSV, rapor siswa
    │   └── payment/
    │       ├── gateway.js                      # pemilih adapter (PAYMENT_PROVIDER)
    │       └── providers/                      # midtrans.provider.js, mock.provider.js
    │   ├── attendanceNotification.service.js   # susun & kirim WA ke orang tua
    │   └── whatsapp.service.js                 # client Whacenter (retry, timeout, dry-run)
    ├── models/
    │   ├── user.model.js
    │   ├── refreshToken.model.js
    │   ├── invoice.model.js
    │   ├── payment.model.js
    │   ├── paymentNotification.model.js
    │   ├── assessment.model.js   # penilaian & nilai
    │   ├── attendance.model.js
    │   ├── schedule.model.js
    │   ├── student.model.js
    │   └── notificationLog.model.js
    └── utils/
        ├── ApiError.js           # error terstruktur (400/401/403/404/409/422)
        ├── response.js           # format response sukses seragam
        ├── logger.js             # logger JSON
        ├── token.js              # JWT access token, refresh token & hash
        ├── qrToken.js            # token QR presensi berganti tiap 30 detik (HMAC)
        ├── geo.js                # jarak Haversine (geofence)
        ├── money.js              # format rupiah, nama bulan
        ├── grading.js            # rata-rata berbobot, predikat A–D, statistik
        ├── password.js           # bcrypt hash/verify
        ├── phone.js              # normalisasi 08xx → 628xx
        └── date.js               # helper tanggal & zona WIB
```

Modul berikutnya mengikuti pola yang sama (satu set file per modul):
`users`, `classes`, `subjects`, `schedules`, `grades`, `invoices`, `payments`
(termasuk `payments.webhook` untuk callback payment gateway), plus `jobs/` untuk
cron (pengingat SPP jatuh tempo, retry notifikasi gagal).

---

## Struktur Folder Frontend (Vite + React + Tailwind + Capacitor)

Pendekatan **feature-based**: semua yang berhubungan dengan satu fitur
(halaman, komponen, hook, API call) berada di satu folder, sehingga tim bisa
bekerja paralel dan fitur mudah dihapus/ditambah.

```
frontend/
├── index.html
├── vite.config.js
├── tailwind.config.js            # token warna, blur glassmorphism, safe-area inset
├── capacitor.config.ts           # appId, webDir: 'dist', server.androidScheme
├── android/                      # dihasilkan `npx cap add android` (jangan diedit manual kecuali native)
├── public/
└── src/
    ├── main.jsx                  # bootstrap: QueryClientProvider, Router
    ├── App.jsx
    ├── assets/                   # gambar, ikon, font
    ├── styles/
    │   └── index.css             # @tailwind base/components/utilities + utility .glass
    │
    ├── app/                      # “kerangka” aplikasi
    │   ├── router.jsx            # definisi route + lazy loading per halaman
    │   └── guards.jsx            # ProtectedRoute (login + role), GuestRoute, SplashScreen
    │
    ├── layouts/
    │   ├── MobileLayout.jsx      # app bar + bottom navigation (gaya Flutter/Material)
    │   ├── DashboardLayout.jsx   # sidebar untuk tablet/desktop (admin)
    │   └── AuthLayout.jsx
    │
    ├── components/               # komponen UI generik, tanpa logika bisnis
    │   ├── ui/                   # Button, GlassCard, Input, Alert, Spinner, BottomSheet,
    │   │                         # PageHeader, QrCode
    │   └── navigation/           # AppBar, BottomNav, Drawer
    │
    ├── features/                 # ⭐ satu folder per domain
    │   ├── auth/
    │   │   ├── api.js            # login, logout, me, sessions, ganti password
    │   │   ├── store.js          # Zustand: status sesi + data user (token TIDAK di sini)
    │   │   ├── components/       # ChangePasswordForm, SessionList
    │   │   └── pages/            # LoginPage, ProfilePage
    │   ├── dashboard/
    │   │   └── pages/            # AdminDashboard, GuruDashboard, SiswaDashboard, OrtuDashboard
    │   ├── attendance/
    │   │   ├── api.js            # fetchSchedules, fetchSheet, submitAttendance, fetchStudentHistory + query keys
    │   │   ├── components/       # StatusPicker, DateNavigator
    │   │   └── pages/            # ScheduleListPage & AttendanceSheetPage (guru/admin), AttendanceHistoryPage (siswa/ortu)
    │   ├── checkin/
    │   │   ├── api.js            # openSession, fetchQr, closeSession, checkIn
    │   │   ├── components/       # (QrCode dipindah ke components/ui)
    │   │   └── pages/            # QrSessionPage (guru), ScanPage (siswa: kamera + GPS)
    │   ├── schedules/
    │   ├── grades/
    │   │   ├── api.js            # teaching, assessments, scores, recap (+ unduh CSV), rapor
    │   │   ├── components/       # AssessmentForm, PredicateBadge
    │   │   └── pages/            # TeachingListPage, ClassSubjectPage, ScoreSheetPage (guru), StudentGradesPage
    │   ├── classes/
    │   ├── subjects/
    │   ├── users/
    │   └── finance/
    │       ├── api.js            # invoices, payWithQris, fetchPayment (polling), generateSpp
    │       ├── components/       # QrisPanel (QR + hitung mundur + unduh), InvoiceStatusBadge
    │       └── pages/            # InvoiceListPage, InvoiceDetailPage (siswa/ortu), FinanceAdminPage (admin)
    │
    ├── lib/
    │   ├── api.js                # instance axios: inject token, 401 → refresh → ulangi request
    │   ├── session.js            # pemegang token + refresh single-flight & lintas tab (Web Locks)
    │   ├── storage.js            # @capacitor/preferences (SharedPreferences / localStorage)
    │   ├── device.js             # nama perangkat untuk daftar sesi
    │   ├── geolocation.js        # GPS via @capacitor/geolocation (native & web)
    │   ├── queryClient.js        # konfigurasi React Query (cache, retry)
    │   └── cn.js
    │
    ├── hooks/                    # hook umum: useDebounce, useMediaQuery, useOnlineStatus
    ├── constants/                # roles.js, attendanceStatus.js (label + warna chip)
    └── utils/                    # formatCurrency (IDR), formatDate (id-ID), cn()
```

### State management

| Jenis state                         | Alat                                   | Alasan                                             |
|-------------------------------------|----------------------------------------|----------------------------------------------------|
| Server state (data API)             | **TanStack React Query**               | cache, refetch, optimistic update, offline retry   |
| Client/global state (auth, tema)    | **Zustand**                            | ringan, tanpa boilerplate, mudah di-persist        |
| Form                                | **React Hook Form + Zod**              | validasi skema sama dengan backend                 |
| Access token                        | variabel modul di `lib/session.js`     | hanya di memori, tidak bisa dibaca dari storage    |
| Refresh token                       | **@capacitor/preferences**             | persisten (SharedPreferences di Android, localStorage di web) |

Dengan React Query, sebagian besar data **tidak** perlu disimpan di store global,
sehingga store tetap kecil dan re-render minimal.
