# Syndicate Systems

**Engineering Asymmetry.** A personal project portfolio presented as the product catalogue of a fictional 1978 computer corporation. Its S32 GE (Super 32 Groovy Edition) terminal runs the catalogue as native 6502 machine code in a browser or on a 40-column Commodore PET.

## Run and build

```sh
npm start
npm test
```

Open [the local terminal](http://127.0.0.1:4173/). Node 22 or later is sufficient to serve the checked-in site and run the guest tests. There are no npm dependencies. The [accessible directory](site/directory.html) works without scripting. The [standalone PET program](site/syndicate.prg) is the same binary the browser loads.

To rebuild, install [cc65](https://cc65.github.io/) and put `ca65` and `ld65` on PATH, or set `CA65` and `LD65` to the executable paths. Run `npm run build`. This compiles the native program, generates the numeric link table, and rebuilds the HTML directory from the checked-in snapshot.

## Operating the terminal

- The S32 GE starts automatically with a short native splash. Cycle Power to watch the browser type `LOAD "SYNDICATE",8` and `RUN` into the emulated terminal at the original pace. Reduced motion skips the delays.
- Press a displayed number or tap an on-screen entry. The physical keypad and the expandable keyboard send the corresponding PET key codes.
- Use Up/Down and Enter to select. On multi-page lists, use Left/Right or P/N. Press B, Delete on PET hardware, or Escape in the browser to go back. H returns to the main menu.
- Select a source or release action to open its GitHub destination. If the browser blocks the tab, follow the link under the terminal.
- Toggle CRT effects at the operator panel. They start enabled and the browser remembers the setting when local storage is available.

The site prefers locally installed ITC Avant Garde Gothic for headings and Frutiger for secondary type. Headings fall back to the bundled [League Spartan](https://fontsource.org/fonts/league-spartan) Latin 700 WOFF2 under the [SIL Open Font License](site/assets/league-spartan-OFL.txt). Secondary text falls back to system fonts. [ITC Avant Garde Gothic licensing](https://www.myfonts.com/collections/avant-garde-gothic-font-itc) · [Frutiger licensing](https://www.myfonts.com/collections/frutiger-tr-font-linotype)

## Update the catalogue

The editable manifest is [catalogue/projects.json](catalogue/projects.json). Run `npm run refresh` to regenerate it through the GitHub API, then review the diff and run `npm run build && npm test`. The refresh script reads the public owner's repository list, README, top-level contents, and GitHub releases. It excludes forks, private repositories, empty repositories, and profile or hosting shells. It files software projects by repository evidence and uses GitHub descriptions unless an override supplies one. The latest stable GitHub release takes priority over previews. Download actions point to a published asset when one is selected, otherwise the action opens the release page.

Use [catalogue/overrides.json](catalogue/overrides.json) to persist editorial choices through refreshes. A repository name can map to `category` (`chess`, `ps2`, or `misc`), `description`, and/or `exclude: true`. Review automated classification when a project is newly added or its purpose changes. An optional `GITHUB_TOKEN` raises the API rate limit. The refresh replaces the snapshot only after the complete fetch succeeds. Visitors read bundled files and can browse every catalogue screen without the GitHub API.

To categorize a public repository automatically, add one of these topics in its GitHub **About** settings.

| GitHub topic | Portfolio category |
| --- | --- |
| `syndicate-chess` | Chess Engines |
| `syndicate-ps2` | PS2 Utilities |
| `syndicate-misc` | Miscellaneous Projects |

A category override takes precedence. The refresh uses repository contents when no category topic is present or when several are present. Each listing also needs a GitHub description or description override. [Adding GitHub topics](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics)

The starting snapshot covers NeoBlue, NeoStella and TXR0-Save-Editor. The first two are UCI chess engines. TXR0-Save-Editor is a PS2 save utility. Miscellaneous is empty in this snapshot. Read the upstream evidence in the respective repositories. [NeoBlue](https://github.com/Voccccc/NeoBlue) · [NeoStella](https://github.com/Voccccc/NeoStella) · [TXR0-Save-Editor](https://github.com/Voccccc/TXR0-Save-Editor)

## PET hardware and VICE

Use a 40-column PET with 32 KB RAM. Transfer `syndicate.prg` to a PET-readable disk or compatible drive, then use `LOAD "SYNDICATE",8` and `RUN`. The file loads at `$0401` and contains a BASIC `SYS 1037` entry line. Press Return on the Syndicate Systems splash screen to open the catalogue. The program uses the graphics character set, screen RAM, and the PET GETIN vector. Archive requests report `WEB LINK OFFLINE` when the browser board is absent.

```sh
xpet -model 3032 -ramsize 32 -autostart site/syndicate.prg
```

VICE is a test tool and requires its own PET system ROMs. The program targets the 40-column screen layout. Physical hardware timing and 80-column PET models were outside the verification run. [VICE PET manual](https://vice-emu.sourceforge.io/vice_6.html)

### Verification

- VICE 3.10 on the PET 3032 booted the updated PRG via BASIC, showed the S32 GE splash, and entered the catalogue on Return. The earlier PET 4032 check covered native navigation, the release record, back navigation, and the offline archive message.
- The in-app browser verified the S32 GE power cycle, the Corporate Information screen, and the updated masthead logo. Earlier Chromium and Firefox checks covered keyboard and touch navigation, CRT controls, popup fallback, and the script-free directory.
- The guest tests exercise real machine code, including bridge acceptance and absence. A separate six-record fixture verified page changes and back navigation to the originating page.

## Architecture and redistribution audit

| Candidate | Decision |
| --- | --- |
| [Thomas Skibo’s PET 2001 emulator](https://github.com/skibo/skibo.github.io/tree/6759471ee31fb97ed8f75b9c7ed88f5f77226411/6502/pet2001) | Reuse the CPU with its BSD-2-Clause header. The PET emulator established the bus and screen layout. Its ROM module explicitly attributes the firmware to Commodore and supplies no redistribution grant. |
| [Retro-Jack’s Skibo derivative](https://github.com/Retro-Jack/pet2001/tree/genx) and [mass:werk’s PET 2001](https://www.masswerk.at/pet/) | Evaluated their PET keyboard, timing and browser integration. Their wider firmware, disk and I/O support exceeds the catalogue’s needs. The browser bundle uses the upstream Skibo CPU revision documented below. |
| [cc65](https://github.com/cc65/cc65) | Use the zlib-licensed ca65 assembler and ld65 linker. Build tools are external and the PRG contains no cc65 runtime library. |
| [VICE](https://vice-emu.sourceforge.io/) | Use the GPL-licensed emulator for independent PET verification. Its PET firmware is separately attributed to Commodore. VICE and its firmware stay outside the web deployment. |

The deployed CPU source is [Skibo’s cpu6502.js](https://github.com/skibo/skibo.github.io/blob/6759471ee31fb97ed8f75b9c7ed88f5f77226411/6502/js/cpu6502.js), pinned to commit `6759471ee31fb97ed8f75b9c7ed88f5f77226411`. The vendored copy adds an ES module export. The complete BSD notice is retained in [the source](site/vendor/cpu6502.js). The deployment contains original companion firmware and original bitmaps for the screen codes used here. Commodore BASIC, KERNAL and character ROM images are absent. Product downloads are links to publisher assets.

The browser bus implements 32 KB RAM, the PET’s 1,000 visible screen bytes at `$8000`, a reset vector to the original S32 GE firmware at `$F000`, and a four-byte `GETIN` shim that reads a PETSCII input FIFO. The firmware echoes the loader commands, requests the mounted PRG through a virtual disk register, and enters at the BASIC stub’s target. It implements the catalogue's two-command boot sequence. The core budgets active cycles at 1 MHz and parks at an empty keyboard poll. Canvas glyphs come from the guest's screen bytes. The browser reads keyboard hit hints from the guest, then sends the same key through the same FIFO as the keypad.

| Browser board address | Direction | Operation |
| --- | --- | --- |
| `$9000–$9003` | Read | `S32G` signature. Hardware without the board skips the browser interface. |
| `$9004` | Write | One-byte archive ID. The browser resolves IDs against the generated GitHub allowlist. |
| `$9008` | Read | PETSCII keyboard FIFO for the compatibility firmware. |
| `$9009` | Write/read | Load the mounted PRG with a write of 1. Read back the success flag. |
| `$9010–$9028` | Write | Optional PETSCII key hint for a click or tap on each screen row. |

## Deploy to GitHub Pages

Set **Settings → Pages → Source** to **GitHub Actions**. The **Build and deploy the PET catalogue** workflow runs daily at 09:23 UTC, on pushes to `main`, and on manual dispatch. It refreshes public repository metadata in the runner, applies the checked-in overrides, and builds and tests the PRG and HTML directory from the same snapshot before publishing `site/`. The checked-in snapshot remains available for local builds. A failed refresh or build leaves the last successful deployment live. GitHub disables scheduled workflows in public repositories after 60 days without repository activity. [GitHub Actions scheduling](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
