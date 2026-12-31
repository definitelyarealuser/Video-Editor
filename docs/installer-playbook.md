# One-line Mac installer: playbook

How the Sermon Video Editor installer was built, written so it can be rebuilt for a different app.
Hand this to Claude in another project and say "build me this installer for this app."

The target it hits: **a non-technical person on a Mac with nothing installed pastes one line into
Terminal, is never asked for a password, and ends up with a working app and a Desktop shortcut.**

---

## 1. The shape of the solution

Two steps, and only the first touches Terminal.

**Step 1 — one line, pasted into Terminal:**

```
bash -c "$(curl -fsSL https://raw.githubusercontent.com/OWNER/REPO/BRANCH/tools/install.command)"
```

**Step 2 — anything involving accounts, credentials or settings happens in the app's own UI**, not
in Terminal. See §5 — this split was not cosmetic, it was forced on us by repeated failures.

The script's contract:

| Rule | Why |
|---|---|
| No Homebrew, no Xcode tools, no password, no prerequisites | Each one is a place a non-technical person gets stuck, and sudo is a hard stop |
| Everything lands in one folder (`~/AppName`) | Uninstall = delete one folder. Nothing system-wide |
| Re-running it is the updater | One command to teach, not two |
| User data survives a re-run | `data/`, `uploads/`, `output/` are never overwritten |
| Optional components can fail without failing the install | A missing nice-to-have must not block a working app |

---

## 2. Why `bash -c "$(curl …)"` and not a downloadable file

This matters more than it looks. **Three separate delivery failures** hit real users before we
settled on the curl one-liner, and all three are invisible to the person experiencing them.

**a) The execute bit is stripped in transit.** Email and chat apps drop the execute permission off
attachments. Double-clicking then gives:

> "could not be executed because you do not have appropriate access privileges"

The trap: the user checks **Get Info**, sees read & write permission, and reasonably concludes the
error is wrong. Get Info does not display the execute bit at all. We lost a round trip to this.

**b) CRLF line endings.** If the file passes through anything that converts line endings, the
shebang becomes `#!/bin/bash\r` and macOS reports:

> "No such file or directory"

…which sends everyone hunting for a missing file. The missing "file" is the interpreter.

**c) Wrong path / renamed file** gives the identical "No such file or directory" message, so (b) and
(c) are indistinguishable from the error text alone.

**All three vanish if the bytes come from `curl` and are fed straight to `bash`** — no file on disk,
no permission bit, no line-ending conversion.

If you must send a file anyway, tell the person to type `bash ` (with a space) and then **drag the
file onto the Terminal window**. Never tell them to double-click it.

---

## 3. Step-by-step structure

Seven steps, each announcing itself. Progress output matters: a silent five-minute download looks
identical to a hang.

```bash
STEP=0
TOTAL=7
step() { STEP=$((STEP + 1)); printf '\n[%d/%d] %s\n' "$STEP" "$TOTAL" "$1"; }
say()  { printf '        %s\n' "$1"; }
```

### Step 1 — Identify the machine, bail early

```bash
case "$(uname -s)" in
  Darwin) ;;
  *) bail "This installer is for a Mac. This computer is running $(uname -s)." ;;
esac
case "$(uname -m)" in
  arm64)  NODE_ARCH="darwin-arm64"; CHIP="Apple Silicon" ;;
  x86_64) NODE_ARCH="darwin-x64";   CHIP="Intel" ;;
  *) bail "Unexpected kind of Mac processor: $(uname -m)." ;;
esac
```

`bail()` prints the problem, reassures the user nothing was broken, and waits for a keypress so the
Terminal window doesn't vanish before they can read it:

```bash
bail() {
  printf '\n❌  %s\n\n' "$1"
  printf 'Nothing on this Mac was changed in a way that matters.\n'
  read -n 1 -s -r -p "Press any key to close this window..." </dev/tty 2>/dev/null || true
  exit 1
}
```

`</dev/tty` is required — stdin is the curl pipe, so a bare `read` returns instantly.

### Step 2 — The app

```bash
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT

fetch "https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH" "$WORK/app.tar.gz" || bail "…"
mkdir -p "$APP_DIR"
tar xzf "$WORK/app.tar.gz" -C "$APP_DIR" --strip-components=1
mkdir -p "$APP_DIR/data" "$APP_DIR/uploads" "$APP_DIR/output" "$APP_DIR/runtime"
```

`codeload.github.com/.../tar.gz/refs/heads/BRANCH` needs no auth and no `git` on the machine.
`--strip-components=1` drops GitHub's wrapper folder. Because the tarball only contains tracked
files, untracked `data/`, `uploads/` and `output/` survive an update untouched — **this is what makes
re-running it safe as an updater.**

### Step 3 — A private copy of Node

