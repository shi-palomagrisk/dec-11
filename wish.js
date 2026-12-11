const cake = document.querySelector('#cake');
const quote = document.querySelector('#quote');
const instructions = document.querySelector('#wish-instructions');
const reset = document.querySelector('#reset');
const confetti = document.querySelector('#confetti');
let listening;
let birthdaySong;

function playBirthdaySong(signal) {
  // Pitches are MIDI note numbers. Durations are measured in beats.
  const phrases = [
    [[67,.5],[67,.5],[69,1],[67,1],[72,1],[71,2]],
    [[67,.5],[67,.5],[69,1],[67,1],[74,1],[72,2]],
    [[67,.5],[67,.5],[79,1],[76,1],[72,1],[71,1],[69,1]],
    [[77,.5],[77,.5],[76,1],[72,1],[74,1],[72,2.5]],
  ];
  const beat = .46;
  const frequency = pitch => 440 * 2 ** ((pitch - 69) / 12);
  const notes = [];
  let time = .06;
  for (const [index, phrase] of phrases.entries()) {
    const bass = frequency([48, 43, 48, 53][index]);
    notes.push([bass, bass, time + beat, .46, 'sine', .09]);
    notes.push([bass * 1.5, bass * 1.5, time + 3 * beat, .35, 'sine', .075]);
    for (const [pitch, beats] of phrase) {
      const tone = frequency(pitch);
      notes.push([tone, tone, time, beats * beat * .92, 'triangle', .14]);
      notes.push([tone * 2, tone * 2, time, .12, 'sine', .035]);
      time += beats * beat;
    }
  }
  void play(notes, signal);
}

async function playPartyPop() {
  const context = await getAudio();
  if (!context) return;
  const duration = .37;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const noise = buffer.getChannelData(0);
  for (let index = 0; index < noise.length; index += 1) noise[index] = Math.random() * 2 - 1;

  const burst = context.createBufferSource();
  burst.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = .64;
  const gain = context.createGain();
  const now = context.currentTime;
  filter.frequency.setValueAtTime(850, now);
  filter.frequency.exponentialRampToValueAtTime(2800, now + .2);
  gain.gain.setValueAtTime(.018, now);
  gain.gain.linearRampToValueAtTime(.27, now + .055);
  gain.gain.exponentialRampToValueAtTime(.008, now + .16);
  gain.gain.setValueAtTime(.36, now + .175);
  gain.gain.exponentialRampToValueAtTime(.001, now + duration);
  burst.connect(filter).connect(gain).connect(context.destination);
  burst.start(now);
}

function stopListening() {
  if (listening) {
    const { stream, source, frame, timeout } = listening;
    listening = undefined;
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    source?.disconnect();
    stream?.getTracks().forEach(track => track.stop());
  }
}

async function startListening() {
  if (listening || cake.disabled || document.hidden) return;

  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !Audio) return;

  const attempt = {};
  listening = attempt;

  try {
    const stream = await requestMicrophone();
    if (listening !== attempt) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    attempt.stream = stream;
    attempt.timeout = setTimeout(stopListening, 30_000);
    audioContext ??= new Audio();
    resumeListeningAudio();

    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    attempt.source = audioContext.createMediaStreamSource(stream);
    attempt.source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let started;
    let baseline = 0;
    let blowStarted;

    function check(now) {
      if (audioContext.state !== 'running') {
        attempt.frame = requestAnimationFrame(check);
        return;
      }
      started ??= now;
      analyser.getFloatTimeDomainData(samples);
      let energy = 0;
      let crossings = 0;
      for (let index = 0; index < samples.length; index += 1) {
        const sample = samples[index];
        energy += sample * sample;
        if (index && (sample >= 0) !== (samples[index - 1] >= 0)) crossings += 1;
      }
      const level = Math.sqrt(energy / samples.length);

      if (now - started < 350) {
        baseline = Math.max(baseline, level);
      } else {
        const crossingRate = crossings * audioContext.sampleRate / samples.length;
        const resemblesBlow = level > Math.max(.035, baseline * 2.7) && crossingRate > 300;
        blowStarted = resemblesBlow ? (blowStarted ?? now) : undefined;
        if (blowStarted !== undefined && now - blowStarted >= 160) {
          blowOutCandles();
          return;
        }
      }
      attempt.frame = requestAnimationFrame(check);
    }

    attempt.frame = requestAnimationFrame(check);
  } catch {
    if (listening === attempt) stopListening();
  }
}

function resumeListeningAudio() {
  if (listening?.stream && audioContext?.state !== 'running') {
    void audioContext.resume().catch(() => {});
  }
}

document.addEventListener('click', resumeListeningAudio);
document.addEventListener('keydown', resumeListeningAudio);

window.addEventListener('pagehide', () => {
  stopListening();
  birthdaySong?.abort();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && listening) stopListening();
});
window.addEventListener('pageshow', event => {
  if (event.persisted) void startListening();
});

function scatterConfetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#238e7e', '#ef759e', '#eab748', '#9062bc', '#f69462'];
  for (let index = 0; index < 42; index += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetto';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[index % colors.length];
    piece.style.setProperty('--time', `${1.2 + Math.random() * 1.4}s`);
    piece.style.setProperty('--drift', `${Math.random() * 210 - 105}px`);
    piece.addEventListener('animationend', () => piece.remove(), { once: true });
    confetti.append(piece);
  }
}

function blowOutCandles() {
  if (cake.disabled) return;
  stopListening();
  birthdaySong?.abort();
  cake.disabled = true;
  cake.classList.add('is-spent');
  instructions.hidden = true;
  cake.removeAttribute('aria-describedby');
  cake.setAttribute('aria-label', 'Candles blown out');
  quote.hidden = false;
  reset.textContent = 'Relight the candles';
  reset.hidden = false;
  quote.focus({ preventScroll: true });
  scatterConfetti();
  void playPartyPop();
  void play([
    [220, 56, .17, .15, 'triangle', .25],
    [390, 740, .26, .18, 'triangle', .13],
    [580, 1020, .34, .18, 'triangle', .10],
    [523, 523, .48, .36, 'triangle', .12],
    [659, 659, .48, .34, 'triangle', .09],
    [784, 784, .48, .39, 'triangle', .09],
    [1568, 1568, .57, .33, 'sine', .055],
  ]);
}

cake.addEventListener('click', blowOutCandles);

reset.addEventListener('click', () => {
  cake.classList.remove('is-spent');
  cake.disabled = false;
  cake.setAttribute('aria-label', 'Blow out the candles');
  cake.setAttribute('aria-describedby', 'wish-instructions');
  instructions.hidden = false;
  quote.hidden = true;
  reset.hidden = true;
  confetti.replaceChildren();
  cake.focus({ preventScroll: true });
  birthdaySong?.abort();
  birthdaySong = new AbortController();
  playBirthdaySong(birthdaySong.signal);
  void startListening();
});

