# Contributing to MX Player PC

Thank you for your interest in contributing to **MX Player PC**! We warmly welcome contributors from **all countries and backgrounds** — whether you are fixing a typo, adding a language translation, improving video codec support, or building macOS/Linux packages.

---

## Ways to Contribute

1. **Report Bugs** — Found a broken format, subtitle sync bug, or UI glitch? Open a [Bug Report](../../issues/new?template=bug_report.md).
2. **Suggest Features** — Have an idea to make MX Player PC even better? Open a [Feature Request](../../issues/new?template=feature_request.md).
3. **Translate & Localize (Global Contributors)** — Help bring MX Player PC to users in your country by contributing localized UI strings or translated README guides (e.g., `docs/README.bn.md`, `docs/README.es.md`, `docs/README.ar.md`, `docs/README.hi.md`).
4. **Submit Code & UI Improvements** — Fork the repository, implement your change, verify it builds cleanly, and open a Pull Request.

---

## Development Workflow

### 1. Fork & Clone
Click **Fork** on GitHub, then clone your fork locally:
```bash
git clone https://github.com/<your-username>/mx-player-pc.git
cd mx-player-pc
git remote add upstream https://github.com/rayhanul-islam-git/mx-player-pc.git
```

### 2. Install & Verify Prerequisites
Make sure you have **Node.js 20+** and **FFmpeg** installed, then install dependencies:
```bash
npm install
```

### 3. Create a Feature Branch
Use a descriptive branch name:
```bash
git checkout -b feat/your-feature-name
# or
git checkout -b fix/your-bug-fix
# or
git checkout -b i18n/spanish-translation
```

### 4. Make Your Changes & Test Locally
Before opening a Pull Request, verify there are no TypeScript or build errors:
```bash
npm run typecheck
npm run build
```
Launch the app (`npx electron .`) and test your changes manually. If you edited the companion website in `website/`, test both **Day Mode** and **Night Mode** across desktop and mobile viewports.

### 5. Commit with Clear Messages
We follow [Conventional Commits](https://www.conventionalcommits.org/):
- `feat: add HLS m3u8 streaming support`
- `fix: preserve subtitle offset after seeking`
- `docs: add Hindi translation for README`
- `style: improve mobile spacing on web demo`

### 6. Push & Open a Pull Request
```bash
git push origin feat/your-feature-name
```
Open a Pull Request against `main` using our Pull Request template. Include screenshots or a short screen recording for UI changes.

---

## Code Guidelines

- Keep TypeScript strict — avoid `any` unless unavoidable.
- Never commit secrets, API keys, or large compiled binaries (`.exe`, `.dmg`, `node_modules/`).
- Keep PRs focused on a single feature, fix, or translation so reviews stay fast and clear.

---

## Community Standards

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold a welcoming, respectful environment for contributors worldwide.