```bash
fetch "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-$NODE_ARCH.tar.gz" "$WORK/node.tar.gz"
rm -rf "$APP_DIR/runtime/node-dist"; mkdir -p "$APP_DIR/runtime/node-dist"
tar xzf "$WORK/node.tar.gz" -C "$APP_DIR/runtime/node-dist" --strip-components=1
NODE_BIN="$APP_DIR/runtime/node-dist/bin"
export PATH="$NODE_BIN:$PATH"
"$NODE_BIN/node" -v >/dev/null 2>&1 || bail "Node downloaded but will not run on this Mac."
```

Official Node tarballs are self-contained and relocatable. Always **verify the binary actually
runs** — a download that completes is not a binary that works.

### Step 4 — Native binaries (the architecture trap)

> **The single most expensive bug in this build.** `ffprobe-static` ships an **x86_64 binary inside
> its arm64 folder**. It installs cleanly, then needs Rosetta to run at all — on every Apple Silicon
> Mac. We caught it by running `file` on the actual download rather than trusting the package name.

```bash
FFPROBE_ARM64="https://registry.npmjs.org/@ffprobe-installer/darwin-arm64/-/darwin-arm64-5.0.1.tgz"
FFPROBE_X64="https://registry.npmjs.org/@ffprobe-installer/darwin-x64/-/darwin-x64-5.1.0.tgz"
```

ffmpeg and ffprobe come from **different sources** as a result. Lesson: for any prebuilt native
binary, run `file` on what you actually downloaded and confirm the architecture.

Then clear the quarantine flag, or macOS refuses to run anything downloaded:

```bash
xattr -dr com.apple.quarantine "$APP_DIR/runtime" 2>/dev/null || true
"$APP_DIR/runtime/ffmpeg" -version >/dev/null 2>&1 || bail "ffmpeg downloaded but will not run."
```

The npm **registry** is a useful binary host even when you aren't using npm: plain tarballs over
HTTPS, versioned, no auth. Binaries can sit anywhere inside, so find rather than assume:

```bash
FOUND="$(find "$WORK/package" -name ffprobe -type f | head -1)"
```

### Step 5 — Dependencies and launcher

```bash
( cd "$APP_DIR" && "$NODE_BIN/npm" ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 ) \
  || ( cd "$APP_DIR" && "$NODE_BIN/npm" install --omit=dev --no-audit --no-fund >/dev/null 2>&1 ) \
  || bail "Could not install the app's components."
```

`ci` falls back to `install` because `ci` fails hard if the lockfile is out of step.

**The launcher must look in `runtime/` first**, and this bit bit us: the installer unpacks Node to
`runtime/node-dist/bin` while an earlier zip-based installer put it at `runtime/`. The launcher adds
both, and requires neither:

```bash
for dir in "$PWD/runtime" "$PWD/runtime/node-dist/bin"; do
  [[ -d "$dir" ]] && PATH="$dir:$PATH"
done
export PATH
```

The launcher should also **wait for the server to listen before opening the browser** rather than
sleeping a fixed time — a tab opened too early just shows "can't connect":

```bash
for _ in $(seq 1 60); do
  curl -fsS -o /dev/null "http://localhost:3000" 2>/dev/null && { open "http://localhost:3000"; break; }
  sleep 1
done
```

### Step 6 — Optional components that must never block the install

Our optional piece was Whisper (local speech-to-text). Two findings worth carrying over:

**Nobody ships a prebuilt macOS whisper.cpp binary.** Every project builds from source — Remotion,
the most-used wrapper, does `git clone` + `make`. Current versions need **cmake** too, which is not
part of Xcode Command Line Tools.

So the step tries, in order, and **gives up gracefully**:

1. Already installed (check known paths and `command -v`)
2. Homebrew, *only if already present* (`command -v brew`) — never install Homebrew, it needs sudo
3. Build from source, only if `cmake` + `git` + `xcode-select -p` all exist
4. Otherwise print a clear message and continue

```bash
if whisper_found; then WHISPER_READY=yes
elif command -v brew >/dev/null 2>&1; then …
elif command -v cmake >/dev/null 2>&1 && command -v git >/dev/null 2>&1 && xcode-select -p >/dev/null 2>&1; then …
else say "This Mac doesn't have the developer tools needed to set it up."; fi
```

If you do build, **link statically** so you can keep one file and throw the build tree away:

```bash
cmake -S src -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF
cmake --build build --config Release --target whisper-cli -j "$(sysctl -n hw.ncpu)"
```

Verified: produces a self-contained `build/bin/whisper-cli` (~2.5 MB, no project dylibs).

Large model/data files download separately — **no toolchain needed, so do that part
unconditionally**, and write to `.part` first:

