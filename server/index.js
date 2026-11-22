require('dotenv').config();

const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');

const jobs = require('./jobs');
const { probe, render, renderAudio, checkFfmpegAvailable, analyzeLoudness, recommendNormalization, VIDEO_QUALITY_PRESETS } = require('./ffmpeg');
const { recordRender, getLastRenderSettings } = require('./history');
const vimeo = require('./vimeo');
const soundcloud = require('./soundcloud');
const bookendImages = require('./bookendImages');
const squareArtImages = require('./squareArtImages');
const savePaths = require('./savePaths');
const nativeFolderPicker = require('./nativeFolderPicker');
const gitUpdate = require('./gitUpdate');
const transcribe = require('./transcribe');
const { suggestTitles } = require('./suggestTitles');
const claudeTitles = require('./claudeTitles');
const setupCode = require('./setupCode');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, '..');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const OUTPUT_DIR = path.join(ROOT, 'output');

for (const dir of [UPLOAD_DIR, OUTPUT_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const app = express();
app.use(express.static(path.join(ROOT, 'public')));
app.use('/bookend-images', express.static(bookendImages.IMAGES_DIR));
app.use('/square-art-images', express.static(squareArtImages.IMAGES_DIR));
app.use(express.json());

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(UPLOAD_DIR, req.jobId);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, file.fieldname + path.extname(file.originalname || ''));
  },
});

