'use strict';
const byId = id => document.getElementById(id);
const artwork = byId('artwork'), track = byId('track'), image = byId('image');
const player = byId('player'), projection = byId('projection'), motion = byId('motion');
const referenceFilm = byId('reference-film');
const reference = byId('reference');
const gallery = byId('interactive-gallery');
referenceFilm.addEventListener('play', () => player.pause());
player.addEventListener('play', () => referenceFilm.pause());
gallery.addEventListener('toggle', () => {
  if (!gallery.open) player.pause();
});
reference.addEventListener('toggle', () => {
  if (!reference.open) referenceFilm.pause();
});
const media = file => './media/' + encodeURIComponent(file);
const status = byId('status');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let still = reduceMotion.matches;
const secondsPerArtwork = 8;
const soundProfiles = {
  Rothko: {rate:.86, cutoff:1300, pan:-.2},
  Pollock: {rate:1.12, cutoff:4200, pan:.15},
  Krasner: {rate:1.01, cutoff:2700, pan:0},
};
const cloud = byId('particles'), brush = cloud.getContext('2d');
const stage = cloud.parentElement;
const raster = document.createElement('canvas');
const sampleSize = 128;
raster.width = raster.height = sampleSize;
const pixels = raster.getContext('2d', {willReadFrequently:true});
const ribbonPalettes = {
  ember: ['#9d1405','#eb2d08','#ff5609','#ff890e','#ffc329','#ffe768'],
  ice: ['#12314c','#245c86','#4e9ac5','#8dd5e8','#d5eee3','#ffe8a2'],
  violet: ['#31115d','#6128a6','#8d51e2','#c068f5','#fc8de5','#ffdc95'],
};
let palette = ribbonPalettes.ember;
let artworkPhase = 0;
let particles = [];

function sampleParticles() {
  if (!pixels || !image.naturalWidth) return;
  pixels.clearRect(0,0,sampleSize,sampleSize);
  pixels.drawImage(image,0,0,sampleSize,sampleSize);
  const data = pixels.getImageData(0,0,sampleSize,sampleSize).data;
  particles = [];
  let warmth = 0, violet = 0;
  for (let row = 0; row < sampleSize; row++) {
    for (let column = 0; column < sampleSize; column++) {
      const offset = 4*(row*sampleSize+column);
      const red = data[offset], green = data[offset+1], blue = data[offset+2];
      if (data[offset+3] < 32) continue;
      const light = (.2126*red+.7152*green+.0722*blue)/255;
      warmth += red-blue;
      violet += Math.min(red,blue)-green;
      const x = (column + Math.random()) / sampleSize - .5;
      const y = 2*(row + Math.random()) / sampleSize - 1;
      particles.push({
        x, y, light,
        depth: Math.random()*2-1,
        phase: Math.random()*Math.PI*2,
        heat: Math.round(light*2 + Math.random()),
      });
    }
  }
  palette = violet > particles.length*6 ? ribbonPalettes.violet
    : warmth < -particles.length*5 ? ribbonPalettes.ice : ribbonPalettes.ember;
  artworkPhase = Math.random()*Math.PI*2;
}

function paintArtwork(bass, mids, treble, energy, time) {
  if (!brush) return;
  const width = cloud.clientWidth, height = cloud.clientHeight;
  if (cloud.width !== width || cloud.height !== height) {
    cloud.width = width;
    cloud.height = height;
  }
  brush.clearRect(0,0,width,height);
  brush.globalCompositeOperation = 'lighter';
  const scale = Math.min(width*.83,height*1.12);
  const flow = time*1.1;
  const yaw = .48*Math.sin(flow*.43+artworkPhase);
  const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
  const roll = .42*Math.sin(flow*.31+artworkPhase);
  const sinRoll = Math.sin(roll), cosRoll = Math.cos(roll);
  for (const {x,y,depth,phase,heat,light} of particles) {
    const envelope = 1-2*Math.abs(x);
    const fold = x*10 + y*1.25 - flow + artworkPhase;
    const ribbon = Math.sin(fold);
    const ridge = Math.pow(Math.max(0,Math.cos(x*9-flow*.79+artworkPhase)),7);
    const scatter = Math.sin(phase+flow*5)*(.009+treble*.095);
    const edge = 1-envelope;
    const sheetX = x*(1+bass*.4) + y*(.12+edge*.13)*Math.cos(fold) + scatter;
    const sheetY = ribbon*(.1+mids*.16) + y*(.034+ridge*.18+bass*.1)
      + x*edge*.26*Math.sin(fold*.6+depth*.35)
      + depth*(.025+ridge*.046) + scatter;
    const sheetZ = Math.cos(fold+flow*.37)*.27 + depth*(.028+treble*.14);
    const perspective = 1/(1.25 - (sheetZ*cosYaw-sheetX*sinYaw)*.72);
    const projectedX = sheetX*cosYaw+sheetZ*sinYaw;
    const px = width/2 + scale*(projectedX*cosRoll-sheetY*sinRoll)*perspective;
    const py = height/2 + scale*(projectedX*sinRoll+sheetY*cosRoll)*perspective;
    const size = (.52+light*.53+treble*.37)*perspective;
    const glow = .085 + ridge*.64 + energy*(.31+ridge*.3);
    brush.globalAlpha = Math.min(.75,glow*(.32+light*.68)*(.06+envelope*.94));
    brush.fillStyle = palette[Math.min(5,heat+Math.round(ridge*3))];
    brush.fillRect(px,py,size,size);
  }
  brush.globalAlpha = 1;
  brush.globalCompositeOperation = 'source-over';
}

