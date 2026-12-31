<div align="center">

<img src="https://img.shields.io/badge/🗺️%20Smart%20Tourist-Saarthi-FF6B35?style=for-the-badge" alt="Smart Tourist Saarthi"/>

# Smart Tourist Saarthi

### *Intelligent Tourist Safety & Assistance Platform*

[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express.js-4.18-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?style=flat-square&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![React Native](https://img.shields.io/badge/React%20Native-Mobile%20App-61DAFB?style=flat-square&logo=react&logoColor=black)](https://reactnative.dev/)
[![Socket.io](https://img.shields.io/badge/Socket.io-Real--Time-010101?style=flat-square&logo=socketdotio&logoColor=white)](https://socket.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

<br/>

> **Smart Tourist Saarthi** is a full-stack tourist safety platform that combines real-time emergency communication, secure authentication, and a cross-platform mobile app — designed to protect and empower travelers across India.

</div>

---

## 📋 Table of Contents

- [📌 Problem Statement](#-problem-statement)
- [✨ Features](#-features)
- [🛠️ Tech Stack](#️-tech-stack)
- [🏗️ Architecture](#️-architecture)
- [📁 Project Structure](#-project-structure)
- [⚡ Getting Started](#-getting-started)
- [🔧 Environment Variables](#-environment-variables)
- [📡 API Endpoints](#-api-endpoints)
- [📸 Screenshots](#-screenshots)
- [🔒 Security](#-security)
- [🚀 Future Enhancements](#-future-enhancements)
- [🤝 Contributing](#-contributing)
- [📄 License](#-license)

---

## 📌 Problem Statement

Tourists often face safety issues, difficulty accessing emergency services, and a lack of trusted local guidance while traveling. **Smart Tourist Saarthi** addresses this by providing a secure and intelligent platform that improves tourist safety, enables rapid emergency response, and offers travel assistance using modern web and mobile technologies.

---

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 🛡️ Tourist Safety
- Emergency SOS alert system
- Real-time location tracking
- Incident reporting system
- Tourist authentication
- Nearby safety assistance
- Wearable health alerts: abnormal heart rate, low blood oxygen, crash / fall

</td>
<td width="50%" valign="top">

### 📡 Real-Time Communication
- Live notifications via Socket.io
- Real-time emergency updates
- Instant alert broadcasting
- Multi-user event streaming
- Live chat between tourists and the control room (read receipts, location sharing)

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 📱 Mobile Application
- Cross-platform React Native app
- GPS & map integration
- User-friendly interface
- Mobile authentication system
- Chat tab with unread badge, emergency contacts & medical info in Profile
- 6 languages: English, हिन्दी, বাংলা, मराठी, தமிழ், తెలుగు (switch any time, remembered)
- Pair a smart band or watch (Bluetooth, Wi-Fi or demo) for live heart rate & blood oxygen

</td>
<td width="50%" valign="top">

### 🔐 Security & Auth
- JWT-based authentication
- bcryptjs password hashing
- Input validation & sanitization
- Rate limiting & secure routes

</td>
</tr>
</table>

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Runtime** | Node.js 18+ | Server-side JavaScript |
| **Framework** | Express.js 4.18 | REST API & middleware |
| **Database** | MongoDB + Mongoose | Primary data store |
| **Real-Time** | Socket.io | WebSocket communication |
| **Auth** | JWT + bcryptjs | Secure login system |
| **Mobile** | React Native | iOS & Android app |
| **Validation** | express-validator | Input sanitization |
| **Security** | Helmet + rate-limit | API hardening |
| **Testing** | Jest + Supertest + k6 | Unit, API & load tests |

---

## 🏗️ Architecture

```
┌──────────────────────────────────────┐
│        React Native Mobile App       │
└──────────────────┬───────────────────┘
                   │ REST API / WebSocket
┌──────────────────▼───────────────────┐
│       Node.js + Express Backend      │
│  ┌──────────┐  ┌───────────────────┐ │
│  │ Auth/JWT │  │   Socket.io Server│ │
│  └──────────┘  └───────────────────┘ │
└───────────┬──────────────────────────┘
            │
┌───────────▼──────────────────────────┐
│           MongoDB Database           │
└──────────────────────────────────────┘
```

---

## 📁 Project Structure

```
Smart-tourist-Saarthi-/
│
├── 📂 src/                         # Backend source code
│   ├── server.js                   # Entry point
│   ├── 📂 routes/                  # API route definitions
│   ├── 📂 controllers/             # Request handlers
│   ├── 📂 models/                  # Mongoose data models
│   ├── 📂 middleware/              # Auth, validation, errors
│   └── 📂 utils/
│       └── 📂 seeders/             # Database seeders
│
├── 📂 mobile app/
│   └── smart-tourist-app-main/     # React Native mobile app
│
├── 📂 public/                      # Static frontend assets
├── 📂 images/                      # App screenshots
├── 📂 docs/                        # Documentation
├── 📂 test/                        # Test suites
│   ├── test_backend_apis.js
│   ├── verify_database.js
│   └── load_test.js
│
├── .env                            # Environment variables
├── package.json
└── README.md
```

---

## ⚡ Getting Started

### Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org/) ≥ 18.x
- [MongoDB](https://www.mongodb.com/try/download/community) (local or Atlas)
- npm ≥ 9.x

### 1. Clone the Repository

```bash
git clone https://github.com/shivanshupandey4409/tourist-monitoring-.git
cd tourist-monitoring-
```

### 2. Install Backend Dependencies

```bash
npm install
```

### 3. Install Mobile App Dependencies

```bash
cd "mobile app/smart-tourist-app-main"
npm install
```

### 4. Seed the Database *(optional)*

```bash
npm run seed          # wipes and refills the demo data (tourist password: password123)
npm run seed:refresh  # same, and also rebuilds indexes - run this once after upgrading
```

### 5. Start the Development Server

```bash
npm run dev
```

> Server runs at **http://localhost:5000**

### 6. Run the Mobile App

Point the app at your backend in `mobile app/smart-tourist-app-main/.env.local`:

```env
# Your computer's LAN IP (phone and computer on the same Wi-Fi), or an ngrok / hosted URL
EXPO_PUBLIC_API_URL=http://192.168.1.7:5000/api
```

```bash
cd "mobile app/smart-tourist-app-main"
npx expo start        # then press a (Android) / i (iOS), or scan the QR code
```

> While developing, a local-network address (`192.168.x.x`, `10.x.x.x`, `localhost`) is automatically pointed at the computer Expo runs on, so the app keeps working when your Wi-Fi hands the computer a new IP. Public URLs (ngrok, a hosted server) and release builds use `EXPO_PUBLIC_API_URL` exactly as written.

**Health devices.** Demo mode and Wi-Fi bands work in Expo Go. Bluetooth bands and watches (standard Heart Rate `0x180D` and Pulse Oximeter `0x1822` services) need a development build, because Expo Go has no Bluetooth module: `npx expo run:android` (or an EAS development build).

The admin dashboard is served by the backend at **http://localhost:5000**.

---

## 🔧 Environment Variables

Create a `.env` file in the project root:

```env
# Server
PORT=5000
NODE_ENV=development

# Database
MONGO_URI=mongodb://127.0.0.1:27017/smart_tourist

# Authentication
JWT_SECRET=your_super_secret_jwt_key

# Admin
ADMIN_USERNAME=admin
ADMIN_PASSWORD=your_secure_password

# Optional
FRONTEND_URL=http://localhost:5000   # restricts CORS / Socket.IO origins (comma-separated)
SENSOR_API_KEY=some_device_key       # if set, wearables must send it as the x-device-key header
```

> In development, missing `JWT_SECRET` / admin credentials fall back to insecure defaults (`admin` / `admin123`) with a warning. In production (`NODE_ENV=production`) the server refuses to start without `JWT_SECRET`, and admin login is disabled without credentials.

> ⚠️ **Never commit your `.env` file to version control.**

---

## 📡 API Endpoints

**Auth column:** 🌐 public · 👤 tourist token · 🛡️ admin token · 🔑 either. Send tokens as `Authorization: Bearer <token>`.

### Tourist app

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/api/auth/register` | 🌐 | Register (`documentType`: `passport` / `aadhaar` / `driving_license`) |
| `POST` | `/api/auth/login` | 🌐 | Login & receive JWT |
| `GET` | `/api/auth/profile` | 👤 | Get own profile |
| `PUT` | `/api/auth/profile` | 👤 | Update name / phone / emergency contacts / `healthInfo` (blood group, allergies, medications, notes) |
| `POST` | `/api/location/update` | 👤 | Send location `{latitude, longitude, accuracy?}` and/or `{trackingActive}` |
| `GET` | `/api/location/history` | 👤 | Last known location |
| `POST` | `/api/emergency/panic` | 👤 | SOS - creates a Critical incident `{reason?, location?}` |
| `POST` | `/api/emergency/resolve` | 👤 | Mark self safe |
| `GET` | `/api/emergency/status` | 👤 | Own status, safety score, risk level |
| `POST` | `/api/incidents` | 👤 | Report incident, e.g. `{type: "Geofence Breach", fenceId, latitude, longitude}` |
| `POST` | `/api/kyc/initiate` | 👤 | Start KYC verification |
| `GET` | `/api/kyc/status` | 👤 | KYC status |
| `GET` | `/api/chat/messages?before=&limit=` | 👤 | Own chat with the control room, oldest → newest (`before` = message id, for older pages) |
| `POST` | `/api/chat/messages` | 👤 | Send `{text}` and/or `{location: {latitude, longitude}}` (max 30/min) |
| `POST` | `/api/chat/read` | 👤 | Mark the control room's messages as read |
| `GET` | `/api/chat/unread` | 👤 | Unread count for the app's Chat tab badge |
| `GET` | `/api/devices` | 👤 | Paired health device + latest reading |
| `POST` | `/api/devices` | 👤 | Pair `{type: "ble" \| "wifi" \| "demo", deviceId?, name?}`. A Wi-Fi band gets its `deviceKey` once, in this response |
| `DELETE` | `/api/devices` | 👤 | Remove the paired device |
| `POST` | `/api/devices/readings` | 👤 | Phone uploads `{heartRate?, spo2?, battery?, crash?}` from a Bluetooth or demo band (max 60/min) |
| `GET` | `/api/devices/readings?limit=` | 👤 | Recent readings of the paired device, newest first |
| `GET` | `/api/geofences` | 🔑 | List geofence zones |
| `GET` | `/api/attractions` | 🌐 | List attractions |

### Admin dashboard

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/api/admin/login` | 🌐 | Admin login `{username, password}` |
| `GET` | `/api/admin/dashboard/stats` | 🛡️ | Dashboard counters + recent incidents |
| `GET` | `/api/admin/tourists` | 🛡️ | Tourists with location/status |
| `GET` | `/api/admin/tourists/:id` | 🛡️ | Full profile: details, emergency contacts, medical info, trip, KYC (document no. masked), incidents, paired device and its last 30 readings |
| `GET` | `/api/admin/chats` | 🛡️ | Messages inbox: one row per tourist with last message + unread count, and `totalUnread` |
| `GET/POST` | `/api/admin/chats/:touristId/messages` | 🛡️ | Read / reply to one tourist's chat |
| `POST` | `/api/admin/chats/:touristId/read` | 🛡️ | Mark that tourist's messages as read |
| `GET` | `/api/admin/incidents?status=open\|all\|<status>` | 🛡️ | Incidents, most urgent first |
| `PATCH` | `/api/admin/incidents/:id` | 🛡️ | Update status (`Acknowledged`, `In Progress`, `Resolved`, `False Alarm`...) |
| `GET` | `/api/admin/analytics` | 🛡️ | 14-day incident trend, risk distribution |
| `POST/PUT/DELETE` | `/api/geofences[/:id]` | 🛡️ | Manage geofence zones |
| `GET` | `/api/tourists`, `/api/tourists/count` | 🛡️ | Tourist list / count |
| `GET` | `/api/sensor/tourist/:id`, `/api/sensor/device/:deviceId/latest` | 🛡️ | Wearable readings |

### Wearable (Wi-Fi band / ESP32)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/api/sensor/sensor-data` | device key | `{deviceId, heartRate?, spo2?, battery?, crash?, gps?}` (`heartbeat` also accepted). Opens an incident on a crash, heart rate outside 50–140 BPM, or blood oxygen below 90% |

Pair the band in the app (Profile → Health device → Wi-Fi band). The app shows the device ID, a key and the server URL to put in the band's firmware. The band sends the key as the `x-device-key` header:

```bash
curl -X POST http://<server>:5000/api/sensor/sensor-data \
  -H "Content-Type: application/json" -H "x-device-key: <key from the app>" \
  -d '{"deviceId":"ESP32-01","heartRate":78,"spo2":97,"battery":80}'
```

Keys are stored hashed. If `SENSOR_API_KEY` is set, it is accepted for every device as well. Alarms of one type open at most one incident per tourist every 5 minutes.

**Real-time (Socket.IO):** the dashboard connects with `{ auth: { token } }` (admin token) and receives `incident-created`, `incident-updated`, `emergency-resolved`, `emergency-alert`, `sensor-update`, `chat-message` and `chat-read` events. The tourist app connects with its own token and only receives its own `chat-message`, `chat-read` and `vitals-update` events.

**Chat notices:** an SOS, a wearable alarm, and the control room changing an incident's status (Acknowledged, In Progress, Resolved…) each post an automatic message into that tourist's chat, so both sides see what happened.

---

## 📸 Screenshots

Demo data: Priya Sharma, a tourist near Hawa Mahal in Jaipur, and the control room that looks after her.

### 📱 TrustTrip app (tourists)

<table>
<tr>
<td align="center" width="25%"><img src="docs/screenshots/app-login.png" alt="Sign in" width="200"><br><b>Sign in</b></td>
<td align="center" width="25%"><img src="docs/screenshots/app-login-hindi.png" alt="Sign in, in Hindi" width="200"><br><b>6 Indian languages</b></td>
<td align="center" width="25%"><img src="docs/screenshots/app-home.png" alt="Home" width="200"><br><b>Home</b>: SOS, live protection, quick actions</td>
<td align="center" width="25%"><img src="docs/screenshots/app-explore.png" alt="Explore places" width="200"><br><b>Explore</b>: places with safety info</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/app-chat.png" alt="Chat with the control room" width="200"><br><b>Chat</b> with the control room</td>
<td align="center"><img src="docs/screenshots/app-health.png" alt="Health device" width="200"><br><b>Smart band</b>: heart rate &amp; oxygen</td>
<td align="center"><img src="docs/screenshots/app-sos.png" alt="SOS" width="200"><br><b>SOS</b>: hold for 2 seconds</td>
<td align="center"><img src="docs/screenshots/app-map-alert.jpg" alt="Danger zone warning" width="200"><br><b>Danger zone</b> warning</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/app-map.jpg" alt="Safety map" width="200"><br><b>Safety map</b> with zones</td>
<td align="center"><img src="docs/screenshots/app-profile.png" alt="Profile" width="200"><br><b>Profile</b>: contacts &amp; medical info</td>
<td align="center"><img src="docs/screenshots/app-language.png" alt="Language" width="200"><br><b>Language</b> choice</td>
<td></td>
</tr>
</table>

### 🖥️ Control-room dashboard (police & tourism staff)

<table>
<tr>
<td align="center" width="50%"><img src="docs/screenshots/web-dashboard.png" alt="Dashboard"><br><b>Dashboard</b>: live map of tourists, open alerts, activity</td>
<td align="center" width="50%"><img src="docs/screenshots/web-profile.png" alt="Tourist profile"><br><b>Tourist profile</b> with live chat</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/web-profile-health.png" alt="Health device card"><br><b>Health device</b>: live heart rate &amp; blood oxygen</td>
<td align="center"><img src="docs/screenshots/web-emergency.png" alt="Emergency alerts"><br><b>Emergency alerts</b>: acknowledge, resolve, locate</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/web-geofence.png" alt="Geofence zones"><br><b>Geofence zones</b>: mark safe and danger areas on the map</td>
<td align="center"><img src="docs/screenshots/web-tourists.png" alt="Tourists"><br><b>Tourists</b>: search, filter and sort</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/web-messages.png" alt="Messages"><br><b>Messages</b> inbox</td>
<td align="center"><img src="docs/screenshots/web-analytics.png" alt="Analytics"><br><b>Analytics</b>: incidents, risk levels, types</td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/web-login.png" alt="Admin login"><br><b>Admin login</b></td>
<td></td>
</tr>
</table>

---

## 🔒 Security

- **JWT Authentication** — Stateless, signed tokens for session management
- **bcryptjs** — Industry-standard password hashing
- **Helmet.js** — HTTP security headers (XSS, CSRF, clickjacking protection)
- **Rate Limiting** — Prevents brute-force and DDoS attacks
- **Input Validation** — `express-validator` sanitizes all user inputs
- **Secure API Routes** — Protected endpoints with middleware guards

---

## 🚀 Future Enhancements

- 🤖 AI-based tourist assistant chatbot
- 🎙️ Voice-triggered SOS system
- 📶 Offline emergency mode
- 🌐 Multi-language support (Hindi, English, regional)
- 🧠 Smart travel recommendations engine
- 🔗 Blockchain KYC for verified guides

---

## 🌐 Deployment

| Layer | Recommended Platform |
|-------|---------------------|
| Backend | [Render](https://render.com) / [Railway](https://railway.app) |
| Database | [MongoDB Atlas](https://www.mongodb.com/atlas) |
| Mobile App | Expo / APK Release / Play Store |

```bash
# Production start
npm start
```

---

## 🧪 Testing

```bash
# Unit tests (Jest)
npm test

# API integration tests
npm run test:api

# Database verification
npm run test:db

# Load tests (requires k6)
npm run test:load
```

---

## 🤝 Contributing

Contributions are welcome!

1. **Fork** the repository
2. **Create** your feature branch — `git checkout -b feature/AmazingFeature`
3. **Commit** your changes — `git commit -m 'Add AmazingFeature'`
4. **Push** to the branch — `git push origin feature/AmazingFeature`
5. **Open** a Pull Request

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">

### ⭐ Smart Tourist Saarthi

Built with ❤️ using Node.js & React Native

**Developed by [Shivam Verma](https://github.com/Shivam-avish235)**

*If you found this helpful, please consider giving it a star!*

[![GitHub stars](https://img.shields.io/github/stars/shivanshupandey4409/tourist-monitoring-?style=social)](https://github.com/shivanshupandey4409/tourist-monitoring-)

</div>