const upload = multer({
  storage,
  // No fileSize limit - multer defaults to Infinity when this is omitted. The only real ceiling
  // left is disk space on whatever machine is running the app (uploads/ and output/ both hold
  // full-size files, if briefly), not anything this app enforces itself.
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'png') {
      if (!/^image\//.test(file.mimetype)) return cb(new Error('The bookend graphic must be an image file (PNG recommended).'));
    }
    // Shared by both image libraries' own upload routes, so it can't name a specific graphic.
    if (file.fieldname === 'image') {
      if (!/^image\//.test(file.mimetype)) return cb(new Error('That file must be an image (PNG recommended).'));
    }
    if (file.fieldname === 'squareArt') {
      if (!/^image\//.test(file.mimetype)) return cb(new Error('The square SoundCloud graphic must be an image file (PNG recommended).'));
    }
    if (file.fieldname === 'video') {
      if (!/^video\//.test(file.mimetype)) return cb(new Error('The video file must be a video file.'));
    }
    cb(null, true);
  },
});

function assignJobId(req, res, next) {
  req.jobId = crypto.randomUUID();
  next();
}

// Every job id this app issues is a crypto.randomUUID(), and the render route feeds it straight
// into a path under uploads/ (via multer's destination) - so anything that isn't shaped like a
// UUID is rejected outright rather than being allowed to steer where files get written. Nothing
// legitimate is turned away by this, and it means a malformed id can't reach the filesystem at
// all. (The read-only routes look their id up in a Map, which was never path-sensitive.)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function useJobIdFromParams(req, res, next) {
  if (!UUID_RE.test(String(req.params.jobId || ''))) {
    return res.status(400).json({ error: 'Invalid job id.' });
  }
  req.jobId = req.params.jobId;
  next();
}

// Word processors and phone keyboards produce curly punctuation that no filename or title wants
// to be judged on - "God's" typed in Pages arrives as "God’s". Folded to the plain ASCII
// equivalent first so it survives as punctuation instead of being stripped as a stray symbol.
function foldSmartPunctuation(text) {
  return String(text)
    .replace(/[‘’ʼ′]/g, "'")
    .replace(/[“”″]/g, '"')
    .replace(/[‐-―]/g, '-')
    .replace(/…/g, '...');
}

function sanitizeFilename(name) {
  const cleaned = foldSmartPunctuation(name || 'sermon-final')
    .trim()
    // Periods are allowed through (a title like "Pt. 2" or a speaker like "Dr. Smith" shouldn't
    // silently become "Pt 2" / "Dr Smith"), but runs of them collapse to one and any at the
    // start or end are dropped - that keeps ".." out of the result, so this still can't produce
    // anything that walks up a directory, and avoids a trailing dot colliding with the
    // extension this gets appended to ("sermon." + ".mp4").
    //
    // Apostrophes, commas, ampersands and parentheses are allowed too - sermon titles are full of
    // them ("Becoming God's Family", "Faith, Hope and Love"), they're all perfectly legal in a
    // macOS filename, and nothing here hands the name to a shell: ffmpeg is spawned with an
    // argument array, saves go through fs, and downloads serve a UUID path with the name applied
    // by the browser. Dropping them quietly misspelled the title on every file.
    // Separator-ish characters become a space rather than vanishing, so "Romans 8:28" reads as
    // "Romans 8 28" instead of the misleading "Romans 828". (Colons and slashes genuinely can't
    // stay - Finder treats both as path separators.)
    .replace(/[:/\\|]/g, ' ')
    // Letters with accents are letters. The character class below used to be plain A-Z, which
    // silently turned "Café" into "Caf" and "Señor" into "Seor" - a misspelled title on every
    // file, for the one week someone preaches on something with an accent in it. \p{L} covers
    // any letter in any language and \p{M} the marks that attach to them; everything genuinely
    // unsafe for a filename is still dropped.
    .replace(/[^\p{L}\p{M}0-9-_ .',&()]/gu, '')
    .replace(/\.{2,}/g, '.')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 100)
    .replace(/[.\s]+$/, '');
  return cleaned || 'sermon-final';
}

// What gets published as the video/track title. A title isn't a filename and shouldn't inherit a
// filename's restrictions - it only needs to be a single tidy line, so punctuation, accents and
// anything else someone legitimately types are all kept as-is. Capped at Vimeo's 128-character
// limit for a video name, which is the tighter of the two services.
function sanitizeTitle(name) {
  const cleaned = foldSmartPunctuation(name || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 128)
    .trim();
  return cleaned || sanitizeFilename(name);
}

function toPositiveFloat(value, fallback) {
  const n = parseFloat(value);
  return isFinite(n) && n > 0 ? n : fallback;
}

function toNonNegativeFloat(value, fallback) {
  const n = parseFloat(value);
  return isFinite(n) && n >= 0 ? n : fallback;
}

function toBool(value, fallback) {
  if (value === undefined || value === null) return fallback;
  // Form fields arrive as strings; the JSON routes send real booleans.
  if (typeof value === 'boolean') return value;
  return value === 'true' || value === '1' || value === 'on';
}

// Copies a rendered file into a user-specified local folder (this app only ever runs on the
// same machine as the browser using it, so a plain filesystem path from the form is meaningful
// here - not a remote/multi-tenant path). Creates the folder if it doesn't exist yet. Never
// throws - a failure here shouldn't take down an otherwise-successful render, it just gets
// reported back to the browser alongside the normal download links.
async function copyToFolder(sourcePath, folderPath, filename) {
  if (!folderPath) return {};
  try {
    await fs.promises.mkdir(folderPath, { recursive: true });
    const destPath = path.join(folderPath, filename);
    await fs.promises.copyFile(sourcePath, destPath);
    return { savedTo: destPath };
  } catch (err) {
    return { error: err.message || String(err) };
  }
}

// Resolves the requested trim range against the video's actual length. Clamping matters because
// every downstream duration (the xfade offsets, the fade-to-black start, the progress bar's
// denominator) is derived from trimEnd - trimStart: a trimEnd past the real end doesn't fail,
// it just silently builds a timeline longer than the material, so the end crossfade and
// fade-to-black land past where the video stops and never happen. The UI's slider is already
// bounded by the real duration, so this only ever fires on a malformed/stale request.
function resolveTrimRange(rawStart, rawEnd, fullDuration) {
  const start = Math.min(Math.max(toNonNegativeFloat(rawStart, 0), 0), fullDuration);
  const end = Math.min(toPositiveFloat(rawEnd, fullDuration), fullDuration);
  return { trimStart: start, trimEnd: end };
}

/**
 * Resolves the section to drop out of the middle - the copyright-bound video clip played during
 * a sermon, typically - against the trim range it has to sit inside.
 *
 * Returns `{ cutStart: null, cutEnd: null }` when nothing is being removed, or an `error` naming
 * what's wrong. Both kept pieces have to outlast the crossfade that joins them, since that's an
 * overlap: asking ffmpeg to blend two seconds of material across a three-second fade doesn't
 * produce a short fade, it produces a filter-graph error halfway through a long render.
 */
function resolveCutRange(rawStart, rawEnd, { trimStart, trimEnd, transition }) {
  const none = { cutStart: null, cutEnd: null };
  const start = toNonNegativeFloat(rawStart, NaN);
  const end = toNonNegativeFloat(rawEnd, NaN);
  if (!isFinite(start) || !isFinite(end)) return { ...none, error: 'The section to remove needs a start and an end.' };
  if (end - start < 0.1) return { ...none, error: 'The section to remove is empty - drag its end past its start.' };
  if (start < trimStart || end > trimEnd) {
    return { ...none, error: 'The section to remove has to sit inside the trimmed sermon.' };
  }

  const before = start - trimStart;
  const after = trimEnd - end;
  if (before <= transition || after <= transition) {
    return {
      ...none,
      error: `Both kept pieces have to be longer than the ${transition}s crossfade that joins them - this leaves ${before.toFixed(1)}s before the cut and ${after.toFixed(1)}s after.`,
    };
  }
  return { cutStart: start, cutEnd: end };
}

const MIN_LUFS = -20;
const MAX_LUFS = -10;

function toLufs(value, fallback) {
  const n = parseFloat(value);
  if (!isFinite(n)) return fallback;
  return Math.min(Math.max(n, MIN_LUFS), MAX_LUFS);
}

// --- Step 1: upload the source video on its own, ahead of any render settings ---
// Decoupling this lets the (potentially very large, hours-long) file get analyzed
// and trimmed before the user ever touches the PNG/render options.
app.post('/api/upload-video', assignJobId, upload.single('video'), async (req, res) => {
  const jobId = req.jobId;
  const cleanup = () => fs.promises.rm(path.join(UPLOAD_DIR, jobId), { recursive: true, force: true }).catch(() => {});

  try {
    if (!(await checkFfmpegAvailable())) {
      await cleanup();
      return res.status(500).json({ error: 'ffmpeg/ffprobe is not installed on the server. Install ffmpeg and restart the app.' });
    }
    if (!req.file) {
      await cleanup();
      return res.status(400).json({ error: 'A video file is required.' });
    }

    const videoInfo = await probe(req.file.path);
    if (!videoInfo.duration || videoInfo.duration <= 0) {
      await cleanup();
      return res.status(400).json({ error: 'Could not read a duration from the uploaded video file. Is it a valid video?' });
    }

    jobs.create(jobId, {
      status: 'uploaded',
      progress: 1,
      videoPath: req.file.path,
      videoInfo,
    });

    res.json({ jobId, duration: videoInfo.duration, width: videoInfo.width, height: videoInfo.height, hasAudio: videoInfo.hasAudio });
  } catch (err) {
    await cleanup();
    if (!res.headersSent) res.status(500).json({ error: err.message || 'Unexpected server error.', errorDetail: err.detail });
  }
});

const renderUpload = upload.fields([
  { name: 'png', maxCount: 1 },
  { name: 'squareArt', maxCount: 1 },
]);

// --- Step 2: render, using the already-uploaded (and optionally trimmed) video ---
app.post('/api/render/:jobId', useJobIdFromParams, renderUpload, async (req, res) => {
  const jobId = req.jobId;
  const job = jobs.get(jobId);

  const pngFile = req.files && req.files.png ? req.files.png[0] : null;
  const squareArtFile = req.files && req.files.squareArt ? req.files.squareArt[0] : null;
  const cleanupUploadedExtras = () =>
    Promise.all(
      [pngFile, squareArtFile]
        .filter(Boolean)
        .map((f) => fs.promises.rm(f.path, { force: true }).catch(() => {}))
    );

  try {
    if (!job || !job.videoPath) {
      await cleanupUploadedExtras();
      return res.status(404).json({ error: 'Upload a video first (this session may have expired - try re-uploading).' });
    }
    if (!(await checkFfmpegAvailable())) {
      await cleanupUploadedExtras();
      return res.status(500).json({ error: 'ffmpeg/ffprobe is not installed on the server. Install ffmpeg and restart the app.' });
    }
    let pngPath = pngFile ? pngFile.path : null;
    if (!pngPath && req.body.pngImageId) {
      const libraryImage = bookendImages.getImage(req.body.pngImageId);
      if (libraryImage) pngPath = path.join(bookendImages.IMAGES_DIR, libraryImage.storedFilename);
    }
    if (!pngPath) {
      await cleanupUploadedExtras();
      return res.status(400).json({ error: 'A bookend graphic is required.' });
    }

    let squareArtPath = squareArtFile ? squareArtFile.path : null;
    if (!squareArtPath && req.body.squareArtImageId) {
      const libraryImage = squareArtImages.getImage(req.body.squareArtImageId);
      if (libraryImage) squareArtPath = path.join(squareArtImages.IMAGES_DIR, libraryImage.storedFilename);
    }
    if (!squareArtPath) {
      await cleanupUploadedExtras();
      return res.status(400).json({ error: 'A square SoundCloud graphic is required.' });
    }

    // Whichever way each graphic arrived, make sure it's in its own library so it can be picked
    // again next time without re-uploading - saveImage/touchImage both dedupe/no-op safely if
    // it's already there (e.g. the client's own background save-on-drop already handled it).
    if (pngFile) {
      try {
        bookendImages.saveImage({ sourcePath: pngFile.path, originalName: pngFile.originalname, mimetype: pngFile.mimetype });
      } catch {
        // Non-critical - rendering itself doesn't depend on the library save succeeding.
      }
    } else if (req.body.pngImageId) {
      bookendImages.touchImage(req.body.pngImageId);
    }
    if (squareArtFile) {
      try {
        squareArtImages.saveImage({ sourcePath: squareArtFile.path, originalName: squareArtFile.originalname, mimetype: squareArtFile.mimetype });
      } catch {
        // Non-critical - rendering itself doesn't depend on the library save succeeding.
      }
    } else if (req.body.squareArtImageId) {
      squareArtImages.touchImage(req.body.squareArtImageId);
    }

    const fullDuration = job.videoInfo.duration;
    const { trimStart, trimEnd } = resolveTrimRange(req.body.trimStart, req.body.trimEnd, fullDuration);
    const isTrimmed = trimStart > 0.001 || trimEnd < fullDuration - 0.001;
    if (trimEnd - trimStart < 1) {
      await cleanupUploadedExtras();
      return res.status(400).json({ error: 'The trimmed range is too short.' });
    }


    const startDuration = toPositiveFloat(req.body.startDuration, 5);
    const endDuration = toPositiveFloat(req.body.endDuration, 5);
    const transition = toPositiveFloat(req.body.transition, 1);

    // An optional section removed from the middle, the two remaining pieces crossfaded together.
    // Validated here rather than left to ffmpeg: a bad range is a filter-graph failure minutes
    // into a long render, where this is an immediate, readable answer.
    const removeMiddle = toBool(req.body.removeMiddle, false);
    const cut = removeMiddle
      ? resolveCutRange(req.body.cutStart, req.body.cutEnd, { trimStart, trimEnd, transition })
      : { cutStart: null, cutEnd: null };
    if (cut.error) {
      await cleanupUploadedExtras();
      return res.status(400).json({ error: cut.error });
    }
    const { cutStart, cutEnd } = cut;

    // What the render actually produces: both kept pieces, less the crossfade they overlap by.
    // Everything downstream measures against this - progress, the fade-to-black position, and
    // the check below that the fade still fits.
    const keptDuration = cutStart !== null
      ? (cutStart - trimStart) + (trimEnd - cutEnd) - transition
      : trimEnd - trimStart;
    if (keptDuration < 1) {
      await cleanupUploadedExtras();
      return res.status(400).json({ error: 'Removing that section leaves too little of the sermon to render.' });
    }
    const effectiveDuration = isTrimmed || cutStart !== null ? keptDuration : fullDuration;
    const fadeOut = toPositiveFloat(req.body.fadeOut, 1.5);
    const outputName = sanitizeFilename(req.body.outputName);
    // Kept apart from the filename on purpose: the published title should read exactly as typed,
    // rather than inheriting whatever the filesystem-safe version had to drop.
    const publishTitle = sanitizeTitle(req.body.outputName);
    const crossfadeAudio = toBool(req.body.crossfadeAudio, true);
    const normalize = toBool(req.body.normalizeAudio, false);
    const targetLufs = toLufs(req.body.targetLufs, -14);
    // Defaults to true: an MP3 is made on every render unless the SoundCloud step was used to
    // decline one. It used to default to false to match a checkbox that no longer exists.
    const exportMp3 = toBool(req.body.exportMp3, true);
    // Fixed rather than chosen in the app. These traded render time for file size, which barely
    // matters when Vimeo and SoundCloud re-encode whatever they're given anyway - so the two
    // dropdowns that set them earned less than the space and the test-encodes they cost.
    const videoCrf = VIDEO_QUALITY_PRESETS.high;
    const mp3Bitrate = 192;
    const publishToVimeo = toBool(req.body.publishToVimeo, false) && vimeo.isConnected();
    const vimeoDescription = String(req.body.vimeoDescription || '').slice(0, 5000);
    // Which configured showcases to actually add it to for this render - defaults to "all of
    // them" (undefined) when the field wasn't sent, e.g. by an older client.
    const vimeoShowcaseIds = req.body.vimeoShowcaseIds !== undefined
      ? String(req.body.vimeoShowcaseIds).split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    const vimeoPrivacy = String(req.body.vimeoPrivacy || 'anybody');
    // Deliberately NOT gated on exportMp3. That checkbox asks for an MP3 of your own; publishing
    // to SoundCloud needs one regardless, and tying the two meant turning off the local MP3
    // silently turned off SoundCloud publishing with nothing on screen to say so.
    const publishToSoundCloud = toBool(req.body.publishToSoundCloud, false) && soundcloud.isConnected();
    const soundcloudPlaylistIds = req.body.soundcloudPlaylistIds !== undefined
      ? String(req.body.soundcloudPlaylistIds).split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    // Public by default, matching the dialog and matching Vimeo above - a sermon is published to
    // be listened to, and a track quietly uploaded private is one nobody finds.
    const soundcloudPrivacy = String(req.body.soundcloudPrivacy || 'public');
    // Optional local folders (on this same machine, since the server runs on your own computer)
    // to also copy the finished file(s) into, on top of whatever Vimeo/SoundCloud publishing was
    // requested - copyToFolder() below is already a no-op when either is blank, so there's
    // nothing to validate here beyond just trimming them.
    const videoSavePath = String(req.body.videoSavePath || '').trim();
    const audioSavePath = String(req.body.audioSavePath || '').trim();

    if (transition >= startDuration || transition >= endDuration || transition >= effectiveDuration) {
      await cleanupUploadedExtras();
      return res.status(400).json({
        error: `The crossfade duration (${transition}s) must be shorter than the start image duration, end image duration, and the (trimmed) video itself.`,
      });
    }

    const totalDuration = startDuration + endDuration + effectiveDuration - 2 * transition;
    if (fadeOut >= totalDuration) {
      await cleanupUploadedExtras();
      return res.status(400).json({ error: `The fade-to-black duration (${fadeOut}s) is longer than the whole rendered video.` });
    }

    const outputPath = path.join(OUTPUT_DIR, `${jobId}.mp4`);
    // Rendered whenever anything needs one: the checkbox asking for a copy, or a SoundCloud
    // publish that has to have something to upload.
    const needMp3 = exportMp3 || publishToSoundCloud;
    const mp3OutputPath = needMp3 ? path.join(OUTPUT_DIR, `${jobId}.mp3`) : null;
    jobs.update(jobId, {
      status: 'rendering',
      progress: 0,
      error: null,
      outputPath,
      outputName: `${outputName}.mp4`,
      mp3OutputPath,
      mp3OutputName: mp3OutputPath ? `${outputName}.mp3` : null,
      mp3Status: mp3OutputPath ? 'rendering' : null,
      mp3Progress: 0,
      willPublishToVimeo: publishToVimeo,
      willPublishToSoundcloud: publishToSoundCloud,
    });

    res.json({ jobId });

    const renderSettings = {
      startDuration,
      endDuration,
      transition,
      fadeOut,
      crossfadeAudio,
      normalize,
      targetLufs,
      exportMp3,
      videoSavePath,
      audioSavePath,
    };

    (async () => {
      // The MP3, if requested, renders first - it's just the clip's own audio (no PNG, no
      // libx264 encode), so it finishes dramatically faster than the video and can be saved
      // and published to SoundCloud while the video render is still going, instead of both
      // outputs only becoming available together at the very end.
      if (mp3OutputPath) {
        try {
          await renderAudio({
            videoPath: job.videoPath,
            outputPath: mp3OutputPath,
            trimStart: isTrimmed || cutStart !== null ? trimStart : null,
            trimEnd: isTrimmed || cutStart !== null ? trimEnd : null,
            cutStart,
            cutEnd,
            transition,
            normalize,
            targetLufs,
            mp3Bitrate,
            videoInfo: { ...job.videoInfo, duration: effectiveDuration },
            onProgress: (fraction) => jobs.update(jobId, { mp3Progress: fraction }),
          });
          const audioSaveResult = await copyToFolder(mp3OutputPath, audioSavePath, `${outputName}.mp3`);
          jobs.update(jobId, {
            mp3Status: 'done',
            mp3Progress: 1,
            audioSavedTo: audioSaveResult.savedTo || null,
            audioSaveError: audioSaveResult.error || null,
          });

          // Runs independently of (and in parallel with) the video render and Vimeo publish
          // below - a SoundCloud failure shouldn't block or be blocked by either, and vice versa.
          if (publishToSoundCloud) {
            jobs.update(jobId, { scStatus: 'publishing', scProgress: 0, scError: null });
            soundcloud
              .uploadAndPublish({
                filePath: mp3OutputPath,
                title: publishTitle,
                description: vimeoDescription, // same Core Text, sent to both platforms
                privacy: soundcloudPrivacy,
                playlistIds: soundcloudPlaylistIds,
                artworkPath: squareArtPath,
                onProgress: (fraction) => jobs.update(jobId, { scProgress: fraction }),
              })
              .then(({ trackUrl, playlistResults }) => {
                jobs.update(jobId, { scStatus: 'published', scProgress: 1, scUrl: trackUrl, scPlaylistResults: playlistResults });
              })
              .catch((err) => {
                jobs.update(jobId, { scStatus: 'error', scError: err.message });
              });
          }
        } catch (err) {
          // An MP3 failure is reported but doesn't abort the render - the video is still the
          // main deliverable, and a failed audio pass shouldn't waste an otherwise-good video.
          jobs.update(jobId, {
            mp3Status: 'error',
            mp3Progress: 1,
            mp3Error: err.message,
            mp3ErrorDetail: err.detail || null,
            // The SoundCloud publish lives inside the try above, so a failed MP3 means it never
            // started and never will - there's no file to upload. This has to be retracted here
            // or the progress stream waits forever for a SoundCloud result that isn't coming
            // (it treats "was a publish requested?" as "must it reach a terminal state?"), and
            // the browser sits reconnecting to a finished render.
            willPublishToSoundcloud: false,
          });
        }
      }

      await render({
        pngPath,
        videoCrf,
        videoPath: job.videoPath,
        outputPath,
        trimStart: isTrimmed || cutStart !== null ? trimStart : null,
        trimEnd: isTrimmed || cutStart !== null ? trimEnd : null,
        cutStart,
        cutEnd,
        startDuration,
        endDuration,
        transition,
        fadeOut,
        crossfadeAudio,
        normalize,
        targetLufs,
        videoInfo: { ...job.videoInfo, duration: effectiveDuration },
        onProgress: (fraction) => {
          jobs.update(jobId, { progress: fraction });
        },
      });

      const videoSaveResult = await copyToFolder(outputPath, videoSavePath, `${outputName}.mp4`);
      jobs.update(jobId, {
        status: 'done',
        progress: 1,
        videoSavedTo: videoSaveResult.savedTo || null,
        videoSaveError: videoSaveResult.error || null,
      });
      recordRender({ renderSettings });
      // The uploaded source video is deliberately never deleted right after a render (success
      // or failure) - Re-Edit on the client can jump back into trimming this same job's video
      // without a re-upload, as long as it does so before the periodic sweep below reclaims it
      // (2 hours after upload, same as everything else).

      // Publishing was confirmed up front (at the "Render" click), so it runs automatically
      // here with no further approval needed - but only ever when that confirmation actually
      // happened for this specific render.
      if (publishToVimeo) {
        jobs.update(jobId, { status: 'publishing', progress: 0, error: null });
        vimeo
          .uploadAndPublish({
            filePath: outputPath,
            name: publishTitle,
            description: vimeoDescription,
            showcaseIds: vimeoShowcaseIds,
            privacy: vimeoPrivacy,
            thumbnailPath: pngPath,
            onProgress: (fraction) => jobs.update(jobId, { progress: fraction }),
          })
          .then(({ videoUrl, showcaseResults, thumbnailError, thumbnailSet, thumbnailConfirmed }) => {
            jobs.update(jobId, {
              status: 'published',
              progress: 1,
              vimeoUrl: videoUrl,
              vimeoShowcaseResults: showcaseResults,
              vimeoThumbnailError: thumbnailError,
              vimeoThumbnailSet: thumbnailSet,
              vimeoThumbnailConfirmed: thumbnailConfirmed,
            });
          })
          .catch((err) => {
            jobs.update(jobId, { status: 'publish-error', error: err.message });
          });
      }
    })().catch((err) => {
      jobs.update(jobId, { status: 'error', error: err.message, errorDetail: err.detail || null });
      // Deliberately does NOT delete the uploaded graphics here, unlike the validation failures
      // above. By this point a SoundCloud publish may still be running and holding onto the
      // square graphic (the MP3 uploads before the video pass even starts, so a video failure
      // says nothing about whether that's finished), and Re-Edit is the likely next step after
      // a failed render. They're a couple of KB either way, and the periodic sweep and the
      // shutdown handler both already reclaim the whole job folder.
    });
  } catch (err) {
    await cleanupUploadedExtras();
    if (!res.headersSent) {
      res.status(500).json({ error: err.message || 'Unexpected server error.', errorDetail: err.detail });
    }
  }
});

// Estimates output file sizes for every video quality/codec combo and MP3 bitrate, by actually
// encoding a short sample from the middle of the (possibly trimmed) selection and extrapolating -
// CRF encoding has no fixed bitrate, so a real sample is the only way this means anything for
// the specific file being rendered. Can take a while (up to 6 short encodes); that's expected.
// In-flight loudness measurements, by job, so a newer request can stop the one it replaces.
const loudnessRuns = new Map();

// Measures how loud this clip actually is and says whether normalizing is worth turning on.
// Advisory only - it changes nothing about the render, it just replaces "does this week sound
// quieter than last week?" with a number. Measures the trimmed range, so re-checking after
// adjusting the trim gives an answer about what will actually be published.
app.post('/api/analyze-loudness/:jobId', useJobIdFromParams, async (req, res) => {
  const job = jobs.get(req.jobId);
  if (!job || !job.videoPath) {
    return res.status(404).json({ error: 'Upload a video first (this session may have expired - try re-uploading).' });
  }
  if (!job.videoInfo.hasAudio) {
    // ffmpeg would fail outright with no audio stream to filter, and "no audio track" is a much
    // more useful thing to be told than whatever that failure looks like.
    return res.json({
      verdict: 'silent',
      headline: 'No audio to measure',
      integratedLufs: null,
      truePeakDb: null,
      loudnessRange: null,
      gainDb: null,
      targetLufs: toLufs(req.body.targetLufs, -14),
      reasons: ['This video has no audio track.'],
    });
  }
  if (!(await checkFfmpegAvailable())) {
    return res.status(500).json({ error: 'ffmpeg/ffprobe is not installed on the server. Install ffmpeg and restart the app.' });
  }

  const targetLufs = toLufs(req.body.targetLufs, -14);
  const { trimStart, trimEnd } = resolveTrimRange(req.body.trimStart, req.body.trimEnd, job.videoInfo.duration);

  // Two ways a measurement stops being wanted: the browser gave up on the request (the trim
  // moved again, so it asked for a fresh one), or a newer request for this same job arrived.
  // Either way the ffmpeg behind it is doing work whose answer is already known to be stale, so
  // it gets killed rather than left to finish and hold the next one up.
  const previous = loudnessRuns.get(req.jobId);
  if (previous) previous.abort();
  const controller = new AbortController();
  loudnessRuns.set(req.jobId, controller);
  // Deliberately the response's close, not the request's: for a request whose body has already
  // been read in full - which this one always is, it's a small JSON payload - req's 'close' is
  // about the body stream finishing, not about the browser going away. Listening there left the
  // abandoned ffmpeg running to completion. res 'close' is the one that fires when the client
  // actually disconnects.
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const startedAt = Date.now();
    const measured = await analyzeLoudness({ videoPath: job.videoPath, trimStart, trimEnd, signal: controller.signal });
    res.json({
      ...measured,
      ...recommendNormalization(measured, targetLufs),
      targetLufs,
      tookSeconds: (Date.now() - startedAt) / 1000,
    });
  } catch (err) {
    // A cancelled run is a superseded one, not a failure - there is nobody left waiting on this
    // response, and reporting an error for it would only race the real answer onto the screen.
    if (err.cancelled) {
      if (!res.writableEnded) res.status(499).json({ error: 'Measurement superseded.', superseded: true });
      return;
    }
    res.status(500).json({ error: err.message || 'Could not measure the audio level.', detail: err.detail || null });
  } finally {
    if (loudnessRuns.get(req.jobId) === controller) loudnessRuns.delete(req.jobId);
  }
});


app.get('/api/progress/:jobId', (req, res) => {
  const { jobId } = req.params;
  const job = jobs.get(jobId);
  if (!job) return res.status(404).end();

  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders();

  // 'done' isn't terminal when a Vimeo and/or SoundCloud publish was confirmed for this render -
  // the stream keeps going until whichever of those were requested each reach their own terminal
  // state (Vimeo via `status`, SoundCloud via the separate `scStatus` since they run in parallel
  // and independently of each other).
  const vimeoSettled = (j) => !j.willPublishToVimeo || j.status === 'published' || j.status === 'publish-error';
  const soundcloudSettled = (j) => !j.willPublishToSoundcloud || j.scStatus === 'published' || j.scStatus === 'error';
  const terminal = (j) => {
    // Swept by the periodic cleanup below - the job and its files are gone, so there is nothing
    // further to report no matter what else was still pending.
    if (j.expired) return true;
    // A failed video render still lets an already-started SoundCloud publish finish reporting -
    // the MP3 renders (and uploads) first and is entirely independent of the video pass, so
    // closing the stream the instant the video fails would drop a publish still in flight.
    if (j.status === 'error') return soundcloudSettled(j);
    if (!['done', 'publishing', 'published', 'publish-error'].includes(j.status)) return false;
    return vimeoSettled(j) && soundcloudSettled(j);
  };

  const send = (j) =>
    res.write(
      `data: ${JSON.stringify({
        // Whether this is the last frame on this stream. The client closes on it rather than
        // re-deriving "are we finished?" from the individual statuses: the two used to be
        // computed independently on each side, and any disagreement left the client holding a
        // stream the server had already ended - which EventSource then silently reconnects to
        // every few seconds, forever, with the UI stuck mid-render.
        streamDone: terminal(j),
        status: j.status,
        progress: j.progress,
        error: j.error,
        errorDetail: j.errorDetail || undefined,
        hasMp3: !!j.mp3OutputPath,
        mp3Status: j.mp3Status || undefined,
        mp3Progress: j.mp3Progress,
        mp3Error: j.mp3Error || undefined,
        mp3ErrorDetail: j.mp3ErrorDetail || undefined,
        vimeoUrl: j.vimeoUrl || undefined,
        vimeoShowcaseResults: j.vimeoShowcaseResults || undefined,
        vimeoThumbnailError: j.vimeoThumbnailError || undefined,
        vimeoThumbnailSet: j.vimeoThumbnailSet || undefined,
        vimeoThumbnailConfirmed: j.vimeoThumbnailConfirmed || undefined,
        scStatus: j.scStatus || undefined,
        scProgress: j.scProgress,
        scError: j.scError || undefined,
        scUrl: j.scUrl || undefined,
        scPlaylistResults: j.scPlaylistResults || undefined,
        videoSavedTo: j.videoSavedTo || undefined,
        videoSaveError: j.videoSaveError || undefined,
        audioSavedTo: j.audioSavedTo || undefined,
        audioSaveError: j.audioSaveError || undefined,
      })}\n\n`
    );
  send(job);
  if (terminal(job)) {
    return res.end();
  }

  const onUpdate = (j) => {
    send(j);
    if (terminal(j)) {
      jobs.removeListener(`update:${jobId}`, onUpdate);
      res.end();
    }
  };
  jobs.on(`update:${jobId}`, onUpdate);

  req.on('close', () => jobs.removeListener(`update:${jobId}`, onUpdate));
});

// Served inline (no Content-Disposition: attachment) so the <video>/<audio> preview elements
// can play it in place - some browsers (notably Safari) refuse to play media loaded from a
// URL the server marked as an attachment. The download buttons still save with the right
// file name via the anchor tag's own `download` attribute, entirely client-side.
// The video file itself is fully written and safe to serve as soon as status reaches 'done' -
// everything after that ('publishing'/'published'/'publish-error') is just the optional Vimeo
// step running on top of an already-finished file, so all of those still count as downloadable
// (only 'rendering', still in progress, and 'error', a failed render, don't). This matters more
// now that local save is optional - download is often the only way to get the file at all, and
// needs to keep working for as long as the result page is showing it, not just the instant the
// video first finishes.
const DOWNLOADABLE_STATUSES = ['done', 'publishing', 'published', 'publish-error'];

app.get('/api/download/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job || !DOWNLOADABLE_STATUSES.includes(job.status)) return res.status(404).end();
  res.sendFile(job.outputPath);
});

