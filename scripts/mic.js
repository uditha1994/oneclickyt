// Asks for the microphone once, for the whole extension, so the popup and side panel can use it
// (Chrome doesn't show permission prompts inside the popup). Shows a short live level as proof.
const $ = (selector) => document.querySelector(selector);
const main = $('.mic');
const show = (state, title, text) => {
  main.dataset.state = state;
  $('#title').textContent = title;
  $('#text').textContent = text;
};

async function allow() {
  $('#allow').disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    show('ok', 'Microphone ready', 'Go back to YouTube, open OneClickYT and press the mic on a transcript line. Say something now to see the level move.');
    $('#allow').textContent = 'Close this tab';
    $('#allow').disabled = false;
    $('#allow').onclick = () => window.close();
    meter(stream);
  } catch (error) {
    $('#allow').disabled = false;
    if (error?.name === 'NotFoundError') {
      show('error', 'No microphone found', 'Connect a microphone or headset, then try again.');
    } else {
      show('error', 'The microphone is blocked', 'Click the icon at the right of the address bar (or Site settings), set Microphone to Allow, then press the button again.');
    }
  }
}

function meter(stream) {
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const level = $('#level');
  const started = Date.now();
  const tick = () => {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const v of samples) sum += v * v;
    level.style.scale = String(1 + Math.min(1, Math.sqrt(sum / samples.length) / 0.1) * 0.6);
    // Stop listening after 20 seconds: this page only proves it works.
    if (Date.now() - started < 20000) requestAnimationFrame(tick);
    else {
      stream.getTracks().forEach((track) => track.stop());
      ctx.close();
      level.style.scale = '1';
    }
  };
  tick();
}

(async function init() {
  try {
    const theme = localStorage.getItem('oneclickyt-theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch { /* storage blocked */ }
  $('#allow').addEventListener('click', allow);
  try {
    const status = await navigator.permissions.query({ name: 'microphone' });
    if (status.state === 'granted') {
      show('ok', 'Microphone ready', 'OneClickYT can already use the microphone. Go back to YouTube and press the mic on a transcript line.');
      $('#allow').textContent = 'Close this tab';
      $('#allow').onclick = () => window.close();
    }
  } catch { /* no permissions API */ }
})();
