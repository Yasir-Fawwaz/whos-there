# Changelog

## 0.2.0

- New look: a small pop-up card with a soft clay owl, instead of a full page.
- The scarf and the card now show how careful to be: green (routine), orange (have a look), red (look carefully). The owl looks worried on red.
- New careful kinds: `push` (git push, publish, deploy) and `admin` (sudo, system or global installs, `curl | sh`), plus `plan` for plan approval.
- The owl knocks on the folder itself instead of a door. New sleepy, question and waving scenes.
- `whos-there open` opens a small app window when Chrome, Edge, Brave or Chromium is installed. `--tab` or `WHOS_THERE_WINDOW=tab` keeps the old browser tab.
- README GIFs are recorded with Pillow, no ffmpeg needed.
- The owl now appears inside Claude Code itself, above the message box, whenever Claude asks for permission (desktop app, VS Code, mobile; a one-line note in the terminal).
- The owl can speak: a voice row on the card with Speak, a choice of three natural voices (Heart, Bella, Michael) and Auto-speak. Choices are remembered. Spoken lines never include paths or commands.
- Commands that go online, such as `curl`, now say "Wants to go online using a command".

## 0.1.0

- First release: owl viewer with 14 scenes, Claude Code plugin with hooks, `emit` command and HTTP endpoint for any agent, offline demo.