app.get('/api/download/:jobId/mp3', (req, res) => {
  const job = jobs.get(req.params.jobId);
  // Checks mp3Status specifically, not the overall job status - the MP3 finishes well before
  // the video does, and should be downloadable as soon as it's ready rather than waiting on it.
  if (!job || job.mp3Status !== 'done' || !job.mp3OutputPath) return res.status(404).end();
  res.sendFile(job.mp3OutputPath);
});

function toClientImage(entry, urlPrefix) {
  return { id: entry.id, name: entry.name, url: `${urlPrefix}/${entry.storedFilename}`, uploadedAt: entry.uploadedAt };
}

// The bookend image library: saved automatically whenever a PNG is dropped in (see
// /api/render below too, as a fallback), so past graphics can be reused without re-uploading.
app.post('/api/bookend-images', assignJobId, upload.single('image'), async (req, res) => {
  const cleanup = () => fs.promises.rm(path.join(UPLOAD_DIR, req.jobId), { recursive: true, force: true }).catch(() => {});
  if (!req.file) {
    await cleanup();
    return res.status(400).json({ error: 'No image provided.' });
  }
  try {
    const entry = bookendImages.saveImage({
      sourcePath: req.file.path,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
    });
    res.json({ image: toClientImage(entry, '/bookend-images') });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to save image.' });
  } finally {
    await cleanup();
  }
});

