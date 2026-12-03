<div align="center">
  <img src="src/assets/qblink-logo.png" alt="Qblink Logo" width="72" height="72" />
  <h1>Qblink</h1>
  <p><strong>Customer Flow Intelligence Platform — The line still exists. Nobody has to stand in it.</strong></p>

  <p>
    <a href="https://qblink.tech"><img src="https://img.shields.io/badge/Live%20Site-qblink.tech-0f766e?style=for-the-badge" alt="Live Site" /></a>
    <img src="https://img.shields.io/badge/React-18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Supabase-Realtime-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Tailwind%20CSS-3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  </p>
</div>

---

## Overview

**Qblink** turns chaotic walk-in traffic into a calm, browser-native digital queue. Customers scan a QR code or open a link in any mobile browser—no app download or signup friction—to receive a live token, track their real-time position, and get notified when their turn is ready. Businesses manage counters, tokens, wait-time forecasts, and peak-hour analytics from a single dashboard with zero dedicated hardware.

> Live at **[qblink.tech](https://qblink.tech)**

![Qblink Hero — qblink.tech](docs/screenshots/hero.png)

---

## Product Showcase

### Real-Time Customer Waiting Experience
Customers receive an instant browser token, watch their live position and estimated wait update via Supabase Realtime, and get turn-ready alerts without hovering near the counter.

![Qblink Live Waiting Experience — qblink.tech](docs/screenshots/live-waiting.png)

### Calm Counter & Operator Dashboard
Staff can call next, skip, recall, pause queues, monitor hourly flow intensity, track flow health scores, and generate print-ready QR signage in one place.

![Qblink Operator Dashboard — qblink.tech](docs/screenshots/operator-dashboard.png)

### Zero-App, Hardware-Free Architecture
Built for clinics, salons, restaurants, pharmacies, and service counters—go live in under 2 minutes with no proprietary kiosks or native app installs.

![Qblink Core Features — qblink.tech](docs/screenshots/features-bento.png)

---

## Key Capabilities

- **Customer Portal (`/customer-dashboard`, `/join/:queueId`)**: Instant QR/link queue joining, live token tracking, arrival confirmation, and turn sound/notification alerts.
- **Business Operator Portal (`/dashboard`)**: Live counter queue controls, multi-queue management, print-ready QR kit generator (`A4` poster, `A5` standee, square sticker), pickup order management, and queue health insights.
- **Public Kiosk Display (`/display/:queueId`)**: Full-screen waiting room display with live "Now Serving" updates and scannable join QR card.
- **Platform Admin Panel (`/admin`)**: Real-time overview across businesses, customers, live queues (with per-queue QR viewer, pause/resume/reset), analytics, leads, announcements, and system settings.
- **Interactive Demos & Calculators (`/pitch`, `/roi`, `/industries`, `/chaos-to-clarity`)**: Live queue simulator, ROI calculator, and industry-specific flow previews.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, React Router |
| **Styling & Motion** | Tailwind CSS, shadcn/ui (Radix UI), Framer Motion, GSAP, Three.js (`@react-three/fiber`) |
| **Backend & Realtime** | Supabase (Auth, Postgres, Realtime subscriptions, RPCs) |
| **Charts & QR** | Recharts, `qrcode.react`, `jsqr` |
| **Mobile Wrapper** | Capacitor (Android & iOS) |
| **Testing** | Vitest, Testing Library, Playwright |

---

## Getting Started

### Prerequisites
- Node.js 18+ (or Bun)
- A Supabase project

### Installation

```bash
git clone https://github.com/devanshdoshi8-byte/qblink.git
cd qblink
npm install
```

Copy `.env.example` to `.env` and fill in your Supabase credentials:

```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production bundle |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint across the project |
| `npm test` | Run unit and component tests with Vitest |
| `npm run test:e2e` | Run end-to-end tests with Playwright |

---

<div align="center">
  <sub>Built by the Qblink team · <a href="https://qblink.tech">qblink.tech</a></sub>
</div>
