#!/bin/bash
#
#   Sermon Video Editor - complete installer for a Mac that has nothing on it
#   ========================================================================
#
#   EASIEST WAY - nothing to download, nothing to double-click. Open Terminal (press Cmd+Space,
#   type Terminal, press Return), paste this one line, and press Return:
#
#       bash -c "$(curl -fsSL https://raw.githubusercontent.com/definitelyarealuser/Video-Editor/claude/sermon-video-editor-fa7r7w/tools/install-sermon-video-editor.command)"
#
#   IF YOU WERE SENT THIS AS A FILE, run it like this - type `bash ` with a space, then drag the
#   file onto the Terminal window, then press Return:
#
#       bash ~/Downloads/install-sermon-video-editor.command
#
#   Do NOT expect double-clicking to work on a file that was emailed or messaged to you. macOS
#   strips the "this is a program" permission off anything that arrives that way, and the error
#   it gives - "could not be executed because you do not have appropriate access privileges" -
#   does not mention permissions you can see in Get Info, because Get Info does not show that
#   particular one. Running it with `bash` sidesteps it entirely.
#
#   This is the only thing that has to be run in Terminal. It installs everything the app needs
#   to work: Node, ffmpeg, the app itself, and the listening program that suggests sermon titles.
#   It needs no Mac password and nothing installed beforehand. Everything lands inside the app's
#   own folder, so uninstalling is deleting one folder.
#
#   The Vimeo and SoundCloud accounts, the showcases and playlists, and the saved graphics are
#   NOT set up here - they are the second step, and it happens in the browser:
#
#       On the Mac that already works:  Settings  ->  "Copy setup code"
#       On this Mac, once it opens:     Settings  ->  paste it  ->  "Load it"
#
#   Safe to run again at any time: that is also how you update to a newer version of the app.
#   Your saved graphics, connections and settings are kept.
#
set -uo pipefail

APP_DIR="$HOME/Video-Editor"
REPO="definitelyarealuser/Video-Editor"
# NOTE: update this once this work has been merged into main.
BRANCH="claude/sermon-video-editor-fa7r7w"

# Pinned on purpose rather than resolved live: a version that was tested beats whatever is newest
# on the day someone runs this.
NODE_VERSION="v22.23.4"
FFMPEG_RELEASE="b6.0"
FFPROBE_ARM64="https://registry.npmjs.org/@ffprobe-installer/darwin-arm64/-/darwin-arm64-5.0.1.tgz"
FFPROBE_X64="https://registry.npmjs.org/@ffprobe-installer/darwin-x64/-/darwin-x64-5.1.0.tgz"
WHISPER_VERSION="v1.7.6"

STEP=0
TOTAL=7
step() { STEP=$((STEP + 1)); printf '\n[%d/%d] %s\n' "$STEP" "$TOTAL" "$1"; }
say() { printf '        %s\n' "$1"; }

bail() {
  printf '\n❌  %s\n\n' "$1"
  printf 'Nothing on this Mac was changed in a way that matters - the app just is not\n'
  printf 'set up yet. Send this whole window to whoever gave you this file.\n\n'
  read -n 1 -s -r -p "Press any key to close this window..." </dev/tty 2>/dev/null || true
  echo ""
  exit 1
}

printf '\n'
printf '   Sermon Video Editor\n'
printf '   ===================\n'
printf '\n'
printf '   Setting everything up. Takes a few minutes, mostly downloading.\n'
printf '   You will not be asked for a password.\n'

# ─────────────────────────────────────────────────────── 1. which Mac is this
step "Working out what kind of Mac this is…"
case "$(uname -s)" in
  Darwin) ;;
  *) bail "This installer is for a Mac. This computer is running $(uname -s)." ;;
esac
case "$(uname -m)" in
  arm64)  NODE_ARCH="darwin-arm64"; FF_ARCH="darwin-arm64"; FFPROBE_URL="$FFPROBE_ARM64"; CHIP="Apple Silicon" ;;
  x86_64) NODE_ARCH="darwin-x64";   FF_ARCH="darwin-x64";   FFPROBE_URL="$FFPROBE_X64";   CHIP="Intel" ;;
  *) bail "Unexpected kind of Mac processor: $(uname -m)." ;;
esac
say "$CHIP. Everything below is downloaded to match."

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# `curl -fL`: fail on an HTTP error instead of saving the error page as if it were the file, and
# follow redirects, which every one of these downloads uses. The reason for a failure is printed
# rather than swallowed - "could not download" on its own sends people looking at their wifi when
# the real answer might be a moved file or a blocked address.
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

# ─────────────────────────────────────────────────────── 2. the app itself
step "Downloading the app…"
fetch "https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH" "$WORK/app.tar.gz" \
  || bail "Could not download the app. Is this Mac connected to the internet?"
