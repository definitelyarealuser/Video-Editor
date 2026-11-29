const fs = require('fs');
const path = require('path');

/**
 * Moving an already-working install onto someone else's computer.
 *
 * One person presses "Copy setup code" in Settings, sends the code, and the other pastes it into
 * their own Settings. That carries the Vimeo and SoundCloud connections, the showcases and
 * playlists sermons get added to, the saved graphics and the render settings - everything that
 * makes the app ready to use rather than ready to configure.
 *
 * This replaced handing the same files over on the command line, which kept failing for reasons
 * that had nothing to do with the files: a long line pasted into Terminal gets broken across
 * lines by chat apps, and a file sent as an attachment loses the permission that lets it run. A
 * text box in a browser has neither problem.
 *
 * What travels is listed explicitly below rather than "whatever is in data/". A blanket copy
 * would be a way to write any file into the app's folder from a pasted string, and it would also
 * carry things that are wrong on another machine - the save folders are paths that only exist
 * here, and the transcript cache belongs to videos that are not there.
 */

const DATA_DIR = path.join(__dirname, '..', 'data');

// Single files, copied as they are.
const FILES = [
  'vimeo-app-config.json',
  'vimeo-tokens.json',
  'soundcloud-app-config.json',
  'bookend-images.json',
  'square-art-images.json',
  'history.json',
];

// NOT in that list, on purpose: soundcloud-tokens.json. Vimeo issues one long-lived token, so
// copying it is free. SoundCloud rotates its refresh token on every renewal, which makes a
// sign-in the property of exactly one computer - copy it and the two machines invalidate each
// other's copy until one is locked out for good. The receiving computer presses Connect
// SoundCloud once instead; the Client ID and Secret travel in soundcloud-app-config.json, so
// there is nothing to fill in first, and the playlist IDs come with it too.

// Folders whose contents come too, so the graphics are already there to pick from.
const FOLDERS = ['bookend-images', 'square-art-images'];

// Deliberately absent: save-paths.json (folders that exist on one machine only), claude-config.json
// (a key that bills per use - the person receiving this can add their own), the SoundCloud sign-in
// (see above), the transcript cache and the Whisper model.

// A setup code is pasted into a text box by a human. Past a certain size that stops being
// reasonable, and the graphics are the only part that can grow - so they are what gets dropped.
const MAX_CODE_BYTES = 4 * 1024 * 1024;
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

function readIfPresent(relativePath) {
  try {
    const full = path.join(DATA_DIR, relativePath);
    if (!fs.statSync(full).isFile()) return null;
    return fs.readFileSync(full);
  } catch {
    return null;
  }
}

/**
 * What a non-technical person is told travelled. Deliberately not the file names: "includes
 * vimeo-tokens.json" tells whoever is sending this nothing about whether it worked, where "the
 * Vimeo connection and its showcases" is exactly the thing they are trying to hand over.
 */
function describe(have, imageCount) {
  const parts = [];
  if (have.has('vimeo-tokens.json')) parts.push('the Vimeo connection and its showcases');
  else if (have.has('vimeo-app-config.json')) parts.push('the Vimeo app details, still to be connected');
  if (have.has('soundcloud-app-config.json')) parts.push('the SoundCloud playlists (one click to connect)');
  if (imageCount) parts.push(`${imageCount} saved graphic${imageCount === 1 ? '' : 's'}`);
  if (have.has('history.json')) parts.push("the last video's fade timings");
  return parts;
}