app.get('/api/bookend-images', (req, res) => {
  res.json({ images: bookendImages.listImages().map((entry) => toClientImage(entry, '/bookend-images')) });
});

app.delete('/api/bookend-images/:id', (req, res) => {
  const ok = bookendImages.deleteImage(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Not found.' });
  res.json({ ok: true });
});

// The square SoundCloud artwork library - same shape as the bookend image library above, kept
// entirely separate (own index file, own image folder) since the two are unrelated images.
app.post('/api/square-art-images', assignJobId, upload.single('image'), async (req, res) => {
  const cleanup = () => fs.promises.rm(path.join(UPLOAD_DIR, req.jobId), { recursive: true, force: true }).catch(() => {});
  if (!req.file) {
    await cleanup();
    return res.status(400).json({ error: 'No image provided.' });
  }
  try {
    const entry = squareArtImages.saveImage({
      sourcePath: req.file.path,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
    });
    res.json({ image: toClientImage(entry, '/square-art-images') });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to save image.' });
  } finally {
    await cleanup();
  }
});

app.get('/api/square-art-images', (req, res) => {
  res.json({ images: squareArtImages.listImages().map((entry) => toClientImage(entry, '/square-art-images')) });
});

app.delete('/api/square-art-images/:id', (req, res) => {
  const ok = squareArtImages.deleteImage(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Not found.' });
  res.json({ ok: true });
});

// Lists subfolders of a directory on this machine, for the "Browse…" folder pickers next to
// the video/audio save-path fields. Only meaningful because this app always runs on the same
// computer as the browser using it - same trust model as the save-path copy feature itself,
// which already allows writing to any local path the user types in directly.
app.get('/api/browse-folders', async (req, res) => {
  const targetPath = path.resolve(req.query.path ? String(req.query.path) : os.homedir());
  try {
    const entries = await fs.promises.readdir(targetPath, { withFileTypes: true });
    const folders = entries
      .filter((e) => e.isDirectory())
      .map((e) => ({ name: e.name, path: path.join(targetPath, e.name) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const parent = path.dirname(targetPath);
    res.json({ path: targetPath, parent: parent !== targetPath ? parent : null, folders });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not read that folder.' });
  }
});

// Whether this OS supports popping the real native folder picker (Windows/Mac) - the frontend
// uses this to decide whether to try that first, falling back to the in-app browser above.
app.get('/api/browse-folders/supported', (req, res) => {
  res.json({ supported: nativeFolderPicker.isSupported() });
});

// Opens the OS's own folder picker dialog and waits for the user to choose or cancel - this
// request just blocks until that happens, which is expected (it's a modal dialog).
app.get('/api/browse-folders/native', async (req, res) => {
  if (!nativeFolderPicker.isSupported()) {
    return res.status(501).json({ error: 'Native folder picker is not supported on this platform.' });
  }
  try {
    const selectedPath = await nativeFolderPicker.pickFolder(req.query.path ? String(req.query.path) : undefined);
    res.json({ path: selectedPath }); // null means the user cancelled the dialog
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not open the folder picker.' });
  }
});

// Last-used render settings (fade durations, crossfade, normalization, etc.), so the form can
// pre-fill with whatever this install actually tends to use instead of fixed HTML defaults.
app.get('/api/preferences', (req, res) => {
  res.json({ renderSettings: getLastRenderSettings() });
});

// The video/audio save-folder paths, remembered the moment either is chosen or typed - not
// tied to actually completing a render, unlike the render-settings recall above.
app.get('/api/save-paths', (req, res) => {
  res.json(savePaths.getSavePaths());
});

app.post('/api/save-paths', (req, res) => {
  res.json(savePaths.setSavePaths(req.body || {}));
});

// Whether Vimeo publishing has a legacy token or an OAuth app's client id/secret set up, and is
// connected (a usable access token actually exists) - these are separate because setting up an
// OAuth app doesn't mean Connect Vimeo has actually been clicked yet, same distinction as
// SoundCloud's status below.
app.get('/api/vimeo-status', (req, res) => {
  res.json({
    connected: vimeo.isConnected(),
    hasOAuthApp: vimeo.hasOAuthApp(),
    showcaseCount: vimeo.getShowcaseIds().length,
  });
});

// The Vimeo setup panel's own state - whether a Client Identifier/Secret have been saved
// (without ever sending the secret itself back down), so the form can show "already saved"
// instead of blank fields, and explain when env vars are in charge instead.
app.get('/api/vimeo-app-config', (req, res) => {
  res.json(vimeo.getAppConfigStatus());
});

// Saves the Client Identifier/Secret entered in the app's own setup panel - the whole point of
// this endpoint is that a non-technical user never has to find, open, or edit .env for this.
app.post('/api/vimeo-app-config', (req, res) => {
  try {
    const { clientId, clientSecret } = req.body || {};
    const showcaseIds = req.body && req.body.showcaseIds !== undefined
      ? String(req.body.showcaseIds).split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    vimeo.saveAppConfig({ clientId, clientSecret, showcaseIds });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save Vimeo settings.' });
  }
});

// Full reset - clears the saved Client Identifier/Secret AND any connected account token, so
// someone can switch Vimeo accounts or start over after entering the wrong values.
app.delete('/api/vimeo-app-config', (req, res) => {
  vimeo.clearAppConfig();
  res.json({ ok: true });
});

// Signs out of the connected Vimeo account without clearing the Client Identifier/Secret -
// works regardless of whether those came from the saved file or env vars, so Connect Vimeo can
// be redone (e.g. to test the connect flow, or switch which Vimeo account is linked) without
// re-entering app credentials. A legacy VIMEO_ACCESS_TOKEN needs an actual restart to take
// effect (env vars are only read once, at startup) - same exit(42) restart-on-launch's own
// update mechanism uses, so start.command's wrapping loop picks it back up automatically.
app.post('/api/vimeo/disconnect', (req, res) => {
  const { restartNeeded } = vimeo.disconnect();
  // Only actually exit when something is watching for code 42 to bring the app back. Started
  // without that wrapper, exiting here would take the app down for good in the middle of a
  // routine disconnect - so instead report that a manual restart is what's left to do.
  const willRestart = restartNeeded && canSelfRestart();
  res.json({ ok: true, restarting: willRestart, manualRestartNeeded: restartNeeded && !willRestart });
  if (willRestart) {
    setTimeout(() => process.exit(42), 500);
  }
});

// Real showcase names for the configured IDs, so the publish dialog can offer a friendly
// checkbox list instead of raw numbers.
app.get('/api/vimeo-showcases', async (req, res) => {
  if (!vimeo.isConnected()) return res.json({ showcases: [] });
  try {
    res.json({ showcases: await vimeo.getShowcaseDetails() });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not fetch Vimeo showcases.' });
  }
});

// Saves the showcase list on its own, so the setup panel's Add/Remove controls can write a change
// the moment it's made rather than depending on the Save button below them. Deliberately doesn't
// touch the Client Identifier/Secret.
app.put('/api/vimeo-showcase-ids', (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids)
    ? req.body.ids.map((id) => String(id).trim()).filter(Boolean)
    : null;
  if (!ids) return res.status(400).json({ error: 'Expected a list of showcase IDs.' });
  try {
    res.json({ showcaseIds: vimeo.saveShowcaseIds(ids) });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not save the showcase list.' });
  }
});

// Turns a pasted showcase link (or a bare ID) into { id, name }, checking it against the connected
// account so a bad one is caught here instead of at publish time. Mirrors the SoundCloud
// playlist resolver.
app.get('/api/vimeo-resolve-showcase', async (req, res) => {
  try {
    res.json(await vimeo.resolveShowcase(req.query.url));
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not find that showcase.' });
  }
});

// Full-page redirect (not fetched) - mirrors /api/soundcloud/connect below. Only meaningful
// when an OAuth app (VIMEO_CLIENT_ID/VIMEO_CLIENT_SECRET) is set up - a legacy VIMEO_ACCESS_TOKEN
// is already connected with nothing further to do, so the frontend never offers this button then.
app.get('/api/vimeo/connect', (req, res) => {
  try {
    res.redirect(vimeo.getAuthorizeUrl());
  } catch (err) {
    res.status(400).send(err.message || 'Vimeo OAuth is not configured.');
  }
});

app.get('/api/vimeo/oauth-callback', async (req, res) => {
  try {
    const { code, state, error, error_description: errorDescription } = req.query;
    if (error) throw new Error(errorDescription || error);
    await vimeo.handleOAuthCallback(code, state);
    res.redirect('/?vimeo=connected');
  } catch (err) {
    res.redirect(`/?vimeo=error&message=${encodeURIComponent(err.message || 'Connection failed.')}`);
  }
});

// Whether SoundCloud publishing has an OAuth app's client id/secret saved (from the saved file
// or env vars) and is connected (a usable refresh token actually exists) - these are separate
// because setting up an OAuth app doesn't mean Connect SoundCloud has actually been clicked yet.
// Unlike Vimeo, there's no legacy-token case, so hasOAuthApp is the only "is this set up" flag.
app.get('/api/soundcloud-status', (req, res) => {
  res.json({
    connected: soundcloud.isConnected(),
    hasOAuthApp: soundcloud.hasOAuthApp(),
    playlistCount: soundcloud.getPlaylistIds().length,
  });
});

// Real playlist names for the configured IDs, so the publish dialog can offer a friendly
// checkbox list instead of raw numbers - mirrors /api/vimeo-showcases.
app.get('/api/soundcloud-playlists', async (req, res) => {
  if (!soundcloud.isConnected()) return res.json({ playlists: [] });
  try {
    res.json({ playlists: await soundcloud.getPlaylistDetails() });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not fetch SoundCloud playlists.' });
  }
});

app.get('/api/soundcloud-resolve-playlist', async (req, res) => {
  if (!soundcloud.isConnected()) {
    return res.status(400).json({ error: 'Connect to SoundCloud first, then playlist URLs can be looked up automatically.' });
  }
  try {
    res.json(await soundcloud.resolvePlaylistUrl(req.query.url));
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not resolve that playlist URL.' });
  }
});

// The SoundCloud setup panel's own state - whether a Client ID/Secret have been saved (without
// ever sending the secret itself back down), so the form can show "already saved" instead of
// blank fields, and explain when env vars are in charge instead. Mirrors /api/vimeo-app-config.
app.get('/api/soundcloud-app-config', (req, res) => {
  res.json(soundcloud.getAppConfigStatus());
});

// Saves the Client ID/Secret entered in the app's own setup panel - same point as Vimeo's
// equivalent: nobody has to find, open, or edit .env for this.
app.post('/api/soundcloud-app-config', (req, res) => {
  try {
    const { clientId, clientSecret } = req.body || {};
    const playlistIds = req.body && req.body.playlistIds !== undefined
      ? String(req.body.playlistIds).split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    soundcloud.saveAppConfig({ clientId, clientSecret, playlistIds });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save SoundCloud settings.' });
  }
});

// Mirrors /api/vimeo-showcase-ids.
app.put('/api/soundcloud-playlist-ids', (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids)
    ? req.body.ids.map((id) => String(id).trim()).filter(Boolean)
    : null;
  if (!ids) return res.status(400).json({ error: 'Expected a list of playlist IDs.' });
  try {
    res.json({ playlistIds: soundcloud.savePlaylistIds(ids) });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not save the playlist list.' });
  }
});

// Full reset - clears the saved Client ID/Secret AND any connected account token, so someone
// can switch SoundCloud accounts or start over after entering the wrong values.
app.delete('/api/soundcloud-app-config', (req, res) => {
  soundcloud.clearAppConfig();
  res.json({ ok: true });
});

// Signs out of the connected SoundCloud account without clearing the Client ID/Secret - works
// regardless of whether those came from the saved file or env vars, so Connect SoundCloud can
// be redone without re-entering app credentials. Unlike Vimeo, there's no legacy-token restart
// case here - SoundCloud is always OAuth, so a plain token clear is always enough.
app.post('/api/soundcloud/disconnect', (req, res) => {
  soundcloud.disconnect();
  res.json({ ok: true });
});

// Full-page redirect (not fetched) - SoundCloud needs the browser itself to navigate there so
// the FF account can log in and approve access, then it bounces back to oauth-callback below.
app.get('/api/soundcloud/connect', (req, res) => {
  try {
    res.redirect(soundcloud.getAuthorizeUrl());
  } catch (err) {
    res.status(400).send(err.message || 'SoundCloud OAuth is not configured.');
  }
});

app.get('/api/soundcloud/oauth-callback', async (req, res) => {
  try {
    const { code, state, error, error_description: errorDescription } = req.query;
    if (error) throw new Error(errorDescription || error);
    await soundcloud.handleOAuthCallback(code, state);
    res.redirect('/?soundcloud=connected');
  } catch (err) {
    res.redirect(`/?soundcloud=error&message=${encodeURIComponent(err.message || 'Connection failed.')}`);
  }
});

// Current commit info, for the "Up to date (abc1234 - ...)" status line - cheap, no network
// call, safe to hit on every page load unlike the check/apply routes below.
app.get('/api/update/status', async (req, res) => {
  try {
    const [branch, current] = await Promise.all([gitUpdate.getCurrentBranch(), gitUpdate.getCurrentCommit()]);
    res.json({ branch, current });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not read the current version.' });
  }
});

// Asks GitHub whether this branch has moved on. Separate from /api/update/status above, which
// only reads local state: this one fetches, so it's the slower, network-dependent half and is
// called on a timer rather than on every page load.
//
// A failed check answers "no update" rather than an error. The app works perfectly well on the
// code already on disk, and a banner that says something went wrong checking for updates is
// worse than no banner at all - there is nothing the person reading it would do about it.
app.get('/api/update/check', async (req, res) => {
  try {
    const result = await gitUpdate.checkForUpdate();
    res.json({
      updateAvailable: result.updateAvailable,
      latest: result.updateAvailable ? result.latest : undefined,
    });
  } catch {
    res.json({ updateAvailable: false });
  }
});

// Pulls the update and restarts into it. The same thing that happens automatically at launch -
// this just makes it available without closing and reopening the app, for an update that lands
// while it's already open.
app.post('/api/update/apply', async (req, res) => {
  // Refuses mid-render: applying an update hard-resets the working tree and restarts the
  // process, which would abandon a render in progress along with whatever it was about to
  // publish. There is no hurry - the update keeps.
  const busy = [...jobs.jobs.values()].some((job) => job.status === 'rendering' || job.status === 'publishing');
  if (busy) {
    return res.status(409).json({ error: 'A render is still going - update once it has finished.' });
  }
  try {
    await gitUpdate.applyUpdate();
    const willRestart = canSelfRestart();
    res.json({ ok: true, restarting: willRestart, manualRestartNeeded: !willRestart });
    if (willRestart) setTimeout(() => process.exit(42), 500);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not apply the update.' });
  }
});

// --- Suggesting a sermon title from what was actually preached ---

// Which stretches of the source file the published sermon will actually contain. Deliberately
// lenient about the cut, unlike the render route's resolveCutRange: this only decides which audio
// to listen to, so a half-finished cut is worth working around rather than refusing.
function keptRanges(body, job) {
  const { trimStart, trimEnd } = resolveTrimRange(body.trimStart, body.trimEnd, job.videoInfo.duration);
  const cutStart = toNonNegativeFloat(body.cutStart, NaN);
  const cutEnd = toNonNegativeFloat(body.cutEnd, NaN);
  const hasCut = toBool(body.removeMiddle, false)
    && isFinite(cutStart) && isFinite(cutEnd)
    && cutEnd > cutStart && cutStart >= trimStart && cutEnd <= trimEnd;
  return hasCut ? [[trimStart, cutStart], [cutEnd, trimEnd]] : [[trimStart, trimEnd]];
}

// Starts (or continues) transcribing the trimmed sermon in the background and reports how far it
// has got. The client calls this whenever the trim settles, so by the time anyone asks for a title
// the words are usually already there. Transcribing is incremental - see server/transcribe.js -
// so a nudged trim handle normally costs nothing at all.
app.post('/api/transcript/:jobId', useJobIdFromParams, (req, res) => {
  const job = jobs.get(req.jobId);
  if (!job || !job.videoPath) {
    return res.status(404).json({ error: 'Upload a video first (this session may have expired - try re-uploading).' });
  }
  if (!job.videoInfo.hasAudio) {
    return res.json({ available: false, reason: 'This video has no audio track to transcribe.' });
  }
  try {
    const state = transcribe.requestTranscript({ videoPath: job.videoPath, ranges: keptRanges(req.body, job) });
    // The words themselves are of no use to the browser - titles are made server-side - and a
    // sermon transcript is a lot of text to ship on every poll.
    const { text, ...progress } = state;
    res.json({ ...progress, words: text ? text.split(/\s+/).length : 0 });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not start transcribing.' });
  }
});

// What the two engines need before they can be used at all, so the UI can explain itself rather
// than offering a button that fails.
app.get('/api/title-engines', (req, res) => {
  const whisper = transcribe.getStatus();
  res.json({
    // Where the binary and model actually live is of no interest to the browser.
    whisper: {
      available: whisper.available,
      needs: whisper.needs || null,
      reason: whisper.reason || null,
      modelName: whisper.modelName || null,
      modelDownload: transcribe.modelDownloadProgress(),
    },
    claude: claudeTitles.getStatus(),
  });
});

// Starts fetching the language model and reports where the download has got to. The same download
// starts on its own the first time anything is transcribed; this is for the setup dialog, where
// someone who has just installed Whisper is waiting to be told the last piece is on its way rather
// than being told again that it is missing.
app.post('/api/whisper/model', (req, res) => {
  const status = transcribe.getStatus();
  if (status.available) return res.json({ available: true, modelName: status.modelName });
  if (!status.binary) {
    return res.status(400).json({ available: false, needs: 'binary', error: status.reason });
  }
  transcribe.startModelDownload();
  res.json({ available: false, needs: 'model', ...transcribe.modelDownloadProgress() });
});

app.post('/api/claude-config', (req, res) => {
  try {
    res.json(claudeTitles.saveApiKey(req.body.apiKey));
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save the API key.' });
  }
});

app.delete('/api/claude-config', (req, res) => {
  claudeTitles.clearApiKey();
  res.json(claudeTitles.getStatus());
});

// Suggests titles from the transcript so far. Returns the whole list in one go and lets the client
// cycle through it: pressing the button again should be instant, and should keep coming back round
// the same suggestions rather than billing an API call per press.
app.post('/api/suggest-titles/:jobId', useJobIdFromParams, async (req, res) => {
  const job = jobs.get(req.jobId);
  if (!job || !job.videoPath) {
    return res.status(404).json({ error: 'Upload a video first (this session may have expired - try re-uploading).' });
  }
  const engine = req.body.engine === 'claude' ? 'claude' : 'local';
  if (!job.videoInfo.hasAudio) {
    return res.status(400).json({ error: 'This video has no audio track to suggest a title from.' });
  }

  let state;
  try {
    state = transcribe.requestTranscript({ videoPath: job.videoPath, ranges: keptRanges(req.body, job) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Could not read the sermon audio.' });
  }
  if (!state.available) return res.status(400).json({ error: state.reason, needs: state.needs });
  if (!state.text) {
    return res.status(409).json({
      error: state.error || 'Still listening to the sermon - try again in a moment.',
      working: state.working,
      windowsDone: state.windowsDone,
      windowsTotal: state.windowsTotal,
    });
  }

  const progress = {
    engine,
    minutesTranscribed: state.minutesTranscribed,
    windowsDone: state.windowsDone,
    windowsTotal: state.windowsTotal,
    stillListening: state.working,
  };

  if (engine === 'local') {
    const titles = suggestTitles(state.text);
    if (!titles.length) {
      return res.status(409).json({
        error: 'Not enough of the sermon transcribed yet to spot a theme - try again in a minute.',
        ...progress,
      });
    }
    return res.json({ titles, ...progress });
  }

  try {
    const titles = await claudeTitles.suggestTitlesWithClaude(state.text);
    res.json({ titles, ...progress });
  } catch (err) {
    res.status(502).json({ error: err.message || 'Claude could not suggest titles.', ...progress });
  }
});

// --- Moving a working setup onto another computer ---
// Two buttons in Settings rather than files and command lines: the machine that is already set up
// produces a code, the new one pastes it in. See server/setupCode.js for what travels and why the
// list is explicit.
app.get('/api/setup-code', (req, res) => {
  try {
    res.json(setupCode.createSetupCode());
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not build the setup code.' });
  }
});

app.post('/api/setup-code', (req, res) => {
  try {
    const result = setupCode.applySetupCode(req.body.code);
    // Everything that reads these files caches them in memory, so the app has to be told rather
    // than left believing what it read at startup.
    vimeo.reloadFromDisk();
    soundcloud.reloadFromDisk();
    bookendImages.reloadFromDisk();
    squareArtImages.reloadFromDisk();
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not read that setup code.' });
  }
});

// Error handler for anything thrown before/inside a route handler that isn't caught there -
// most importantly multer's own rejections (bad mimetype), which happen in middleware before
// the route body ever runs. MUST stay below every route: Express only routes errors to an error
// handler registered after the route that raised them, so when this sat mid-file the image
// library uploads below it fell through to Express's default handler and answered with an HTML
// page containing a stack trace and absolute paths, instead of the JSON the client expects.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(400).json({ error: err.message || 'Upload failed.' });
});

// Checks GitHub for a newer commit on this branch and, if one exists, pulls it down and
// restarts before ever binding the port - fully automatic, no button/API call needed. The
// process exits with a specific code (42) that start.command's wrapping loop recognizes as
// "restart me" (as opposed to any other exit meaning the app actually stopped); the relaunch
// then re-runs this same check, finds nothing new, and proceeds to actually listen. A failed
// check or apply (no network, dirty working tree, npm failure, etc.) must never block startup -
// it just falls through and starts with whatever code is already on disk.
// Exit code 42 only means "restart me" to start.command's wrapping loop, which sets the env var
// below. Started any other way (a bare `npm start`, say) nothing is watching for that code, so
// exiting would just kill the app instead of restarting it - which is why anything that wants a
// restart has to check this first and degrade to asking for a manual one.
function canSelfRestart() {
  return process.env.SERMON_EDITOR_MANAGED === '1';
}

async function checkAndApplyUpdateThenListen() {
  try {
    const result = await gitUpdate.checkForUpdate();
    if (result.updateAvailable) {
      console.log(`Update available: "${result.latest.message}" (currently on "${result.current.message}") - applying...`);
      await gitUpdate.applyUpdate();
      if (canSelfRestart()) {
        console.log('Update applied - restarting to load the new code...');
        process.exit(42);
        return;
      }
      // The new code is on disk but this process is still running the old one. Carrying on and
      // serving is strictly better than exiting into nothing - the update lands on the next
      // start either way, and the app stays usable in the meantime.
      console.log('Update applied - it will take effect the next time the app is started.');
    } else {
      console.log(`Up to date (${result.current.hash.slice(0, 7)} - "${result.current.message}").`);
    }
  } catch (err) {
    console.log(`Skipping update check (${err.message}) - starting with the code already on disk.`);
  }

  app.listen(PORT, () => {
    console.log(`Sermon Video Editor running at http://localhost:${PORT}`);
  });
}

checkAndApplyUpdateThenListen();

// Sweep old jobs periodically so disk usage doesn't grow unbounded - this now also
// covers uploaded-but-never-rendered videos, since those can now sit around much
// longer (through analysis + manual review) than the old single-request flow.
const MAX_JOB_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours
setInterval(() => {
  const now = Date.now();
  for (const job of jobs.jobs.values()) {
    if (now - job.createdAt > MAX_JOB_AGE_MS) {
      // Before the video goes, so its cached transcript can still be found by it.
      if (job.videoPath) transcribe.forget(job.videoPath);
      fs.promises.rm(path.join(UPLOAD_DIR, job.id), { recursive: true, force: true }).catch(() => {});
      if (job.outputPath) fs.promises.rm(job.outputPath, { force: true }).catch(() => {});
      if (job.mp3OutputPath) fs.promises.rm(job.mp3OutputPath, { force: true }).catch(() => {});
      // Tell any still-open progress stream the job is gone before dropping it, so the stream
      // closes cleanly on both ends. Without this its listener would sit on the emitter with
      // nothing left to emit to it, and the browser would hold a request that never completes.
      jobs.update(job.id, {
        expired: true,
        status: 'error',
        error: 'This render expired and was cleaned up (renders are kept for 2 hours).',
      });
      jobs.removeAllListeners(`update:${job.id}`);
      jobs.delete(job.id);
    }
  }
}, 30 * 60 * 1000).unref();

// Clears uploads/ (raw source videos/images for renders) the moment the app actually stops,
// rather than waiting on the sweep above - a closed session shouldn't leave large files sitting
// on disk until the next 2-hour-plus sweep gets to them. Deliberately NOT hooked into the
// auto-update restart above (process.exit(42) calls) - that's this same process intentionally
// exiting to relaunch itself with new code moments later, not a real stop, and an in-progress
// Re-Edit needs its uploaded video to survive that. Only fires on an actual termination signal:
// Ctrl+C (SIGINT), a kill/SIGTERM, or the Terminal window itself closing (SIGHUP).
async function cleanupUploadsAndExit(signal) {
  console.log(`\nReceived ${signal} - clearing uploads/ before exiting...`);
  try {
    // Clears the folder's contents, not the folder itself - UPLOAD_DIR also holds .gitkeep
    // (tracked so the empty directory survives a fresh checkout), and deleting a tracked file
    // would make git see a dirty working tree, which is exactly what the auto-update check
    // above refuses to update over. Only the per-job subfolders (and any other real upload) are
    // fair game here.
    const entries = await fs.promises.readdir(UPLOAD_DIR);
    await Promise.all(
      entries
        .filter((name) => name !== '.gitkeep')
        .map((name) => fs.promises.rm(path.join(UPLOAD_DIR, name), { recursive: true, force: true }))
    );
    // The transcripts belong to those uploads and are keyed to them, so they go the same way.
    transcribe.forgetAll();
  } catch {
    // Non-critical - the app is exiting either way.
  }
  process.exit(0);
}
['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((signal) => {
  process.on(signal, () => cleanupUploadsAndExit(signal));
});
