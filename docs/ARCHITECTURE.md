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
│   └── dev-token.js              # generate JWT untuk testing lokal
└── src/
    ├── server.js                 # entry point: cek DB, listen, graceful shutdown
    ├── app.js                    # konfigurasi express (helmet, cors, rate limit, routes)
    ├── config/
    │   ├── env.js                # validasi .env (fail-fast) dengan Zod
    │   └── database.js           # pg Pool, query(), withTransaction()
    ├── routes/
    │   ├── index.js              # registry semua modul → /api/v1
    │   └── attendance.routes.js
    ├── middlewares/
    │   ├── auth.middleware.js    # verifikasi JWT → req.user
    │   ├── role.middleware.js    # authorize('admin','guru')
    │   ├── validate.middleware.js# validasi Zod → req.validated
    │   └── error.middleware.js   # 404 + error handler terpusat
    ├── validators/
    │   └── attendance.validator.js
    ├── controllers/
    │   └── attendance.controller.js
    ├── services/
    │   ├── attendance.service.js               # logika bisnis presensi
    │   ├── attendanceNotification.service.js   # susun & kirim WA ke orang tua
    │   └── whatsapp.service.js                 # client Whacenter (retry, timeout, dry-run)
    ├── models/
    │   ├── attendance.model.js
    │   ├── schedule.model.js
    │   ├── student.model.js
    │   └── notificationLog.model.js
    └── utils/
        ├── ApiError.js           # error terstruktur (400/401/403/404/409/422)
        ├── response.js           # format response sukses seragam
        ├── logger.js             # logger JSON
        ├── phone.js              # normalisasi 08xx → 628xx
        └── date.js               # helper tanggal & zona WIB
```

Modul berikutnya mengikuti pola yang sama (satu set file per modul):
`auth`, `users`, `classes`, `subjects`, `schedules`, `grades`, `invoices`, `payments`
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
    │   ├── ProtectedRoute.jsx    # guard login + role
    │   └── providers.jsx
    │
    ├── layouts/
    │   ├── MobileLayout.jsx      # app bar + bottom navigation (gaya Flutter/Material)
    │   ├── DashboardLayout.jsx   # sidebar untuk tablet/desktop (admin)
    │   └── AuthLayout.jsx
    │
    ├── components/               # komponen UI generik, tanpa logika bisnis
    │   ├── ui/                   # Button, Card, GlassCard, Input, Select, Badge, Modal,
    │   │                         # BottomSheet, Skeleton, Avatar, EmptyState, Toast
    │   └── navigation/           # AppBar, BottomNav, Drawer
    │
    ├── features/                 # ⭐ satu folder per domain
    │   ├── auth/
    │   │   ├── api.js            # login, logout, me
    │   │   ├── hooks/useLogin.js
    │   │   ├── pages/LoginPage.jsx
    │   │   └── store.js          # Zustand: token, user, role (persist ke Capacitor Preferences)
    │   ├── dashboard/
    │   │   └── pages/            # AdminDashboard, GuruDashboard, SiswaDashboard, OrtuDashboard
    │   ├── attendance/
    │   │   ├── api.js            # getSheet, submitBulk, updateOne, getStudentHistory
    │   │   ├── hooks/            # useAttendanceSheet, useSubmitAttendance (React Query)
    │   │   ├── components/       # StudentAttendanceRow, StatusChips, AttendanceSummary
    │   │   └── pages/            # TakeAttendancePage (guru), AttendanceHistoryPage (siswa/ortu)
    │   ├── schedules/
    │   ├── grades/
    │   ├── classes/
    │   ├── subjects/
    │   ├── users/
    │   └── finance/              # invoices, checkout payment gateway, riwayat bayar
    │
    ├── lib/
    │   ├── axios.js              # instance axios: baseURL, inject JWT, handle 401 → logout
    │   ├── queryClient.js        # konfigurasi React Query (cache, retry)
    │   └── capacitor.js          # wrapper plugin native: Preferences, PushNotifications, Camera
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
| Penyimpanan token di Android        | **@capacitor/preferences**             | lebih aman & persisten dibanding localStorage di WebView |

Dengan React Query, sebagian besar data **tidak** perlu disimpan di store global,
sehingga store tetap kecil dan re-render minimal.
