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
const sampleSize = 96;
raster.width = raster.height = sampleSize;
const pixels = raster.getContext('2d', {willReadFrequently:true});
const emberColors = ['#d7250a','#f34b0c','#ff7d15','#ffb32b','#ffe96b'];
let particles = [];

function sampleParticles() {
  if (!pixels || !image.naturalWidth) return;
  pixels.clearRect(0,0,sampleSize,sampleSize);
  pixels.drawImage(image,0,0,sampleSize,sampleSize);
  const data = pixels.getImageData(0,0,sampleSize,sampleSize).data;
  particles = [];
  for (let row = 0; row < sampleSize; row++) {
    for (let column = 0; column < sampleSize; column++) {
      const offset = 4*(row*sampleSize+column);
      const red = data[offset], green = data[offset+1], blue = data[offset+2];
      const light = (.2126*red+.7152*green+.0722*blue)/255;
      if (data[offset+3] < 32 || light < .025) continue;
      const x = (column + Math.random()) / sampleSize - .5;
      const y = 2*(row + Math.random()) / sampleSize - 1;
      particles.push({
        x, y, light,
        depth: Math.random()*2-1,
        phase: Math.random()*Math.PI*2,
        color: emberColors[Math.min(4,Math.floor(light*4+Math.random()))],
      });
    }
  }
}

function paintArtwork(bass, mids, treble, energy, time) {
  if (!brush) return;
  const width = cloud.clientWidth, height = cloud.clientHeight;
  if (cloud.width !== width || cloud.height !== height) {
    cloud.width = width;
    cloud.height = height;
  }
  brush.clearRect(0,0,width,height);
  const sourceWidth = image.naturalWidth, sourceHeight = image.naturalHeight;
  const fit = Math.min(width/sourceWidth,height/sourceHeight)*(1+energy*.07+bass*.1);
  const artworkWidth = sourceWidth*fit, artworkHeight = sourceHeight*fit;
  const left = (width-artworkWidth)/2, top = (height-artworkHeight)/2;
  const bands = Math.min(36,sourceHeight);
  cloud.style.filter = `brightness(${1+energy*.22}) saturate(${1+treble*.55})`;
  for (let band = 0; band < bands; band++) {
    const y = band/bands;
    const sourceY = Math.floor(y*sourceHeight);
    const sourceBottom = Math.floor((band+1)*sourceHeight/bands);
    const bend = Math.sin(y*8-time*3)*mids*artworkWidth*.105;
    const ripple = Math.sin(y*27+time*5)*treble*artworkWidth*.035;
    brush.drawImage(image,0,sourceY,sourceWidth,sourceBottom-sourceY,
      left+bend+ripple,top+y*artworkHeight,artworkWidth,artworkHeight/bands+.5);
  }
  brush.globalCompositeOperation = 'lighter';
  const scale = Math.min(width*.8,height*1.22);
  const flow = time*.95;
  const yaw = .33*Math.sin(flow*.57);
  const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
  for (const {x,y,depth,phase,color,light} of particles) {
    const envelope = 1-2*Math.abs(x);
    const fold = x*8.5 + y*.85 - flow;
    const curl = Math.sin(fold);
    const lift = Math.cos(fold*1.3+flow*.7);
    const plume = Math.pow(Math.max(0,Math.cos(x*9-flow)),4);
    const scatter = Math.sin(phase+flow*5)*treble*.14;
    const sheetX = x*(1+bass*.5) + y*.17*Math.cos(fold) + scatter;
    const sheetY = curl*(.075+mids*.19) + y*(.055+plume*.17+bass*.13) + scatter;
    const sheetZ = lift*.24 + depth*(.025+treble*.1);
    const perspective = 1/(1.25 - (sheetZ*cosYaw-sheetX*sinYaw)*.72);
    const px = width/2 + scale*(sheetX*cosYaw+sheetZ*sinYaw)*perspective;
    const py = height/2 + scale*sheetY*perspective;
    const size = (.6+light*.65+treble*.65)*perspective;
    const glow = .19 + plume*.56 + energy*1.1;
    brush.globalAlpha = Math.min(.7,glow*(.28+light*.72)*(.16+envelope*.84)*.55);
    brush.fillStyle = color;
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
  const response = await fetch('./media/catalog.json');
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

  const artworkIds = Object.keys(works), trackIds = Object.keys(tracks);
  const shuffle = byId('shuffle');
  let trackDeck = [], artworkDeck = [], pendingArtwork, segmentStart;
  let showRunning = false, audioContext, analyser, samples, spectrum, tone, panner;
  let audioPlaying = false;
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
    const work = works[pendingArtwork ?? artwork.value];
    const {rate, cutoff, pan} = soundProfiles[work.group];
    player.defaultPlaybackRate = player.playbackRate = rate + rateVariation;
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
    tone.frequency.setTargetAtTime(cutoff*(.65+brightness*.9),now,.12);
    panner?.pan.setTargetAtTime(pan+warmth*.45,now,.12);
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
        reduceMotion.matches || !brush || !image.complete || !image.naturalWidth) {
      stage.classList.remove('audio-reactive');
      brush?.clearRect(0,0,cloud.width,cloud.height);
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
    stage.classList.add('audio-reactive');
    paintArtwork(
      bandLevel(35,220)*energy,
      bandLevel(220,1800)*energy,
      bandLevel(1800,7500)*energy,
      energy,
      player.currentTime,
    );
  }

  async function startRandomPair() {
    if (!trackDeck.length) trackDeck = shuffled(trackIds, track.value);
    const nextArtwork = randomArtwork(pendingArtwork ?? artwork.value);
    pendingArtwork = nextArtwork;
    segmentStart = undefined;
    audioPlaying = false;
    track.value = trackDeck.shift();
    player.src = media(tracks[track.value].file) + '#t=' + Math.floor(Math.random()*45);
    showRunning = true;
    rateVariation = (Math.random()-.5)*.08;
    applyArtworkSound();
    const work = works[nextArtwork];
    new Image().src = media(work.animated && still ? work.poster : work.file);
    shuffle.textContent = 'Shuffle again';
    status.textContent = '';
    try {
      await player.play();
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Press Play to start the selected recording.';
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
    if (showRunning && pendingArtwork) {
      segmentStart = player.currentTime;
      artwork.value = pendingArtwork;
      pendingArtwork = undefined;
      display();
    }
  });
  for (const event of ['pause','waiting','ended','error','emptied']) {
    player.addEventListener(event, () => { audioPlaying = false; });
  }
  player.addEventListener('timeupdate', advanceWithAudio);
  player.addEventListener('seeked', () => {
    if (showRunning && !pendingArtwork) segmentStart = player.currentTime;
  });
  player.addEventListener('ended', () => { if (showRunning) startRandomPair(); });
  player.addEventListener('error', () => {
    if (track.value) status.textContent = 'The selected recording could not load.';
  });

  artwork.onchange = display;
  motion.onclick = () => { still = !still; display(); };
  track.onchange = () => {
    showRunning = false;
    pendingArtwork = undefined;
    segmentStart = undefined;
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
    sampleParticles();
    if (showRunning && !pendingArtwork) applyArtworkSound(true);
    if (showRunning && !reduceMotion.matches) {
      image.animate([{opacity:.35},{opacity:1}],{duration:550,easing:'ease-out'});
    }
  };
  byId('fullscreen').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (projection.requestFullscreen) await projection.requestFullscreen();
  };
  artwork.value = randomArtwork('');
  display();
  shuffle.disabled = false;
  status.textContent = '';
}
load().catch(error => { status.textContent = error.message; });
