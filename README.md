# Kairo

[![CI](https://github.com/umer-78/kairo/actions/workflows/ci.yml/badge.svg)](https://github.com/umer-78/kairo/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-black)
![React](https://img.shields.io/badge/React-19-61dafb)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle-336791)
![License](https://img.shields.io/badge/license-MIT-green)

A personal AI workspace that runs on your own server: **chat, live research, AI
agents, a data lab, code lab, image and video studio, model fine-tuning and
permission-based actions on your Mac**, with everything stored in your own
PostgreSQL database.

It works out of the box on a free text and image tier, and picks up OpenAI,
Anthropic, Gemini, Replicate, Ollama, ComfyUI or any OpenAI-compatible endpoint
as soon as you add a key or a URL.

![Kairo landing page](docs/screenshots/landing.webp)
![The Today dashboard](docs/screenshots/today.webp)

## Features

**Think and research**
- Chat with memory, attachments, voice input and shareable read-only links
- Live web research through Brave Search or Tavily, with sources shown
- Knowledge sources and repository Q&A over your own code

**Agents and playbooks**
- Multi-step agents built from AI reasoning, research, media and delivery steps
- Manual, scheduled or webhook triggers, with every run's evidence kept
- Ready-made templates and an AI designer that drafts an agent from a sentence

**Create**
- Image and video generation (free tier, OpenAI, Replicate, ComfyUI), plus a local SVG renderer
- Code Lab that runs JavaScript in the browser and saves artifacts
- Data Lab: upload a CSV, get column profiles, correlations, charts and AI answers

**Models**
- Build training sets, fine-tune through OpenAI or MLX on a Mac, and evaluate the results
- Switch the default provider and model from the workspace

**Mac actions**
- A dependency-free companion script (`public/kairo-companion.mjs`) links a Mac
- It only reaches the folders you share with `--root`, uses a per-device token,
  and risky actions wait for your approval in the workspace

![AI Agents](docs/screenshots/ai-agents.webp)
![Visual Studio](docs/screenshots/visual-studio.webp)
![Data Lab](docs/screenshots/data-lab.webp)
![Mac Actions](docs/screenshots/mac-actions.webp)

## Run it

Requirements: Node.js 20 or later and PostgreSQL 14 or later.

```bash
git clone https://github.com/umer-78/kairo.git
cd kairo
npm install
cp .env.example .env.local      # set DATABASE_URL, and KAIRO_PASSWORD if others can reach it
npx drizzle-kit push            # create the tables
npm run dev                     # http://localhost:3000
```

For production, run `npm run build` and `npm start`.

## Security

- **Set `KAIRO_PASSWORD` before Kairo is reachable from any other device.** With it set,
  every page and API route needs a signed, HTTP-only session cookie, and repeated wrong
  passwords are slowed down. Without it, Kairo assumes it is only on your own machine.
- API keys stay in environment variables on the server and never reach the browser.
- The Mac companion signs every call with its own device token and is confined to the
  folders you share. Rotate the token from Mac Actions at any time.
- External schedulers call `POST /api/agents/tick` with `CRON_SECRET` as a bearer token.

## Configuration

Every setting is an environment variable; `.env.example` lists them all with notes.
Only `DATABASE_URL` is required.

## Checks

```bash
npm run typecheck
npm run lint
npm run build
```

CI runs all three against a fresh PostgreSQL on every push and pull request.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM ·
PostgreSQL · Recharts · Framer Motion

## License

MIT