```bash
elif fetch "$MODEL_URL" "$MODEL.part"; then
  mv "$MODEL.part" "$MODEL"      # named as the real thing only once complete
else
  rm -f "$MODEL.part"
fi
```

### Step 7 — Desktop shortcut, then launch

```bash
SHORTCUT="$HOME/Desktop/App Name.command"
cat > "$SHORTCUT" <<EOF
#!/bin/bash
cd "$APP_DIR" && ./start.command
EOF
chmod +x "$SHORTCUT"
open "$SHORTCUT"
```

Tell them explicitly: **leave the Terminal window open, closing it stops the app.** Non-technical
users close it immediately otherwise.

---

## 4. The `fetch` helper

```bash
fetch() {
  local url="$1" out="$2" code
  code="$(curl -fL --retry 3 --retry-delay 2 --connect-timeout 20 -o "$out" -w '%{http_code}' "$url" 2>/dev/null)"
  local status=$?
  if [[ $status -ne 0 ]]; then
    printf '        could not fetch %s\n' "$url"
    printf '        (curl gave up with code %s%s)\n' "$status" "$([[ -n "$code" ]] && printf ', HTTP %s' "$code")"
    return 1
  fi
}
```

`-f` matters: without it curl writes the **404 HTML page into your binary** and everything downstream
fails confusingly. `-L` matters: every one of these hosts redirects. Printing the URL and HTTP code
matters: "could not download" alone sends people to check their wifi when the real cause is a moved
file.

**Pin every version.** A version you tested beats whatever is newest the day someone runs it.

---

## 5. Step 2: moving credentials and settings (do this in the UI, not Terminal)

The first design shipped credentials as a base64 blob pasted in front of the command
(`CONNECTIONS="…" bash -c "$(curl …)"`). **It failed repeatedly** — chat apps wrap long lines, and a
helper script that printed the blob hit the same execute-bit problem as §2.

Replaced with: **"Copy setup code" in Settings on the working machine → paste into Settings on the
new machine.** A textarea in a browser has neither problem. Three bugs are worth inheriting:

**a) Allowlist what travels — never copy a whole data directory.** A blanket copy is a way to write
any file into the app folder from a pasted string. Validate each path: reject `..`, absolute paths,
backslashes, dotfiles, >2 segments, unexpected extensions — *and* re-check with
`path.relative(DATA_DIR, target).startsWith('..')` after resolving.

**b) Rotating refresh tokens belong to exactly one machine.** SoundCloud mints a new refresh token on
every renewal and kills the old one. Copying its token file to a second machine put both on one
token chain, each invalidating the other until one was locked out with `invalid_grant`. It surfaced
a week later as unrelated-looking breakage.

> **Rule: before copying any credential, check whether the provider rotates it.** Long-lived tokens
> (Vimeo) copy fine. Rotating ones must not travel — ship the client ID/secret instead and let the
> receiving machine do its own one-click OAuth, which gives it an independent chain.

**c) Never ship an index without the files it references.** The transfer had a size cap; oversized
graphics were dropped — but the *index listing them* still travelled. The receiving machine offered
graphics it didn't have, one got auto-selected, and ffmpeg died on a path nobody recognised. Two
fixes: drop the index with the files, **and** make the loader skip entries whose file is missing.

**d) Invalidate caches after writing files at runtime.** In-memory config caches must be cleared or
the import appears to do nothing until restart. Refresh UI state *before* showing the success
message, or the success message contradicts the checklist next to it.

---

## 6. Diagnosability

Two principles, both learned the hard way:

- **Never collapse distinct failures into one label.** A playlist row read `(not found)` whether the
  playlist was deleted, the login had expired, or the network was down. It sent us auditing the
  wrong subsystem for a week. Carry the real error through and label the common cases distinctly.
- **Expose raw errors somewhere reachable.** The API already returned the true cause in JSON while
  the UI showed the vague version. Being able to say "open `http://localhost:3000/api/...`" turned a
  week-long mystery into a 10-second diagnosis.

---

## 7. Adapting this

1. Set `APP_DIR`, `REPO`, `BRANCH`, and pin runtime versions.
2. Decide the runtime(s) to bundle. Check each prebuilt binary's **actual architecture** with `file`.
3. Keep `fetch`, `bail`, `step`/`say` as-is.
4. Mark optional components and make every one of them non-fatal.
5. Write the launcher to tolerate both runtime layouts and wait for the port.
6. Move all credential/settings transfer into the app UI.
7. `bash -n script` to syntax-check; test each branch with stubs (fake `brew`, fake `cmake`) since
   you usually can't test the real macOS paths from a Linux dev box.

**Be honest about what is untested.** The macOS-specific paths here were verified by reproducing each
failure mode and by building whisper.cpp with the exact flags on Linux — but the actual macOS build
and the Homebrew branch were never executed on a Mac before shipping. Say so rather than implying
full coverage.
