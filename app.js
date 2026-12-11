const cat = document.querySelector('#cat');
const kitty = cat?.querySelector('.kitty');
const caption = document.querySelector('#caption');
const install = document.querySelector('#install');
const captions = [
  '“i heard there was cake”',
  '“today’s forecast: 100% chance of cake”',
  '“i wore my fanciest hat for this”',
  '“two celebrations? double the snacks.”',
  '“official birthday meow delivered”',
];

let captionIndex = 0;
let audioContext;
let installPrompt;

function requestMicrophone() {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
    video: false,
  });
}

// Ask on the greeting page, then release the stream until the cake page opens.
if (cat && window.isSecureContext && navigator.mediaDevices?.getUserMedia) {
  requestMicrophone().then(stream => {
    stream.getTracks().forEach(track => track.stop());
  }).catch(() => {});
}

async function getAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  audioContext ??= new Audio();
  try {
    await audioContext.resume();
    return audioContext;
  } catch {
    return;
  }
}

async function play(notes, signal) {
  const context = await getAudio();
  if (!context || signal?.aborted) return;
  const output = signal ? context.createGain() : context.destination;
  if (signal) {
    output.connect(context.destination);
    signal.addEventListener('abort', () => output.disconnect(), { once: true });
  }
  const start = context.currentTime;
  for (const [frequency, endFrequency, delay, duration, type, volume] of notes) {
    const time = start + delay;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, time);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + .025);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    oscillator.connect(gain).connect(output);
    oscillator.start(time);
    oscillator.stop(time + duration);
  }
}

cat?.addEventListener('click', () => {
  captionIndex = (captionIndex + 1) % captions.length;
  caption.textContent = captions[captionIndex];
  kitty.classList.remove('bounce');
  void kitty.offsetWidth;
  kitty.classList.add('bounce');
  void play([
    [410, 675, 0, .13, 'triangle', .16],
    [675, 310, .085, .27, 'triangle', .15],
  ]);
});

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  install.hidden = false;
});

install.addEventListener('click', async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = undefined;
  install.hidden = true;
  await prompt.prompt();
});

window.addEventListener('appinstalled', () => {
  install.hidden = true;
  installPrompt = undefined;
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('Offline setup failed:', error);
  });
}
