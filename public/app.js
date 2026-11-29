(() => {
  const state = {
    png: null,
    squareArt: null,
    videoJobId: null,
    videoDuration: 0,
  };

  const dzPng = document.getElementById('dz-png');
  const dzVideo = document.getElementById('dz-video');
  const dzSquareArt = document.getElementById('dz-square-art');
  const inputPng = document.getElementById('input-png');
  const inputVideo = document.getElementById('input-video');
  const inputSquareArt = document.getElementById('input-square-art');
  const renderBtn = document.getElementById('render-btn');
  const renderRequirements = document.getElementById('render-requirements');
  const form = document.getElementById('render-form');

  const videoUploadPct = document.getElementById('video-upload-pct');
  const videoUploadFill = document.getElementById('video-upload-fill');

  const progressSection = document.getElementById('progress-section');
  const progressFill = document.getElementById('progress-fill');
  const progressLabel = document.getElementById('progress-label');
  const progressTime = document.getElementById('progress-time');

  const resultSection = document.getElementById('result-section');
  const resultPreview = document.getElementById('result-preview');
  const downloadLink = document.getElementById('download-link');
  const downloadMp3Link = document.getElementById('download-mp3-link');
  const videoSaveStatus = document.getElementById('video-save-status');
  const audioSaveStatus = document.getElementById('audio-save-status');

  const errorSection = document.getElementById('error-section');
  const errorMessage = document.getElementById('error-message');

  // Fills an error-box container with a plain-English message, plus (if `detail` is present -
  // e.g. raw ffmpeg stderr) a "Show technical details" toggle that reveals it in a scrollable
  // monospace block instead of dumping it straight into the main message text.
  function setErrorWithDetail(container, message, detail) {
    container.innerHTML = '';
    container.hidden = false;
    const msgEl = document.createElement('div');
    msgEl.textContent = message;
    container.appendChild(msgEl);
    if (detail) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'error-detail-toggle';
      toggle.textContent = 'Show technical details';
      const pre = document.createElement('pre');
      pre.className = 'error-detail';
      pre.textContent = detail;
      pre.hidden = true;
      toggle.addEventListener('click', () => {
        pre.hidden = !pre.hidden;
        toggle.textContent = pre.hidden ? 'Show technical details' : 'Hide technical details';
      });
      container.appendChild(toggle);
      container.appendChild(pre);
    }
  }

  const startOverSection = document.getElementById('start-over-section');
  const startOverBtn = document.getElementById('start-over-btn');
  startOverBtn.addEventListener('click', () => window.location.reload());

  // Re-Edit jumps straight back into trimming the same video a just-finished render used -
  // everything else (bookend image, name fields, Core Text, quality/save-path settings) is
  // left exactly as it is, only the trim range resets to the full file so a start/end mistake
  // can be fixed without re-entering anything or re-uploading a possibly huge source file.
  const reEditBtn = document.getElementById('reedit-btn');
  reEditBtn.addEventListener('click', () => {
    if (!state.lastVideoJobId || !state.lastVideoFile) return;
    resultSection.hidden = true;
    vimeoStatusSection.hidden = true;
    soundcloudStatusSection.hidden = true;
    errorSection.hidden = true;
    startOverSection.hidden = true;
    reEditBtn.hidden = true;
    audioSaveStatus.hidden = true;
    downloadMp3Link.hidden = true;
    // Back to editing, so the finished-video panel goes away with it.
    document.getElementById('done-panel').hidden = true;
    renderBtn.textContent = idleRenderLabel();
    enterVideoEditingState(state.lastVideoJobId, state.lastVideoFile, state.lastVideoDuration);
  });

  const vimeoStatusSection = document.getElementById('vimeo-status-section');
  const vimeoProgressFill = document.getElementById('vimeo-progress-fill');
  const vimeoStatusLabel = document.getElementById('vimeo-status-label');
  const vimeoResult = document.getElementById('vimeo-result');
  const vimeoResultLink = document.getElementById('vimeo-result-link');
  const vimeoShowcaseList = document.getElementById('vimeo-showcase-list');
  const vimeoError = document.getElementById('vimeo-error');

  const vimeoShowcaseChecks = document.getElementById('vimeo-showcase-checks');
  const publishVimeoCheckbox = document.getElementById('publishVimeo');
  const vimeoOptions = document.getElementById('vimeo-options');
  const vimeoUnavailable = document.getElementById('vimeo-unavailable');

  const soundcloudStatusSection = document.getElementById('soundcloud-status-section');
  const soundcloudProgressFill = document.getElementById('soundcloud-progress-fill');
  const soundcloudStatusLabel = document.getElementById('soundcloud-status-label');
  const soundcloudResult = document.getElementById('soundcloud-result');
  const soundcloudResultLink = document.getElementById('soundcloud-result-link');
  const soundcloudPlaylistList = document.getElementById('soundcloud-playlist-list');
  const soundcloudError = document.getElementById('soundcloud-error');

  const soundcloudPlaylistChecks = document.getElementById('soundcloud-playlist-checks');
  const publishSoundcloudCheckbox = document.getElementById('publishSoundcloud');
  const soundcloudOptions = document.getElementById('soundcloud-options');
  const soundcloudUnavailable = document.getElementById('soundcloud-unavailable');
  const exportMp3Checkbox = document.getElementById('exportMp3');
  const mp3ForcedNote = document.getElementById('mp3-forced-note');

  const publishConfirmOverlay = document.getElementById('publish-confirm-overlay');
  const publishConfirmList = document.getElementById('publish-confirm-list');
  const publishConfirmCancelBtn = document.getElementById('publish-confirm-cancel-btn');
  const publishConfirmGoBtn = document.getElementById('publish-confirm-go-btn');

  const soundcloudConnectStatus = document.getElementById('soundcloud-connect-status');
  const soundcloudConnectBtn = document.getElementById('soundcloud-connect-btn');
  const soundcloudToggleSetupBtn = document.getElementById('soundcloud-toggle-setup-btn');
  const soundcloudSetupForm = document.getElementById('soundcloud-setup-form');
  const soundcloudClientIdInput = document.getElementById('soundcloud-client-id-input');
  const soundcloudClientSecretInput = document.getElementById('soundcloud-client-secret-input');
  const soundcloudPlaylistRows = document.getElementById('soundcloud-playlist-rows');
  const soundcloudPlaylistAddInput = document.getElementById('soundcloud-playlist-add-input');
  const soundcloudPlaylistAddBtn = document.getElementById('soundcloud-playlist-add-btn');
  const soundcloudPlaylistAddStatus = document.getElementById('soundcloud-playlist-add-status');
  const soundcloudPlaylistEnvNote = document.getElementById('soundcloud-playlist-env-note');
  const soundcloudSetupLockedNote = document.getElementById('soundcloud-setup-locked-note');
  const soundcloudSetupError = document.getElementById('soundcloud-setup-error');
  const soundcloudSetupResetBtn = document.getElementById('soundcloud-setup-reset-btn');
  const soundcloudSetupDisconnectBtn = document.getElementById('soundcloud-setup-disconnect-btn');
  const soundcloudSetupCancelBtn = document.getElementById('soundcloud-setup-cancel-btn');
  const soundcloudSetupSaveBtn = document.getElementById('soundcloud-setup-save-btn');

  const vimeoConnectStatus = document.getElementById('vimeo-connect-status');
  const vimeoConnectBtn = document.getElementById('vimeo-connect-btn');
  const vimeoToggleSetupBtn = document.getElementById('vimeo-toggle-setup-btn');
  const vimeoSetupForm = document.getElementById('vimeo-setup-form');
  const vimeoClientIdInput = document.getElementById('vimeo-client-id-input');
  const vimeoClientSecretInput = document.getElementById('vimeo-client-secret-input');
  const vimeoShowcaseRows = document.getElementById('vimeo-showcase-rows');
  const vimeoShowcaseAddInput = document.getElementById('vimeo-showcase-add-input');
  const vimeoShowcaseAddBtn = document.getElementById('vimeo-showcase-add-btn');
  const vimeoShowcaseAddStatus = document.getElementById('vimeo-showcase-add-status');
  const vimeoShowcaseEnvNote = document.getElementById('vimeo-showcase-env-note');
  const vimeoSetupLockedNote = document.getElementById('vimeo-setup-locked-note');
  const vimeoSetupError = document.getElementById('vimeo-setup-error');
  const vimeoSetupResetBtn = document.getElementById('vimeo-setup-reset-btn');
  const vimeoSetupDisconnectBtn = document.getElementById('vimeo-setup-disconnect-btn');
  const vimeoSetupCancelBtn = document.getElementById('vimeo-setup-cancel-btn');
  const vimeoSetupSaveBtn = document.getElementById('vimeo-setup-save-btn');

  state.vimeoConnected = false;
  state.vimeoHasOAuthApp = false;
  state.vimeoShowcaseCount = 0;
  let vimeoSetupOpen = false;
  // What the popup's fields held when it was opened, so closing it can tell "nothing typed" from
  // "typed something and never pressed Save".
  let vimeoSetupSnapshot = '';
  const vimeoSetupFields = () => [vimeoClientIdInput.value, vimeoClientSecretInput.value].join('\u0000');

  // Shows/hides the status row's pieces based on where things stand - connected (either method),
  // OAuth app saved but not yet connected, or nothing set up at all. A legacy VIMEO_ACCESS_TOKEN
  // is already connected with nothing left to configure, so the setup panel itself hides then -
  // there's nothing there for that path to do.
  function refreshVimeoConnectUI() {
    const legacyConnected = state.vimeoConnected && !state.vimeoHasOAuthApp;
    // Credentials saved but the account isn't linked yet - Connect to Vimeo is the primary
    // action here, so its status text is redundant, but editing/resetting the saved credentials
    // should still be reachable - just as a lighter-weight text link instead of a second button
    // competing with Connect to Vimeo.
    const readyToConnect = !state.vimeoConnected && state.vimeoHasOAuthApp;
    if (state.vimeoConnected) {
      vimeoConnectStatus.hidden = false;
      vimeoConnectStatus.textContent = 'Vimeo: connected';
      vimeoConnectStatus.classList.add('connected');
      vimeoConnectBtn.hidden = true;
    } else {
      // Neither "not connected" nor "not set up" needs spelling out in text - the button next
      // to it (Connect to Vimeo, or Set up Vimeo publishing…) already makes that obvious.
      vimeoConnectStatus.hidden = true;
      vimeoConnectStatus.classList.remove('connected');
      vimeoConnectBtn.hidden = !readyToConnect;
    }
    vimeoToggleSetupBtn.hidden = legacyConnected;
    if (state.vimeoHasOAuthApp) {
      // "Set up Vimeo publishing…" (nothing saved yet) is the only state with no adjacent
      // primary action, so it's the only one that stays a boxed button - both "ready to
      // connect" and "connected" already have one (Connect to Vimeo, or nothing needed at all),
      // so this is just a lighter-weight link to reach the same settings/disconnect popup.
      vimeoToggleSetupBtn.textContent = readyToConnect ? 'Edit Vimeo Connection' : 'Vimeo settings…';
      vimeoToggleSetupBtn.classList.remove('vimeo-rect-btn');
      vimeoToggleSetupBtn.classList.add('soundcloud-connect-link');
    } else {
      vimeoToggleSetupBtn.textContent = 'Set up Vimeo publishing…';
      vimeoToggleSetupBtn.classList.remove('soundcloud-connect-link');
      vimeoToggleSetupBtn.classList.add('vimeo-rect-btn');
    }
  }

  /**
   * The showcase/playlist list inside a setup popup: one row per entry showing the real name with
   * a Remove button, plus a box to paste a link into. Both connectors get the same thing, so it's
   * built once here and instantiated twice - the only differences are the URLs and the wording.
   *
   * Every change writes straight through to the server and is read back before it's reported as
   * done. The list used to be a comma-separated text box saved by the popup's Save button, which
   * meant an edit could be lost by closing the popup, and left no way to see which number was
   * which showcase.
   */
  function createIdListManager(config) {
    const { rowsEl, addInput, addBtn, statusEl, envNoteEl, noun } = config;
    let ids = [];
    let details = new Map();
    let busy = false;

    const setStatus = (text, isError) => {
      statusEl.hidden = !text;
      statusEl.textContent = text || '';
      statusEl.classList.toggle('status-error', !!isError);
    };

    function render() {
      rowsEl.innerHTML = '';
      if (!ids.length) {
        const empty = document.createElement('div');
        empty.className = 'id-manager-empty';
        empty.textContent = `No ${noun}s yet - every published ${config.itemNoun} just goes up on its own.`;
        rowsEl.appendChild(empty);
        return;
      }
      ids.forEach((id) => {
        const detail = details.get(id);
        const row = document.createElement('div');
        row.className = 'id-row';

        const name = document.createElement('span');
        name.className = 'id-row-name';
        // Before the account is connected there are no names to show, so the ID is the label.
        // A name we did fetch but that came back flagged means the ID points at nothing.
        name.textContent = detail ? detail.name : id;
        if (detail && detail.error) name.classList.add('missing');

        const idLabel = document.createElement('span');
        idLabel.className = 'id-row-id';
        idLabel.textContent = id;

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'id-row-remove';
        remove.textContent = 'Remove';
        remove.disabled = busy;
        remove.addEventListener('click', () => removeId(id, detail ? detail.name : id));

        row.appendChild(name);
        row.appendChild(idLabel);
        row.appendChild(remove);
        rowsEl.appendChild(row);
      });
    }

    // Names come from the connector, so they only exist once connected; the rows fall back to
    // bare IDs until then rather than waiting for something that will never arrive.
    function refreshDetails() {
      if (!config.isConnected()) {
        details = new Map();
        state[config.stateKey] = [];
        return Promise.resolve();
      }
      return fetch(config.detailsUrl)
        .then((res) => res.json())
        .then((data) => {
          const items = data[config.detailsKey] || [];
          state[config.stateKey] = items;
          details = new Map(items.map((item) => [String(item.id), item]));
        })
        .catch(() => {});
    }

    // Writes the whole list, then reads back what actually stuck. A save that reports success
    // has to mean the change is really there - anything else is how "it didn't save" happens
    // without a word on screen.
    async function commit(nextIds, describe) {
      busy = true;
      render();
      try {
        const res = await fetch(config.saveUrl, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: nextIds }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Could not save the ${noun} list.`);
        const stored = (data[config.idsKey] || []).map(String);
        if (stored.join(',') !== nextIds.join(',')) {
          throw new Error(`The ${noun} list didn't save - it still reads ${stored.join(', ') || '(empty)'}.`);
        }
        ids = stored;
        state[config.countKey] = ids.length;
        // The saved list is now what counts, so the "this came from outside the app" note has
        // stopped being true - drop it the moment the first change lands.
        envNoteEl.hidden = true;
        await refreshDetails();
        setStatus(describe(), false);
      } catch (err) {
        setStatus(err.message, true);
        throw err;
      } finally {
        busy = false;
        render();
      }
    }

    async function removeId(id, label) {
      if (!window.confirm(`Remove "${label}" from the ${noun} list? This only stops new uploads being added to it - nothing already published changes.`)) return;
      try {
        await commit(ids.filter((existing) => existing !== id), () => `Removed "${label}".`);
      } catch { /* commit() has already put the reason on screen */ }
    }

    async function addFromInput() {
      const value = addInput.value.trim();
      if (!value) {
        setStatus(`Paste a ${noun} link first.`, true);
        return;
      }
      if (config.needsConnectionToAdd && !config.isConnected()) {
        setStatus(`Connect to ${config.serviceName} first - a ${noun} link can only be looked up through the connected account.`, true);
        return;
      }
      addBtn.disabled = true;
      setStatus('Looking it up…', false);
      try {
        const res = await fetch(`${config.resolveUrl}?url=${encodeURIComponent(value)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Could not find that ${noun}.`);
        const id = String(data.id);
        if (ids.includes(id)) {
          addInput.value = '';
          setStatus(`"${data.name}" is already in the list.`, false);
          return;
        }
        await commit([...ids, id], () => `Added "${data.name}".`);
        addInput.value = '';
      } catch (err) {
        setStatus(err.message, true);
      } finally {
        addBtn.disabled = false;
      }
    }

    addBtn.addEventListener('click', addFromInput);
    addInput.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      addFromInput();
    });

    return {
      // Called each time the popup opens, with the list the server currently reports.
      load(nextIds, fromEnv) {
        ids = (nextIds || []).map(String);
        state[config.countKey] = ids.length;
        envNoteEl.hidden = !fromEnv;
        addInput.value = '';
        setStatus('', false);
        render();
        return refreshDetails().then(render);
      },
    };
  }

  function refreshVimeoShowcases() {
    return fetch('/api/vimeo-showcases')
      .then((res) => res.json())
      .then((data) => {
        state.vimeoShowcases = data.showcases || [];
      })
      .catch(() => {});
  }

  function loadVimeoStatus() {
    return fetch('/api/vimeo-status')
      .then((res) => res.json())
      .then((data) => {
        state.vimeoConnected = !!data.connected;
        state.vimeoHasOAuthApp = !!data.hasOAuthApp;
        // How many showcase IDs are saved, which is not the same as how many we could look
        // names up for - the publish dialog needs both numbers to tell "none set up yet" apart
        // from "some are saved but Vimeo wouldn't tell us their names".
        state.vimeoShowcaseCount = data.showcaseCount || 0;
        refreshVimeoConnectUI();
      })
      .catch(() => {
        state.vimeoConnected = false;
        state.vimeoHasOAuthApp = false;
        state.vimeoShowcaseCount = 0;
      });
  }

  // Closing a popup that has text fields in it needs more care than a plain confirm dialog does.
  // Selecting text inside the dialog and letting go of the mouse past its edge fires a click
  // whose target is the backdrop, which the old "clicked outside" check read as "close me" -
  // so editing a long list of IDs could dismiss the popup mid-edit and drop the change. Only
  // count it as an outside click when the press *started* outside as well.
  // Returns an unbind function, for the dialogs that wire themselves up per-invocation.
  function bindOverlayDismiss(overlay, dismiss) {
    let pressedOnOverlay = false;
    const onMouseDown = (e) => {
      pressedOnOverlay = e.target === overlay;
    };
    const onClick = (e) => {
      const outsidePress = pressedOnOverlay;
      pressedOnOverlay = false;
      if (e.target === overlay && outsidePress) dismiss();
    };
    overlay.addEventListener('mousedown', onMouseDown);
    overlay.addEventListener('click', onClick);
    return () => {
      overlay.removeEventListener('mousedown', onMouseDown);
      overlay.removeEventListener('click', onClick);
    };
  }

  // Enter in a text field should do the obvious thing. These popups deliberately aren't <form>s
  // (a stray submit would reload the whole page and lose the render in progress), which left
  // Enter doing nothing at all - so typing an ID and pressing Enter looked like a save that
  // silently didn't happen.
  function bindEnterToClick(inputs, button) {
    inputs.forEach((input) => {
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (!button.hidden && !button.disabled) button.click();
      });
    });
  }

  // Last line of defence for the same problem: never throw away typed-but-unsaved edits without
  // asking. Only fires when something actually changed, so the ordinary "opened it to look,
  // pressed Escape" case stays silent.
  function confirmDiscard(changed) {
    return !changed() || window.confirm('Close without saving? The changes you just made will be lost.');
  }

  // One button does double duty: while not yet connected, it reads "Connect to Vimeo" and both
  // saves what's in the fields AND goes straight to Vimeo's permission screen in a single click
  // (see the click handler below) - no separate Save-then-Connect step. Once actually connected,
  // it reads "Save" and just persists edits (reconnecting isn't needed, or wanted, at that point).
  function updateVimeoSetupDialogActions(lockedByEnv) {
    vimeoSetupSaveBtn.textContent = state.vimeoConnected ? 'Save' : 'Connect to Vimeo';
    vimeoSetupSaveBtn.hidden = lockedByEnv;
    vimeoSetupDisconnectBtn.hidden = !state.vimeoConnected;
  }

  function openVimeoSetupForm() {
    vimeoSetupError.hidden = true;
    fetch('/api/vimeo-app-config')
      .then((res) => res.json())
      .then((data) => {
        vimeoClientIdInput.value = data.clientId || '';
        vimeoClientSecretInput.value = '';
        vimeoClientSecretInput.placeholder = data.hasSecret ? 'Already saved - leave blank to keep it' : 'Paste it here';
        vimeoSetupLockedNote.hidden = !data.lockedByEnv;
        vimeoClientIdInput.disabled = data.lockedByEnv;
        vimeoClientSecretInput.disabled = data.lockedByEnv;
        vimeoShowcaseManager.load(data.showcaseIds, data.showcaseIdsFromEnv);
        updateVimeoSetupDialogActions(data.lockedByEnv);
        vimeoSetupResetBtn.hidden = data.lockedByEnv || !state.vimeoHasOAuthApp;
        vimeoSetupSnapshot = vimeoSetupFields();
      })
      .catch(() => {});
    vimeoSetupForm.hidden = false;
    vimeoSetupOpen = true;
  }

  function closeVimeoSetupForm() {
    vimeoSetupForm.hidden = true;
    vimeoSetupOpen = false;
  }

  // Cancel/Escape/clicking outside, as opposed to closeVimeoSetupForm()'s unconditional close
  // after a successful save.
  function dismissVimeoSetupForm() {
    if (confirmDiscard(() => vimeoSetupFields() !== vimeoSetupSnapshot)) closeVimeoSetupForm();
  }

  vimeoToggleSetupBtn.addEventListener('click', () => {
    if (vimeoSetupOpen) dismissVimeoSetupForm();
    else openVimeoSetupForm();
  });
  vimeoSetupCancelBtn.addEventListener('click', dismissVimeoSetupForm);
  // Popup behavior matching the app's other modals - click the backdrop or press Escape to
  // back out without saving.
  bindOverlayDismiss(vimeoSetupForm, dismissVimeoSetupForm);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && vimeoSetupOpen) dismissVimeoSetupForm();
  });
  bindEnterToClick([vimeoClientIdInput, vimeoClientSecretInput], vimeoSetupSaveBtn);

  vimeoSetupSaveBtn.addEventListener('click', async () => {
    vimeoSetupError.hidden = true;
    const clientId = vimeoClientIdInput.value.trim();
    const clientSecret = vimeoClientSecretInput.value.trim();

    if (!clientId) {
      vimeoSetupError.hidden = false;
      vimeoSetupError.textContent = 'Paste in the Client Identifier from the Vimeo app page first.';
      return;
    }
    const body = { clientId };
    // Leaving the secret blank on an edit means "keep the one already saved" - only require a
    // freshly-typed one when nothing's saved yet (the placeholder tells us which case this is).
    if (clientSecret) {
      body.clientSecret = clientSecret;
    } else if (!vimeoClientSecretInput.placeholder.startsWith('Already saved')) {
      vimeoSetupError.hidden = false;
      vimeoSetupError.textContent = 'Paste in the Client Secret from the Vimeo app page too.';
      return;
    }
    // Captured before the save - if this wasn't already connected, saving successfully should
    // go straight on to Connect to Vimeo, combining what used to be two clicks into one.
    const shouldConnectAfterSave = !state.vimeoConnected;
    vimeoSetupSaveBtn.disabled = true;
    try {
      const res = await fetch('/api/vimeo-app-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save Vimeo settings.');
      if (shouldConnectAfterSave) {
        window.location.href = '/api/vimeo/connect';
        return;
      }
      await loadVimeoStatus();
      await refreshVimeoShowcases();
      // Saving is the end of the job here, so close up rather than leaving the dialog sitting
      // open over the panel it just updated. Reopening re-reads the saved values, so there's
      // nothing in the dialog's own state worth keeping around.
      closeVimeoSetupForm();
    } catch (err) {
      vimeoSetupError.hidden = false;
      vimeoSetupError.textContent = err.message;
    } finally {
      vimeoSetupSaveBtn.disabled = false;
    }
  });

  vimeoSetupResetBtn.addEventListener('click', async () => {
    if (!window.confirm('Forget the saved Vimeo Client ID/Secret and sign out? You can set it up again any time.')) return;
    vimeoSetupResetBtn.disabled = true;
    try {
      await fetch('/api/vimeo-app-config', { method: 'DELETE' });
      await loadVimeoStatus();
      closeVimeoSetupForm();
    } catch {
      // Non-critical - worst case they just try again.
    } finally {
      vimeoSetupResetBtn.disabled = false;
    }
  });

  vimeoSetupDisconnectBtn.addEventListener('click', async () => {
    if (!window.confirm('Sign out of the connected Vimeo account? Your saved Client ID/Secret stay put - click Connect to Vimeo any time to sign back in.')) return;
    vimeoSetupDisconnectBtn.disabled = true;
    try {
      const res = await fetch('/api/vimeo/disconnect', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (data.restarting || data.manualRestartNeeded) {
        // A legacy VIMEO_ACCESS_TOKEN needed an actual restart to clear (env vars only load at
        // startup). Normally the server exits and start.command's loop relaunches it, but this
        // tab doesn't know to reload itself once that's done - and if the app wasn't started
        // through that loop there's nothing to relaunch it at all, so it stays up and the
        // restart is left to whoever's running it. Either way, say plainly what's needed.
        closeVimeoSetupForm();
        vimeoConnectStatus.hidden = false;
        vimeoConnectStatus.textContent = data.restarting
          ? 'Vimeo: signing out - restarting the app, give it a few seconds then refresh this page…'
          : 'Vimeo: signed out - restart the app for it to take effect, then refresh this page.';
        vimeoConnectStatus.classList.remove('connected');
        return;
      }
      await loadVimeoStatus();
      closeVimeoSetupForm();
    } catch {
      // Non-critical - worst case they just try again.
    } finally {
      vimeoSetupDisconnectBtn.disabled = false;
    }
  });

  loadVimeoStatus().then(() => refreshVimeoShowcases()).then(() => refreshDestinations());

  state.soundcloudConnected = false;
  state.soundcloudHasOAuthApp = false;
  state.soundcloudPlaylistCount = 0;
  let soundcloudSetupOpen = false;
  // Mirrors the Vimeo popup's unsaved-edit tracking. The Add-by-link box isn't part of the
  // snapshot: what it holds is a URL that's already been consumed, not an unsaved setting.
  let soundcloudSetupSnapshot = '';
  const soundcloudSetupFields = () => [soundcloudClientIdInput.value, soundcloudClientSecretInput.value].join('\u0000');

  // Mirrors refreshVimeoConnectUI() - SoundCloud has no legacy-token equivalent (it's always
  // real OAuth), so there's no "hide the settings toggle entirely" case to account for here.
  function refreshSoundCloudConnectUI() {
    const readyToConnect = !state.soundcloudConnected && state.soundcloudHasOAuthApp;
    if (state.soundcloudConnected) {
      soundcloudConnectStatus.hidden = false;
      soundcloudConnectStatus.textContent = 'SoundCloud: connected';
      soundcloudConnectStatus.classList.add('connected');
      soundcloudConnectBtn.hidden = true;
    } else {
      soundcloudConnectStatus.hidden = true;
      soundcloudConnectStatus.classList.remove('connected');
      soundcloudConnectBtn.hidden = !readyToConnect;
    }
    if (state.soundcloudHasOAuthApp) {
      soundcloudToggleSetupBtn.textContent = readyToConnect ? 'Edit SoundCloud Connection' : 'SoundCloud settings…';
      soundcloudToggleSetupBtn.classList.remove('vimeo-rect-btn');
      soundcloudToggleSetupBtn.classList.add('soundcloud-connect-link');
    } else {
      soundcloudToggleSetupBtn.textContent = 'Set up SoundCloud publishing…';
      soundcloudToggleSetupBtn.classList.remove('soundcloud-connect-link');
      soundcloudToggleSetupBtn.classList.add('vimeo-rect-btn');
    }
  }

  function loadSoundCloudStatus() {
    return fetch('/api/soundcloud-status')
      .then((res) => res.json())
      .then((data) => {
        state.soundcloudConnected = !!data.connected;
        state.soundcloudHasOAuthApp = !!data.hasOAuthApp;
        // Saved playlist IDs, as opposed to the ones we managed to look names up for - see the
        // matching note in loadVimeoStatus().
        state.soundcloudPlaylistCount = data.playlistCount || 0;
        refreshSoundCloudConnectUI();
      })
      .catch(() => {
        state.soundcloudConnected = false;
        state.soundcloudHasOAuthApp = false;
        state.soundcloudPlaylistCount = 0;
      });
  }

  // Mirrors refreshVimeoShowcases() - the real playlist names for the saved IDs, which only
  // come back once actually connected.
  function refreshSoundCloudPlaylists() {
    return fetch('/api/soundcloud-playlists')
      .then((res) => res.json())
      .then((data) => {
        state.soundcloudPlaylists = data.playlists || [];
      })
      .catch(() => {});
  }

  // Mirrors updateVimeoSetupDialogActions() - one button does double duty: "Connect to
  // SoundCloud" while not yet connected (saves + redirects in one click), "Save" once connected
  // (just persists edits, no redirect needed).
  function updateSoundCloudSetupDialogActions(lockedByEnv) {
    soundcloudSetupSaveBtn.textContent = state.soundcloudConnected ? 'Save' : 'Connect to SoundCloud';
    soundcloudSetupSaveBtn.hidden = lockedByEnv;
    soundcloudSetupDisconnectBtn.hidden = !state.soundcloudConnected;
  }

  function openSoundCloudSetupForm() {
    soundcloudSetupError.hidden = true;
    fetch('/api/soundcloud-app-config')
      .then((res) => res.json())
      .then((data) => {
        soundcloudClientIdInput.value = data.clientId || '';
        soundcloudClientSecretInput.value = '';
        soundcloudClientSecretInput.placeholder = data.hasSecret ? 'Already saved - leave blank to keep it' : 'Paste it here';
        soundcloudSetupLockedNote.hidden = !data.lockedByEnv;
        soundcloudClientIdInput.disabled = data.lockedByEnv;
        soundcloudClientSecretInput.disabled = data.lockedByEnv;
        soundcloudPlaylistManager.load(data.playlistIds, data.playlistIdsFromEnv);
        updateSoundCloudSetupDialogActions(data.lockedByEnv);
        soundcloudSetupResetBtn.hidden = data.lockedByEnv || !state.soundcloudHasOAuthApp;
        soundcloudSetupSnapshot = soundcloudSetupFields();
      })
      .catch(() => {});
    soundcloudSetupForm.hidden = false;
    soundcloudSetupOpen = true;
  }

  function closeSoundCloudSetupForm() {
    soundcloudSetupForm.hidden = true;
    soundcloudSetupOpen = false;
  }

  // Mirrors dismissVimeoSetupForm().
  function dismissSoundCloudSetupForm() {
    if (confirmDiscard(() => soundcloudSetupFields() !== soundcloudSetupSnapshot)) closeSoundCloudSetupForm();
  }

  soundcloudToggleSetupBtn.addEventListener('click', () => {
    if (soundcloudSetupOpen) dismissSoundCloudSetupForm();
    else openSoundCloudSetupForm();
  });
  soundcloudSetupCancelBtn.addEventListener('click', dismissSoundCloudSetupForm);
  bindOverlayDismiss(soundcloudSetupForm, dismissSoundCloudSetupForm);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && soundcloudSetupOpen) dismissSoundCloudSetupForm();
  });
  bindEnterToClick([soundcloudClientIdInput, soundcloudClientSecretInput], soundcloudSetupSaveBtn);

  soundcloudSetupSaveBtn.addEventListener('click', async () => {
    soundcloudSetupError.hidden = true;
    const clientId = soundcloudClientIdInput.value.trim();
    const clientSecret = soundcloudClientSecretInput.value.trim();

    if (!clientId) {
      soundcloudSetupError.hidden = false;
      soundcloudSetupError.textContent = 'Paste in the Client ID from the SoundCloud app page first.';
      return;
    }
    const body = { clientId };
    if (clientSecret) {
      body.clientSecret = clientSecret;
    } else if (!soundcloudClientSecretInput.placeholder.startsWith('Already saved')) {
      soundcloudSetupError.hidden = false;
      soundcloudSetupError.textContent = 'Paste in the Client Secret from the SoundCloud app page too.';
      return;
    }
    const shouldConnectAfterSave = !state.soundcloudConnected;
    soundcloudSetupSaveBtn.disabled = true;
    try {
      const res = await fetch('/api/soundcloud-app-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save SoundCloud settings.');
      if (shouldConnectAfterSave) {
        window.location.href = '/api/soundcloud/connect';
        return;
      }
      await loadSoundCloudStatus();
      await refreshSoundCloudPlaylists();
      closeSoundCloudSetupForm();
    } catch (err) {
      soundcloudSetupError.hidden = false;
      soundcloudSetupError.textContent = err.message;
    } finally {
      soundcloudSetupSaveBtn.disabled = false;
    }
  });

  soundcloudSetupResetBtn.addEventListener('click', async () => {
    if (!window.confirm('Forget the saved SoundCloud Client ID/Secret and sign out? You can set it up again any time.')) return;
    soundcloudSetupResetBtn.disabled = true;
    try {
      await fetch('/api/soundcloud-app-config', { method: 'DELETE' });
      await loadSoundCloudStatus();
      closeSoundCloudSetupForm();
    } catch {
      // Non-critical - worst case they just try again.
    } finally {
      soundcloudSetupResetBtn.disabled = false;
    }
  });

  soundcloudSetupDisconnectBtn.addEventListener('click', async () => {
    if (!window.confirm('Sign out of the connected SoundCloud account? Your saved Client ID/Secret stay put - click Connect to SoundCloud any time to sign back in.')) return;
    soundcloudSetupDisconnectBtn.disabled = true;
    try {
      await fetch('/api/soundcloud/disconnect', { method: 'POST' });
      await loadSoundCloudStatus();
      closeSoundCloudSetupForm();
    } catch {
      // Non-critical - worst case they just try again.
    } finally {
      soundcloudSetupDisconnectBtn.disabled = false;
    }
  });

  // Both connectors' lists are managed by the shared controller above: paste a link (or, for
  // Vimeo, a bare ID), press Add, press Remove on a row to take one out - each change written and
  // read back on the spot, with no separate Save step to forget.
  const vimeoShowcaseManager = createIdListManager({
    rowsEl: vimeoShowcaseRows,
    addInput: vimeoShowcaseAddInput,
    addBtn: vimeoShowcaseAddBtn,
    statusEl: vimeoShowcaseAddStatus,
    envNoteEl: vimeoShowcaseEnvNote,
    saveUrl: '/api/vimeo-showcase-ids',
    resolveUrl: '/api/vimeo-resolve-showcase',
    detailsUrl: '/api/vimeo-showcases',
    detailsKey: 'showcases',
    idsKey: 'showcaseIds',
    stateKey: 'vimeoShowcases',
    countKey: 'vimeoShowcaseCount',
    isConnected: () => state.vimeoConnected,
    noun: 'showcase',
    itemNoun: 'video',
    serviceName: 'Vimeo',
    // A Vimeo showcase link carries its ID, so one can be lined up before connecting.
    needsConnectionToAdd: false,
  });

  const soundcloudPlaylistManager = createIdListManager({
    rowsEl: soundcloudPlaylistRows,
    addInput: soundcloudPlaylistAddInput,
    addBtn: soundcloudPlaylistAddBtn,
    statusEl: soundcloudPlaylistAddStatus,
    envNoteEl: soundcloudPlaylistEnvNote,
    saveUrl: '/api/soundcloud-playlist-ids',
    resolveUrl: '/api/soundcloud-resolve-playlist',
    detailsUrl: '/api/soundcloud-playlists',
    detailsKey: 'playlists',
    idsKey: 'playlistIds',
    stateKey: 'soundcloudPlaylists',
    countKey: 'soundcloudPlaylistCount',
    isConnected: () => state.soundcloudConnected,
    noun: 'playlist',
    itemNoun: 'track',
    serviceName: 'SoundCloud',
    // A SoundCloud share link doesn't contain the ID - only the connected account can resolve it.
    needsConnectionToAdd: true,
  });

  loadSoundCloudStatus().then(() => refreshSoundCloudPlaylists()).then(() => refreshDestinations());

  // Fetched once, up front, same as Vimeo's showcases - only returns anything once actually
  // connected (no access token to look playlists up with otherwise).
  state.soundcloudPlaylists = [];
  refreshSoundCloudPlaylists();

  // After the OAuth redirect bounces back from Vimeo (see server's /api/vimeo/oauth-callback),
  // show a one-off confirmation/error, then scrub the query string so a page refresh doesn't
  // repeat it. Mirrors handleSoundCloudOAuthReturn below.
  (function handleVimeoOAuthReturn() {
    const params = new URLSearchParams(window.location.search);
    const vimeoResult = params.get('vimeo');
    if (!vimeoResult) return;
    if (vimeoResult === 'connected') {
      loadVimeoStatus().then(refreshVimeoShowcases);
    } else if (vimeoResult === 'error') {
      const message = params.get('message') || 'Could not connect to Vimeo.';
      errorSection.hidden = false;
      errorMessage.textContent = `Vimeo: ${message}`;
    }
    params.delete('vimeo');
    params.delete('message');
    const newQuery = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (newQuery ? `?${newQuery}` : ''));
  })();

  // After the OAuth redirect bounces back from SoundCloud (see server's /oauth-callback), show
  // a one-off confirmation/error, then scrub the query string so a page refresh doesn't repeat it.
  (function handleSoundCloudOAuthReturn() {
    const params = new URLSearchParams(window.location.search);
    const scResult = params.get('soundcloud');
    if (!scResult) return;
    if (scResult === 'connected') {
      loadSoundCloudStatus().then(refreshSoundCloudPlaylists);
    } else if (scResult === 'error') {
      const message = params.get('message') || 'Could not connect to SoundCloud.';
      errorSection.hidden = false;
      errorMessage.textContent = `SoundCloud: ${message}`;
    }
    params.delete('soundcloud');
    params.delete('message');
    const newQuery = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (newQuery ? `?${newQuery}` : ''));
  })();

  // Fetched once, up front, so opening the dialog doesn't need a network round-trip - real
  // showcase names beat showing raw IDs to choose from.
  state.vimeoShowcases = [];
  fetch('/api/vimeo-showcases')
    .then((res) => res.json())
    .then((data) => {
      state.vimeoShowcases = data.showcases || [];
    })
    .catch(() => {
      state.vimeoShowcases = [];
    });

  function renderVimeoShowcaseChecks() {
    vimeoShowcaseChecks.innerHTML = '';
    if (!state.vimeoShowcases.length) {
      const note = document.createElement('div');
      note.className = 'showcase-load-error';
      // Saved-but-unloadable is a different problem from nothing-saved, and telling someone
      // "none configured" right after they saved four of them is how a working save looks broken.
      note.textContent = state.vimeoShowcaseCount
        ? `Couldn't load the ${state.vimeoShowcaseCount} saved showcase${state.vimeoShowcaseCount === 1 ? '' : 's'} - the video will still upload, but won't be added to one. Check the IDs in Vimeo settings.`
        : 'No showcases set up - the video will just upload without being added to one. Add them under Vimeo settings.';
      vimeoShowcaseChecks.appendChild(note);
      return;
    }
    state.vimeoShowcases.forEach((s) => {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = s.id;
      // Only "Fullerton Free Sermons" is on by default - the year/series showcases change
      // often enough that defaulting them on risks silently adding a video to the wrong one.
      checkbox.checked = /fullerton free sermons/i.test(s.name);
      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(s.name));
      vimeoShowcaseChecks.appendChild(label);
    });
  }

  // What "Where this goes" currently says about Vimeo. This used to be a dialog that appeared
  // after the render button was pressed, which asked for decisions nobody was expecting at the
  // moment they had already committed. The choices are the same ones; they are just on the page
  // now, where they can be read before pressing anything.
  function vimeoChoiceFromPage() {
    if (!state.vimeoConnected || !publishVimeoCheckbox.checked) {
      return { publish: false, showcaseIds: [] };
    }
    return {
      publish: true,
      showcaseIds: Array.from(vimeoShowcaseChecks.querySelectorAll('input[type="checkbox"]:checked')).map((c) => c.value),
      privacy: document.getElementById('vimeo-privacy').value,
    };
  }

  function renderSoundCloudPlaylistChecks() {
    soundcloudPlaylistChecks.innerHTML = '';
    if (!state.soundcloudPlaylists.length) {
      const note = document.createElement('div');
      note.className = 'showcase-load-error';
      note.textContent = state.soundcloudPlaylistCount
        ? `Couldn't load the ${state.soundcloudPlaylistCount} saved playlist${state.soundcloudPlaylistCount === 1 ? '' : 's'} - the track will still upload, but won't be added to one. Check the IDs in SoundCloud settings.`
        : 'No playlists set up - the track will just upload without being added to one. Add them under SoundCloud settings.';
      soundcloudPlaylistChecks.appendChild(note);
      return;
    }
    state.soundcloudPlaylists.forEach((p) => {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = p.id;
      checkbox.checked = true; // just the two configured sermon playlists - both fine on by default
      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(p.name));
      soundcloudPlaylistChecks.appendChild(label);
    });
  }

  // Same shape/behavior as confirmVimeoPublish() - a separate, deliberate confirmation each
  // time rather than combined into the Vimeo dialog, so a "no" on one doesn't quietly affect
  // the other. Both are read off the page now rather than asked for after the fact.
  function soundcloudChoiceFromPage() {
    if (!state.soundcloudConnected || !publishSoundcloudCheckbox.checked) {
      return { publish: false, playlistIds: [] };
    }
    return {
      publish: true,
      playlistIds: Array.from(soundcloudPlaylistChecks.querySelectorAll('input[type="checkbox"]:checked')).map((c) => c.value),
      privacy: document.getElementById('soundcloud-privacy').value,
    };
  }

  /**
   * The one confirmation before anything leaves this computer. The switches above remember last
   * week, which saves a handful of clicks every Sunday but means nobody has necessarily made a
   * decision this week - so whatever is about to happen in public gets said in full, once, in
   * plain words. A render that publishes nowhere is not worth interrupting and isn't.
   */
  function confirmPublishing(lines) {
    return new Promise((resolve) => {
      publishConfirmList.innerHTML = '';
      lines.forEach((line) => {
        const li = document.createElement('li');
        li.textContent = line;
        publishConfirmList.appendChild(li);
      });
      publishConfirmOverlay.hidden = false;

      const finish = (answer) => {
        publishConfirmOverlay.hidden = true;
        publishConfirmCancelBtn.removeEventListener('click', onCancel);
        publishConfirmGoBtn.removeEventListener('click', onGo);
        document.removeEventListener('keydown', onKeydown);
        unbindDismiss();
        resolve(answer);
      };
      const onCancel = () => finish(false);
      const onGo = () => finish(true);
      const onKeydown = (e) => {
        if (e.key === 'Escape') onCancel();
      };
      publishConfirmCancelBtn.addEventListener('click', onCancel);
      publishConfirmGoBtn.addEventListener('click', onGo);
      document.addEventListener('keydown', onKeydown);
      const unbindDismiss = bindOverlayDismiss(publishConfirmOverlay, onCancel);
    });
  }

  const normalizeAudioCheckbox = document.getElementById('normalizeAudio');
  const targetLufsSelect = document.getElementById('targetLufs');
  const checkLoudnessBtn = document.getElementById('checkLoudnessBtn');
  const audioLevelPanel = document.getElementById('audio-level-panel');
  const loudnessResult = document.getElementById('loudnessResult');
  const loudnessIcon = document.getElementById('loudnessIcon');
  const loudnessHeadline = document.getElementById('loudnessHeadline');
  const loudnessReasons = document.getElementById('loudnessReasons');
  const loudnessMeasured = document.getElementById('loudnessMeasured');
  const normalizeNote = document.getElementById('normalizeNote');
  targetLufsSelect.disabled = !normalizeAudioCheckbox.checked;

  // Measures the clip and says whether normalizing is worth switching on, so "does this week
  // sound quieter than last week?" has an answer instead of being a judgement call made fresh
  // every Sunday. Advisory only - it never changes a setting on its own.
  let loudnessCheckInFlight = false;
  let loudnessDebounceTimer = null;
  let loudnessAbort = null;
  // Whether the evening-out on screen was this app's doing, and whether the person has since
  // said they don't want it - which has to stick, or the next measurement would switch it back
  // on and silently overrule them.
  let evenedOutAutomatically = false;
  let userTurnedOffEvening = false;

  // Trimming changes the answer, so the measurement follows the trim rather than being taken once
  // at upload and left to go stale. Debounced because dragging a handle fires constantly, and
  // coalesced because a change landing mid-measurement has to be honoured once the current one
  // finishes - dropping it would leave a figure on screen describing a range nobody selected.
  function scheduleLoudnessCheck() {
    if (!state.videoJobId) return;
    // The transcript behind the title suggestions follows the trim for the same reason this
    // measurement does, and every place that moves the trim already calls this.
    scheduleTranscriptRefresh();
    clearTimeout(loudnessDebounceTimer);
    // Whatever is running measures a range that no longer exists, so it is dropped rather than
    // waited out - the server kills the ffmpeg behind it when the request goes away.
    if (loudnessAbort) loudnessAbort.abort();
    loudnessDebounceTimer = setTimeout(runLoudnessCheck, 900);
  }

  function showLoudnessMessage(icon, headline, kind) {
    loudnessResult.hidden = false;
    loudnessResult.className = `loudness-result loudness-${kind}`;
    loudnessIcon.textContent = icon;
    loudnessHeadline.textContent = headline;
    loudnessReasons.innerHTML = '';
    loudnessMeasured.textContent = '';
  }

  async function runLoudnessCheck() {
    if (!state.videoJobId) return;
    clearTimeout(loudnessDebounceTimer);
    if (loudnessAbort) loudnessAbort.abort();
    const abort = new AbortController();
    loudnessAbort = abort;
    loudnessCheckInFlight = true;
    checkLoudnessBtn.disabled = true;
    showLoudnessMessage('⏳', 'Measuring the audio…', 'working');
    try {
      const res = await fetch(`/api/analyze-loudness/${state.videoJobId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trimStart: trimStartHandle.value,
          trimEnd: trimEndHandle.value,
          targetLufs: targetLufsSelect.value,
        }),
        signal: abort.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not measure the audio level.');

      const icon = { ok: '✓', optional: '•', recommended: '!', silent: '?' }[data.verdict] || '•';
      showLoudnessMessage(icon, data.headline, data.verdict);
      (data.reasons || []).forEach((reason) => {
        const li = document.createElement('li');
        li.textContent = reason;
        loudnessReasons.appendChild(li);
      });
      if (data.integratedLufs !== null) {
        // The raw numbers, kept but demoted: anyone who wants to check the verdict can, and
        // nobody else has to read "dBTP" to use the app.
        loudnessMeasured.textContent = data.technical
          + (data.sampled ? ' Estimated from samples across the sermon.' : '');
      }
      // Ticked rather than merely suggested. Somebody who does not know what normalizing is
      // cannot act on a recommendation to do it, and the result of ignoring it is a sermon
      // published noticeably quieter than last week's. The box can be unticked, and once it has
      // been, the measurement stops having an opinion about it.
      const shouldEvenOut = data.verdict === 'recommended';
      if (shouldEvenOut && !normalizeAudioCheckbox.checked && !userTurnedOffEvening) {
        normalizeAudioCheckbox.checked = true;
        targetLufsSelect.disabled = false;
        evenedOutAutomatically = true;
        updateAdvancedSummary();
      }
      updateNormalizeNote();
    } catch (err) {
      // An aborted request means a newer measurement is already on its way, so the "Measuring…"
      // state is left alone for it to replace - swapping in an error here would flash a failure
      // for something that is working exactly as intended.
      if (err.name !== 'AbortError') showLoudnessMessage('✕', err.message, 'error');
    } finally {
      if (loudnessAbort === abort) {
        loudnessAbort = null;
        loudnessCheckInFlight = false;
        checkLoudnessBtn.disabled = !state.videoJobId;
      }
    }
  }

  // Why the box is ticked when nobody ticked it. Without this the app looks like it has a
  // setting that switches itself on at random.
  function updateNormalizeNote() {
    const show = normalizeAudioCheckbox.checked && evenedOutAutomatically;
    normalizeNote.hidden = !show;
    if (show) normalizeNote.textContent = 'Switched on for you because of the measurement above. Untick it to leave the sound as it was recorded.';
  }

  checkLoudnessBtn.addEventListener('click', runLoudnessCheck);
  // Touching the box by hand settles it either way - the measurement stops having an opinion.
  normalizeAudioCheckbox.addEventListener('change', () => {
    userTurnedOffEvening = !normalizeAudioCheckbox.checked;
    evenedOutAutomatically = false;
    targetLufsSelect.disabled = !normalizeAudioCheckbox.checked;
    updateNormalizeNote();
    updateAdvancedSummary();
  });
  // Changing the target changes the verdict, so a result measured against the old one is stale.
  targetLufsSelect.addEventListener('change', () => {
    if (!loudnessResult.hidden && state.videoJobId) runLoudnessCheck();
  });

  // --- Suggesting a sermon title ---
  // The sermon is transcribed quietly in the background while the trim is being worked out, and
  // the button then turns those words into a title. Two engines are offered side by side: the
  // local one reads back the phrases the preacher repeated, Claude actually reads the sermon.
  // Which one does better is a matter of opinion about real sermons, so the choice is a toggle
  // rather than a decision made here.
  const titleSuggestBlock = document.getElementById('title-suggest');
  const suggestTitleBtn = document.getElementById('suggest-title-btn');
  const titleSuggestNote = document.getElementById('title-suggest-note');
  const sermonTitleInput = document.getElementById('sermonTitle');
  const engineSelect = document.getElementById('title-engine-default');

  const ENGINE_LABELS = { local: 'this Mac', claude: 'Claude' };
  let titleEngine = localStorage.getItem('titleEngine') === 'claude' ? 'claude' : 'local';
  let engineStatus = null;
  let suggestions = [];
  let suggestionIndex = -1;
  // What the current list was made from. A different trim, cut or engine means the list is about
  // something else and pressing the button should ask again instead of cycling.
  let suggestionsFor = '';
  let transcriptDebounce = null;
  let transcriptPollTimer = null;
  let transcriptState = null;
  // Whatever was last worth saying in words - an error, or "asking Claude". Kept until something
  // replaces it, rather than being overwritten by the next progress tick.
  let titleMessage = '';
  // Set when a title was asked for before the transcript was finished: the ask is held, not
  // refused, and fires on its own once the whole sermon has been heard.
  let waitingForTranscript = false;
  const SUGGEST_LABEL = 'Suggest a title';

  function suggestionContext() {
    const cut = currentCut();
    return [
      titleEngine,
      parseFloat(trimStartHandle.value).toFixed(1),
      parseFloat(trimEndHandle.value).toFixed(1),
      cut ? `${cut.start.toFixed(1)}-${cut.end.toFixed(1)}` : 'nocut',
    ].join('|');
  }

  function transcriptRequestBody() {
    const cut = currentCut();
    return {
      trimStart: trimStartHandle.value,
      trimEnd: trimEndHandle.value,
      removeMiddle: !!cut,
      cutStart: cut ? cut.start : null,
      cutEnd: cut ? cut.end : null,
    };
  }

  async function refreshEngineStatus() {
    try {
      const res = await fetch('/api/title-engines');
      engineStatus = await res.json();
    } catch {
      engineStatus = null;
    }
    showEngineChoice();
  }

  // Where suggestions come from is a Settings choice and nothing else - the weekly page just has
  // the one button.
  function showEngineChoice() {
    engineSelect.value = titleEngine;
    updateTitleNote();
  }

  function chooseEngine(next) {
    if (next === titleEngine) return;
    titleEngine = next;
    localStorage.setItem('titleEngine', titleEngine);
    // The other engine's list is not this engine's list, so the next press asks afresh.
    suggestions = [];
    suggestionIndex = -1;
    suggestionsFor = '';
    titleMessage = '';
    showEngineChoice();
    if (titleEngine === 'claude' && !(engineStatus && engineStatus.claude && engineStatus.claude.configured)) {
      openClaudeKeyDialog();
    }
  }

  // One line under the button, describing only what someone would want to know before pressing
  // it: how much of the sermon has been listened to, and where in the list of suggestions they
  // are. Everything else - the setup, the failures - gets said when it happens.
  function updateTitleNote(message) {
    // A message stays up until something actually changes it. It used to be written straight over
    // the note, which the next poll - a second later - quietly replaced with the progress line, so
    // pressing the button on a transcript that was not ready yet looked like it did nothing.
    if (message !== undefined) titleMessage = message;
    const parts = [];
    if (titleMessage) parts.push(titleMessage);
    // Said on every re-render rather than once, so switching engine or nudging the trim while it
    // waits doesn't quietly drop the only explanation of what it is doing.
    if (waitingForTranscript) parts.push('Listening to the rest of the sermon first - the title will appear by itself');
    if (suggestions.length) {
      parts.push(`Suggestion ${suggestionIndex + 1} of ${suggestions.length} from ${ENGINE_LABELS[titleEngine]}`);
    }
    if (transcriptState) {
      if (transcriptState.downloadingModel) {
        const percent = transcriptState.modelPercent;
        parts.push(`Downloading the language model${percent ? ` (${percent}%)` : ''} - this happens once`);
      } else if (transcriptState.available === false) {
        // Only when the message above isn't already saying the same thing - pressing the button
        // with no transcription set up used to print the identical sentence twice, separated by
        // a dot, which reads as a stutter rather than as information.
        const reason = transcriptState.reason || 'Listening isn\u2019t set up on this computer yet';
        if (reason !== titleMessage) parts.push(reason);
      } else if (transcriptState.windowsTotal) {
        const done = `${transcriptState.minutesTranscribed || 0} of ${Math.round((transcriptState.windowsTotal * 5))} minutes`;
        parts.push(transcriptState.working ? `Listening to the sermon - ${done} so far` : `Listened to ${done}`);
      }
    }
    titleSuggestNote.textContent = parts.join(' · ');
  }

  // Transcribing follows the trim, like the loudness check does, because the words that belong to
  // the sermon change when its boundaries do. It is incremental on the server, so this is far
  // cheaper than it sounds: a nudged handle usually transcribes nothing at all.
  function scheduleTranscriptRefresh() {
    if (!state.videoJobId) return;
    clearTimeout(transcriptDebounce);
    transcriptDebounce = setTimeout(refreshTranscript, 1500);
  }

  async function refreshTranscript() {
    if (!state.videoJobId) return;
    clearTimeout(transcriptPollTimer);
    try {
      const res = await fetch(`/api/transcript/${state.videoJobId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(transcriptRequestBody()),
      });
      transcriptState = await res.json();
    } catch {
      // Nothing worth saying: the button still works, it will just have to wait for the words.
      return;
    }
    updateTitleNote();
    // Keep checking while there is work in flight, so the note fills in on its own and the
    // button stops being a guess about whether it is ready.
    if (transcriptState && (transcriptState.working || transcriptState.downloadingModel)) {
      // Somebody asked for a title before the sermon had been listened to in full - so the ask is
      // held rather than refused, and checking goes faster than the idle rate while they wait.
      transcriptPollTimer = setTimeout(refreshTranscript, waitingForTranscript ? 2000 : 5000);
      return;
    }
    if (waitingForTranscript) finishWaiting();
  }

  // Suggestions are always made from the whole sermon, never from the part of it transcribed so
  // far: a title drawn from the first five minutes is a title about the introduction.
  function transcriptIsComplete() {
    return !!transcriptState
      && transcriptState.available !== false
      && transcriptState.windowsTotal > 0
      && transcriptState.windowsDone >= transcriptState.windowsTotal
      && !transcriptState.working;
  }

  function startWaiting() {
    waitingForTranscript = true;
    suggestTitleBtn.textContent = 'Waiting for the transcript…';
    updateTitleNote('');
    refreshTranscript();
  }

  function stopWaiting() {
    waitingForTranscript = false;
    suggestTitleBtn.textContent = SUGGEST_LABEL;
  }

  // The transcript stopped moving. Either it is done, in which case this is the suggestion that
  // was asked for minutes ago, or it stopped for a reason worth saying out loud.
  function finishWaiting() {
    stopWaiting();
    if (transcriptIsComplete()) {
      fetchSuggestions();
      return;
    }
    const reason = (transcriptState && transcriptState.reason)
      || 'The sermon could not be transcribed, so there is nothing to suggest a title from.';
    updateTitleNote(reason);
    // Whisper missing or half-installed is a thing to be walked through, not just reported.
    if (transcriptState && transcriptState.needs) openWhisperSetup(reason);
  }

  function applySuggestion() {
    sermonTitleInput.value = suggestions[suggestionIndex];
    // The file name and description previews listen for input events, so they have to be told.
    sermonTitleInput.dispatchEvent(new Event('input', { bubbles: true }));
    updateTitleNote();
  }

  async function fetchSuggestions() {
    const context = suggestionContext();
    suggestTitleBtn.disabled = true;
    updateTitleNote(titleEngine === 'claude' ? 'Asking Claude…' : 'Reading the transcript…');
    try {
      const res = await fetch(`/api/suggest-titles/${state.videoJobId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...transcriptRequestBody(), engine: titleEngine }),
      });
      const data = await res.json();
      if (!res.ok) {
        // A transcript that is not ready yet is the normal early case, not a failure - so the
        // message says what is happening and the poll carries on filling in behind it.
        transcriptState = { ...(transcriptState || {}), ...data, available: data.needs ? false : true };
        updateTitleNote(data.error);
        if (data.needs) openWhisperSetup(data.error);
        refreshTranscript();
        return;
      }
      suggestions = data.titles || [];
      suggestionIndex = 0;
      suggestionsFor = context;
      titleMessage = '';
      transcriptState = {
        available: true,
        working: data.stillListening,
        windowsTotal: data.windowsTotal,
        windowsDone: data.windowsDone,
        minutesTranscribed: data.minutesTranscribed,
      };
      applySuggestion();
      if (data.stillListening) refreshTranscript();
    } catch (err) {
      updateTitleNote(`Could not suggest a title: ${err.message}`);
    } finally {
      suggestTitleBtn.disabled = false;
    }
  }

  suggestTitleBtn.addEventListener('click', async () => {
    if (!state.videoJobId) return;
    // Pressing it again while it is waiting is how you change your mind about waiting.
    if (waitingForTranscript) {
      stopWaiting();
      updateTitleNote('');
      return;
    }
    if (titleEngine === 'claude' && !(engineStatus && engineStatus.claude && engineStatus.claude.configured)) {
      openClaudeKeyDialog();
      return;
    }
    // Pressing it again moves through the list already in hand and wraps round at the end -
    // instant, and in the case of Claude, not another API call for titles already paid for.
    if (suggestions.length && suggestionsFor === suggestionContext()) {
      suggestionIndex = (suggestionIndex + 1) % suggestions.length;
      applySuggestion();
      return;
    }
    // Asked for before the sermon has been heard in full: hold the request rather than turning it
    // down. Transcribing carries on either way, and the suggestion lands when it finishes.
    if (!transcriptIsComplete()) {
      startWaiting();
      return;
    }
    await fetchSuggestions();
  });

  // No video, nothing to transcribe: the controls go away and any polling behind them stops.
  function stopTitleSuggestions() {
    clearTimeout(transcriptDebounce);
    clearTimeout(transcriptPollTimer);
    titleSuggestBlock.hidden = true;
    stopWaiting();
    suggestions = [];
    suggestionIndex = -1;
    suggestionsFor = '';
    transcriptState = null;
    updateTitleNote('');
  }

  engineSelect.addEventListener('change', () => chooseEngine(engineSelect.value));

  // --- The Anthropic API key, entered in the app like every other credential here ---
  const claudeKeyOverlay = document.getElementById('claude-key-overlay');
  const claudeKeyInput = document.getElementById('claude-api-key');
  const claudeKeySaveBtn = document.getElementById('claude-key-save-btn');
  const claudeKeyCancelBtn = document.getElementById('claude-key-cancel-btn');
  const claudeKeyForgetBtn = document.getElementById('claude-key-forget-btn');
  const claudeKeySaved = document.getElementById('claude-key-saved');
  const claudeKeyError = document.getElementById('claude-key-error');

  function openClaudeKeyDialog() {
    const claude = (engineStatus && engineStatus.claude) || {};
    claudeKeyInput.value = '';
    claudeKeyError.hidden = true;
    claudeKeySaved.hidden = !claude.configured;
    if (claude.configured) {
      claudeKeySaved.textContent = claude.source === 'environment'
        ? 'A key is already set in this app\'s environment file, and takes priority over anything saved here.'
        : `A key ending ${claude.keyHint} is already saved. Entering a new one replaces it.`;
    }
    claudeKeyForgetBtn.hidden = !claude.configured || claude.source === 'environment';
    claudeKeyOverlay.hidden = false;
    claudeKeyInput.focus();
  }

  function closeClaudeKeyDialog() {
    claudeKeyOverlay.hidden = true;
    // Nothing is kept in the field: it is a credential, and the dialog is not where it lives.
    claudeKeyInput.value = '';
  }

  claudeKeySaveBtn.addEventListener('click', async () => {
    claudeKeyError.hidden = true;
    claudeKeySaveBtn.disabled = true;
    try {
      const res = await fetch('/api/claude-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: claudeKeyInput.value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save the API key.');
      engineStatus = { ...(engineStatus || {}), claude: data };
      closeClaudeKeyDialog();
      showEngineChoice();
    } catch (err) {
      claudeKeyError.hidden = false;
      claudeKeyError.textContent = err.message;
    } finally {
      claudeKeySaveBtn.disabled = false;
    }
  });

  claudeKeyForgetBtn.addEventListener('click', async () => {
    const res = await fetch('/api/claude-config', { method: 'DELETE' });
    engineStatus = { ...(engineStatus || {}), claude: await res.json() };
    // Without a key there is nothing for the Claude engine to do, so the choice goes back to the
    // one that always works rather than sitting on a button that would only re-ask for the key.
    titleEngine = 'local';
    localStorage.setItem('titleEngine', 'local');
    suggestions = [];
    suggestionIndex = -1;
    closeClaudeKeyDialog();
    showEngineChoice();
  });

  claudeKeyCancelBtn.addEventListener('click', closeClaudeKeyDialog);
  bindOverlayDismiss(claudeKeyOverlay, closeClaudeKeyDialog);
  bindEnterToClick([claudeKeyInput], claudeKeySaveBtn);

  // --- Whisper, which both engines need: it is what turns the sermon into words ---
  const whisperSetupOverlay = document.getElementById('whisper-setup-overlay');
  const whisperSetupReason = document.getElementById('whisper-setup-reason');
  const whisperSetupStatus = document.getElementById('whisper-setup-status');
  const whisperSetupCheckBtn = document.getElementById('whisper-setup-check-btn');
  const whisperSetupCloseBtn = document.getElementById('whisper-setup-close-btn');

  let modelPollTimer = null;

  function openWhisperSetup(reason) {
    whisperSetupReason.textContent = reason || '';
    whisperSetupReason.hidden = !reason;
    whisperSetupStatus.hidden = true;
    whisperSetupOverlay.hidden = false;
    showWhisperSteps();
    // Whisper installed and only the model missing is not something to be told twice - it is the
    // app's own job, so opening this dialog starts it rather than reporting it again.
    if (((engineStatus && engineStatus.whisper) || {}).needs === 'model') fetchModel();
  }

  // Only the step that is still outstanding. Telling someone to install Whisper when the dialog
  // has just said Whisper is installed is how you end up pressing a button in a loop.
  function showWhisperSteps() {
    const needs = ((engineStatus && engineStatus.whisper) || {}).needs;
    document.getElementById('whisper-step-install').hidden = needs === 'model';
    document.getElementById('whisper-step-model').hidden = needs === 'binary';
  }

  function sayWhisperStatus(text) {
    whisperSetupStatus.hidden = false;
    whisperSetupStatus.textContent = text;
  }

  // Kicks the download off and follows it to the end, so the dialog shows a number moving rather
  // than a state to keep re-checking.
  async function fetchModel() {
    clearTimeout(modelPollTimer);
    try {
      const res = await fetch('/api/whisper/model', { method: 'POST' });
      const data = await res.json();
      if (data.available) return whisperReady();
      showDownloadProgress(data);
    } catch {
      sayWhisperStatus('Could not reach the app to start the download. Try Check again.');
    }
  }

  // Watching only - a download that failed has to say so and stay said. Polling the route that
  // starts one would quietly start it again every second and a half, and the reason it failed
  // would never be on screen long enough to read.
  async function pollModel() {
    clearTimeout(modelPollTimer);
    try {
      const res = await fetch('/api/title-engines');
      const data = await res.json();
      engineStatus = data;
      if (data.whisper && data.whisper.available) return whisperReady();
      showDownloadProgress((data.whisper && data.whisper.modelDownload) || {});
    } catch {
      modelPollTimer = setTimeout(pollModel, 3000);
    }
  }

  function showDownloadProgress(progress) {
    if (progress.error) {
      sayWhisperStatus(`${progress.error} Then press Check again.`);
      return;
    }
    sayWhisperStatus(progress.percent
      ? `Downloading the language model - ${progress.percent}%.`
      : 'Downloading the language model…');
    modelPollTimer = setTimeout(pollModel, 1500);
  }

  function whisperReady() {
    clearTimeout(modelPollTimer);
    sayWhisperStatus('Ready - transcription is set up. You can close this.');
    refreshEngineStatus();
    refreshTranscript();
    setTimeout(() => { whisperSetupOverlay.hidden = true; }, 1500);
  }

  whisperSetupCheckBtn.addEventListener('click', async () => {
    whisperSetupCheckBtn.disabled = true;
    await refreshEngineStatus();
    const whisper = (engineStatus && engineStatus.whisper) || {};
    showWhisperSteps();
    if (whisper.available) whisperReady();
    else if (whisper.needs === 'model') await fetchModel();
    else sayWhisperStatus(whisper.reason || 'Still not finding Whisper on this Mac.');
    whisperSetupCheckBtn.disabled = false;
  });
  // Closing only stops watching the download - it carries on in the background, and the line under
  // the Suggest a title button keeps reporting it.
  function closeWhisperSetup() {
    clearTimeout(modelPollTimer);
    whisperSetupOverlay.hidden = true;
  }
  whisperSetupCloseBtn.addEventListener('click', closeWhisperSetup);
  bindOverlayDismiss(whisperSetupOverlay, closeWhisperSetup);


  // ═══════════════════════ Moving a setup between computers ═══════════════════════
  // The whole handover, as two buttons: one machine copies a code, the other pastes it. This
  // replaced doing the same thing with files and Terminal commands, which kept breaking for
  // reasons unrelated to the contents - chat apps break a long pasted line across lines, and an
  // emailed script loses the permission that lets it run. A text box has neither failure mode.
  const copySetupCodeBtn = document.getElementById('copy-setup-code-btn');
  const setupCodeOut = document.getElementById('setup-code-out');
  const setupCodeText = document.getElementById('setup-code-text');
  const setupCodeSummary = document.getElementById('setup-code-summary');
  const setupCodeIn = document.getElementById('setup-code-in');
  const applySetupCodeBtn = document.getElementById('apply-setup-code-btn');
  const setupCodeResult = document.getElementById('setup-code-result');
  const setupCodeError = document.getElementById('setup-code-error');

  copySetupCodeBtn.addEventListener('click', async () => {
    copySetupCodeBtn.disabled = true;
    try {
      const res = await fetch('/api/setup-code');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not build the setup code.');
      setupCodeOut.hidden = false;
      setupCodeText.value = data.code;
      const parts = [];
      if (data.included && data.included.length) parts.push(`Includes ${data.included.join(', ')}.`);
      if (data.skipped && data.skipped.length) parts.push(`Left out: ${data.skipped.join(', ')}.`);
      setupCodeSummary.textContent = parts.join(' ');
      setupCodeText.select();
      // The clipboard is the point of the button; selecting the text is the fallback for a
      // browser that refuses, which leaves it ready for Cmd+C either way.
      try {
        await navigator.clipboard.writeText(data.code);
        copySetupCodeBtn.textContent = 'Copied - now send it';
      } catch {
        copySetupCodeBtn.textContent = 'Copy it from the box below';
      }
      setTimeout(() => { copySetupCodeBtn.textContent = 'Copy setup code'; }, 6000);
    } catch (err) {
      setupCodeOut.hidden = false;
      setupCodeSummary.textContent = err.message;
    } finally {
      copySetupCodeBtn.disabled = false;
    }
  });

  applySetupCodeBtn.addEventListener('click', async () => {
    setupCodeError.hidden = true;
    setupCodeResult.hidden = true;
    applySetupCodeBtn.disabled = true;
    try {
      const res = await fetch('/api/setup-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: setupCodeIn.value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not read that setup code.');
      setupCodeIn.value = '';
      // Everything the page knows about connections, graphics and defaults was read before this,
      // so it is all refreshed before the message claims the job is done - otherwise the setup
      // checklist a few lines above still reads "not connected" while the message says it is.
      await Promise.all([loadVimeoStatus(), loadSoundCloudStatus()]);
      await Promise.all([refreshVimeoShowcases(), refreshSoundCloudPlaylists()]);
      refreshDestinations();
      refreshSetupChecklist();
      bookendLibrary.loadLibrary();
      squareArtLibrary.loadLibrary();

      setupCodeResult.hidden = false;
      const bits = [];
      const connections = data.connections || [];
      if (connections.some((f) => f.startsWith('vimeo'))) bits.push('Vimeo connected, with its showcases');
      if (connections.some((f) => f.startsWith('soundcloud'))) bits.push('the SoundCloud playlists');
      if (data.images) bits.push(`${data.images} saved graphic${data.images === 1 ? '' : 's'}`);
      // Graphics are the one part a setup code can be too big to carry, and the sender's "left
      // out" note is easy to miss - so the computer receiving it says so too, where the person
      // who has to do something about it is actually looking.
      const noGraphics = !data.images
        ? ' No saved graphics came with this code - add yours in step 1 and they are remembered from then on.'
        : '';
      // The SoundCloud sign-in deliberately doesn't travel (see server/setupCode.js), so the one
      // click that finishes it is said here rather than left to be discovered.
      const stillToDo = connections.some((f) => f.startsWith('soundcloud')) && !state.soundcloudConnected
        ? ' One thing left: press Connect SoundCloud above - there is nothing to fill in.'
        : " Close Settings and it's ready to use.";
      setupCodeResult.textContent = bits.length
        ? `Loaded: ${bits.join(', ')}.${stillToDo}${noGraphics}`
        : 'Loaded.';
    } catch (err) {
      setupCodeError.hidden = false;
      setupCodeError.textContent = err.message;
    } finally {
      applySetupCodeBtn.disabled = false;
    }
  });

  showEngineChoice();
  refreshEngineStatus();

  // An MP3 is made on every render now, so the label is fixed. Opting out happens in the
  // SoundCloud step, by which point this button has already been pressed.
  function idleRenderLabel() {
    return destinationSummaryForButton();
  }
  function refreshIdleRenderLabel() {
    if (renderBtn.textContent !== 'Rendering…') renderBtn.textContent = idleRenderLabel();
  }
  refreshIdleRenderLabel();

  // Saving locally is entirely optional (unchecked by default - Vimeo/SoundCloud publishing
  // covers most people's needs now) - checking it reveals both path fields, since a render
  // always produces an MP4 and an MP3 to put somewhere.
  const saveLocallyCheckbox = document.getElementById('saveLocally');
  const saveLocallyBody = document.getElementById('save-locally-body');
  const saveFolderSummary = document.getElementById('save-folder-summary');
  // The folders themselves are a one-time setting and live in Settings; the weekly page only
  // says where the copy will land, which is the part worth checking before pressing go.
  function updateSavePathVisibility() {
    saveLocallyBody.hidden = !saveLocallyCheckbox.checked;
    const video = document.getElementById('videoSavePath').value.trim();
    const audio = document.getElementById('audioSavePath').value.trim();
    if (!video && !audio) {
      saveFolderSummary.textContent = 'No folder chosen yet - nothing will be saved on this computer.';
    } else if (video === audio) {
      saveFolderSummary.textContent = `Saving both files to ${video}`;
    } else {
      saveFolderSummary.textContent = `Video to ${video || '(nowhere)'} · MP3 to ${audio || '(nowhere)'}`;
    }
  }
  saveLocallyCheckbox.addEventListener('change', updateSavePathVisibility);
  saveLocallyCheckbox.addEventListener('change', () => updateRenderButton());
  updateSavePathVisibility();

  // The video/audio save-folder paths are remembered the moment either is set - via Browse or
  // typed by hand - not only after a completed render, so picking a folder sticks for next
  // time even if this session never actually renders anything.
  const videoSavePathInput = document.getElementById('videoSavePath');
  const audioSavePathInput = document.getElementById('audioSavePath');
  function saveSavePaths() {
    fetch('/api/save-paths', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoSavePath: videoSavePathInput.value.trim(), audioSavePath: audioSavePathInput.value.trim() }),
    }).catch(() => {
      // Non-critical - it just won't be remembered next time; nothing else depends on this.
    });
  }
  videoSavePathInput.addEventListener('change', saveSavePaths);
  audioSavePathInput.addEventListener('change', saveSavePaths);
  // Only required (when visible at all) once "save locally" is checked - keep the Render
  // button's enabled state current as either is typed into.
  videoSavePathInput.addEventListener('input', () => updateRenderButton());
  audioSavePathInput.addEventListener('input', () => updateRenderButton());

  fetch('/api/save-paths')
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data) return;
      if (data.videoSavePath) videoSavePathInput.value = data.videoSavePath;
      if (data.audioSavePath) audioSavePathInput.value = data.audioSavePath;
      updateRenderButton();
    })
    .catch(() => {
      // Non-critical - the fields just stay empty.
    });

  // Pre-fill render settings with whatever was actually used last time, instead of the fixed
  // HTML defaults - this install's own preferences, remembered locally (server/history.js).
  (async function loadPreferences() {
    try {
      const res = await fetch('/api/preferences');
      if (!res.ok) return;
      const { renderSettings: s } = await res.json();
      if (!s) return;

      if (typeof s.startDuration === 'number') document.getElementById('startDuration').value = s.startDuration;
      if (typeof s.endDuration === 'number') document.getElementById('endDuration').value = s.endDuration;
      if (typeof s.transition === 'number') document.getElementById('transition').value = s.transition;
      if (typeof s.fadeOut === 'number') document.getElementById('fadeOut').value = s.fadeOut;
      if (typeof s.crossfadeAudio === 'boolean') document.getElementById('crossfadeAudio').checked = s.crossfadeAudio;
      // Normalize audio deliberately always starts unchecked rather than recalling the
      // last-used value - same reasoning as video quality/MP3 bitrate above.
      if (typeof s.targetLufs === 'number' && document.querySelector(`#targetLufs option[value="${s.targetLufs}"]`)) {
        targetLufsSelect.value = String(s.targetLufs);
      }
      // Video quality and MP3 bitrate deliberately always start at their defaults (High
      // Quality / 192 kbps) rather than recalling the last-used value like the other
      // settings here - those are the values labeled "(default)" in their dropdowns.
      updateSavePathVisibility();
      refreshIdleRenderLabel();
    } catch {
      // Non-critical - just leave the HTML defaults in place.
    }
  })();

  // --- Updating without closing the app ---
  // The app already pulls updates at launch; this covers one landing while it is open, which
  // otherwise sits unnoticed until someone next quits and reopens.
  const updateBanner = document.getElementById('update-banner');
  const updateBannerText = document.getElementById('update-banner-text');
  const updateApplyBtn = document.getElementById('update-apply-btn');
  const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;

  async function checkForUpdate() {
    // Never shows an error: the check needs the network, the app is perfectly usable without
    // it, and there is nothing anyone would do about a failed check anyway.
    try {
      const res = await fetch('/api/update/check');
      const data = await res.json();
      if (!data.updateAvailable) return;
      updateBanner.hidden = false;
      updateBannerText.textContent = data.latest && data.latest.message
        ? `A new version of the app is available: "${data.latest.message}"`
        : 'A new version of the app is available.';
    } catch {
      // Offline, most likely. Try again on the next tick.
    }
  }

  // Waits for the restarted server to start answering again, then reloads into the new code.
  // The page can't simply reload straight away - the server is still on its way down, and the
  // reload would land on a dead port.
  async function reloadWhenServerIsBack(attempt = 0) {
    if (attempt > 120) {
      updateBannerText.textContent = 'The update was applied, but the app is taking a while to come back. Reload the page in a moment.';
      updateApplyBtn.disabled = false;
      return;
    }
    try {
      const res = await fetch(`/api/update/status?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        window.location.reload();
        return;
      }
    } catch {
      // Still restarting.
    }
    setTimeout(() => reloadWhenServerIsBack(attempt + 1), 1000);
  }

  updateApplyBtn.addEventListener('click', async () => {
    updateApplyBtn.disabled = true;
    updateBannerText.textContent = 'Updating…';
    try {
      const res = await fetch('/api/update/apply', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not apply the update.');
      if (data.restarting) {
        updateBannerText.textContent = 'Updated - restarting the app…';
        reloadWhenServerIsBack();
        return;
      }
      updateBannerText.textContent = 'Updated. Quit and reopen the app to load the new version.';
    } catch (err) {
      updateBannerText.textContent = err.message;
      updateApplyBtn.disabled = false;
    }
  });

  checkForUpdate();
  setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);

  // --- Trim panel ---
  const trimPanel = document.getElementById('trim-panel');
  const removeMiddleCheckbox = document.getElementById('removeMiddle');
  const cutControls = document.getElementById('cut-controls');
  const cutRangeFill = document.getElementById('cut-range-fill');
  const cutStartHandle = document.getElementById('cut-start-handle');
  const cutEndHandle = document.getElementById('cut-end-handle');
  const cutStartLabel = document.getElementById('cut-start-label');
  const cutEndLabel = document.getElementById('cut-end-label');
  const cutDurationLabel = document.getElementById('cut-duration-label');
  const cutResultLabel = document.getElementById('cut-result-label');
  const cutWarning = document.getElementById('cut-warning');
  const previewCutStartBtn = document.getElementById('preview-cut-start-btn');
  const previewCutEndBtn = document.getElementById('preview-cut-end-btn');
  const previewJoinBtn = document.getElementById('preview-join-btn');
  const trimStartHandle = document.getElementById('trim-start-handle');
  const trimEndHandle = document.getElementById('trim-end-handle');
  const trimRangeFill = document.getElementById('trim-range-fill');
  const trimStartLabel = document.getElementById('trim-start-label');
  const trimEndLabel = document.getElementById('trim-end-label');
  const trimDurationLabel = document.getElementById('trim-duration-label');
  const previewStartBtn = document.getElementById('preview-start-btn');
  const previewEndBtn = document.getElementById('preview-end-btn');
  const playPauseBtn = document.getElementById('play-pause-btn');
  const videoPreview = document.getElementById('video-preview');

  function formatTime(seconds) {
    seconds = Math.max(0, Math.round(seconds));
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  // Elapsed is just wall-clock time since the current phase started; remaining is a simple
  // linear extrapolation from the fraction complete so far (ffmpeg's own progress reporting,
  // not a separate estimate) - reliable once a little progress has actually happened,
  // meaningless before that, so it reads as "estimating" for the first couple of percent.
  let renderStartTime = null;
  function formatElapsedRemaining(fraction) {
    const elapsedSec = (Date.now() - renderStartTime) / 1000;
    const elapsedText = `Elapsed ${formatTime(elapsedSec)}`;
    if (fraction >= 0.03) {
      const remainingSec = Math.max(0, elapsedSec / fraction - elapsedSec);
      return `${elapsedText} · About ${formatTime(remainingSec)} remaining`;
    }
    return `${elapsedText} · Estimating time remaining…`;
  }

  // The MP3 (when requested) renders first, then the video - two sequential phases with very
  // different typical durations, so each gets its own elapsed-time clock rather than one
  // running total that would make the remaining-time estimate meaningless across the switch.
  let currentRenderPhase = null;
  // Tracks whether the audio-ready milestone has already been handled for this render. Kept as
  // its own flag rather than reading audioSaveStatus.hidden, since that box is only shown when
  // there's actually something to say about a local save - with local saving off (the default)
  // there isn't, and using its visibility as the latch both re-ran this block on every frame
  // and left an empty bordered box on screen.
  let audioMilestoneShown = false;
  // The render-failed message is shown once and then left alone, since the stream can keep
  // running past it while a SoundCloud publish that started earlier finishes up.
  let renderErrorShown = false;
  function updateRenderProgressUI(phaseKey, label, fraction) {
    if (currentRenderPhase !== phaseKey) {
      currentRenderPhase = phaseKey;
      renderStartTime = Date.now();
    }
    const pct = Math.round(fraction * 100);
    progressFill.style.width = pct + '%';
    progressLabel.textContent = `${label}… ${pct}%`;
    progressTime.hidden = false;
    progressTime.textContent = formatElapsedRemaining(fraction);
  }

  function updateTrimUI() {
    const start = parseFloat(trimStartHandle.value);
    const end = parseFloat(trimEndHandle.value);
    const max = state.videoDuration || 1;
    trimRangeFill.style.left = `${(start / max) * 100}%`;
    trimRangeFill.style.width = `${((end - start) / max) * 100}%`;
    trimStartLabel.textContent = formatTime(start);
    trimEndLabel.textContent = formatTime(end);
    trimDurationLabel.textContent = formatTime(end - start);
    updateCutUI();
  }

  // Whether a section is being removed from the middle, and the two kept pieces crossfaded
  // together. Null when the box is unticked - every caller treats that as "no cut".
  function currentCut() {
    if (!removeMiddleCheckbox.checked) return null;
    return { start: parseFloat(cutStartHandle.value), end: parseFloat(cutEndHandle.value) };
  }

  // Mirrors resolveCutRange() on the server, so the same range is refused in the same words
  // before a render starts rather than minutes into one.
  function cutProblem() {
    const cut = currentCut();
    if (!cut) return null;
    const trimStart = parseFloat(trimStartHandle.value);
    const trimEnd = parseFloat(trimEndHandle.value);
    const transition = parseFloat(document.getElementById('transition').value) || 0;
    if (!(cut.end - cut.start >= 0.1)) return 'Drag the end of the removed section past its start.';
    if (cut.start < trimStart || cut.end > trimEnd) return 'The removed section has to sit inside the trimmed sermon.';
    const before = cut.start - trimStart;
    const after = trimEnd - cut.end;
    if (before <= transition || after <= transition) {
      return `Both kept pieces have to be longer than the ${transition}s crossfade joining them - this leaves ${before.toFixed(1)}s before and ${after.toFixed(1)}s after.`;
    }
    return null;
  }

  function updateCutUI() {
    const cut = currentCut();
    const max = state.videoDuration || 1;
    cutRangeFill.hidden = !cut;
    if (!cut) {
      cutWarning.hidden = true;
      return;
    }
    cutRangeFill.style.left = `${(cut.start / max) * 100}%`;
    cutRangeFill.style.width = `${((cut.end - cut.start) / max) * 100}%`;
    cutStartLabel.textContent = formatTime(cut.start);
    cutEndLabel.textContent = formatTime(cut.end);
    cutDurationLabel.textContent = formatTime(Math.max(cut.end - cut.start, 0));

    const transition = parseFloat(document.getElementById('transition').value) || 0;
    const kept = (cut.start - parseFloat(trimStartHandle.value))
      + (parseFloat(trimEndHandle.value) - cut.end) - transition;
    cutResultLabel.textContent = formatTime(Math.max(kept, 0));

    const problem = cutProblem();
    cutWarning.hidden = !problem;
    if (problem) cutWarning.textContent = problem;
  }

  function setTrimRange(start, end) {
    trimStartHandle.value = start;
    trimEndHandle.value = end;
    updateTrimUI();
    scrubTo(start);
    scheduleLoudnessCheck();
  }

  // --- Live preview while trimming ---
  // Dragging a handle seeks the (muted) preview to that exact frame in real time, so you can
  // see immediately whether you've cut into or before the right moment. Letting go of the
  // handle (or nudging it with arrow keys) then plays a short unmuted snippet at that point -
  // the last/first ~1.5s next to the cut - so you can hear it too, without a separate click.
  const SNIPPET_SECONDS = 1.5;
  const PREVIEW_END_SECONDS = 4.5; // deliberate "Preview end" click gets a longer listen than a quick drag-release snippet
  let activeTickHandler = null;

  function stopActivePlayback() {
    if (activeTickHandler) {
      videoPreview.removeEventListener('timeupdate', activeTickHandler);
      activeTickHandler = null;
    }
  }

  function playRange(from, to) {
    if (!videoPreview.src) return;
    stopActivePlayback();
    videoPreview.muted = false;
    videoPreview.currentTime = from;
    videoPreview.play().catch(() => {});
    activeTickHandler = () => {
      if (videoPreview.currentTime >= to) {
        videoPreview.pause();
        stopActivePlayback();
      }
    };
    videoPreview.addEventListener('timeupdate', activeTickHandler);
  }

  function scrubTo(time) {
    if (!videoPreview.src) return;
    stopActivePlayback();
    videoPreview.pause();
    videoPreview.muted = true;
    videoPreview.currentTime = Math.max(0, Math.min(time, state.videoDuration));
  }

  const MIN_TRIM_GAP = 1;
  trimStartHandle.addEventListener('input', () => {
    if (parseFloat(trimStartHandle.value) > parseFloat(trimEndHandle.value) - MIN_TRIM_GAP) {
      trimStartHandle.value = Math.max(0, parseFloat(trimEndHandle.value) - MIN_TRIM_GAP);
    }
    updateTrimUI();
    scrubTo(parseFloat(trimStartHandle.value));
  });
  trimStartHandle.addEventListener('change', () => {
    const start = parseFloat(trimStartHandle.value);
    const end = parseFloat(trimEndHandle.value);
    playRange(start, Math.min(start + SNIPPET_SECONDS, end));
    scheduleLoudnessCheck();
  });

  trimEndHandle.addEventListener('input', () => {
    if (parseFloat(trimEndHandle.value) < parseFloat(trimStartHandle.value) + MIN_TRIM_GAP) {
      trimEndHandle.value = Math.min(state.videoDuration, parseFloat(trimStartHandle.value) + MIN_TRIM_GAP);
    }
    updateTrimUI();
    scrubTo(parseFloat(trimEndHandle.value));
  });
  trimEndHandle.addEventListener('change', () => {
    const start = parseFloat(trimStartHandle.value);
    const end = parseFloat(trimEndHandle.value);
    playRange(Math.max(start, end - SNIPPET_SECONDS), end);
    scheduleLoudnessCheck();
  });

  // Fine-tune nudge buttons: step a handle by a fixed amount once dragging has gotten it
  // close, for precision a mouse drag on a slider spanning a multi-hour file can't give.
  // Reuses the same 'input'/'change' handlers as dragging, so nudging gets the identical
  // live-scrub-then-snippet-preview feedback.
  const NUDGE_HANDLES = {
    start: () => trimStartHandle,
    end: () => trimEndHandle,
    cutStart: () => cutStartHandle,
    cutEnd: () => cutEndHandle,
  };

  document.getElementById('transition').addEventListener('input', () => {
    updateCutUI();
    updateRenderButton();
  });

  document.querySelectorAll('.nudge-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const handle = (NUDGE_HANDLES[btn.dataset.handle] || NUDGE_HANDLES.end)();
      handle.value = parseFloat(handle.value) + parseFloat(btn.dataset.delta);
      handle.dispatchEvent(new Event('input', { bubbles: true }));
      handle.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });

  // --- Removing a section from the middle ---
  const MIN_CUT_GAP = 0.5;

  function clampCutHandles(movedEnd) {
    const lo = parseFloat(trimStartHandle.value);
    const hi = parseFloat(trimEndHandle.value);
    let start = Math.min(Math.max(parseFloat(cutStartHandle.value), lo), hi);
    let end = Math.min(Math.max(parseFloat(cutEndHandle.value), lo), hi);
    // Whichever handle was dragged keeps its position; the other gives way, so a handle never
    // silently jumps out from under the cursor.
    if (end - start < MIN_CUT_GAP) {
      if (movedEnd) start = Math.max(lo, end - MIN_CUT_GAP);
      else end = Math.min(hi, start + MIN_CUT_GAP);
    }
    cutStartHandle.value = start;
    cutEndHandle.value = end;
  }

  function showCutControls(on) {
    cutControls.hidden = !on;
    cutStartHandle.hidden = !on;
    cutEndHandle.hidden = !on;
    updateCutUI();
    updateRenderButton();
  }

  removeMiddleCheckbox.addEventListener('change', () => {
    if (removeMiddleCheckbox.checked) {
      // Opens on a sensible default rather than a zero-width cut at 0:00: a minute in the
      // middle of whatever is currently trimmed, which is usually near the clip being removed.
      const lo = parseFloat(trimStartHandle.value);
      const hi = parseFloat(trimEndHandle.value);
      const mid = (lo + hi) / 2;
      const half = Math.min(30, Math.max((hi - lo) / 10, MIN_CUT_GAP) / 2);
      cutStartHandle.min = 0;
      cutStartHandle.max = state.videoDuration;
      cutEndHandle.min = 0;
      cutEndHandle.max = state.videoDuration;
      cutStartHandle.value = Math.max(lo, mid - half);
      cutEndHandle.value = Math.min(hi, mid + half);
      clampCutHandles(false);
    }
    showCutControls(removeMiddleCheckbox.checked);
    scheduleLoudnessCheck();
  });

  cutStartHandle.addEventListener('input', () => {
    clampCutHandles(false);
    updateCutUI();
    scrubTo(parseFloat(cutStartHandle.value));
  });
  cutEndHandle.addEventListener('input', () => {
    clampCutHandles(true);
    updateCutUI();
    scrubTo(parseFloat(cutEndHandle.value));
  });
  const onCutSettled = (handle) => {
    updateCutUI();
    updateRenderButton();
    scheduleLoudnessCheck();
    const at = parseFloat(handle.value);
    playRange(Math.max(at - SNIPPET_SECONDS, 0), at + SNIPPET_SECONDS);
  };
  cutStartHandle.addEventListener('change', () => onCutSettled(cutStartHandle));
  cutEndHandle.addEventListener('change', () => onCutSettled(cutEndHandle));

  previewCutStartBtn.addEventListener('click', () => {
    const at = parseFloat(cutStartHandle.value);
    playRange(Math.max(at - PREVIEW_END_SECONDS, 0), at);
  });
  previewCutEndBtn.addEventListener('click', () => {
    const at = parseFloat(cutEndHandle.value);
    playRange(at, at + PREVIEW_END_SECONDS);
  });
  // The join can't be played from the source - the two moments are minutes apart in the file -
  // so this plays the run-up to the cut, then jumps to just after it, which is what the
  // crossfade will actually stitch together.
  previewJoinBtn.addEventListener('click', () => {
    const from = parseFloat(cutStartHandle.value);
    const to = parseFloat(cutEndHandle.value);
    playRange(Math.max(from - SNIPPET_SECONDS, 0), from);
    const jump = () => {
      videoPreview.removeEventListener('pause', jump);
      playRange(to, to + SNIPPET_SECONDS);
    };
    videoPreview.addEventListener('pause', jump, { once: true });
  });

  previewStartBtn.addEventListener('click', () => {
    const start = parseFloat(trimStartHandle.value);
    const end = parseFloat(trimEndHandle.value);
    playRange(start, Math.min(start + SNIPPET_SECONDS, end));
  });

  previewEndBtn.addEventListener('click', () => {
    const start = parseFloat(trimStartHandle.value);
    const end = parseFloat(trimEndHandle.value);
    playRange(Math.max(start, end - PREVIEW_END_SECONDS), end);
  });

  function updatePlayPauseLabel() {
    playPauseBtn.textContent = videoPreview.paused ? '▶ Play' : '⏹ Stop';
  }
  videoPreview.addEventListener('play', updatePlayPauseLabel);
  videoPreview.addEventListener('pause', updatePlayPauseLabel);
  videoPreview.addEventListener('ended', updatePlayPauseLabel);

  playPauseBtn.addEventListener('click', () => {
    if (!videoPreview.src) return;
    if (videoPreview.paused) {
      stopActivePlayback(); // don't let a leftover snippet auto-stop handler fight manual playback
      videoPreview.muted = false;
      videoPreview.play().catch(() => {});
    } else {
      stopActivePlayback();
      videoPreview.pause();
      videoPreview.currentTime = parseFloat(trimStartHandle.value);
    }
  });

  // --- Dropzones ---
  function setupDropzone(zone, input, onFile) {
    zone.addEventListener('click', (e) => {
      if (e.target.closest('.dz-clear') || e.target.closest('.dz-library')) return;
      input.click();
    });

    ['dragenter', 'dragover'].forEach((evt) =>
      zone.addEventListener(evt, (e) => {
        e.preventDefault();
        zone.classList.add('dragover');
      })
    );
    ['dragleave', 'drop'].forEach((evt) =>
      zone.addEventListener(evt, (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
      })
    );
    zone.addEventListener('drop', (e) => {
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) onFile(file);
    });

    input.addEventListener('change', () => {
      if (input.files[0]) onFile(input.files[0]);
    });

    const clearBtn = zone.querySelector('.dz-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        clearBtn.dispatchEvent(new CustomEvent('dz-clear-click', { bubbles: false }));
      });
    }
  }

  function showDzState(zone, stateName) {
    ['dz-empty', 'dz-uploading', 'dz-filled'].forEach((cls) => {
      const el = zone.querySelector(`.${cls}`);
      if (el) el.hidden = cls !== stateName;
    });
  }

  // Generic controller for a "previously used images" library attached to a dropzone: saving
  // newly-dropped files into it, rendering the thumbnail picker, selecting a saved image, and
  // the Edit…/delete-confirm dialogs. One instance per library (bookend graphic, square
  // SoundCloud artwork) - each is fully independent (own API path, own dropzone, own modals),
  // not shared state, so nothing about one can affect the other.
  function createImageLibraryController({
    apiPath,
    dz,
    previewImgId,
    filenameId,
    stateKey,
    librarySection,
    libraryThumbs,
    libraryEditBtn,
    editOverlay,
    editList,
    editCloseBtn,
    deleteConfirmOverlay,
    deleteConfirmName,
    deleteCancelBtn,
    deleteConfirmBtn,
  }) {
    let images = [];

    function renderThumbs() {
      librarySection.hidden = images.length === 0;
      libraryThumbs.innerHTML = '';
      images.forEach((img) => {
        const thumb = document.createElement('div');
        thumb.className = 'dz-library-thumb';
        thumb.title = img.name;

        const imageEl = document.createElement('img');
        imageEl.src = img.url;
        imageEl.alt = img.name;
        thumb.appendChild(imageEl);

        thumb.addEventListener('click', (e) => {
          e.stopPropagation();
          selectImage(img);
        });

        libraryThumbs.appendChild(thumb);
      });
    }

    function selectImage(img, { carriedOver = false } = {}) {
      state[stateKey] = { libraryId: img.id, name: img.name, url: img.url };
      showDzState(dz, 'dz-filled');
      document.getElementById(previewImgId).src = img.url;
      document.getElementById(filenameId).textContent = carriedOver ? `${img.name} (used last time)` : img.name;
      updateRenderButton();
    }

    function saveToLibrary(file) {
      const formData = new FormData();
      formData.append('image', file);
      fetch(apiPath, { method: 'POST', body: formData })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data || !data.image) return;
          images = [data.image, ...images.filter((i) => i.id !== data.image.id)];
          renderThumbs();
        })
        .catch(() => {
          // Non-critical - rendering still works even if the library save fails.
        });
    }

    // Also called after a setup code is pasted in, when a whole library can arrive at once.
    function loadLibrary() {
      return fetch(apiPath)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        images = data.images || [];
        renderThumbs();
        // The same two graphics are used most weeks, and the list arrives most-recently-used
        // first, so the form starts filled in rather than starting from empty every Sunday.
        // Nothing is locked in: "Change" is right there, and a dropped file still wins.
        if (images.length && !state[stateKey]) {
          selectImage(images[0], { carriedOver: true });
        }
      })
      .catch(() => {
        // Non-critical - the dropzone still works without the library.
      });
    }
    loadLibrary();

    // Library management: a separate "Edit…" dialog lists every saved image with a Delete
    // button, each guarded by its own confirmation dialog - deleting is deliberately a couple
    // of steps away from the one-click thumbnails used to just pick an image.
    function onEditKeydown(e) {
      if (e.key === 'Escape') closeEditOverlay();
    }
    function openEditOverlay() {
      renderEditList();
      editOverlay.hidden = false;
      document.addEventListener('keydown', onEditKeydown);
    }
    function closeEditOverlay() {
      editOverlay.hidden = true;
      document.removeEventListener('keydown', onEditKeydown);
    }

    libraryEditBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditOverlay();
    });
    editCloseBtn.addEventListener('click', closeEditOverlay);
    bindOverlayDismiss(editOverlay, closeEditOverlay);

    function renderEditList() {
      editList.innerHTML = '';
      if (images.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'library-edit-empty';
        empty.textContent = 'No saved images yet.';
        editList.appendChild(empty);
        return;
      }
      images.forEach((img) => {
        const row = document.createElement('div');
        row.className = 'library-edit-row';

        const imageEl = document.createElement('img');
        imageEl.src = img.url;
        imageEl.alt = img.name;
        row.appendChild(imageEl);

        const name = document.createElement('div');
        name.className = 'library-edit-row-name';
        name.textContent = img.name;
        row.appendChild(name);

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'library-edit-delete-btn';
        deleteBtn.textContent = 'Delete';
        deleteBtn.addEventListener('click', () => confirmDelete(img));
        row.appendChild(deleteBtn);

        editList.appendChild(row);
      });
    }

    function confirmDelete(img) {
      deleteConfirmName.textContent = `Delete "${img.name}"? This can't be undone.`;
      deleteConfirmOverlay.hidden = false;

      const onCancel = () => cleanup();
      const onConfirm = async () => {
        cleanup();
        try {
          await fetch(`${apiPath}/${img.id}`, { method: 'DELETE' });
        } catch {
          // Non-critical - it'll just still be there next time; not worth surfacing an error for.
        }
        images = images.filter((i) => i.id !== img.id);
        // The currently-selected image can't stay pointed at a now-deleted library entry.
        if (state[stateKey] && state[stateKey].libraryId === img.id) {
          state[stateKey] = null;
          showDzState(dz, 'dz-empty');
          updateRenderButton();
        }
        renderThumbs();
        renderEditList();
      };
      const onKeydown = (e) => {
        if (e.key === 'Escape') onCancel();
      };
      function cleanup() {
        deleteConfirmOverlay.hidden = true;
        deleteCancelBtn.removeEventListener('click', onCancel);
        deleteConfirmBtn.removeEventListener('click', onConfirm);
        unbindOverlayDismiss();
        document.removeEventListener('keydown', onKeydown);
      }
      deleteCancelBtn.addEventListener('click', onCancel);
      deleteConfirmBtn.addEventListener('click', onConfirm);
      const unbindOverlayDismiss = bindOverlayDismiss(deleteConfirmOverlay, onCancel);
      document.addEventListener('keydown', onKeydown);
    }

    return { saveToLibrary, loadLibrary };
  }

  const bookendLibrary = createImageLibraryController({
    apiPath: '/api/bookend-images',
    dz: dzPng,
    previewImgId: 'png-preview',
    filenameId: 'png-filename',
    stateKey: 'png',
    librarySection: document.getElementById('png-library'),
    libraryThumbs: document.getElementById('png-library-thumbs'),
    libraryEditBtn: document.getElementById('png-library-edit-btn'),
    editOverlay: document.getElementById('library-edit-overlay'),
    editList: document.getElementById('library-edit-list'),
    editCloseBtn: document.getElementById('library-edit-close-btn'),
    deleteConfirmOverlay: document.getElementById('library-delete-confirm-overlay'),
    deleteConfirmName: document.getElementById('library-delete-confirm-name'),
    deleteCancelBtn: document.getElementById('library-delete-cancel-btn'),
    deleteConfirmBtn: document.getElementById('library-delete-confirm-btn'),
  });

  const squareArtLibrary = createImageLibraryController({
    apiPath: '/api/square-art-images',
    dz: dzSquareArt,
    previewImgId: 'square-art-preview',
    filenameId: 'square-art-filename',
    stateKey: 'squareArt',
    librarySection: document.getElementById('square-art-library'),
    libraryThumbs: document.getElementById('square-art-library-thumbs'),
    libraryEditBtn: document.getElementById('square-art-library-edit-btn'),
    editOverlay: document.getElementById('square-art-library-edit-overlay'),
    editList: document.getElementById('square-art-library-edit-list'),
    editCloseBtn: document.getElementById('square-art-library-edit-close-btn'),
    deleteConfirmOverlay: document.getElementById('square-art-library-delete-confirm-overlay'),
    deleteConfirmName: document.getElementById('square-art-library-delete-confirm-name'),
    deleteCancelBtn: document.getElementById('square-art-library-delete-cancel-btn'),
    deleteConfirmBtn: document.getElementById('square-art-library-delete-confirm-btn'),
  });

  // PNG dropzone (client-side only, uploaded together with the render request)
  setupDropzone(dzPng, inputPng, (file) => {
    state.png = file;
    showDzState(dzPng, 'dz-filled');
    document.getElementById('png-preview').src = URL.createObjectURL(file);
    document.getElementById('png-filename').textContent = file.name;
    updateRenderButton();
    bookendLibrary.saveToLibrary(file);
  });
  dzPng.querySelector('.dz-clear').addEventListener('dz-clear-click', () => {
    state.png = null;
    showDzState(dzPng, 'dz-empty');
    inputPng.value = '';
    updateRenderButton();
  });

  // Square SoundCloud artwork dropzone - required, same as the rectangular bookend PNG above,
  // and now has its own "previously used" library the same way.
  setupDropzone(dzSquareArt, inputSquareArt, (file) => {
    state.squareArt = file;
    showDzState(dzSquareArt, 'dz-filled');
    document.getElementById('square-art-preview').src = URL.createObjectURL(file);
    document.getElementById('square-art-filename').textContent = file.name;
    updateRenderButton();
    squareArtLibrary.saveToLibrary(file);
  });
  dzSquareArt.querySelector('.dz-clear').addEventListener('dz-clear-click', () => {
    state.squareArt = null;
    showDzState(dzSquareArt, 'dz-empty');
    inputSquareArt.value = '';
    updateRenderButton();
  });

  // Folder browser for the video/audio save-path fields - meaningful only because this app
  // always runs on the same machine as the browser using it, so a server-side directory listing
  // doubles as a native-feeling folder picker without needing a browser extension or the (very
  // limited, handle-only, no-real-path) File System Access API.
  const folderBrowserOverlay = document.getElementById('folder-browser-overlay');
  const folderBrowserCurrentPath = document.getElementById('folder-browser-current-path');
  const folderBrowserList = document.getElementById('folder-browser-list');
  const folderBrowserError = document.getElementById('folder-browser-error');
  const folderBrowserCancelBtn = document.getElementById('folder-browser-cancel-btn');
  const folderBrowserSelectBtn = document.getElementById('folder-browser-select-btn');

  let folderBrowserTargetInput = null;
  let folderBrowserCurrentDir = null;

  async function loadFolderBrowser(dirPath) {
    folderBrowserError.hidden = true;
    try {
      const url = dirPath ? `/api/browse-folders?path=${encodeURIComponent(dirPath)}` : '/api/browse-folders';
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not read that folder.');

      folderBrowserCurrentDir = data.path;
      folderBrowserCurrentPath.textContent = data.path;
      folderBrowserList.innerHTML = '';

      if (data.parent) {
        const upRow = document.createElement('div');
        upRow.className = 'folder-browser-item folder-browser-up';
        upRow.textContent = '.. (up one level)';
        upRow.addEventListener('click', () => loadFolderBrowser(data.parent));
        folderBrowserList.appendChild(upRow);
      }
      data.folders.forEach((f) => {
        const row = document.createElement('div');
        row.className = 'folder-browser-item';
        row.textContent = f.name;
        row.addEventListener('click', () => loadFolderBrowser(f.path));
        folderBrowserList.appendChild(row);
      });
    } catch (err) {
      folderBrowserError.hidden = false;
      folderBrowserError.textContent = err.message;
    }
  }

  function onFolderBrowserKeydown(e) {
    if (e.key === 'Escape') closeFolderBrowser();
  }
  function openFolderBrowser(targetInput) {
    folderBrowserTargetInput = targetInput;
    folderBrowserOverlay.hidden = false;
    document.addEventListener('keydown', onFolderBrowserKeydown);
    loadFolderBrowser(targetInput.value.trim() || null);
  }
  function closeFolderBrowser() {
    folderBrowserOverlay.hidden = true;
    folderBrowserTargetInput = null;
    document.removeEventListener('keydown', onFolderBrowserKeydown);
  }

  // Prefer the OS's own folder picker when this platform supports it (Windows/Mac) - the in-app
  // browser above only kicks in as a fallback, either on an unsupported platform or if the
  // native dialog fails to launch for some reason (e.g. PowerShell/osascript unavailable).
  let nativeFolderPickerSupported = false;
  fetch('/api/browse-folders/supported')
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      nativeFolderPickerSupported = !!(data && data.supported);
    })
    .catch(() => {
      nativeFolderPickerSupported = false;
    });

  async function tryNativeFolderPicker(btn, targetInput) {
    const originalLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Waiting…';
    try {
      const url = targetInput.value.trim()
        ? `/api/browse-folders/native?path=${encodeURIComponent(targetInput.value.trim())}`
        : '/api/browse-folders/native';
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not open the native folder picker.');
      if (data.path) {
        targetInput.value = data.path;
        saveSavePaths();
        updateRenderButton();
      }
      // data.path === null just means the user clicked Cancel in the native dialog - not an
      // error, nothing to do.
    } catch {
      openFolderBrowser(targetInput);
    } finally {
      btn.disabled = false;
      btn.textContent = originalLabel;
    }
  }

  document.querySelectorAll('.browse-btn[data-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetInput = document.getElementById(btn.dataset.target);
      if (!targetInput) return;
      if (nativeFolderPickerSupported) {
        tryNativeFolderPicker(btn, targetInput);
      } else {
        openFolderBrowser(targetInput);
      }
    });
  });
  folderBrowserCancelBtn.addEventListener('click', closeFolderBrowser);
  bindOverlayDismiss(folderBrowserOverlay, closeFolderBrowser);
  folderBrowserSelectBtn.addEventListener('click', () => {
    if (folderBrowserTargetInput && folderBrowserCurrentDir) {
      folderBrowserTargetInput.value = folderBrowserCurrentDir;
      saveSavePaths();
      updateRenderButton();
    }
    closeFolderBrowser();
  });

  // Video dropzone: uploads immediately so it can be analyzed/trimmed before rendering.
  // Puts the trim/quality editing UI into "editing this video" state - shared by a fresh
  // upload and by Re-Edit jumping back into the video a just-finished render used, without
  // needing to re-upload it.
  function enterVideoEditingState(jobId, file, duration) {
    state.videoJobId = jobId;
    state.videoFile = file;
    state.videoDuration = duration;

    showDzState(dzVideo, 'dz-filled');
    videoPreview.src = URL.createObjectURL(file);
    updatePlayPauseLabel();
    document.getElementById('video-filename').textContent = `${file.name} (${formatTime(duration)})`;

    trimStartHandle.min = 0;
    trimStartHandle.max = duration;
    trimStartHandle.step = 0.1;
    trimEndHandle.min = 0;
    trimEndHandle.max = duration;
    trimEndHandle.step = 0.1;
    setTrimRange(0, duration);
    trimPanel.hidden = false;
    audioLevelPanel.hidden = false;

    // Started up front rather than waiting to be asked, even though the panel it reports into is
    // the last step: the whole point is to catch a week that drifted, which nobody thinks to go
    // looking for. Running it now means the answer is waiting by the time anyone scrolls down to
    // it, and any trim made on the way there re-runs it. It changes nothing on its own.
    checkLoudnessBtn.disabled = false;
    scheduleLoudnessCheck();

    // A different video means different words, so nothing carries over. Re-checking what the two
    // engines need here as well as at startup catches Whisper having been installed in between.
    titleSuggestBlock.hidden = false;
    stopWaiting();
    suggestions = [];
    suggestionIndex = -1;
    suggestionsFor = '';
    transcriptState = null;
    titleMessage = '';
    refreshEngineStatus();

    updateRenderButton();
  }

  function uploadVideo(file) {
    showDzState(dzVideo, 'dz-uploading');
    videoUploadFill.style.width = '0%';
    videoUploadPct.textContent = '0%';
    errorSection.hidden = true;
    startOverSection.hidden = true;

    const formData = new FormData();
    formData.append('video', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload-video');
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const pct = Math.round((e.loaded / e.total) * 100);
      videoUploadFill.style.width = pct + '%';
      videoUploadPct.textContent = pct + '%';
    };
    xhr.onload = () => {
      let data;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = {};
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        showDzState(dzVideo, 'dz-empty');
        setErrorWithDetail(errorMessage, data.error || 'Video upload failed.', data.errorDetail);
        errorSection.hidden = false;
        return;
      }

      enterVideoEditingState(data.jobId, file, data.duration);
    };
    xhr.onerror = () => {
      showDzState(dzVideo, 'dz-empty');
      errorSection.hidden = false;
      errorMessage.textContent = 'Video upload failed - check the server is running.';
    };
    xhr.send(formData);
  }

  setupDropzone(dzVideo, inputVideo, uploadVideo);
  dzVideo.querySelector('.dz-clear').addEventListener('dz-clear-click', () => {
    state.videoJobId = null;
    state.videoFile = null;
    state.videoDuration = 0;
    showDzState(dzVideo, 'dz-empty');
    inputVideo.value = '';
    trimPanel.hidden = true;
    audioLevelPanel.hidden = true;
    // Removing the video mid-measurement should stop it, not leave ffmpeg chewing through a file
    // nobody is editing any more.
    clearTimeout(loudnessDebounceTimer);
    if (loudnessAbort) loudnessAbort.abort();
    checkLoudnessBtn.disabled = true;
    loudnessResult.hidden = true;
    stopTitleSuggestions();
    updateRenderButton();
  });

  // Series / Sermon Title / Speaker's Name / Sermon Date combine into a single string that
  // doubles as the rendered file name and the title sent to Vimeo (and, manually, SoundCloud).
  // All four are optional - blank ones are just skipped, not replaced with a placeholder, so a
  // partially-filled-in set of fields never leaves a dangling " - " in the name.
  const nameFieldIds = ['seriesName', 'sermonTitle', 'speakerName', 'sermonDate'];
  const outputNamePreview = document.getElementById('outputNamePreview');

  function computeOutputName() {
    const parts = nameFieldIds
      .map((id) => document.getElementById(id).value.trim())
      .filter(Boolean);
    return parts.join(' - ');
  }

  // Mirrors the server's own filename sanitizer (server/index.js's sanitizeFilename) so the
  // preview is what actually lands on disk. It used to only cover the all-blank case, which made
  // the preview quietly optimistic: anything the server strips - a colon, a question mark - still
  // showed up here as though it would survive.
  function previewFilename(name) {
    const cleaned = String(name || 'sermon-final')
      .replace(/[‘’ʼ′]/g, "'")
      .replace(/[“”″]/g, '"')
      .replace(/[‐-―]/g, '-')
      .replace(/…/g, '...')
      .trim()
      .replace(/[:/\\|]/g, ' ')
      // Keeps accented letters, matching the server's sanitizeFilename - see the note there.
      .replace(/[^\p{L}\p{M}0-9-_ .',&()]/gu, '')
      .replace(/\.{2,}/g, '.')
      .replace(/\s+/g, ' ')
      .replace(/^[.\s]+|[.\s]+$/g, '')
      .slice(0, 100)
      .replace(/[.\s]+$/, '');
    return cleaned || 'sermon-final';
  }

  function updateOutputNamePreview() {
    outputNamePreview.textContent = `${previewFilename(computeOutputName())}.mp4`;
  }

  // The Render button is just disabled when something's missing, with no other feedback -
  // browsers never get a chance to show their own "please fill this out" validation UI either,
  // since a disabled submit button can't be clicked in the first place. This builds an explicit
  // "still needed" list instead, in the same order the fields appear on the page, so it's
  // always obvious what's left rather than leaving a greyed-out button unexplained.
  function updateRenderButton() {
    const missing = [];
    if (!state.png) missing.push('a title picture');
    if (!state.squareArt) missing.push('a square picture');
    if (!state.videoJobId) missing.push('the recording');
    // Series/Sermon Title/Speaker's Name/Sermon Date/Core Text are all optional -
    // computeOutputName() and the server's own filename sanitizer both already handle any
    // subset of the name fields being blank, and an empty description is a valid choice too.
    // Both paths only matter - and are only required - once "save locally" is checked. Both are
    // asked for now, since a render always produces an MP4 and an MP3; skipping the MP3 happens
    // later, in the SoundCloud step, by which point this has long since been satisfied.
    const cutIssue = cutProblem();
    if (cutIssue) missing.push('a workable section to take out of the middle');
    if (saveLocallyCheckbox.checked) {
      if (!document.getElementById('videoSavePath').value.trim()) missing.push('a folder to keep the video in');
      if (!document.getElementById('audioSavePath').value.trim()) {
        missing.push('a folder to keep the MP3 in');
      }
    }

    renderBtn.disabled = missing.length > 0;
    renderRequirements.hidden = missing.length === 0;
    if (missing.length > 0) {
      renderRequirements.textContent = `Still needed: ${missing.join(', ')}.`;
    }
    updateOutputNamePreview();
    refreshIdleRenderLabel();
    updateStepTicks();
  }

  nameFieldIds.forEach((id) => {
    document.getElementById(id).addEventListener('input', updateRenderButton);
  });
  updateRenderButton(); // populate the "still needed" checklist immediately, not just after the first edit

  const coreTextInput = document.getElementById('coreText');
  const coreTextPreview = document.getElementById('coreTextPreview');
  // Shows exactly what gets published, nothing more. It used to print "Core text: " in front,
  // which is not part of the description anyone ends up reading on Vimeo or SoundCloud.
  function updateDescriptionPreview() {
    const written = coreTextInput.value.trim();
    coreTextPreview.textContent = written || 'Nothing written yet - the video will have no description.';
    coreTextPreview.classList.toggle('preview-empty', !written);
  }
  coreTextInput.addEventListener('input', () => {
    updateDescriptionPreview();
    updateRenderButton();
  });
  updateDescriptionPreview();

  // A calendar rather than typing the date from a label. The file name still gets the church's
  // own "MM DD" convention, with the full year written out.
  const sermonDateInput = document.getElementById('sermonDate');

  const sermonDateText = document.getElementById('sermonDateText');

  /** MM DD YY: what the box shows, and what the file is called. One format, not two. */
  function formatSermonDate(date) {
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${mm} ${dd} ${String(date.getFullYear()).slice(-2)}`;
  }

  function mostRecentSunday() {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - date.getDay());
    return date;
  }

  /**
   * Reads what was typed. Spaces, slashes and dashes all separate, because people type all three,
   * and a two-digit year means this century - these are sermons that have already happened, not
   * ones from 1926. Returns null for anything that isn't a real date, which leaves the typing
   * alone rather than rewriting it under the cursor.
   */
  function parseTypedDate(typed) {
    const parts = String(typed || '').trim().split(/[^0-9]+/).filter(Boolean);
    if (parts.length !== 3) return null;
    const [mm, dd, rawYear] = parts.map(Number);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (!(mm >= 1 && mm <= 12) || !(dd >= 1 && dd <= 31) || !(year >= 1900 && year <= 2999)) return null;
    const date = new Date(year, mm - 1, dd, 12);
    // Rejects the 31st of February and friends, which Date would otherwise roll into March.
    if (date.getMonth() !== mm - 1 || date.getDate() !== dd) return null;
    return date;
  }

  function setSermonDate(date) {
    sermonDateText.value = formatSermonDate(date);
    sermonDateInput.value = formatSermonDate(date);
    updateRenderButton();
  }

  // Typed into the box: accepted as it is understood, and left alone when it isn't - a half-typed
  // date is not an error, it is somebody still typing.
  sermonDateText.addEventListener('input', () => {
    const date = parseTypedDate(sermonDateText.value);
    sermonDateInput.value = date ? formatSermonDate(date) : '';
    updateRenderButton();
  });

  // Tidies up what was typed once they move on: "3/9/26" becomes "03 09 26".
  sermonDateText.addEventListener('blur', () => {
    const date = parseTypedDate(sermonDateText.value);
    if (date) sermonDateText.value = formatSermonDate(date);
  });

  document.getElementById('use-today-btn').addEventListener('click', () => {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    setSermonDate(today);
  });
  // Sermons are nearly always dated the Sunday just gone, so that is where it starts.
  setSermonDate(mostRecentSunday());

  // Desktop notification when a render finishes (or fails) while the tab isn't the one you're
  // looking at - permission has to be requested from a real user gesture (the Render click
  // itself), and browsers silently ignore a repeat request once it's been granted or denied.
  function requestNotificationPermission() {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }

  function notifyIfHidden(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (!document.hidden) return; // tab's right here - a system notification would just be noise
    const notification = new Notification(title, { body });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  }

  function showError(message, detail) {
    setErrorWithDetail(errorMessage, message, detail);
    errorSection.hidden = false;
    progressSection.hidden = true;
    renderBtn.disabled = false;
    renderBtn.textContent = idleRenderLabel();
    notifyIfHidden('Render failed', message);
  }

  function resetPanels() {
    errorSection.hidden = true;
    resultSection.hidden = true;
    startOverSection.hidden = true;
    reEditBtn.hidden = true;
    downloadMp3Link.hidden = true;
    vimeoStatusSection.hidden = true;
    vimeoResult.hidden = true;
    vimeoError.hidden = true;
    soundcloudStatusSection.hidden = true;
    soundcloudResult.hidden = true;
    soundcloudError.hidden = true;
    videoSaveStatus.hidden = true;
    audioSaveStatus.hidden = true;
    progressSection.hidden = false;
    // Everything from here on - progress, the files, the publishing, what to do next - now sits
    // in one panel instead of five that appeared separately down the page.
    document.getElementById('done-panel').hidden = false;
    progressFill.style.width = '0%';
    progressLabel.textContent = 'Uploading files…';
    progressTime.hidden = true;
    currentRenderPhase = null;
    audioMilestoneShown = false;
    renderErrorShown = false;
  }

  function finishRenderCycle() {
    renderBtn.disabled = false;
    renderBtn.textContent = idleRenderLabel();
    // Resets the dropzone/trim panel back to "no video loaded" - a fresh render needs a fresh
    // upload (or a Re-Edit click, which restores from the state.lastVideo* snapshot captured
    // just before this runs). The server keeps the uploaded video around for a while after a
    // successful render specifically so Re-Edit has something to jump back into.
    state.videoJobId = null;
    state.videoFile = null;
    state.videoDuration = 0;
    showDzState(dzVideo, 'dz-empty');
    inputVideo.value = '';
    trimPanel.hidden = true;
    stopTitleSuggestions();
    updateRenderButton();
  }


  // ═══════════════════════ Settings, kept away from the weekly job ═══════════════════════
  // Connecting accounts, choosing folders and installing the listening tool are things done once
  // on this computer. They used to sit in the middle of the page every week, which meant anyone
  // working through it passed four things they must not touch on the way to the button.
  const settingsPanel = document.getElementById('settings-panel');
  const setupChecklist = document.getElementById('setup-checklist');

  function openSettings(section) {
    settingsPanel.hidden = false;
    refreshSetupChecklist();
    document.body.classList.add('settings-open');
    if (section) {
      const target = document.getElementById(`settings-${section}`);
      if (target) {
        target.scrollIntoView({ block: 'center' });
        target.classList.add('settings-section-flash');
        setTimeout(() => target.classList.remove('settings-section-flash'), 1200);
      }
    }
  }

  function closeSettings() {
    settingsPanel.hidden = true;
    document.body.classList.remove('settings-open');
    // Folders can have changed while it was open, and the weekly page quotes them.
    updateSavePathVisibility();
    refreshDestinations();
  }

  document.getElementById('open-settings-btn').addEventListener('click', () => openSettings());
  document.getElementById('close-settings-btn').addEventListener('click', closeSettings);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !settingsPanel.hidden) closeSettings();
  });
  // Every "Set it up" on the weekly page lands on the part of Settings that fixes it, rather
  // than dropping someone at the top of a page of settings to hunt through.
  document.querySelectorAll('[data-open-settings]').forEach((btn) => {
    btn.addEventListener('click', () => openSettings(btn.dataset.openSettings));
  });

  // A list rather than a hunt, for setting up a machine from scratch.
  function refreshSetupChecklist() {
    const whisper = (engineStatus && engineStatus.whisper) || {};
    const claude = (engineStatus && engineStatus.claude) || {};
    const items = [
      { done: !!state.vimeoConnected, label: 'Vimeo connected', missing: 'Vimeo not connected - sermons can still be made, just not put on Vimeo' },
      { done: !!state.soundcloudConnected, label: 'SoundCloud connected', missing: 'SoundCloud not connected - audio can still be made, just not put on SoundCloud' },
      {
        done: !!document.getElementById('videoSavePath').value.trim(),
        label: 'Folder chosen for saved copies',
        missing: 'No folder chosen for saved copies',
      },
      {
        done: !!whisper.available,
        label: `Listening set up${whisper.modelName ? ` (${whisper.modelName})` : ''}`,
        missing: 'Listening not set up - titles can’t be suggested yet',
      },
      {
        done: titleEngine !== 'claude' || !!claude.configured,
        label: titleEngine === 'claude' ? 'Claude key saved' : 'Title suggestions come from this computer',
        missing: 'Claude is chosen for titles but has no API key saved',
      },
    ];
    setupChecklist.innerHTML = '';
    items.forEach((item) => {
      const li = document.createElement('li');
      li.className = item.done ? 'setup-done' : 'setup-todo';
      li.textContent = `${item.done ? '✓' : '○'} ${item.done ? item.label : item.missing}`;
      setupChecklist.appendChild(li);
    });
    const transcription = document.getElementById('transcription-status');
    transcription.textContent = whisper.available
      ? `Ready, using ${whisper.modelName}`
      : (whisper.reason || 'Not set up on this computer yet');
  }

  document.getElementById('open-whisper-setup-btn').addEventListener('click', () => openWhisperSetup(''));
  document.getElementById('open-claude-key-btn').addEventListener('click', () => openClaudeKeyDialog());

  fetch('/api/update/status')
    .then((res) => res.json())
    .then((data) => {
      const version = document.getElementById('version-status');
      if (data && data.current) {
        version.textContent = `Running ${data.current.hash.slice(0, 7)} - "${data.current.message}" on ${data.branch}. Updates install themselves when the app starts.`;
      }
    })
    .catch(() => {});

  // ═══════════════════════════ Where this goes ═══════════════════════════
  // The switches remember last week, which is worth several clicks every Sunday. What stops that
  // becoming an accidental publish is the button saying what it will do and the single
  // confirmation before anything leaves the building - not making the choice over again.
  const DESTINATION_MEMORY = 'destinations';

  function rememberDestinations() {
    try {
      localStorage.setItem(DESTINATION_MEMORY, JSON.stringify({
        vimeo: publishVimeoCheckbox.checked,
        soundcloud: publishSoundcloudCheckbox.checked,
        save: saveLocallyCheckbox.checked,
        mp3: exportMp3Checkbox.checked,
        vimeoPrivacy: document.getElementById('vimeo-privacy').value,
        soundcloudPrivacy: document.getElementById('soundcloud-privacy').value,
      }));
    } catch {
      // Private browsing, or storage turned off. The switches simply start from their defaults.
    }
  }

  function recallDestinations() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(DESTINATION_MEMORY) || 'null');
    } catch {
      saved = null;
    }
    if (!saved) return;
    publishVimeoCheckbox.checked = !!saved.vimeo;
    publishSoundcloudCheckbox.checked = !!saved.soundcloud;
    saveLocallyCheckbox.checked = !!saved.save;
    if (saved.mp3 !== undefined) exportMp3Checkbox.checked = !!saved.mp3;
    if (saved.vimeoPrivacy) document.getElementById('vimeo-privacy').value = saved.vimeoPrivacy;
    if (saved.soundcloudPrivacy) document.getElementById('soundcloud-privacy').value = saved.soundcloudPrivacy;
  }

  // What is offered depends on what this computer is actually connected to. An unconnected
  // service says so in plain words and points at the one place that fixes it, rather than
  // inviting someone who cannot fix it to start pasting in API credentials.
  function refreshDestinations() {
    const vimeoReady = !!state.vimeoConnected;
    publishVimeoCheckbox.disabled = !vimeoReady;
    if (!vimeoReady) publishVimeoCheckbox.checked = false;
    vimeoUnavailable.hidden = vimeoReady;
    vimeoOptions.hidden = !(vimeoReady && publishVimeoCheckbox.checked);
    if (vimeoReady && publishVimeoCheckbox.checked) renderVimeoShowcaseChecks();

    const scReady = !!state.soundcloudConnected;
    publishSoundcloudCheckbox.disabled = !scReady;
    if (!scReady) publishSoundcloudCheckbox.checked = false;
    soundcloudUnavailable.hidden = scReady;
    soundcloudOptions.hidden = !(scReady && publishSoundcloudCheckbox.checked);
    if (scReady && publishSoundcloudCheckbox.checked) renderSoundCloudPlaylistChecks();

    // An MP3 has to exist for SoundCloud to upload one, so the switch is held on and the reason
    // given - rather than being quietly ignored, which is what used to happen.
    const forced = scReady && publishSoundcloudCheckbox.checked;
    mp3ForcedNote.hidden = !forced;
    exportMp3Checkbox.disabled = forced;
    if (forced) exportMp3Checkbox.checked = true;
    // The switch only appears alongside the copy being kept. While it is out of sight it goes
    // back to on, so an MP3 is still made and still downloadable from the finished panel - a
    // hidden switch quietly suppressing a file is worse than an extra file nobody wanted.
    else if (!saveLocallyCheckbox.checked) exportMp3Checkbox.checked = true;

    updateSavePathVisibility();
    updateRenderButton();
    updateStepTicks();
  }

  [publishVimeoCheckbox, publishSoundcloudCheckbox, saveLocallyCheckbox, exportMp3Checkbox].forEach((el) => {
    el.addEventListener('change', () => {
      refreshDestinations();
      rememberDestinations();
    });
  });
  ['vimeo-privacy', 'soundcloud-privacy'].forEach((id) => {
    document.getElementById(id).addEventListener('change', rememberDestinations);
  });

  /** Spelled out in full, because this is the sentence that stops an accident. */
  function publishSummaryLines() {
    const lines = [];
    const title = computeOutputName() || 'sermon-final';
    // The dropdowns carry Vimeo's and SoundCloud's own labels, which don't fit inside a sentence
    // - so each option also carries the phrase that does.
    const phraseFor = (id) => {
      const select = document.getElementById(id);
      const option = select.options[select.selectedIndex];
      return option.dataset.summary || option.textContent.toLowerCase();
    };
    if (publishVimeoCheckbox.checked && state.vimeoConnected) {
      const showcases = Array.from(vimeoShowcaseChecks.querySelectorAll('input:checked'))
        .map((c) => c.parentElement.textContent.trim());
      lines.push(`Put "${title}" on Vimeo, where ${phraseFor('vimeo-privacy')}${showcases.length ? `, in ${showcases.join(' and ')}` : ''}.`);
    }
    if (publishSoundcloudCheckbox.checked && state.soundcloudConnected) {
      const playlists = Array.from(soundcloudPlaylistChecks.querySelectorAll('input:checked'))
        .map((c) => c.parentElement.textContent.trim());
      lines.push(`Put the audio on SoundCloud, where ${phraseFor('soundcloud-privacy')}${playlists.length ? `, in ${playlists.join(' and ')}` : ''}.`);
    }
    if (saveLocallyCheckbox.checked) {
      const folder = document.getElementById('videoSavePath').value.trim();
      if (folder) lines.push(`Save a copy in ${folder}.`);
    }
    return lines;
  }

  // The button says what pressing it does. Nobody should have to remember what the switches
  // above were set to by the time they have scrolled this far.
  function destinationSummaryForButton() {
    const going = [];
    if (publishVimeoCheckbox.checked && state.vimeoConnected) going.push('Vimeo');
    if (publishSoundcloudCheckbox.checked && state.soundcloudConnected) going.push('SoundCloud');
    if (!going.length) return 'Make the video';
    return `Make the video and put it on ${going.join(' and ')}`;
  }

  // ═══════════════════════════ Step ticks ═══════════════════════════
  // Each numbered step shows a tick once it is satisfied, so the page can be read at a glance by
  // someone who has never seen it - without turning into a wizard that makes you click Next.
  function updateStepTicks() {
    const ticks = {
      'tick-graphics': !!(state.png && state.squareArt),
      'tick-video': !!state.videoJobId,
      'tick-trim': !!state.videoJobId && !cutProblem(),
      // The date fills itself in, so a name only counts as given once a person has typed one of
      // the other three - otherwise step 4 would tick green before anyone had touched it.
      'tick-name': !!(document.getElementById('sermonTitle').value.trim()
        || document.getElementById('seriesName').value.trim()
        || document.getElementById('speakerName').value.trim()),
      // An MP3 on its own isn't a destination - it's still sitting on this screen. This ticks
      // once the video is actually going somewhere.
      'tick-destinations': (publishVimeoCheckbox.checked && !!state.vimeoConnected)
        || (publishSoundcloudCheckbox.checked && !!state.soundcloudConnected)
        || saveLocallyCheckbox.checked,
    };
    Object.entries(ticks).forEach(([id, done]) => {
      const el = document.getElementById(id);
      if (el) el.hidden = !done;
    });
  }

  // ═══════════════════════════ Finer trim nudges ═══════════════════════════
  // Tenths of a second are for chasing a frame, which is a thing you do perhaps twice a year.
  // They are one click away rather than on screen for everyone, every week.
  const finerNudgesBtn = document.getElementById('finer-nudges-btn');
  let finerNudges = false;
  finerNudgesBtn.addEventListener('click', () => {
    finerNudges = !finerNudges;
    document.querySelectorAll('.nudge-fine').forEach((btn) => { btn.hidden = !finerNudges; });
    finerNudgesBtn.textContent = finerNudges ? 'simpler' : 'finer';
    finerNudgesBtn.classList.toggle('is-active', finerNudges);
  });

  // ═══════════════════════════ Advanced summary ═══════════════════════════
  // Collapsed, but never a mystery: the closed row says what it currently holds.
  const advancedSummary = document.getElementById('advanced-summary');
  function updateAdvancedSummary() {
    const start = document.getElementById('startDuration').value;
    const transition = document.getElementById('transition').value;
    const fade = document.getElementById('fadeOut').value;
    const evening = document.getElementById('normalizeAudio').checked ? ', volume evened out' : '';
    advancedSummary.textContent = `${start}s picture, ${transition}s fade, ${fade}s fade to black${evening}`;
  }
  ['startDuration', 'endDuration', 'transition', 'fadeOut', 'normalizeAudio', 'targetLufs'].forEach((id) => {
    document.getElementById(id).addEventListener('change', updateAdvancedSummary);
    document.getElementById(id).addEventListener('input', updateAdvancedSummary);
  });
  updateAdvancedSummary();

  // Last week's switches, before anything else touches them. refreshDestinations() runs again
  // once the Vimeo and SoundCloud status come back, which is what turns off a switch pointing at
  // a service this computer isn't connected to.
  recallDestinations();
  refreshDestinations();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.videoJobId || !state.png || !state.squareArt) return;

    // Asked for right on the click that starts a render - a real user gesture, which browsers
    // require for a permission prompt like this.
    requestNotificationPermission();

    // Taken from "Where this goes", which was decided before the button was pressed rather than
    // in a dialog afterwards. Publishing still runs automatically once the render finishes, so
    // the machine can be left alone from here.
    const vimeoChoice = vimeoChoiceFromPage();
    const soundcloudChoice = soundcloudChoiceFromPage();

    const { publish: publishToVimeo, showcaseIds: vimeoShowcaseIds, privacy: vimeoPrivacy } = vimeoChoice;
    const { publish: publishToSoundCloud, playlistIds: soundcloudPlaylistIds, privacy: soundcloudPrivacy } = soundcloudChoice;
    // SoundCloud has to have a file to upload, so publishing there makes one whatever the switch
    // says - which is why the switch is forced on and explained rather than quietly overridden.
    const exportMp3 = exportMp3Checkbox.checked || publishToSoundCloud;

    // Anything about to become public gets said out loud, once, before it happens.
    if (publishToVimeo || publishToSoundCloud) {
      if (!(await confirmPublishing(publishSummaryLines()))) return;
    }

    // The same description either way, and it has to be right even when only one of the two is
    // being published to.
    const coreTextDescription = document.getElementById('coreText').value.trim();

    resetPanels();
    renderBtn.disabled = true;
    renderBtn.textContent = 'Rendering…';

    const formData = new FormData();
    if (state.png && state.png.libraryId) {
      formData.append('pngImageId', state.png.libraryId);
    } else {
      formData.append('png', state.png);
    }
    if (state.squareArt.libraryId) {
      formData.append('squareArtImageId', state.squareArt.libraryId);
    } else {
      formData.append('squareArt', state.squareArt);
    }
    formData.append('startDuration', document.getElementById('startDuration').value);
    formData.append('endDuration', document.getElementById('endDuration').value);
    formData.append('transition', document.getElementById('transition').value);
    formData.append('fadeOut', document.getElementById('fadeOut').value);
    formData.append('outputName', computeOutputName());
    formData.append('crossfadeAudio', document.getElementById('crossfadeAudio').checked);
    formData.append('normalizeAudio', normalizeAudioCheckbox.checked);
    formData.append('targetLufs', targetLufsSelect.value);
    formData.append('exportMp3', exportMp3);
    const cut = currentCut();
    formData.append('removeMiddle', !!cut);
    if (cut) {
      formData.append('cutStart', cut.start);
      formData.append('cutEnd', cut.end);
    }
    formData.append('trimStart', trimStartHandle.value);
    formData.append('trimEnd', trimEndHandle.value);
    formData.append('publishToVimeo', publishToVimeo);
    formData.append('vimeoDescription', coreTextDescription);
    formData.append('vimeoShowcaseIds', vimeoShowcaseIds.join(','));
    formData.append('vimeoPrivacy', vimeoPrivacy || 'nobody');
    formData.append('publishToSoundCloud', publishToSoundCloud);
    formData.append('soundcloudPlaylistIds', soundcloudPlaylistIds.join(','));
    formData.append('soundcloudPrivacy', soundcloudPrivacy || 'private');
    // Sent as empty (rather than whatever's still typed in a now-hidden field) when "save
    // locally" is unchecked, so the checkbox is the actual source of truth, not stale input.
    formData.append('videoSavePath', saveLocallyCheckbox.checked ? document.getElementById('videoSavePath').value.trim() : '');
    formData.append('audioSavePath', saveLocallyCheckbox.checked ? document.getElementById('audioSavePath').value.trim() : '');

    let jobId;
    try {
      const res = await fetch(`/api/render/${state.videoJobId}`, { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) {
        const err = new Error(data.error || 'Render request failed.');
        err.detail = data.errorDetail;
        throw err;
      }
      jobId = data.jobId;
    } catch (err) {
      showError(err.message, err.detail);
      return;
    }

    progressLabel.textContent = 'Rendering…';
    const source = new EventSource(`/api/progress/${jobId}`);
    source.onmessage = (evt) => {
      const data = JSON.parse(evt.data);

      // Surfaced as soon as it happens, but this deliberately doesn't close the stream or bail
      // out of the rest of this handler: the MP3 renders and uploads to SoundCloud before the
      // video pass even starts, so a failed video can coexist with a SoundCloud publish that's
      // still running and has its own result worth showing. The server keeps the stream open
      // until that settles too, and flags the real last frame with streamDone below.
      if (data.status === 'error' && !renderErrorShown) {
        renderErrorShown = true;
        showError(data.error || 'Rendering failed.', data.errorDetail);
      }

      // Two sequential phases while status is still 'rendering': the MP3 (if requested) goes
      // first since it's dramatically faster (no PNG, no libx264 encode), then the video.
      if (data.status === 'rendering') {
        if (data.mp3Status === 'rendering') {
          updateRenderProgressUI('audio', 'Rendering audio', data.mp3Progress || 0);
        } else {
          updateRenderProgressUI('video', 'Rendering video', data.progress || 0);
        }
      }

      // Audio-ready milestone: reveals as soon as the fast audio pass settles (done or
      // failed), independent of the video - which is likely still going for a while yet -
      // so the MP3 can be grabbed/uploaded to SoundCloud right away instead of waiting.
      if (data.mp3Status && data.mp3Status !== 'rendering' && !audioMilestoneShown) {
        audioMilestoneShown = true;
        // Each branch reveals the box itself - when local saving is off there's simply nothing
        // to report here, so it stays hidden rather than showing an empty one. Mirrors how the
        // video's own save status below is handled.
        if (data.mp3Status === 'error') {
          audioSaveStatus.hidden = false;
          audioSaveStatus.className = 'save-status audio-save-status-standalone save-failed';
          setErrorWithDetail(audioSaveStatus, data.mp3Error || 'Could not render the MP3.', data.mp3ErrorDetail);
        } else if (data.audioSavedTo) {
          audioSaveStatus.hidden = false;
          audioSaveStatus.className = 'save-status audio-save-status-standalone save-ok';
          audioSaveStatus.textContent = `Audio saved to ${data.audioSavedTo}`;
        } else if (data.audioSaveError) {
          audioSaveStatus.hidden = false;
          audioSaveStatus.className = 'save-status audio-save-status-standalone save-failed';
          audioSaveStatus.textContent = `Could not save audio to that folder: ${data.audioSaveError}`;
        }

        if (data.hasMp3 && data.mp3Status === 'done') {
          downloadMp3Link.href = `/api/download/${jobId}/mp3`;
          downloadMp3Link.download = computeOutputName() + '.mp3';
          // Same policy as the MP4 download button above - hidden only once an actual local
          // save succeeded.
          downloadMp3Link.hidden = !!data.audioSavedTo;
        }
      }

      // SoundCloud publishing can start as soon as the MP3 is ready, well before the video -
      // reveal its status section independently rather than waiting on the video result below.
      if (data.scStatus && soundcloudStatusSection.hidden) {
        soundcloudStatusSection.hidden = false;
        soundcloudProgressFill.style.width = '0%';
        soundcloudStatusLabel.textContent = 'Publishing to SoundCloud…';
      }

      // The video result panel shows once the video itself is done (status has moved past
      // 'rendering') - the MP3/SoundCloud milestones above may well have already happened by
      // this point, or may still be in progress; they're tracked independently either way.
      if (data.status !== 'rendering' && data.status !== 'error' && resultSection.hidden) {
        progressSection.hidden = true;
        resultSection.hidden = false;
        const outputName = computeOutputName();
        const url = `/api/download/${jobId}`;
        resultPreview.src = url;
        downloadLink.href = url;
        downloadLink.download = outputName + '.mp4';
        // Hidden only once an actual local save succeeded (the confirmation text below covers
        // that case) - shown both when the save failed and when local save wasn't requested at
        // all, since download is the only way left to get the file either way.
        downloadLink.hidden = !!data.videoSavedTo;

        if (data.videoSavedTo) {
          videoSaveStatus.hidden = false;
          videoSaveStatus.className = 'save-status save-ok';
          videoSaveStatus.textContent = `Video saved to ${data.videoSavedTo}`;
        } else if (data.videoSaveError) {
          videoSaveStatus.hidden = false;
          videoSaveStatus.className = 'save-status save-failed';
          videoSaveStatus.textContent = `Could not save video to that folder: ${data.videoSaveError}`;
        }

        if (publishToVimeo) {
          vimeoStatusSection.hidden = false;
          vimeoProgressFill.style.width = '0%';
          vimeoStatusLabel.textContent = 'Publishing to Vimeo…';
        }
      }

      if (data.status === 'publishing') {
        const pct = Math.round((data.progress || 0) * 100);
        vimeoProgressFill.style.width = pct + '%';
        vimeoStatusLabel.textContent = `Publishing to Vimeo… ${pct}%`;
      }

      if (data.status === 'published') {
        vimeoProgressFill.style.width = '100%';
        vimeoStatusLabel.textContent = 'Published to Vimeo';
        vimeoResult.hidden = false;
        vimeoResultLink.href = data.vimeoUrl;
        vimeoResultLink.textContent = data.vimeoUrl;
        vimeoShowcaseList.innerHTML = '';
        // Reported either way now. Only failures used to show, so a thumbnail that quietly did
        // not take looked identical to one that worked - which is no help at all when the
        // complaint is that the picture on Vimeo is the wrong one.
        if (data.vimeoThumbnailError) {
          const li = document.createElement('li');
          li.className = 'showcase-failed';
          li.textContent = `Custom thumbnail failed: ${data.vimeoThumbnailError}`;
          vimeoShowcaseList.appendChild(li);
        } else if (data.vimeoThumbnailSet) {
          const li = document.createElement('li');
          li.className = data.vimeoThumbnailConfirmed ? 'showcase-ok' : 'showcase-failed';
          li.textContent = data.vimeoThumbnailConfirmed
            ? 'Custom thumbnail set from your bookend image'
            : 'Custom thumbnail uploaded, but Vimeo is still showing its own picture - check the video on Vimeo once it has finished processing.';
          vimeoShowcaseList.appendChild(li);
        }
        (data.vimeoShowcaseResults || []).forEach((r) => {
          const showcase = state.vimeoShowcases.find((s) => String(s.id) === String(r.showcaseId));
          const label = showcase ? showcase.name : r.showcaseId;
          const li = document.createElement('li');
          li.className = r.ok ? 'showcase-ok' : 'showcase-failed';
          li.textContent = r.ok ? `Added to showcase ${label}` : `Showcase ${label} failed: ${r.error}`;
          vimeoShowcaseList.appendChild(li);
        });
      }

      if (data.status === 'publish-error') {
        vimeoStatusLabel.textContent = 'Vimeo publish failed';
        vimeoError.hidden = false;
        vimeoError.textContent = data.error || 'Unknown error publishing to Vimeo.';
      }

      if (data.scStatus === 'publishing') {
        const pct = Math.round((data.scProgress || 0) * 100);
        soundcloudProgressFill.style.width = pct + '%';
        soundcloudStatusLabel.textContent = `Publishing to SoundCloud… ${pct}%`;
      }

      if (data.scStatus === 'published') {
        soundcloudProgressFill.style.width = '100%';
        soundcloudStatusLabel.textContent = 'Published to SoundCloud';
        soundcloudResult.hidden = false;
        soundcloudResultLink.href = data.scUrl;
        soundcloudResultLink.textContent = data.scUrl;
        soundcloudPlaylistList.innerHTML = '';
        (data.scPlaylistResults || []).forEach((r) => {
          const playlist = state.soundcloudPlaylists.find((p) => String(p.id) === String(r.playlistId));
          const label = playlist ? playlist.name : r.playlistId;
          const li = document.createElement('li');
          li.className = r.ok ? 'showcase-ok' : 'showcase-failed';
          li.textContent = r.ok ? `Added to playlist ${label}` : `Playlist ${label} failed: ${r.error}`;
          soundcloudPlaylistList.appendChild(li);
        });
      }

      if (data.scStatus === 'error') {
        soundcloudStatusLabel.textContent = 'SoundCloud publish failed';
        soundcloudError.hidden = false;
        soundcloudError.textContent = data.scError || 'Unknown error publishing to SoundCloud.';
      }

      // The server flags the last frame it's going to send (see streamDone in /api/progress) and
      // ends the stream right after, so that's what decides when to close and reset the form -
      // rather than re-deriving it here from the individual statuses. Both sides used to work
      // that out independently, and any disagreement (say a Vimeo token cleared mid-render, so
      // the server stops expecting a publish the client is still waiting on) left this holding a
      // stream the server had already closed - which EventSource then quietly reconnects to
      // every few seconds indefinitely, with the UI stuck on "Rendering…".
      if (data.streamDone) {
        source.close();
        // showError() has already announced a failed render (and its own notification) - don't
        // follow it with a "Render complete" that contradicts it.
        if (data.status !== 'error') {
          notifyIfHidden('Render complete', `${computeOutputName()} is done.`);
        }
        // Snapshot the video this render just used, before finishRenderCycle() below clears
        // the active editing state - Re-Edit restores from this to jump straight back into
        // trimming the same file without a re-upload. Worth doing on a failed render too: a
        // bad setting (too long a crossfade, say) is exactly when you want to jump back in
        // without re-uploading the source.
        state.lastVideoJobId = state.videoJobId;
        state.lastVideoFile = state.videoFile;
        state.lastVideoDuration = state.videoDuration;
        finishRenderCycle();
        startOverSection.hidden = false;
        reEditBtn.hidden = false;
      }
    };
    source.onerror = () => {
      source.close();
      if (progressFill.style.width !== '100%') {
        showError('Lost connection to the server while rendering. Check the server logs.');
      }
    };
  });
})();