mkdir -p "$APP_DIR" || bail "Could not create $APP_DIR."
# --strip-components=1 drops the single wrapper folder GitHub puts inside its tarballs. Only the
# program's own files are replaced, so data/, uploads/ and output/ survive an update untouched.
tar xzf "$WORK/app.tar.gz" -C "$APP_DIR" --strip-components=1 \
  || bail "Could not unpack the app into $APP_DIR."
mkdir -p "$APP_DIR/data" "$APP_DIR/uploads" "$APP_DIR/output" "$APP_DIR/runtime"
say "Installed into $APP_DIR"

# ─────────────────────────────────────────────────────── 3. Node
step "Downloading Node (the thing that runs the app)…"
if "$APP_DIR/runtime/node-dist/bin/node" -v >/dev/null 2>&1; then
  say "Already here - $("$APP_DIR/runtime/node-dist/bin/node" -v)"
else
  fetch "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-$NODE_ARCH.tar.gz" "$WORK/node.tar.gz" \
    || bail "Could not download Node."
  rm -rf "$APP_DIR/runtime/node-dist"
  mkdir -p "$APP_DIR/runtime/node-dist"
  tar xzf "$WORK/node.tar.gz" -C "$APP_DIR/runtime/node-dist" --strip-components=1 \
    || bail "Could not unpack Node."
  say "Installed $NODE_VERSION, inside the app's own folder only."
fi
NODE_BIN="$APP_DIR/runtime/node-dist/bin"
export PATH="$NODE_BIN:$PATH"
"$NODE_BIN/node" -v >/dev/null 2>&1 || bail "Node downloaded but will not run on this Mac."

# ─────────────────────────────────────────────────────── 4. ffmpeg and ffprobe
step "Downloading ffmpeg (the thing that edits the video)…"
if ! "$APP_DIR/runtime/ffmpeg" -version >/dev/null 2>&1; then
  fetch "https://github.com/eugeneware/ffmpeg-static/releases/download/$FFMPEG_RELEASE/ffmpeg-$FF_ARCH" "$APP_DIR/runtime/ffmpeg" \
    || bail "Could not download ffmpeg."
  chmod +x "$APP_DIR/runtime/ffmpeg"
fi
if ! "$APP_DIR/runtime/ffprobe" -version >/dev/null 2>&1; then
  fetch "$FFPROBE_URL" "$WORK/ffprobe.tgz" || bail "Could not download ffprobe."
  # The matching ffprobe comes from a different place to ffmpeg: the obvious companion package
  # ships an Intel binary in its Apple Silicon folder, which then needs Rosetta to run at all.
  tar xzf "$WORK/ffprobe.tgz" -C "$WORK" || bail "Could not unpack ffprobe."
  FOUND_FFPROBE="$(find "$WORK/package" -name ffprobe -type f 2>/dev/null | head -1)"
  [[ -n "$FOUND_FFPROBE" ]] || bail "Could not find ffprobe inside its download."
  cp "$FOUND_FFPROBE" "$APP_DIR/runtime/ffprobe"
  chmod +x "$APP_DIR/runtime/ffprobe"
fi
# macOS refuses to run downloaded programs until the "came from the internet" mark is cleared.
xattr -dr com.apple.quarantine "$APP_DIR/runtime" 2>/dev/null || true
"$APP_DIR/runtime/ffmpeg" -version >/dev/null 2>&1 || bail "ffmpeg downloaded but will not run on this Mac."
"$APP_DIR/runtime/ffprobe" -version >/dev/null 2>&1 || bail "ffprobe downloaded but will not run on this Mac."
say "Both working."

# ─────────────────────────────────────────────────────── 5. the app's own parts
step "Installing the app's components…"
( cd "$APP_DIR" && "$NODE_BIN/npm" ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 ) \
  || ( cd "$APP_DIR" && "$NODE_BIN/npm" install --omit=dev --no-audit --no-fund >/dev/null 2>&1 ) \
  || bail "Could not install the app's components."
# The launcher that knows to look in runtime/ first.
if [[ -f "$APP_DIR/tools/handoff/start.command" ]]; then
  cp "$APP_DIR/tools/handoff/start.command" "$APP_DIR/start.command"
fi
chmod +x "$APP_DIR/start.command"
say "Done."

# ─────────────────────────────────────────── 6. listening, for title suggestions
#
# Two separate things are needed here, and they fail in different ways:
#
#   the language model - a plain 142 MB file download. Works on any Mac, needs no tools, so it
#                        is done first and unconditionally.
#   the program itself - whisper.cpp, which nobody ships as a ready-made Mac download. Every
#                        project that uses it builds it from source, which needs Apple's command
#                        line developer tools and cmake. Both are usually already on a Mac that
#                        does any kind of technical work, and neither can be installed from here
#                        without a password or a dialog box to click.
#
# So this step tries, in order: something already installed, Homebrew if it is already set up,
# then building from source if the tools are there. If none of those work it says so and moves
# on. Nothing here can stop the install: the app edits and publishes sermons perfectly well
# without it, and Settings will offer to finish this part later.
step "Setting up listening, so the app can suggest titles…"
WHISPER_DIR="$APP_DIR/data/whisper"
mkdir -p "$WHISPER_DIR/models"

