<div align="center">

<img src="docs/images/hero-banner.jpg" alt="PISS &amp; MISS — Physics-Based Comedy Arcade Game" width="100%" />

# 🎯 PISS & MISS
### *“Aim Lagao, Pressure Sambhalo, Balti Bhar Do!”*

**A deterministic 100-level physics-based cartoon comedy arcade game built with React, TypeScript, Phaser 3, Tailwind CSS, and Web Audio.**

[![100 Levels](https://img.shields.io/badge/Campaign-100%20Levels%20%2F%2010%20Worlds-ffbe0b?style=for-the-badge&logoColor=1e1b2e)](#the-100-level-campaign)
[![Playable Desktop & Mobile](https://img.shields.io/badge/Platform-Desktop%20%26%20Mobile-00b4d8?style=for-the-badge)](#controls-desktop--mobile)
[![Zero Pay-to-Win](https://img.shields.io/badge/Monetization-100%25%20Free%20%E2%80%A2%20No%20Shop-2ec4b6?style=for-the-badge)](#100-free--pure-skill-policy)
[![Tested](https://img.shields.io/badge/Tests-25%20Unit%20%2B%204%20E2E%20Passing-8338ec?style=for-the-badge)](#testing--level-validation)

</div>

--- 

## 🎮 Gameplay Showcase

| Classic Stickman & Trick Rings | Aerodynamic Fan & Wind Physics |
| :---: | :---: |
| <img src="docs/images/gameplay-stickman.png" alt="Stickman firing through trick ring" width="420" /> | <img src="docs/images/gameplay-fan-physics.png" alt="Updraft fan lifting stream over fence" width="420" /> |
| **Hand-drawn notebook stickman** with dynamic moving aiming hand, glowing pressure arrow & trick rings (`+200`). | **Real aerodynamic wind & fan zones** with directional airflow arrows that lift, curve, or blow back every droplet. |

| 🌙 Hit the Sun → Night Mode! | 📱 Mobile-First Touch Controls |
| :---: | :---: |
| <img src="docs/images/gameplay-night-mode.png" alt="Extinguishing the Sun triggers Night Mode" width="420" /> | <img src="docs/images/gameplay-mobile.png" alt="Mobile portrait gameplay controls" width="220" /> |
| **Secret Easter Egg:** Aim high at max pressure to extinguish the Sun — turning the sky starry night with a crescent moon! | **Built for both Desktop & Mobile:** Touch aim slider, drag-to-aim canvas, hold-to-aim D-pad, and thumb-friendly fire trigger. |

---
 
## ✨ Core Features

- **Custom 120 Hz Deterministic Physics Engine**: Frame-rate-independent fixed-timestep projectile solver (`FIXED_DT = 1/120` s) with swept OBB & circle collision checks — zero tunneling through thin walls, rotating bars, or moving platforms.
- **Notebook Stickman Hero**: Crimson red stickman with swept flat-top pompadour hair, expressive eyes/mouth reactions (`strain`, `celebrate`, `embarrassed`, `shocked`), and a live moving aiming hand while firing.
- **100 Unique Levels Across 10 Worlds**: Handcrafted progression from backyard training to wind tunnels, blinking airport gates, rotating cranes, reversed gravity labs, monsoon storms, mirrored controls, and the Level 100 Final Boss.
- **Ghost Replay & Rival Ghost**: Compare your previous shot (blue dashed trail) and your personal best (gold dashed trail) right on the canvas.
- **Funny Hinglish Commentary & Procedural Audio**: Web Audio synthesized cartoon SFX + Web Speech API (`en-IN`) voice commentary with anti-repetition, pitch variation, and synchronized Hinglish subtitles (`"AREEE WAH! Kya aim lagaya hai!"`, `"Oye! Target udhar hai!"`).
- **Bonus Arcade Modes**:
  - ⚡ **Speedrun 5** — Clear 5 levels against the clock
  - 🔥 **Endless Chaos** — Seeded procedural survival waves
  - 📅 **Daily Challenge** — Deterministic daily puzzle
  - 🎯 **Precision 2-Shot** — Strict 2-attempt sniper gauntlet
- **Skill-Based Achievements & Free Cosmetics**: Unlock 9 achievements and 6 stickman color themes purely through gameplay skill.

---

## 🛡️ 100% Free — Pure Skill Policy

**PISS & MISS** permanently forbids:
- In-game shops, paid coins, or microtransactions
- Paywalls, paid level skips, or pay-to-win power-ups
- Loot boxes or forced ads

Every level and every cosmetic reward is 100% free and unlocked solely through skill.

---

## 🗺️ The 100-Level Campaign

| World | Theme | Levels | Signature Mechanics |
| :---: | :--- | :---: | :--- |
| **1** | **Training Ground** | `1 – 10` | Basic aiming, pressure control, walls, balconies, trick rings |
| **2** | **Backyard Chaos** | `11 – 20` | Updraft & headwind fans, sliding buckets, smaller mugs |
| **3** | **City Madness** | `21 – 30` | Multi-story buildings, narrow windows, rooftops, elevators |
| **4** | **Airport Chaos** | `31 – 40` | Jet engine blasts, blinking security shutters, tarmac carts |
| **5** | **Construction Zone** | `41 – 50` | Rotating steel cranes, moving scaffolds, shaft drops, Level 50 Boss |
| **6** | **Gravity Lab** | `51 – 60` | Moon gravity (`0.3x–0.4x`), heavy gravity (`1.6x`), **Reversed Gravity** |
| **7** | **Extreme Weather** | `61 – 70` | Fierce headwinds, cyclone tailwinds, oscillating gusts, wind shear |
| **8** | **Impossible Mode** | `71 – 80` | 3-shot limits, needle-eye windows, twin fast rotors, 38px cups |
| **9** | **Chaos Dimension** | `81 – 90` | **Reversed controls**, triple airflow portals, hidden pots, center-stage duels |
| **10** | **Nightmare Challenge** | `91 – 100` | Clockwork hell, inverted boss pods, **Level 100 Golden Bucket Finale** |

---

## 🔬 Physics Architecture

The physics simulation lives entirely in `src/physics/` with **zero dependency on Phaser or React**, enabling headless unit testing and 100-level solvability verification:

- **Launch Velocity**: `vx = speed(pressure) * cos(angle)`, `vy = -speed(pressure) * sin(angle)`
- **Aerodynamic Forces**: `ax = windX - drag * vx`, `ay = gravity + windY - drag * vy`
- **Wind & Fan Zones**: `getEffectiveGlobalWind` & `sampleWindAt` combine global wind, sinusoidal gusts, pulsing fans, and chaos events at `(x, y, t)`.
- **Anti-Tunneling Collision**: Swept line-segment vs oriented bounding box (`segmentIntersectsBox`) and segment vs circle (`segmentIntersectsCircle`).
- **Shared Core**: Both the offline `simulateShot()` solver and the live `LiveStreamSession` droplet renderer step through `stepPhysicsParticle()`.

---

## 🎮 Controls (Desktop & Mobile)

### Desktop
| Key / Action | Effect |
| :--- | :--- |
| `←` / `→` | Adjust aiming direction (full `175°` sweep) |
| `↑` / `↓` | Fine-tune elevation angle |
| **Hold `SPACE`** | Charge stream pressure (`10% – 100%`) |
| **Release `SPACE`** | Fire stream! |
| **Mouse Click / Drag** | Aim directly toward cursor |
| `R` | Instant restart current level |
| `ESC` | Pause / Resume |
| `ENTER` | Confirm modal action (Next Level / Retry) |

### Mobile / Touch
- **Touch Aim Slider** (`-25°` to `175°`) for quick thumb aiming
- **Hold-to-Aim D-Pad** (`<` `^` `v` `>`) for fine angle control
- **Canvas Touch Drag** anywhere on the arena
- **HOLD TO SHOOT** thumb trigger button

---

## 🛠️ Tech Stack & Project Structure

```text
piss-and-miss/
├── public/                 # SVG favicon
├── docs/images/            # Cover artwork & verified gameplay screenshots
├── scripts/                # 100-level calibration & solvability CLI
├── src/
│   ├── audio/              # Web Audio SFX synthesizer & Hinglish voice engine
│   ├── components/         # React HUD, menus, world map, settings, achievements
│   ├── game/               # Phaser 3 MainScene & React-Phaser GameBridge
│   ├── levels/             # 10 world themes, 100 level configs & validator
│   ├── physics/            # Pure deterministic 120 Hz physics & stream simulator
│   ├── styles/             # Design tokens & Tailwind CSS theme
│   ├── systems/            # 3-star scoring, achievements, LocalStorage & modes
│   └── types/              # Shared TypeScript interfaces
└── tests/
    ├── unit/               # 17 physics tests + 100-level campaign validation
    ├── integration/        # Scoring, achievements, save migration & modes
    └── e2e/                # Playwright Chromium desktop & mobile tests
```

---

## 🚀 Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# TypeScript check & production build
npm run typecheck
npm run build

# Preview production build
npm run preview
```

---

## 🧪 Testing & Level Validation

```bash
# Run all 25 unit & integration tests (Vitest)
npm test

# Validate all 100 campaign levels for geometry clearance & solvability
npm run validate:levels

# Run full Playwright E2E suite (desktop, mobile 390x844, modes & Sun-to-Night)
npm run test:e2e
```

---

## 📜 Known Limitations

- Playwright CLI v1.65+ requires Node.js `>= 20`; this project pins `@playwright/test@1.48.2` for Node 18 compatibility.
- Web Speech API (`speechSynthesis`) voice quality varies by OS/browser; synchronized Hinglish captions and Web Audio SFX fallbacks always remain active.
