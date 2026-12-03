(() => {
  // 口令：必须与 encrypt.js 里的 PASSPHRASE 完全一致
  const PASSPHRASE = 'change-this-passphrase';

  const AUDIO_URL    = document.body.dataset.audio;     // 加密后的音频，如 1.dat
  const SUBTITLE_URL = document.body.dataset.subtitle;  // 字幕文件，如 1.txt

  const playBtn  = document.getElementById('play');
  const stopBtn  = document.getElementById('stop');
  const status   = document.getElementById('status');
  const subtitle = document.getElementById('subtitle');

  const audio = new Audio();   // 不放在 HTML 里，页面源码中看不到音频地址
  let cues = [];
  let currentIndex = -1;
  let stopping = false;

  function setStatus(text, isError = false) {
    status.textContent = text;
    status.classList.toggle('error', isError);
  }

  function setPlayingUI(isPlaying) {
    playBtn.classList.toggle('playing', isPlaying);
    playBtn.textContent = isPlaying ? '暂停' : '播放';
  }

  /* ---------- 加载并解密音频（只在内存中，得到一个 blob 地址） ---------- */
  async function loadAudio(url) {
    if (!window.crypto || !crypto.subtle) {
      throw new Error('需要通过 HTTPS（或 localhost）访问');
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error('音频文件加载失败（HTTP ' + res.status + '）');
    const buf  = new Uint8Array(await res.arrayBuffer());
    const iv   = buf.slice(0, 12);       // 前 12 字节是随机 IV
    const body = buf.slice(12);          // 其余是密文 + 16 字节认证标签

    const keyBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(PASSPHRASE));
    const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);

    let plain;
    try {
      plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, body);
    } catch (e) {
      throw new Error('解密失败，请检查 encrypt.js 与 player.js 中的口令是否一致');
    }
    return URL.createObjectURL(new Blob([plain], { type: 'audio/wav' }));
  }

  /* ---------- 字幕：每行形如 [HH:MM:SS] 文本 ---------- */
  function parseSubtitles(raw) {
    const result = [];
    const lineRe = /^\[(\d{1,2}):(\d{2}):(\d{2})\]\s*(.*)$/;
    raw.replace(/^\uFEFF/, '').split(/\r?\n/).forEach(line => {
      const m = line.trim().match(lineRe);
      if (!m) return;
      result.push({ time: (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]), text: m[4] });
    });
    return result.sort((a, b) => a.time - b.time);
  }

  async function loadSubtitles() {
    try {
      const res = await fetch(SUBTITLE_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      cues = parseSubtitles(await res.text());
    } catch (err) {
      cues = [];   // 没有字幕文件时，页面照常播放，只是不显示字幕
      console.warn('字幕未加载：', SUBTITLE_URL, err.message);
    }
  }

  function showSubtitleAt(t) {
    let idx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (cues[i].time <= t) idx = i; else break;
    }
    if (idx === currentIndex) return;
    currentIndex = idx;
    subtitle.textContent = idx >= 0 ? cues[idx].text : '';
  }

  function resetSubtitle() {
    currentIndex = -1;
    subtitle.textContent = '';
  }

  /* ---------- 按钮 ---------- */
  playBtn.addEventListener('click', async () => {
    if (!audio.paused) {            // 正在播放 -> 暂停
      audio.pause();
      return;
    }
    if (audio.ended) audio.currentTime = 0;   // 播完后再按播放：从头开始
    try {
      await audio.play();           // 暂停后再按：从暂停处继续；停止后再按：从头开始
    } catch (err) {
      setStatus('无法播放：' + err.message, true);
    }
  });

  stopBtn.addEventListener('click', () => {
    const wasPlaying = !audio.paused;
    audio.currentTime = 0;
    resetSubtitle();
    if (wasPlaying) {
      stopping = true;
      audio.pause();                // 由 pause 事件更新按钮和状态文字
    } else {
      setPlayingUI(false);
      setStatus('已停止，点击播放从头开始');
    }
  });

  /* ---------- 播放状态事件 ---------- */
  audio.addEventListener('playing', () => {
    setPlayingUI(true);
    setStatus('正在播放…');
  });

  audio.addEventListener('pause', () => {
    if (audio.ended) return;        // 播完时浏览器会先触发 pause，交给 ended 处理
    setPlayingUI(false);
    setStatus(stopping ? '已停止，点击播放从头开始' : '已暂停');
    stopping = false;
  });

  audio.addEventListener('timeupdate', () => showSubtitleAt(audio.currentTime));

  audio.addEventListener('ended', () => {
    setPlayingUI(false);
    setStatus('播放完毕');
  });

  /* ---------- 初始化 ---------- */
  (async () => {
    setStatus('加载中…');
    try {
      const [src] = await Promise.all([loadAudio(AUDIO_URL), loadSubtitles()]);
      audio.src = src;
      playBtn.disabled = false;
      stopBtn.disabled = false;
      setStatus('点击按钮播放声音');
    } catch (err) {
      setStatus(err.message, true);
    }
  })();
})();