MODEL="$WHISPER_DIR/models/ggml-base.en.bin"
if [[ -s "$MODEL" ]]; then
  say "Language model already here."
elif fetch "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin" "$MODEL.part"; then
  # Named as the real thing only once complete, so a download cut off halfway is never mistaken
  # for a working model.
  mv "$MODEL.part" "$MODEL"
  say "Language model downloaded."
else
  rm -f "$MODEL.part"
  say "Language model didn't download - the app will offer to get it later."
fi

whisper_found() {
  local candidate
  for candidate in "$WHISPER_DIR/whisper-cli" "$WHISPER_DIR/build/bin/whisper-cli" \
                   /opt/homebrew/bin/whisper-cli /usr/local/bin/whisper-cli \
                   /opt/homebrew/bin/whisper-cpp /usr/local/bin/whisper-cpp; do
    [[ -x "$candidate" ]] && return 0
  done
  command -v whisper-cli >/dev/null 2>&1 && return 0
  command -v whisper-cpp >/dev/null 2>&1
}

WHISPER_READY=no
if whisper_found; then
  WHISPER_READY=yes
  say "The listening program is already on this Mac."
elif command -v brew >/dev/null 2>&1; then
  say "Installing the listening program with Homebrew - a few minutes…"
  if brew install whisper-cpp >/dev/null 2>&1 && whisper_found; then
    WHISPER_READY=yes
    say "Done."
  else
    say "Homebrew couldn't install it."
  fi
elif command -v cmake >/dev/null 2>&1 && command -v git >/dev/null 2>&1 && xcode-select -p >/dev/null 2>&1; then
  say "Building the listening program from source - a few minutes…"
  # BUILD_SHARED_LIBS=OFF on purpose: it folds whisper and ggml into the one program file, so a
  # single binary can be kept and the rest of the build thrown away. Built shared, it would need
  # a handful of libraries sitting in the right places next to it forever.
  if git clone --depth 1 --branch "$WHISPER_VERSION" https://github.com/ggml-org/whisper.cpp.git "$WORK/whisper.cpp" >/dev/null 2>&1 \
    && cmake -S "$WORK/whisper.cpp" -B "$WORK/whisper.cpp/build" \
         -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF >/dev/null 2>&1 \
    && cmake --build "$WORK/whisper.cpp/build" --config Release --target whisper-cli -j "$(sysctl -n hw.ncpu 2>/dev/null || echo 4)" >/dev/null 2>&1; then
    BUILT="$(find "$WORK/whisper.cpp/build" -name whisper-cli -type f -perm -u+x 2>/dev/null | head -1)"
    if [[ -z "$BUILT" ]]; then
      say "The build ran but produced nothing usable."
    elif cp "$BUILT" "$WHISPER_DIR/whisper-cli" && chmod +x "$WHISPER_DIR/whisper-cli" \
      && "$WHISPER_DIR/whisper-cli" --help >/dev/null 2>&1; then
      WHISPER_READY=yes
      say "Done."
    else
      rm -f "$WHISPER_DIR/whisper-cli"
      say "It built but wouldn't run, so it was left out."
    fi
  else
    say "The build didn't finish."
  fi
else
  say "This Mac doesn't have the developer tools needed to set it up."
fi

if [[ "$WHISPER_READY" != yes ]]; then
  say "Everything else works - only the title suggestions are missing."
  say "Settings in the app explains the one command that adds them."
fi

# ─────────────────────────────────────────────────────── 7. the shortcut
step "Putting a shortcut on the Desktop…"
SHORTCUT="$HOME/Desktop/Sermon Video Editor.command"
cat > "$SHORTCUT" <<EOF
#!/bin/bash
# Double-click to start the Sermon Video Editor.
cd "$APP_DIR" && ./start.command
EOF
chmod +x "$SHORTCUT" || bail "Could not put the shortcut on the Desktop."
say "Double-click 'Sermon Video Editor' on the Desktop to start it, any time."

printf '\n'
printf '   ────────────────────────────────────────────────────────────\n'
printf '   All set. Everything that had to be installed is installed.\n'
printf '\n'
printf '   The app is about to open in your web browser.\n'
printf '   Leave the black Terminal window that appears running while you\n'
printf '   use it - closing that window stops the app.\n'
printf '\n'
printf '   ONE THING LEFT, and it happens in the browser, not here:\n'
printf '   open Settings, paste in the setup code you were sent, and press\n'
printf '   "Load it". That brings over Vimeo, SoundCloud, the showcases and\n'
printf '   playlists, and the saved graphics, all at once.\n'
printf '   ────────────────────────────────────────────────────────────\n'
printf '\n'
sleep 2
open "$SHORTCUT" 2>/dev/null || say "Start it from the Desktop shortcut."
sleep 3
