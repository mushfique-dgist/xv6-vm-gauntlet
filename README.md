<div align="center">

<img src="docs/media/icon.svg" width="76" alt="">

# xv6 VM Gauntlet

**Practice RISC-V Sv39 virtual memory and xv6 copy-on-write `fork()` until you can trace every fault.**

Interactive labs, timed mock quizzes and a hover glossary, in one page that runs in the browser
on a phone or a desktop, or offline as a single HTML file.

[![Open the trainer](https://img.shields.io/badge/Open-Live%20trainer-0F766E?style=for-the-badge&logo=githubpages&logoColor=white)](https://mushfique-dgist.github.io/xv6-vm-gauntlet/)
[![CI](https://img.shields.io/github/actions/workflow/status/mushfique-dgist/xv6-vm-gauntlet/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/mushfique-dgist/xv6-vm-gauntlet/actions/workflows/ci.yml)
[![Pages](https://img.shields.io/github/actions/workflow/status/mushfique-dgist/xv6-vm-gauntlet/pages.yml?branch=main&style=for-the-badge&label=Pages)](https://github.com/mushfique-dgist/xv6-vm-gauntlet/actions/workflows/pages.yml)
[![License](https://img.shields.io/github/license/mushfique-dgist/xv6-vm-gauntlet?style=for-the-badge&color=0F766E)](LICENSE)

![The mission hub: a start button, quick drill, score summary and the seven topic sectors](docs/media/desktop-preview.png)

<sub>Real rendering of the landing page at 1280×800 with no saved progress.</sub>

</div>

## What it is

xv6 VM Gauntlet is a study tool for two connected topics: how RISC-V Sv39 translates a virtual
address through a three-level page table, and how xv6-riscv implements copy-on-write `fork()`
on top of it. Each topic has a small visual lab you can poke at, followed by questions in the
same formats a written OS exam uses: pick one, fill in the C, trace the hex, explain in one
sentence, and predict a test's printed output.

Open the [live page](https://mushfique-dgist.github.io/xv6-vm-gauntlet/) and start with sector
00. Nothing to install, no account.

## What's inside

| Part | What you do there |
| --- | --- |
| **Seven topic sectors** | Work through them in order, each with a short briefing, an interactive lab and graded questions. |
| **Interactive labs** | Visual diagrams of physical memory, PTE flags, reference counts, the store-fault path, `copyout()`, and the Sv39 tree with 2 MB superpages. |
| **Timed mock quizzes** | Three 15-minute, 100-point closed-book runs: COW focus, superpage focus, and combined. Answers are graded against a rubric, including checks for using the helper names the prompt gives you. |
| **5-minute quick drill** | 14 rapid multiple-choice cards with a per-card timer and a one-line fact after each answer. |
| **Redemption arena** | Every question you missed is queued here until you get it right. |
| **Hover glossary** | Hover over a term, flag, register, function or address pattern for a plain-English explanation. Around 50 entries; toggle it off from the top bar. |
| **Key Rules sheet** | A one-screen cheat sheet of the rules that matter most. Press <kbd>K</kbd> to open it. |
| **Saved progress** | Scores, completed sectors and missed questions are stored in your browser's `localStorage`. |

### Sectors

| # | Sector |
| --- | --- |
| 00 | Virtual Memory & PTE Basics |
| 01 | COW Fork & Reference Counting |
| 02 | Store Fault & The Ref=1 Shortcut |
| 03 | Kernel `copyout()` & COW |
| 04 | Sv39 3-Level Tree & 2 MB Superpages |
| 05 | Demotion, Shrink, Pool Lock & TLB |
| 06 | Modified `cowtest.c` Output Traces |

<div align="center">
<img src="docs/media/mobile-preview.png" width="300" alt="The trainer on a 390×844 phone screen">
<br>
<sub>The same page on a 390×844 phone screen.</sub>
</div>

## Use it offline

`npm run build` writes a second copy of the app to `dist/xv6_vm_gauntlet_portable.html`. It is
one self-contained file of about 856 KB, with all scripts, styles and fonts inlined. Open it
straight from disk (`file:///`) on a machine with no network; it makes no requests.

## Build it yourself

You need Node.js 22 (what CI uses) and npm.

```bash
git clone https://github.com/mushfique-dgist/xv6-vm-gauntlet
cd xv6-vm-gauntlet
npm ci
npm run dev      # local dev server
npm run build    # outputs dist/index.html + portable single-file dist/xv6_vm_gauntlet_portable.html
```

Built with React 19, TypeScript and Vite. Two workflows run on GitHub Actions:

| Workflow | When | What |
| --- | --- | --- |
| [`ci.yml`](.github/workflows/ci.yml) | Every push and pull request | Clean install and build on Node 22. |
| [`pages.yml`](.github/workflows/pages.yml) | Push to `main` | Builds and deploys `dist/` to GitHub Pages. |

## Limits

- **It covers one slice of xv6.** Sv39 paging, COW `fork()`, store faults, `copyout()` and 2 MB
  superpages. Scheduling, file systems, locking in general and other labs are not here.
- **Grading is pattern-based.** Code blanks and one-sentence answers are normalised and matched
  against expected forms and keywords. A correct answer phrased in an unexpected way can be
  marked wrong, and a lucky guess can pass. Treat scores as a guide.
- **It is not xv6.** The labs are simplified models for building intuition. Nothing runs real
  RISC-V code or boots a kernel; check details against the xv6-riscv source.
- **Progress stays in one browser.** Clearing site data, private windows, or switching devices
  starts you from zero. The portable file keeps its own progress separate from the live site.
- **The glossary is built for a mouse.** It follows the pointer, so on a phone it only appears where the browser turns a tap into a mouse move.
- **No automated tests yet.** CI checks that the project type-checks and builds.

## License

[MIT](LICENSE)
