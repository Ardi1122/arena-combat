# 🎮 Arena Combat

> Massive multiplayer pixel-art battle royale — 1 arena screen, up to 1000 mobile controllers.

<p align="center">
  <img src="./picture/arena.png" alt="Layar Arena PC" width="65%" style="border-radius: 10px;">
  <img src="./picture/controller.png" alt="Tampilan HP" width="25%" style="border-radius: 10px;">
  <br>
  <em>Kiri: Tampilan Arena di PC (Pixel Art), Kanan: Tampilan Smartphone sebagai Controller</em>
</p>

---

## ✨ Fitur Utama

- **Massive Multiplayer**: Mendukung hingga 1000 pemain sekaligus dalam satu arena.
- **Mobile Controller**: Scan QR code dan gunakan smartphone Anda sebagai controller.
- **Virtual Joystick**: Pergerakan 360° yang mulus dan responsif.
- **Sistem Power-up**: 
  - ❤️ **Heal Pack**: Memulihkan 30 HP.
  - ⚔️ **Weapon Buff**: Meningkatkan damage x2.5 selama 15 detik (disertai aura emas).
- **Retro Audio System**: 
  - 8-bit synthesized SFX (swing, hit, kill).
  - Background Music (MP3) yang bisa diganti.
- **Dynamic Animation**: Karakter dengan tangan terpisah untuk animasi pukulan yang lebih hidup.
- **Optimasi Performa**: Efek visual ringan yang dirancang khusus agar lancar di HP jadul sekalipun.

---

## 📁 Struktur File

```
arena-combat/
├── server.js              ← Backend Node.js + Socket.io
├── START_GAME.bat         ← Launcher otomatis (Windows)
├── package.json
└── public/
    ├── index.html         ← Halaman Lobby / Landing
    ├── arena.html         ← Layar Arena (tampilkan di PC)
    ├── controller.html    ← Controller HP (buka di HP)
    └── music.mp3          ← Musik latar Arena
```

---

## 🚀 Cara Menjalankan (Windows - Paling Mudah)

1. **Klik kanan `START_GAME.bat`** dan pilih **"Run as Administrator"**.
2. Script akan otomatis:
   - Membuka port di Firewall.
   - Mematikan proses lama yang mengganggu.
   - Menjalankan server Node.js.
3. Buka browser di PC: `http://localhost:3000/arena`.
4. Scan QR Code di layar atau buka URL yang muncul di terminal menggunakan HP.

---

## 🚀 Cara Manual (Lintas Platform)

### 1. Install Dependencies
```bash
npm install
```

### 2. Jalankan Server
```bash
npm start
```

### 3. Buka URL

| Halaman | URL |
|---------|-----|
| 🏠 Lobby | `http://localhost:3000` |
| 🖥️ Arena (layar utama) | `http://localhost:3000/arena` |
| 📱 Controller (HP) | `http://<IP-LOKAL>:3000/controller` |

> **Tip:** IP lokal akan muncul di terminal saat server start.
> Contoh: `http://192.168.1.100:3000/controller`

### 4. Setup untuk Event / Multiplayer
1. Hubungkan laptop ke WiFi yang sama dengan HP pemain.
2. Buka `/arena` di laptop/proyektor dalam mode fullscreen (F11).
3. QR Code otomatis muncul di pojok kanan bawah arena.
4. Pemain scan QR → masukkan nama → langsung main!

---

## ⚙️ Konfigurasi

Edit bagian atas `server.js` untuk mengubah:
```js
const MAX = 1000;           // Maksimal pemain
const SPD = 3;              // Kecepatan gerak
const DMG = 10;             // Damage dasar
const RNG = 60;             // Jangkauan pukul
const RESP = 3000;          // Waktu respawn (ms)
```

---

## 🏗️ Arsitektur Teknis

### Server (Node.js + Socket.io)
- **Game Loop**: Berjalan di 60 FPS (`setInterval 16ms`)
- **State Broadcast**: 20x/detik — data dikompresi ke array minimal
- **Event-driven punch**: Hanya broadcast saat ada pukulan
- **Input throttling**: Validasi & clamp semua input dari client

### Arena Screen (Phaser.js)
- **Phaser 3** dengan `pixelArt: true` rendering.
- **Dynamic Animation**: Tangan terpisah yang beranimasi saat memukul (Tween-based).
- **Juice**: Camera shake, hit flash, dan partikel ledakan K.O.
- **Power-ups**: Rendering item Heal ❤️ dan Weapon ⚔️ yang mengambang.
- **Audio**: Integrasi musik MP3 dan sintesis SFX retro.
- **Kill feed**: DOM overlay (tidak membebani canvas)

### Controller (Pure HTML5)
- **Socket.io WebSocket**: Koneksi langsung, tanpa polling
- **Input loop**: 30Hz `setInterval` untuk smooth movement
- **Vibrate API**: `navigator.vibrate()` saat memukul & mati
- **Touch events**: `touchstart/end/cancel` + mouse fallback
- **Auto-punch**: Tahan tombol untuk attack berulang (420ms interval)
- **Dead overlay**: Visual feedback respawn countdown

---

## 🎮 Kontrol

### Virtual Joystick (Kiri)
- **Drag**: Gerakan bebas 360°.
- **Responsivitas**: Halus dan tanpa delay.

### Tombol Pukul (Kanan)
- **Ketuk**: Satu pukulan (mengeluarkan efek burst).
- **Tahan**: Auto-punch setiap 430ms.
- **Feedback**: HP bergetar (Vibrate) dan layar flash saat memukul.

---

## 📡 Socket Events

| Event | Dari | Ke | Deskripsi |
|-------|------|----|-----------|
| `joined` | Server | Controller | Data pemain setelah bergabung |
| `playerJoined` | Server | Arena | Pemain baru masuk |
| `playerLeft` | Server | Arena | Pemain disconnect |
| `input` | Controller | Server | Arah gerak + punch (30hz) |
| `gs` | Server | Arena | Game state semua pemain (20hz) |
| `punchEvents` | Server | Arena | Hit/kill/swing events |
| `vibrate` | Server | Controller | Trigger HP vibrate |
| `roster` | Server | Arena | Daftar pemain saat connect |

---

## 🛠️ Requirements

- Node.js v16+
- npm v7+
- Browser modern (Chrome/Firefox/Safari)
- Jaringan WiFi yang sama untuk semua device

---

*Built with ❤️ using Node.js, Socket.io, and Phaser.js*