function shuffled(source, previous) {
  const cards = [...source];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  if (cards.length > 1 && cards[0] === previous) {
    const alternate = 1 + Math.floor(Math.random() * (cards.length - 1));
    [cards[0], cards[alternate]] = [cards[alternate], cards[0]];
  }
  return cards;
}

async function load() {
  const response = await fetch('./media/catalog.json?v=2');
  if (!response.ok) throw new Error('The gallery catalog could not load.');
  const {artwork: works, tracks} = await response.json();
  const groups = new Map();
  for (const [id, work] of Object.entries(works)) {
    if (!groups.has(work.group)) {
      const group = document.createElement('optgroup');
      group.label = work.group;
      groups.set(work.group, group);
      artwork.append(group);
    }
    groups.get(work.group).append(new Option(work.label, id));
  }
  track.add(new Option('Choose a recording', ''));
  for (const [id, item] of Object.entries(tracks)) track.add(new Option(item.label, id));

  const artworkIds = Object.keys(works);
  const trackIds = Object.keys(tracks);
  const shuffle = byId('shuffle');
  let trackDeck = [], artworkDeck = [], segmentStart, pairRequest = 0;
  let showRunning = false, audioContext, analyser, samples, spectrum, tone, panner;
  let audioPlaying = false;
  let lastAudioTime, flow = 0, baseline = 0, pulse = 0;
  let rateVariation = 0;
  const colorSample = document.createElement('canvas');
  colorSample.width = colorSample.height = 16;
  const colors = colorSample.getContext('2d', {willReadFrequently:true});

  function display() {
    const work = works[artwork.value];
    image.alt = work.label;
    const next = media(work.animated && still ? work.poster : work.file);
    if (image.getAttribute('src') !== next) {
      particles = [];
      image.src = next;
    }
    motion.hidden = !work.animated;
    motion.textContent = still ? 'Play animation' : 'Show still frame';
    byId('caption').textContent = work.label;
    byId('download').href = media(work.file);
    projection.hidden = false;
  }

  function randomArtwork(previous) {
    if (!artworkDeck.length) artworkDeck = shuffled(artworkIds, previous);
    return artworkDeck.shift();
  }

  function applyArtworkSound(sampleImage = false) {
    const work = works[artwork.value];
    const {rate, cutoff, pan} = soundProfiles[work.group];
    const original = track.value === 'reference';
    player.defaultPlaybackRate = player.playbackRate = original ? 1 : rate + rateVariation;
    if (!tone) return;
    let brightness = .5, warmth = 0;
    if (sampleImage && colors && image.naturalWidth) {
      colors.drawImage(image,0,0,16,16);
      const pixels = colors.getImageData(0,0,16,16).data;
      let light = 0, temperature = 0;
      for (let i=0;i<pixels.length;i+=4) {
        const [red,green,blue] = [pixels[i],pixels[i+1],pixels[i+2]];
        light += .2126*red+.7152*green+.0722*blue;
        temperature += red-blue;
      }
      brightness = light/(256*255);
      warmth = temperature/(256*255);
    }
    const now = audioContext.currentTime;
    tone.frequency.setTargetAtTime(original ? 20000 : cutoff*(.65+brightness*.9),now,.12);
    panner?.pan.setTargetAtTime(original ? 0 : pan+warmth*.45,now,.12);
  }

  function advanceWithAudio() {
    if (showRunning && !player.paused && segmentStart !== undefined &&
        player.currentTime-segmentStart >= secondsPerArtwork) {
      startRandomPair();
    }
  }

  function reactToAudio() {
    if (!analyser) return;
    requestAnimationFrame(reactToAudio);
    advanceWithAudio();
    if (!audioPlaying || player.paused || player.seeking || player.ended ||
        player.muted || player.volume === 0 ||
        reduceMotion.matches || !brush || !particles.length) {
      stage.classList.remove('audio-reactive');
      brush?.clearRect(0,0,cloud.width,cloud.height);
      lastAudioTime = undefined;
      baseline = pulse = 0;
      return;
    }
    analyser.getFloatTimeDomainData(samples);
    analyser.getByteFrequencyData(spectrum);
    const power = samples.reduce((sum, sample) => sum + sample * sample, 0);
    const rms = Math.sqrt(power / samples.length);
    const binHz = audioContext.sampleRate/analyser.fftSize;
    const bandLevel = (low, high) => {
      const start = Math.max(1,Math.ceil(low/binHz));
      const end = Math.min(spectrum.length,Math.ceil(high/binHz));
      let sum = 0;
      for (let bin = start; bin < end; bin++) sum += spectrum[bin];
      return end > start ? sum/((end-start)*255) : 0;
    };
    const energy = Math.min(1,Math.sqrt(rms*player.volume)*2);
    const bass = bandLevel(35,220)*energy;
    const mids = bandLevel(220,1800)*energy;
    const treble = bandLevel(1800,7500)*energy;
    const audioTime = player.currentTime;
    const elapsed = Math.max(0,Math.min(.05,audioTime-(lastAudioTime ?? audioTime)));
    lastAudioTime = audioTime;
    const attack = Math.max(0,energy-baseline-.055);
    baseline += (energy-baseline)*(1-Math.exp(-elapsed*4));
    pulse = Math.max(pulse*Math.exp(-elapsed*9),Math.min(1,attack*2.4));
    flow += elapsed*(energy*1.45+bass*1.7+pulse*2.6);
    stage.classList.add('audio-reactive');
    paintArtwork(
      Math.min(1,bass+pulse*.48),
      Math.min(1,mids+pulse*.34),
      Math.min(1,treble+pulse*.19),
      Math.min(1,energy+pulse*.27),
      flow,
    );
  }

  async function startRandomPair() {
    const request = ++pairRequest;
    if (!trackDeck.length) trackDeck = shuffled(trackIds, track.value);
    artwork.value = randomArtwork(artwork.value);
    segmentStart = undefined;
    audioPlaying = false;
    flow = 0;
    lastAudioTime = undefined;
    baseline = pulse = 0;
    player.pause();
    referenceFilm.pause();
    track.value = trackDeck.shift();
    player.removeAttribute('src');
    player.load();
    showRunning = true;
    rateVariation = (Math.random()-.5)*.08;
    display();
    shuffle.textContent = 'Shuffle again';
    status.textContent = 'Preparing artwork and music…';
    try {
      await image.decode();
    } catch {
      if (request !== pairRequest) return;
      showRunning = false;
      status.textContent = 'The selected artwork could not load. Select Shuffle again to retry.';
      return;
    }
    if (request !== pairRequest || !gallery.open) return;
    if (!particles.length) sampleParticles();
    player.src = media(tracks[track.value].file) + '#t=' + Math.floor(Math.random()*45);
    applyArtworkSound(true);
    try {
      await player.play();
    } catch (error) {
      if (request === pairRequest && error.name !== 'AbortError') {
        status.textContent = 'Press Play to start the selected recording.';
      }
    }
  }

  function resumeAudio() {
    if (!audioContext && window.AudioContext) {
      audioContext = new AudioContext();
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = .55;
      samples = new Float32Array(analyser.fftSize);
      spectrum = new Uint8Array(analyser.frequencyBinCount);
      tone = audioContext.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 20000;
      panner = audioContext.createStereoPanner?.();
      audioContext.createMediaElementSource(player).connect(tone);
      if (panner) tone.connect(panner).connect(analyser);
      else tone.connect(analyser);
      analyser.connect(audioContext.destination);
      requestAnimationFrame(reactToAudio);
    }
    audioContext?.resume().catch(() => {});
  }

  shuffle.onclick = () => {
    resumeAudio();
    startRandomPair();
  };
  player.addEventListener('play', resumeAudio);
  player.addEventListener('playing', () => {
    audioPlaying = true;
    status.textContent = '';
    if (showRunning && segmentStart === undefined) {
      segmentStart = player.currentTime;
    }
  });
  for (const event of ['pause','waiting','ended','error','emptied']) {
    player.addEventListener(event, () => { audioPlaying = false; });
  }
  player.addEventListener('timeupdate', advanceWithAudio);
  player.addEventListener('seeked', () => {
    if (showRunning && segmentStart !== undefined) segmentStart = player.currentTime;
  });
  player.addEventListener('ended', () => { if (showRunning) startRandomPair(); });
  player.addEventListener('error', () => {
    if (track.value) status.textContent = 'The selected recording could not load.';
  });

  artwork.onchange = display;
  motion.onclick = () => { still = !still; display(); };
  track.onchange = () => {
    pairRequest++;
    showRunning = false;
    segmentStart = undefined;
    flow = 0;
    shuffle.textContent = 'Start random show';
    status.textContent = '';
    player.pause();
    const selected = tracks[track.value];
    if (selected) player.src = media(selected.file);
    else player.removeAttribute('src');
    player.defaultPlaybackRate = player.playbackRate = 1;
    if (tone) tone.frequency.setTargetAtTime(20000,audioContext.currentTime,.12);
    panner?.pan.setTargetAtTime(0,audioContext.currentTime,.12);
    player.load();
  };
  image.onerror = () => { status.textContent = 'The selected artwork could not load.'; };
  image.onload = () => {
    if (!particles.length) sampleParticles();
    if (showRunning && segmentStart !== undefined) applyArtworkSound(true);
  };
  byId('fullscreen').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (projection.requestFullscreen) await projection.requestFullscreen();
  };
  artwork.value = artworkIds[Math.floor(Math.random()*artworkIds.length)];
  display();
  track.value = 'reference';
  track.onchange();
  shuffle.disabled = false;
  status.textContent = '';
}
load().catch(error => { status.textContent = error.message; });