/** Builds the code. Returns `{ code, included, skipped }` so Settings can say what travelled. */
function createSetupCode() {
  const entries = [];
  const have = new Set();

  for (const name of FILES) {
    const contents = readIfPresent(name);
    if (contents) {
      entries.push({ path: name, data: contents.toString('base64') });
      have.add(name);
    }
  }

  const skipped = [];
  let imageCount = 0;
  for (const folder of FOLDERS) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(DATA_DIR, folder));
    } catch {
      continue;
    }
    for (const name of names) {
      if (!IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase())) continue;
      const contents = readIfPresent(path.join(folder, name));
      if (!contents) continue;
      entries.push({ path: `${folder}/${name}`, data: contents.toString('base64') });
      imageCount += 1;
    }
  }
  const included = describe(have, imageCount);

  let payload = { version: 1, created: new Date().toISOString(), entries };
  let code = Buffer.from(JSON.stringify(payload)).toString('base64');

  if (code.length > MAX_CODE_BYTES) {
    // Too big to paste. The connections are the point; the pictures are a convenience, and the
    // person receiving it can drop their own in.
    //
    // The index files go with them. Shipping bookend-images.json without the pictures it lists
    // leaves the other computer offering graphics it does not have - they appear in the picker,
    // one gets chosen as "used last time", and the render dies in ffmpeg on a path nobody
    // recognises. Dropped together, that computer simply starts with an empty library.
    const INDEXES = FOLDERS.map((folder) => `${folder}.json`);
    const withoutImages = entries.filter(
      (entry) => !entry.path.includes('/') && !INDEXES.includes(entry.path)
    );
    payload = { version: 1, created: new Date().toISOString(), entries: withoutImages };
    code = Buffer.from(JSON.stringify(payload)).toString('base64');
    skipped.push('the saved graphics (too large to paste - add them on the other computer)');
    return { code, included: describe(have, 0), skipped };
  }

  return { code, included, skipped };
}

/** True for a path that is one of the names above and nothing else - no absolute path, no "..". */
function isAllowedPath(candidate) {
  if (typeof candidate !== 'string' || !candidate) return false;
  if (candidate.includes('\\') || candidate.includes('..') || path.isAbsolute(candidate)) return false;
  const parts = candidate.split('/');
  if (parts.length === 1) return FILES.includes(parts[0]);
  if (parts.length !== 2) return false;
  const [folder, name] = parts;
  return FOLDERS.includes(folder)
    && IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase())
    && !name.startsWith('.')
    && /^[A-Za-z0-9._-]+$/.test(name);
}

/**
 * Writes a pasted code into this install. Throws with something worth reading on the way out -
 * someone pasting this has usually just been told "paste this in", and an error here has to tell
 * them whether to ask for a new code or look at what they pasted.
 */
function applySetupCode(rawCode) {
  const trimmed = String(rawCode || '').trim().replace(/\s+/g, '');
  if (!trimmed) throw new Error('Paste the setup code first.');

  let payload;
  try {
    payload = JSON.parse(Buffer.from(trimmed, 'base64').toString('utf8'));
  } catch {
    throw new Error("That doesn't look like a setup code. Copy the whole thing and paste it again.");
  }
  if (!payload || payload.version !== 1 || !Array.isArray(payload.entries)) {
    throw new Error('That setup code is from a different version of the app.');
  }

  const applied = [];
  fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const entry of payload.entries) {
    if (!entry || !isAllowedPath(entry.path) || typeof entry.data !== 'string') continue;
    const target = path.join(DATA_DIR, entry.path);
    // Belt and braces next to isAllowedPath: whatever the name looked like, the file it resolves
    // to has to sit inside data/.
    if (path.relative(DATA_DIR, target).startsWith('..')) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(entry.data, 'base64'));
    applied.push(entry.path);
  }

  if (!applied.length) {
    throw new Error('That setup code had nothing in it this app could use.');
  }
  // Account credentials, sitting in a home folder.
  try {
    fs.chmodSync(DATA_DIR, 0o700);
    for (const name of FILES) {
      const full = path.join(DATA_DIR, name);
      if (fs.existsSync(full)) fs.chmodSync(full, 0o600);
    }
  } catch {
    // Not worth failing an otherwise good import over.
  }

  const images = applied.filter((name) => name.includes('/')).length;
  return {
    connections: applied.filter((name) => !name.includes('/')),
    images,
  };
}

module.exports = { createSetupCode, applySetupCode, isAllowedPath };
