'use strict';

const STORAGE_KEY = 'liftlog-data-v1';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const num = value => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = Number(String(value ?? '').trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
};
const dateObj = value => {
  if (!value) return new Date();
  const d = new Date(`${value}T12:00:00`);
  return Number.isNaN(d.getTime()) ? new Date(value) : d;
};
const fmtDate = value => dateObj(value).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtShort = value => dateObj(value).toLocaleDateString('de-DE', { day: '2-digit', month: 'short' });
const fmtNum = (value, digits = 0) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(num(value));
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const defaultExercises = [
  ['Bankdrücken', 'Brust', 'Langhantel'], ['Schrägbankdrücken Kurzhantel', 'Brust', 'Kurzhantel'], ['Brustpresse', 'Brust', 'Maschine'], ['Kabel-Flys', 'Brust', 'Kabel'], ['Liegestütze', 'Brust', 'Körpergewicht'],
  ['Latziehen', 'Rücken', 'Kabel'], ['Rudern sitzend', 'Rücken', 'Kabel'], ['Langhantelrudern', 'Rücken', 'Langhantel'], ['Brustgestütztes Rudern', 'Rücken', 'Maschine'], ['Face Pulls', 'Schulter', 'Kabel'],
  ['Schulterdrücken', 'Schulter', 'Kurzhantel'], ['Seitheben', 'Schulter', 'Kurzhantel'], ['Reverse Flys', 'Schulter', 'Maschine'], ['Kniebeugen', 'Beine', 'Langhantel'], ['Beinpresse', 'Beine', 'Maschine'], ['Rumänisches Kreuzheben', 'Beine', 'Langhantel'], ['Beinbeuger', 'Beine', 'Maschine'], ['Beinstrecker', 'Beine', 'Maschine'], ['Wadenheben', 'Beine', 'Maschine'], ['Bizepscurls', 'Bizeps', 'Kurzhantel'], ['Hammercurls', 'Bizeps', 'Kurzhantel'], ['Trizepsdrücken', 'Trizeps', 'Kabel'], ['Überkopf-Trizepsstrecken', 'Trizeps', 'Kabel'], ['Plank', 'Core', 'Körpergewicht']
].map(([name, muscle, equipment]) => ({ id: uid(), name, muscle, equipment, custom: false }));

function starterPlans(exercises) {
  const ids = names => names.map(name => exercises.find(e => e.name === name)?.id).filter(Boolean);
  return [
    { id: uid(), name: 'Push', note: 'Brust · Schulter · Trizeps', exercises: ids(['Bankdrücken', 'Schrägbankdrücken Kurzhantel', 'Seitheben', 'Trizepsdrücken']) },
    { id: uid(), name: 'Pull', note: 'Rücken · Bizeps', exercises: ids(['Latziehen', 'Rudern sitzend', 'Face Pulls', 'Bizepscurls']) },
    { id: uid(), name: 'Legs', note: 'Beine · Core', exercises: ids(['Kniebeugen', 'Rumänisches Kreuzheben', 'Beinbeuger', 'Wadenheben']) },
    { id: uid(), name: 'Upper', note: 'Oberkörper · gemischte Schwerpunkte', exercises: ids(['Bankdrücken', 'Latziehen', 'Schrägbankdrücken Kurzhantel', 'Rudern sitzend', 'Seitheben', 'Hammercurls']) }
  ];
}

function freshState() {
  const exercises = defaultExercises;
  return {
    version: 1,
    exercises,
    plans: starterPlans(exercises),
    workouts: [],
    weights: [],
    nutrition: [],
    activeWorkout: null,
    goals: { weight: 60, calories: 2900, protein: 120 }
  };
}
function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (parsed && parsed.version === 1) return { ...freshState(), ...parsed };
  } catch (error) { console.warn('LiftLog: lokale Daten konnten nicht gelesen werden.', error); }
  return freshState();
}
let state = loadState();
let currentView = 'dashboard';
let pendingImportType = null;
let toastTimer = null;
let restInterval = null;
let restRemaining = 0;

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (error) { toast('Speicher voll – bitte Backup exportieren.'); console.error(error); }
}
function toast(message) {
  const node = $('#toast'); node.textContent = message; node.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('show'), 2600);
}
function gotoView(view) {
  currentView = view;
  $$('.view').forEach(node => node.classList.toggle('active', node.id === `view-${view}`));
  $$('[data-view]').forEach(node => node.classList.toggle('active', node.dataset.view === view));
  const names = { dashboard: 'Dashboard', training: 'Training', history: 'Verlauf', weight: 'Körpergewicht', nutrition: 'Ernährung', settings: 'Einstellungen' };
  $('#top-heading').textContent = names[view] || 'LiftLog';
  $('#top-date').textContent = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long' }).toUpperCase();
  if (view === 'dashboard') renderDashboard();
  if (view === 'training') renderTraining();
  if (view === 'history') renderHistory();
  if (view === 'weight') renderWeight();
  if (view === 'nutrition') renderNutrition();
  if (view === 'settings') renderSettings();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function openModal(title, html, onReady) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = html;
  $('#modal-backdrop').hidden = false;
  document.body.style.overflow = 'hidden';
  if (onReady) onReady($('#modal-body'));
}
function closeModal() { $('#modal-backdrop').hidden = true; $('#modal-body').innerHTML = ''; document.body.style.overflow = ''; }
function field(label, name, value = '', type = 'text', attrs = '') {
  return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
}
function emptyState(title, text, icon = '＋') {
  return `<div class="empty-state"><div class="empty-icon">${icon}</div><strong>${title}</strong>${text}</div>`;
}
function workoutVolume(workout) {
  return (workout.exercises || []).reduce((total, ex) => total + (ex.sets || []).reduce((sum, set) => sum + (set.done === false ? 0 : num(set.weight) * num(set.reps)), 0), 0);
}
function exerciseSets(exercise) { return (exercise.sets || []).filter(set => set.done !== false && (num(set.weight) > 0 || num(set.reps) > 0)); }
function allSetsForExercise(name) {
  return state.workouts.flatMap(workout => (workout.exercises || []).filter(ex => ex.name === name).flatMap(ex => exerciseSets(ex).map(set => ({ ...set, date: workout.date }))));
}
function latestWeight() { return [...state.weights].sort((a, b) => a.date.localeCompare(b.date)).at(-1); }
function sortedWeights() { return [...state.weights].sort((a, b) => a.date.localeCompare(b.date)); }
function sortedWorkouts() { return [...state.workouts].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || '')); }
function weekStart(date = new Date()) { const d = new Date(date); d.setHours(0,0,0,0); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); return d; }
function workoutsInLastDays(days) { const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - days); return state.workouts.filter(w => dateObj(w.date) >= cutoff); }
function maxLiftRecords() {
  const records = {};
  state.workouts.forEach(workout => (workout.exercises || []).forEach(ex => exerciseSets(ex).forEach(set => {
    const weight = num(set.weight), reps = num(set.reps); if (weight <= 0) return;
    if (!records[ex.name] || weight > records[ex.name].weight || (weight === records[ex.name].weight && reps > records[ex.name].reps)) records[ex.name] = { weight, reps, date: workout.date };
  })));
  return Object.entries(records).sort((a,b) => b[1].weight - a[1].weight);
}
function renderStat(label, value, foot, icon) {
  return `<article class="stat-card"><div class="stat-top"><span class="stat-label">${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-foot">${foot || ''}</div></article>`;
}

// Small, dependency-free SVG charts: they work offline and resize with the layout.
function lineChart(data, options = {}) {
  const { height = 205, valueLabel = '', color = '#c4f36b', showTrend = false, empty = 'Noch nicht genügend Daten für einen Verlauf.' } = options;
  if (!data || data.length === 0) return emptyState('Noch keine Daten', empty, '⌁');
  const values = data.map(d => num(d.value));
  const minVal = Math.min(...values), maxVal = Math.max(...values);
  const spread = Math.max(maxVal - minVal, Math.max(Math.abs(maxVal) * .04, 1));
  const low = Math.max(0, minVal - spread * .2), high = maxVal + spread * .2;
  const width = 620, h = height, pad = { l: 42, r: 12, t: 15, b: 30 }, plotW = width-pad.l-pad.r, plotH = h-pad.t-pad.b;
  const x = i => pad.l + (data.length === 1 ? plotW/2 : i*plotW/(data.length-1));
  const y = v => pad.t + (high-v)/(high-low)*plotH;
  const points = data.map((d,i)=>`${x(i)},${y(num(d.value))}`).join(' ');
  const grid = [0,1,2,3].map(i=>{const val=low+(high-low)*i/3, yy=y(val);return `<line x1="${pad.l}" y1="${yy}" x2="${width-pad.r}" y2="${yy}" stroke="#2b3931" stroke-width="1"/><text x="${pad.l-8}" y="${yy+3}" text-anchor="end" fill="#718077" font-size="9">${fmtNum(val, valueLabel === 'kg' ? 1 : 0)}</text>`}).join('');
  const labels = data.map((d,i)=> (i===0 || i===data.length-1 || (data.length>5 && i===Math.floor((data.length-1)/2))) ? `<text x="${x(i)}" y="${h-7}" text-anchor="middle" fill="#718077" font-size="9">${esc(d.label)}</text>` : '').join('');
  let trend = '';
  if (showTrend && data.length > 2) {
    const windowSize = Math.min(7, data.length);
    const smoothed = data.map((d,i) => {const arr=data.slice(Math.max(0,i-windowSize+1),i+1).map(a=>num(a.value));return {x:x(i),y:y(arr.reduce((a,b)=>a+b,0)/arr.length)}});
    trend = `<polyline points="${smoothed.map(p=>`${p.x},${p.y}`).join(' ')}" fill="none" stroke="#6bd6c3" stroke-width="2" stroke-dasharray="5 5" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 ${width} ${h}" role="img" aria-label="Liniendiagramm">${grid}<polyline points="${points}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${trend}${data.map((d,i)=>`<circle cx="${x(i)}" cy="${y(num(d.value))}" r="4" fill="${color}" stroke="#17201b" stroke-width="2"><title>${esc(d.fullLabel || d.label)}: ${fmtNum(d.value,1)} ${valueLabel}</title></circle>`).join('')}${labels}</svg>`;
}
function barChart(data, options = {}) {
  const { height = 160, color = '#c4f36b', suffix = '', empty = 'Hier erscheinen deine Werte, sobald du Daten erfasst hast.' } = options;
  if (!data || !data.length) return emptyState('Noch keine Daten', empty, '▥');
  const width=620,h=height,pad={l:34,r:8,t:12,b:27},plotW=width-pad.l-pad.r,plotH=h-pad.t-pad.b,max=Math.max(...data.map(d=>num(d.value)),1)*1.15;
  const step=plotW/data.length, bw=Math.min(34,step*.55);
  const grid=[0,1,2,3].map(i=>{const v=max*i/3,yy=pad.t+plotH-v/max*plotH;return `<line x1="${pad.l}" y1="${yy}" x2="${width-pad.r}" y2="${yy}" stroke="#2b3931"/><text x="${pad.l-7}" y="${yy+3}" text-anchor="end" fill="#718077" font-size="9">${fmtNum(v)}</text>`}).join('');
  return `<svg viewBox="0 0 ${width} ${h}" role="img" aria-label="Balkendiagramm">${grid}${data.map((d,i)=>{const bh=num(d.value)/max*plotH,xx=pad.l+i*step+(step-bw)/2,yy=pad.t+plotH-bh;return `<rect x="${xx}" y="${yy}" width="${bw}" height="${bh}" rx="5" fill="${color}" opacity=".9"><title>${esc(d.fullLabel || d.label)}: ${fmtNum(d.value)} ${suffix}</title></rect><text x="${xx+bw/2}" y="${h-7}" text-anchor="middle" fill="#718077" font-size="9">${esc(d.label)}</text>`}).join('')}</svg>`;
}
function renderDashboard() {
  const recent = workoutsInLastDays(30); const weekVolume = workoutsInLastDays(7).reduce((s,w)=>s+workoutVolume(w),0);
  const last = sortedWorkouts()[0]; const latest = latestWeight(); const nutrition = state.nutrition.find(n=>n.date===today());
  const thisMonth = state.workouts.filter(w=>w.date.slice(0,7)===today().slice(0,7)).length;
  $('#dashboard-stats').innerHTML = [
    renderStat('KÖRPERGEWICHT', latest?`${fmtNum(latest.weight,1)} <small>kg</small>`:'–', latest?`Zuletzt ${fmtDate(latest.date)}`:'Noch kein Wert erfasst','⌁'),
    renderStat('WORKOUTS · 30 TAGE', recent.length, `${thisMonth} Einheiten in diesem Monat`,'▣'),
    renderStat('WOCHENVOLUMEN', `${fmtNum(weekVolume/1000,1)}k <small>kg</small>`, 'Gewicht × Wiederholungen · 7 Tage','↗'),
    renderStat('KALORIEN HEUTE', nutrition?fmtNum(nutrition.calories):'–', nutrition?`Ziel: ${fmtNum(state.goals.calories)} kcal`:'Noch nicht eingetragen','◉')
  ].join('');
  const weights=sortedWeights().slice(-30).map(w=>({label:fmtShort(w.date),fullLabel:fmtDate(w.date),value:w.weight}));
  $('#dashboard-weight-chart').innerHTML=lineChart(weights,{height:190,valueLabel:'kg',showTrend:true,empty:'Importiere deine Beurer-Messwerte oder trage dein Gewicht manuell ein.'});
  $('#weight-summary').innerHTML=latest?`<strong>${fmtNum(latest.weight,1)} kg</strong>Letzte Messung · ${state.weights.length} Einträge`:'Noch keine Gewichtsdaten';
  $('#dashboard-nutrition').innerHTML=nutrition?nutritionCard(nutrition):emptyState('Noch kein Ernährungseintrag','Trage deine Tageswerte ein oder importiere einen MyFitnessPal-Export.','◉');
  const days=[]; for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const iso=d.toISOString().slice(0,10);days.push({label:d.toLocaleDateString('de-DE',{weekday:'short'}),fullLabel:fmtDate(iso),value:state.workouts.filter(w=>w.date===iso).reduce((s,w)=>s+workoutVolume(w),0)});}
  $('#dashboard-volume-chart').innerHTML=barChart(days,{height:150,suffix:'kg'});
  $('#dashboard-last-workout').innerHTML=last?`<div class="history-row" style="border:0"><div class="history-date"><strong>${dateObj(last.date).getDate()}</strong><small>${dateObj(last.date).toLocaleDateString('de-DE',{month:'short'})}</small></div><div class="history-info"><strong>${esc(last.name||'Workout')}</strong><small>${(last.exercises||[]).length} Übungen · ${fmtNum(last.duration||0,0)} min</small></div><div class="history-volume">${fmtNum(workoutVolume(last))}<small>kg Volumen</small></div></div>`:emptyState('Noch kein Workout','Deine erste Einheit erscheint hier.','▣');
  const prs=maxLiftRecords().slice(0,4);
  $('#dashboard-prs').innerHTML=prs.length?prs.map(([name,rec])=>`<div class="pr-row"><div><div class="pr-name">${esc(name)}</div><div class="pr-meta">${fmtDate(rec.date)} · ${rec.reps} Wiederholungen</div></div><div class="pr-value">${fmtNum(rec.weight,1)} kg</div><span class="tag">BESTWERT</span></div>`).join(''):emptyState('Noch keine Bestleistungen','Tracke deine Sätze – deine stärksten Leistungen werden automatisch angezeigt.','✦');
}
function nutritionCard(n) {
  const goal=Math.max(1,num(state.goals.calories)); const pct=Math.min(100,n.calories/goal*100);
  return `<div class="nutrition-overview"><div class="calorie-line"><div><strong>${fmtNum(n.calories)}</strong><span class="muted"> / ${fmtNum(goal)} kcal</span></div><span class="positive">${fmtNum(pct)}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><div class="macro-mini"><div><strong>${fmtNum(n.protein)} g</strong><span>Protein</span></div><div><strong>${fmtNum(n.carbs)} g</strong><span>Kohlenhydrate</span></div><div><strong>${fmtNum(n.fat)} g</strong><span>Fett</span></div></div></div>`;
}
function renderTraining() {
  renderActiveWorkout();
  $('#plan-list').innerHTML=state.plans.length?state.plans.map(plan=>`<article class="plan-card"><h4>${esc(plan.name)}</h4><div class="plan-meta">${esc(plan.note||'Eigener Trainingsplan')} · ${plan.exercises.length} Übungen</div><div class="plan-exercises">${plan.exercises.slice(0,5).map(id=>{const e=state.exercises.find(x=>x.id===id);return e?`<span class="exercise-chip">${esc(e.name)}</span>`:''}).join('')}${plan.exercises.length>5?`<span class="exercise-chip">+${plan.exercises.length-5}</span>`:''}</div><div class="plan-actions"><button class="primary-btn" data-start-plan="${plan.id}">Starten</button><button class="secondary-btn" data-edit-plan="${plan.id}">Bearbeiten</button><button class="secondary-btn" data-delete-plan="${plan.id}" aria-label="Plan löschen">×</button></div></article>`).join(''):emptyState('Noch keine Trainingspläne','Erstelle deinen ersten Plan und füge deine Übungen hinzu.','▣');
  renderExerciseLibrary();
}
function renderExerciseLibrary() {
  const query=($('#exercise-search')?.value||'').toLocaleLowerCase('de');
  const list=state.exercises.filter(e=>`${e.name} ${e.muscle} ${e.equipment}`.toLocaleLowerCase('de').includes(query));
  $('#exercise-count').textContent=`${list.length} Übungen`;
  $('#exercise-library').innerHTML=list.length?list.map(e=>`<div class="exercise-item"><div><strong>${esc(e.name)}</strong><small>${esc(e.muscle)} · ${esc(e.equipment||'Freie Übung')}</small></div><button data-add-exercise-to-active="${e.id}" ${state.activeWorkout?'':'disabled title="Starte zuerst ein Workout"'}>Zum Workout +</button></div>`).join(''):emptyState('Keine Treffer','Versuche einen anderen Suchbegriff.','⌕');
}
function createWorkoutFromPlan(plan) {
  if(state.activeWorkout){toast('Du hast bereits ein aktives Workout.');return;}
  const exercises=(plan?.exercises||[]).map(id=>state.exercises.find(e=>e.id===id)).filter(Boolean).map(e=>{const count=Math.max(1,Math.min(15,Math.round(num(e.defaultSets)||3)));return {exerciseId:e.id,name:e.name,muscle:e.muscle,sets:Array.from({length:count},()=>({weight:num(e.defaultWeight)>0?String(e.defaultWeight):'',reps:num(e.defaultReps)>0?String(e.defaultReps):'',done:false}))};});
  state.activeWorkout={id:uid(),name:plan?.name||'Freies Workout',date:today(),startedAt:Date.now(),exercises};saveState();renderTraining();toast('Workout gestartet – let’s go!');
}
function showStartWorkoutModal() {
  if(state.activeWorkout){gotoView('training');toast('Dein aktives Workout ist geöffnet.');return;}
  openModal('Workout starten',`<form class="modal-form" id="start-form"><label>Trainingsplan<select name="plan"><option value="">Freies Workout</option>${state.plans.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label><label>Name der Einheit<input name="name" placeholder="z. B. Push A"></label><div class="modal-actions"><button type="button" class="secondary-btn" data-cancel>Abbrechen</button><button class="primary-btn">Workout starten</button></div></form>`,body=>{
    const form=$('#start-form',body);form.addEventListener('submit',e=>{e.preventDefault();const fd=new FormData(form);const plan=state.plans.find(p=>p.id===fd.get('plan'));createWorkoutFromPlan(plan||{name:fd.get('name')||'Freies Workout',exercises:[]});closeModal();gotoView('training');});
  });
}
function renderActiveWorkout() {
  const host=$('#active-workout-container');
  if(!state.activeWorkout){host.innerHTML=`<div class="panel active-workout">${emptyState('Bereit für dein nächstes Workout?','Starte einen Plan oder beginne eine freie Einheit.','▣')}<div style="text-align:center"><button class="primary-btn" id="empty-start">＋ Workout starten</button></div></div>`;$('#empty-start').addEventListener('click',showStartWorkoutModal);return;}
  const w=state.activeWorkout; const elapsed=Math.max(0,Math.floor((Date.now()-(w.startedAt||Date.now()))/60000));
  host.innerHTML=`<article class="panel active-workout"><div class="active-workout-title"><div><span class="live-badge">LIVE · WORKOUT AKTIV</span><h3 style="font-size:19px;margin-top:8px">${esc(w.name)}</h3><div class="muted small">Gestartet ${fmtDate(w.date)} · ${elapsed} min bisher</div></div><span class="rest-clock" id="rest-clock" hidden>01:30</span></div>
    <div id="active-exercises">${w.exercises.map((ex,ei)=>renderWorkoutExercise(ex,ei)).join('')}</div>
    <div class="exercise-select-row"><select id="add-workout-exercise"><option value="">Übung hinzufügen …</option>${state.exercises.map(e=>`<option value="${e.id}">${esc(e.name)} · ${esc(e.muscle)}</option>`).join('')}</select><button class="secondary-btn" id="add-workout-exercise-btn">＋ Hinzufügen</button></div>
    <div class="workout-controls"><button class="secondary-btn" id="rest-60">Pause 60 s</button><button class="secondary-btn" id="rest-90">Pause 90 s</button><button class="secondary-btn" id="rest-120">Pause 120 s</button></div>
    <div class="workout-bottom"><div><div class="muted small">Bisheriges Volumen</div><strong style="font:600 19px 'Space Grotesk'" id="active-volume">${fmtNum(workoutVolume(w))} kg</strong></div><button class="primary-btn" id="finish-workout">Workout beenden ✓</button></div></article>`;
  $$('#active-exercises .set-grid input').forEach(input=>input.addEventListener('change',captureActiveInputs));
  $$('#active-exercises .set-check').forEach(input=>input.addEventListener('change',()=>{captureActiveInputs();const exIndex=Number(input.dataset.ei),setIndex=Number(input.dataset.si);const set=state.activeWorkout.exercises[exIndex].sets[setIndex];if(input.checked)startRest(90);renderActiveWorkout();}));
  $$('#active-exercises [data-add-set]').forEach(btn=>btn.addEventListener('click',()=>{captureActiveInputs();const i=Number(btn.dataset.addSet);state.activeWorkout.exercises[i].sets.push({weight:'',reps:'',done:false});saveState();renderActiveWorkout();}));
  $$('#active-exercises [data-remove-exercise]').forEach(btn=>btn.addEventListener('click',()=>{captureActiveInputs();state.activeWorkout.exercises.splice(Number(btn.dataset.removeExercise),1);saveState();renderActiveWorkout();}));
  $('#add-workout-exercise-btn').addEventListener('click',()=>{captureActiveInputs();const id=$('#add-workout-exercise').value;if(!id)return;addExerciseToActive(id);});
  $('#finish-workout').addEventListener('click',finishWorkout);
  $('#rest-60').addEventListener('click',()=>startRest(60));$('#rest-90').addEventListener('click',()=>startRest(90));$('#rest-120').addEventListener('click',()=>startRest(120));
  if(restRemaining>0)updateRestClock();
}
function renderWorkoutExercise(ex,ei) {
  return `<div class="workout-exercise"><div class="workout-ex-head"><strong>${esc(ex.name)}</strong><button class="text-btn" data-remove-exercise="${ei}">Entfernen ×</button></div><div class="set-grid"><div class="set-head">SATZ</div><div class="set-head">GEWICHT · KG</div><div class="set-head">WIEDERH.</div><div class="set-head">ERLEDIGT</div><div></div>${ex.sets.map((set,si)=>`<div class="set-number">${si+1}</div><input type="number" min="0" step="0.5" placeholder="kg" value="${esc(set.weight)}" data-ei="${ei}" data-si="${si}" data-field="weight"><input type="number" min="0" step="1" placeholder="Wdh." value="${esc(set.reps)}" data-ei="${ei}" data-si="${si}" data-field="reps"><input type="checkbox" class="set-check" ${set.done?'checked':''} data-ei="${ei}" data-si="${si}" aria-label="Satz ${si+1} erledigt"><span></span>`).join('')}</div><button class="text-btn" data-add-set="${ei}">＋ Satz hinzufügen</button></div>`;
}
function captureActiveInputs() {
  if(!state.activeWorkout)return;
  $$('#active-exercises input[data-field]').forEach(input=>{const ex=state.activeWorkout.exercises[Number(input.dataset.ei)];const set=ex?.sets[Number(input.dataset.si)];if(set)set[input.dataset.field]=input.value;});
  $$('#active-exercises .set-check').forEach(input=>{const set=state.activeWorkout.exercises[Number(input.dataset.ei)]?.sets[Number(input.dataset.si)];if(set)set.done=input.checked;});
  saveState(); const volume=workoutVolume(state.activeWorkout); const target=$('#active-volume');if(target)target.textContent=`${fmtNum(volume)} kg`;
}
function addExerciseToActive(id) {
  const exercise=state.exercises.find(e=>e.id===id);if(!exercise||!state.activeWorkout)return;
  if(state.activeWorkout.exercises.some(e=>e.exerciseId===id)){toast('Diese Übung ist bereits im Workout.');return;}
  state.activeWorkout.exercises.push({exerciseId:id,name:exercise.name,muscle:exercise.muscle,sets:[{weight:'',reps:'',done:false},{weight:'',reps:'',done:false},{weight:'',reps:'',done:false}]});saveState();renderActiveWorkout();renderExerciseLibrary();
}
function startRest(seconds) {
  clearInterval(restInterval);restRemaining=seconds;updateRestClock();
  restInterval=setInterval(()=>{restRemaining--;updateRestClock();if(restRemaining<=0){clearInterval(restInterval);restInterval=null;toast('Pause vorbei – nächster Satz!');}},1000);
}
function updateRestClock() { const clock=$('#rest-clock');if(!clock)return;clock.hidden=false;const m=String(Math.floor(restRemaining/60)).padStart(2,'0'),s=String(restRemaining%60).padStart(2,'0');clock.textContent=`${m}:${s}`; }
function finishWorkout() {
  captureActiveInputs(); const w=state.activeWorkout;
  if(!w.exercises.length){if(!confirm('Diese Einheit enthält noch keine Übungen. Trotzdem speichern?'))return;}
  const finished={...w,finishedAt:Date.now(),duration:Math.max(1,Math.round((Date.now()-(w.startedAt||Date.now()))/60000)),exercises:w.exercises.map(ex=>({...ex,sets:ex.sets.map(s=>({...s,weight:num(s.weight),reps:num(s.reps)}))}))};
  state.workouts.push(finished);state.activeWorkout=null;clearInterval(restInterval);restRemaining=0;saveState();renderTraining();toast('Workout gespeichert – starke Einheit!');
}
function showPlanModal(plan = null) {
  const editing=!!plan;const selected=new Set(plan?.exercises||[]);
  openModal(editing?'Trainingsplan bearbeiten':'Trainingsplan erstellen',`<form class="modal-form" id="plan-form">${field('Name des Plans','name',plan?.name||'')}${field('Notiz / Fokus','note',plan?.note||'')}
    <div class="field-label">Übungen auswählen</div><div class="plan-exercise-choices">${state.exercises.map(e=>`<label class="choice-row"><input type="checkbox" name="exercises" value="${e.id}" ${selected.has(e.id)?'checked':''}><span><strong>${esc(e.name)}</strong><small>${esc(e.muscle)} · ${esc(e.equipment)}</small></span></label>`).join('')}</div>
    <div class="modal-actions"><button type="button" class="secondary-btn" data-cancel>Abbrechen</button><button class="primary-btn">${editing?'Änderungen speichern':'Plan erstellen'}</button></div></form>`,body=>{
      const form=$('#plan-form',body);form.addEventListener('submit',e=>{e.preventDefault();const fd=new FormData(form);const data={name:String(fd.get('name')||'Neuer Plan').trim(),note:String(fd.get('note')||'').trim(),exercises:fd.getAll('exercises')};if(!data.name){toast('Bitte gib einen Plannamen ein.');return;}if(editing)Object.assign(plan,data);else state.plans.push({id:uid(),...data});saveState();closeModal();renderTraining();toast(editing?'Plan aktualisiert.':'Trainingsplan erstellt.');});
    });
}
function showAddExerciseModal() {
  openModal('Übung hinzufügen',`<form class="modal-form" id="exercise-form">${field('Übungsname','name','')}
    <div class="field-row"><label>Muskelgruppe<select name="muscle">${['Brust','Rücken','Schulter','Bizeps','Trizeps','Beine','Core','Ganzkörper','Cardio','Sonstiges'].map(x=>`<option>${x}</option>`).join('')}</select></label><label>Equipment<input name="equipment" placeholder="z. B. Maschine"></label></div>
    <div class="modal-actions"><button type="button" class="secondary-btn" data-cancel>Abbrechen</button><button class="primary-btn">Übung speichern</button></div></form>`,body=>$('#exercise-form',body).addEventListener('submit',e=>{e.preventDefault();const fd=new FormData(e.currentTarget);const name=String(fd.get('name')||'').trim();if(!name){toast('Bitte gib einen Übungsnamen ein.');return;}if(state.exercises.some(x=>x.name.toLowerCase()===name.toLowerCase())){toast('Diese Übung gibt es bereits.');return;}state.exercises.push({id:uid(),name,muscle:fd.get('muscle'),equipment:fd.get('equipment')||'Eigenes Equipment',custom:true});saveState();closeModal();renderTraining();toast('Übung hinzugefügt.');}));
}
function showWeightModal() {
  openModal('Gewicht eintragen',`<form class="modal-form" id="weight-form"><div class="field-row">${field('Datum','date',today(),'date')}${field('Gewicht (kg)','weight',latestWeight()?.weight||'','number','step="0.1" min="1" max="500" required')}</div><label>Notiz (optional)<input name="note" placeholder="z. B. morgens, nüchtern"></label><div class="modal-actions"><button type="button" class="secondary-btn" data-cancel>Abbrechen</button><button class="primary-btn">Speichern</button></div></form>`,body=>$('#weight-form',body).addEventListener('submit',e=>{e.preventDefault();const fd=new FormData(e.currentTarget);const weight=num(fd.get('weight'));if(weight<=0){toast('Bitte gib ein gültiges Gewicht ein.');return;}upsertWeight({date:fd.get('date'),weight,note:fd.get('note')||''});saveState();closeModal();renderCurrent();toast('Gewicht gespeichert.');}));
}
function upsertWeight(entry) {
  const entryTime=String(entry.time||'');
  let existing=state.weights.find(w=>w.date===entry.date && String(w.time||'')===entryTime);
  // Migrate an older same-day imported Beurer row (which had no time field) on first re-import.
  if(!existing && entryTime && /beurer/i.test(String(entry.source||''))) {
    existing=state.weights.find(w=>w.date===entry.date && !w.time && /beurer/i.test(String(w.source||'')));
  }
  if(existing) Object.assign(existing,entry);
  else state.weights.push({id:uid(),...entry});
  state.weights.sort((a,b)=>a.date.localeCompare(b.date)||String(a.time||'').localeCompare(String(b.time||'')));
}
function showNutritionModal(date = today()) {
  const existing=state.nutrition.find(n=>n.date===date)||{calories:'',protein:'',carbs:'',fat:''};
  openModal('Ernährung eintragen',`<form class="modal-form" id="nutrition-form"><label>Datum<input name="date" type="date" value="${date}" required></label><div class="field-row">${field('Kalorien (kcal)','calories',existing.calories,'number','min="0" step="1" required')}${field('Protein (g)','protein',existing.protein,'number','min="0" step="0.1"')}</div><div class="field-row">${field('Kohlenhydrate (g)','carbs',existing.carbs,'number','min="0" step="0.1"')}${field('Fett (g)','fat',existing.fat,'number','min="0" step="0.1"')}</div><div class="modal-actions"><button type="button" class="secondary-btn" data-cancel>Abbrechen</button><button class="primary-btn">Tageswerte speichern</button></div></form>`,body=>$('#nutrition-form',body).addEventListener('submit',e=>{e.preventDefault();const fd=new FormData(e.currentTarget);upsertNutrition({date:fd.get('date'),calories:num(fd.get('calories')),protein:num(fd.get('protein')),carbs:num(fd.get('carbs')),fat:num(fd.get('fat')),source:'Manuell'});saveState();closeModal();renderCurrent();toast('Ernährung gespeichert.');}));
}
function upsertNutrition(entry) { const old=state.nutrition.find(n=>n.date===entry.date);if(old)Object.assign(old,entry);else state.nutrition.push({id:uid(),...entry});state.nutrition.sort((a,b)=>a.date.localeCompare(b.date)); }
function renderHistory() {
  const workouts=sortedWorkouts();const last30=workoutsInLastDays(30);const volume=last30.reduce((s,w)=>s+workoutVolume(w),0);const totalSets=workouts.reduce((s,w)=>s+(w.exercises||[]).reduce((a,e)=>a+exerciseSets(e).length,0),0);
  $('#history-total').textContent=`${workouts.length} Einheiten`;
  $('#history-stats').innerHTML=[renderStat('WORKOUTS GESAMT',workouts.length,'Seit Beginn erfasst','▣'),renderStat('LETZTE 30 TAGE',last30.length,'Trainingsfrequenz','◷'),renderStat('VOLUMEN · 30 TAGE',`${fmtNum(volume/1000,1)}k kg`,'Gewicht × Wiederholungen','↗'),renderStat('SÄTZE GESAMT',totalSets,'Abgehakte / dokumentierte Sätze','✓')].join('');
  const filter=$('#history-filter')?.value||'all';const visible=filter==='all'?workouts:workouts.filter(w=>dateObj(w.date)>=new Date(Date.now()-Number(filter)*86400000));
  $('#history-list').innerHTML=visible.length?visible.map(w=>`<div class="history-row"><div class="history-date"><strong>${dateObj(w.date).getDate()}</strong><small>${dateObj(w.date).toLocaleDateString('de-DE',{month:'short'})}</small></div><div class="history-info"><strong>${esc(w.name||'Workout')}</strong><small>${(w.exercises||[]).length} Übungen · ${(w.exercises||[]).reduce((s,e)=>s+exerciseSets(e).length,0)} Sätze · ${w.duration?`${w.duration} min`:'Dauer n. a.'}</small></div><div class="history-volume">${fmtNum(workoutVolume(w))}<small>kg Volumen</small></div><button data-delete-workout="${w.id}" aria-label="Workout löschen">×</button></div>`).join(''):emptyState('Noch keine Workouts','Starte dein erstes Workout oder importiere einen MyGymTrack-Export.','▣');
  const select=$('#progress-exercise');const names=[...new Set(state.workouts.flatMap(w=>(w.exercises||[]).map(e=>e.name)))].sort();const current=select.value;
  select.innerHTML=names.length?names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join(''):'<option value="">Noch keine Übungen</option>';
  if(names.includes(current))select.value=current;
  renderExerciseProgress();
}
function renderExerciseProgress() {
  const name=$('#progress-exercise')?.value;const series=state.workouts.filter(w=>(w.exercises||[]).some(e=>e.name===name)).sort((a,b)=>a.date.localeCompare(b.date)).map(w=>{const sets=(w.exercises.find(e=>e.name===name)?.sets||[]).filter(s=>s.done!==false&&num(s.weight)>0);return {label:fmtShort(w.date),fullLabel:fmtDate(w.date),value:sets.length?Math.max(...sets.map(s=>num(s.weight))):0};}).filter(d=>d.value>0);
  $('#exercise-progress-chart').innerHTML=lineChart(series,{height:220,valueLabel:'kg',color:'#6bd6c3',empty:'Wähle eine Übung und tracke sie in mehreren Einheiten, um deine Gewichtsprogression zu sehen.'});
  if(series.length){const first=series[0].value,last=series.at(-1).value;$('#exercise-progress-foot').innerHTML=`Erster erfasster Wert: <strong>${fmtNum(first,1)} kg</strong> · Zuletzt: <strong>${fmtNum(last,1)} kg</strong> · Veränderung: <strong>${last-first>=0?'+':''}${fmtNum(last-first,1)} kg</strong>`;}else $('#exercise-progress-foot').textContent='Es werden die höchsten erledigten Arbeitssätze pro Workout angezeigt.';
}
function renderWeight() {
  const weights=sortedWeights();const latest=weights.at(-1);const first=weights[0];const change=latest&&first?latest.weight-first.weight:0;const range=$('#weight-range')?.value||'all';const filtered=range==='all'?weights:weights.filter(w=>dateObj(w.date)>=new Date(Date.now()-Number(range)*86400000));
  const avg=weights.length?weights.slice(-7).reduce((s,w)=>s+w.weight,0)/Math.min(weights.length,7):0;
  $('#weight-stats').innerHTML=[renderStat('LETZTER WERT',latest?`${fmtNum(latest.weight,1)} kg`:'–',latest?fmtDate(latest.date):'Noch keine Messung','⌁'),renderStat('VERÄNDERUNG',latest&&first?`${change>=0?'+':''}${fmtNum(change,1)} kg`:'–','Seit dem ersten Eintrag',change>=0?'↗':'↘'),renderStat('7-MESSUNGEN-SCHNITT',weights.length?`${fmtNum(avg,1)} kg`:'–','Durchschnitt der letzten Messungen','∿'),renderStat('MESSUNGEN',weights.length,'Importiert oder manuell','◷')].join('');
  $('#weight-chart').innerHTML=lineChart(filtered.map(w=>({label:fmtShort(w.date),fullLabel:fmtDate(w.date),value:w.weight})),{height:270,valueLabel:'kg',showTrend:true,empty:'Importiere deine Messwerte aus Beurer HealthManager Pro oder trage dein Gewicht manuell ein.'});
  const rows=[...weights].reverse().slice(0,20);
  $('#weight-table').innerHTML=rows.length?`<table class="data-table"><thead><tr><th>DATUM / ZEIT</th><th>GEWICHT</th><th>NOTIZ</th><th></th></tr></thead><tbody>${rows.map(w=>`<tr><td>${fmtDate(w.date)}${w.time?` · ${esc(w.time)}`:''}</td><td><strong>${fmtNum(w.weight,1)} kg</strong></td><td class="muted">${esc(w.note||w.source||'–')}</td><td><button class="text-btn" data-delete-weight="${w.id}" aria-label="Eintrag löschen">×</button></td></tr>`).join('')}</tbody></table>`:emptyState('Keine Messwerte','Deine Beurer-Daten oder manuelle Einträge erscheinen hier.','⌁');
}
function renderNutrition() {
  const date=$('#nutrition-date').value||today();const n=state.nutrition.find(x=>x.date===date);const goal=num(state.goals.calories);const last7=[];for(let i=6;i>=0;i--){const d=new Date(`${date}T12:00:00`);d.setDate(d.getDate()-i);const iso=d.toISOString().slice(0,10);const item=state.nutrition.find(x=>x.date===iso);last7.push({label:d.toLocaleDateString('de-DE',{weekday:'short'}),fullLabel:fmtDate(iso),value:item?.calories||0});}
  $('#nutrition-stats').innerHTML=[renderStat('KALORIEN',n?`${fmtNum(n.calories)} kcal`:'–',`Ziel: ${fmtNum(goal)} kcal`,'◉'),renderStat('PROTEIN',n?`${fmtNum(n.protein,1)} g`:'–',`Ziel: ${fmtNum(state.goals.protein)} g`,'P'),renderStat('KOHLENHYDRATE',n?`${fmtNum(n.carbs,1)} g`:'–','Tagesgesamtwert','C'),renderStat('FETT',n?`${fmtNum(n.fat,1)} g`:'–','Tagesgesamtwert','F')].join('');
  if(n){const p=num(n.protein),c=num(n.carbs),f=num(n.fat),pk=p*4,ck=c*4,fk=f*9,total=pk+ck+fk;const pp=total?pk/total*100:0,cp=total?ck/total*100:0,fp=total?fk/total*100:0;$('#macro-chart').innerHTML=`<div class="donut" style="background:conic-gradient(#c4f36b 0 ${pp}%,#6bd6c3 ${pp}% ${pp+cp}%,#e6a56b ${pp+cp}% 100%)"><div class="donut-center"><strong>${fmtNum(n.calories)}</strong><span>kcal</span></div></div><div class="macro-legend"><div><i class="macro-dot" style="background:#c4f36b"></i>Protein<strong>${fmtNum(p,1)} g · ${fmtNum(pp)}%</strong></div><div><i class="macro-dot" style="background:#6bd6c3"></i>Kohlenhydrate<strong>${fmtNum(c,1)} g · ${fmtNum(cp)}%</strong></div><div><i class="macro-dot" style="background:#e6a56b"></i>Fett<strong>${fmtNum(f,1)} g · ${fmtNum(fp)}%</strong></div></div>`;}else $('#macro-chart').innerHTML=emptyState('Keine Tageswerte','Importiere deine MyFitnessPal-Daten oder trage Kalorien und Makros ein.','◉');
  $('#calorie-chart').innerHTML=barChart(last7,{height:150,suffix:'kcal'});
  const rows=[...state.nutrition].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,20);
  $('#nutrition-table').innerHTML=rows.length?`<table class="data-table"><thead><tr><th>DATUM</th><th>KCAL</th><th>PROTEIN</th><th>KOHLENH.</th><th>FETT</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${fmtDate(x.date)}</td><td><strong>${fmtNum(x.calories)}</strong></td><td>${fmtNum(x.protein,1)} g</td><td>${fmtNum(x.carbs,1)} g</td><td>${fmtNum(x.fat,1)} g</td></tr>`).join('')}</tbody></table>`:emptyState('Noch kein Ernährungstagebuch','Tageswerte aus MyFitnessPal kannst du als CSV importieren.','◉');
}
function renderSettings() {
  $('#goal-weight').value=state.goals.weight??'';$('#goal-calories').value=state.goals.calories??'';$('#goal-protein').value=state.goals.protein??'';
}
function renderCurrent() { if(currentView==='dashboard')renderDashboard();else if(currentView==='weight')renderWeight();else if(currentView==='nutrition')renderNutrition();else if(currentView==='history')renderHistory();else if(currentView==='training')renderTraining(); }

// Robust CSV import: handles UTF-8/UTF-16, BOMs, German decimals and title rows before the header.
async function readImportFile(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let encoding = 'utf-8';
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) encoding = 'utf-16le';
  else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) encoding = 'utf-16be';
  else {
    // Some mobile CSV exporters omit the UTF-16 BOM. Detect the alternating NUL bytes.
    const sample = bytes.slice(0, Math.min(bytes.length, 200));
    let evenZeros = 0, oddZeros = 0;
    for (let i = 0; i < sample.length; i++) if (sample[i] === 0) (i % 2 ? oddZeros++ : evenZeros++);
    if (oddZeros > sample.length / 8) encoding = 'utf-16le';
    else if (evenZeros > sample.length / 8) encoding = 'utf-16be';
  }
  return new TextDecoder(encoding).decode(buffer).replace(/^\uFEFF/, '').replace(/\u0000/g, '').trim();
}
function parseCSV(text) {
  text = String(text || '').replace(/^\uFEFF/, '').replace(/\u0000/g, '');
  const sampleLines = text.split(/\r?\n/).filter(x => x.trim()).slice(0, 20);
  const delimiters = [',', ';', '\t'];
  const countOutsideQuotes = (line, delim) => { let quoted = false, count = 0; for (let i=0;i<line.length;i++) { if (line[i] === '"' && line[i+1] === '"' && quoted) { i++; continue; } if (line[i] === '"') quoted = !quoted; else if (line[i] === delim && !quoted) count++; } return count; };
  const scores = delimiters.map(delim => sampleLines.reduce((sum, line) => sum + countOutsideQuotes(line, delim), 0));
  const delimiter = delimiters[scores.indexOf(Math.max(...scores))] || ';';
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(ch==='"'&&quoted&&text[i+1]==='"'){cell+='"';i++;}
    else if(ch==='"'){quoted=!quoted;}
    else if(ch===delimiter&&!quoted){row.push(cell);cell='';}
    else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}
    else cell+=ch;
  }
  row.push(cell);if(row.some(v=>v.trim()))rows.push(row);
  return rows;
}
function normalizeHeader(value) { return String(value||'').replace(/^\uFEFF/, '').toLocaleLowerCase('de').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,''); }
function findColumn(headers, candidates) {
  const norm=headers.map(normalizeHeader);
  for(const candidate of candidates){
    const wanted=normalizeHeader(candidate);
    const index=norm.findIndex(h=>h===wanted || h.includes(wanted));
    if(index>=0)return index;
  }
  return -1;
}
function detectHeaderRow(rows, type) {
  const limit=Math.min(rows.length, 20);
  for(let i=0;i<limit;i++){
    const headers=rows[i].map(v=>String(v||'').trim());
    if(type==='weight' && findColumn(headers,['weight','gewicht','bodyweight','body weight','body mass','korpergewicht','körpergewicht','gewichtswert','weightkg','gewichtkg'])>=0) return i;
    if(type==='workouts' && findColumn(headers,['exercise','uebung','übung','exercise name','bewegung','übungname'])>=0) return i;
    if(type==='nutrition' && [findColumn(headers,['calories','kcal','kalorien','energy']),findColumn(headers,['protein','proteing']),findColumn(headers,['carbs','carbohydrates','kohlenhydrate']),findColumn(headers,['fat','fett'])].some(x=>x>=0)) return i;
  }
  return 0;
}
function parseImportNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  let s=String(value??'').trim().replace(/[\s\u00a0]/g,'').replace(/(kg|kcal|g)$/i,'').replace(/[^0-9,.'+\-]/g,'');
  if(!s)return 0;
  const comma=s.lastIndexOf(','), dot=s.lastIndexOf('.');
  if(comma>=0 && dot>=0){
    if(comma>dot)s=s.replace(/\./g,'').replace(',','.');
    else s=s.replace(/,/g,'');
  } else if(comma>=0) s=s.replace(',','.');
  const parsed=Number(s);
  return Number.isFinite(parsed)?parsed:0;
}
function parseDateValue(value) {
  const s=String(value||'').trim();if(!s)return today();
  if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);
  let m=s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);if(m){let y=Number(m[3]);if(y<100)y+=2000;return `${y}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;}
  const d=new Date(s);return Number.isNaN(d.getTime())?today():d.toISOString().slice(0,10);
}
function fileDateHint(name) {
  const s=String(name||'');
  const iso=s.match(/(20\d{2})[-_.](\d{1,2})[-_.](\d{1,2})/);
  if(iso)return `${iso[1]}-${String(iso[2]).padStart(2,'0')}-${String(iso[3]).padStart(2,'0')}`;
  const de=s.match(/(\d{1,2})[._-](\d{1,2})[._-](20\d{2})/);
  if(de)return `${de[3]}-${String(de[2]).padStart(2,'0')}-${String(de[1]).padStart(2,'0')}`;
  return today();
}
function workoutExerciseSignature(ex) {
  return (ex.sets||[]).map(s=>`${parseImportNumber(s.weight)}x${parseImportNumber(s.reps)}`).join('|');
}
function strictImportDate(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' || /^\d{10,13}$/.test(String(value).trim())) {
    const n = Number(value); const d = new Date(n < 1e12 ? n * 1000 : n);
    return Number.isNaN(d.getTime()) ? null : `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0,10);
  const m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (m) { let y=Number(m[3]); if(y<100)y+=2000; const d=new Date(y,Number(m[2])-1,Number(m[1])); if(d.getFullYear()===y&&d.getMonth()===Number(m[2])-1&&d.getDate()===Number(m[1])) return `${y}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`; return null; }
  if (/^\d{5}(\.\d+)?$/.test(s) && Number(s)>=20000 && Number(s)<=60000) {
    const d=new Date(Date.UTC(1899,11,30)+Number(s)*86400000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`;
  }
  const d = new Date(s); if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function importColumnLabel(index, header) {
  const letter = String.fromCharCode(65 + (index % 26));
  const name = String(header ?? '').trim();
  return name ? `${letter}: ${name}` : `${letter}: Spalte ${index+1}`;
}
function beurerDateColumnScore(rows, column, startRow) {
  let score = 0;
  for (const row of rows.slice(startRow, startRow + 100)) {
    const v = row?.[column];
    if (v === undefined || String(v).trim() === '') continue;
    const s = String(v).trim();
    // Avoid treating arbitrary numeric measurements as dates. Accept common date/time
    // strings and Excel serial dates only.
    if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(s) || /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(s) || /^\d{5}(?:\.\d+)?$/.test(s)) {
      if (strictImportDate(s)) score++;
    }
  }
  return score;
}
function detectBeurerColumns(rows) {
  const aliases = {
    date: ['date','datum','measurementdate','messdatum','messzeitpunkt','timestamp','datetime','dateandtime','zeitpunkt','erfasstam','measurementtime','messdatumzeit','messdatumunduhrzeit'],
    time: ['time','uhrzeit','measurementtime','messzeit','zeit'],
    // Beurer HealthManager Pro uses the literal column header "kg" for body weight.
    // Put this alias first so it is matched explicitly, not guessed from other numeric columns.
    weight: ['kg','weight','gewicht','bodyweight','bodymass','koerpergewicht','gewichtswert','gewichtkg','weightkg','gewichtinkg','weightinkg','koerpermasse','massekg','masskg','masseinkg','massinkg','koerpergewichtkg','gewichtinkilogramm','koerpergewichtinkg','bodyweightkg','bodyweightinkg','bodymasskg','bodymassinkg','weightvaluekg'],
    value: ['value','wert','messwert','measurementvalue','measurement','result','ergebnis','reading','wertkg','messwertkg'],
    unit: ['unit','einheit','measurementunit','masseinheit','gewichtseinheit'],
    type: ['category','kategorie','type','typ','messart','measurementtype','messgroesse','messgröße','parameter','bezeichnung','messwerttyp','messgroessebezeichnung']
  };
  const find = (headers, list) => findColumn(headers, list);
  let best = { row: -1, score: -1, date: -1, time: -1, weight: -1, value: -1, unit: -1, type: -1 };
  for (let r=0; r<Math.min(rows.length,100); r++) {
    const h=(rows[r]||[]).map(x=>String(x||'').trim());
    // Ignore section labels such as the standalone row "Gewicht". They are not CSV headers.
    const nonEmptyHeaders=h.filter(Boolean).length;
    if (nonEmptyHeaders < 2) continue;
    const date=find(h,aliases.date), time=find(h,aliases.time), weight=find(h,aliases.weight), value=find(h,aliases.value), unit=find(h,aliases.unit), type=find(h,aliases.type);
    let score=0;
    if(date>=0) score+=10;
    if(time>=0) score+=2;
    if(weight>=0) score+=18;
    if(value>=0) score+=3;
    if(unit>=0) score+=2;
    if(type>=0) score+=2;
    if(h.length>=2) score+=1;
    // A row containing both a date and a weight header is overwhelmingly likely to be the table header.
    if(date>=0 && weight>=0) score+=12;
    if(score>best.score && score>=3) best={row:r,score,date,time,weight,value,unit,type};
  }
  // In some exports the measured quantity is in a generic value/result column;
  // use it only if the category or unit column positively identifies body weight.
  if (best.row>=0 && best.weight<0 && best.value>=0) {
    const typeText = best.type>=0 ? rows.slice(best.row+1,best.row+30).map(x=>String(x[best.type]||'')).join(' ') : '';
    const unitText = best.unit>=0 ? rows.slice(best.row+1,best.row+30).map(x=>String(x[best.unit]||'')).join(' ') : '';
    if (/gewicht|weight|body.?mass|masse/i.test(typeText) || /\bkg\b|kilogram/i.test(unitText)) best.weight=best.value;
  }
  // Fallback for unfamiliar headers: select a plausible 20–350 kg numeric column,
  // excluding known body-composition columns. The header must contain multiple fields.
  if (best.row>=0 && best.weight<0) {
    const start=best.row+1;
    const width=Math.max(0,...rows.slice(start,start+50).map(r=>r.length));
    let candidate=-1, candidateScore=0;
    for(let c=0;c<width;c++) {
      const key=normalizeHeader((rows[best.row]||[])[c]||'');
      if(/bmi|bodyfat|koerperfett|fat|water|wasser|muscle|muskel|bone|knochen|visceral|viszeral|pulse|puls|calorie|kcal|age|alter|height|groesse/.test(key)) continue;
      let valid=0, seen=0;
      for(const row of rows.slice(start,start+100)) {
        const raw=row[c]; if(raw===undefined||String(raw).trim()==='')continue;
        const rawText=String(raw).trim();
        if(!/^-?\d+(?:[.,]\d+)?(?:\s*(?:kg|kilogramm))?$/i.test(rawText)) continue;
        const n=parseImportNumber(rawText); seen++;
        if(n>=20&&n<=350)valid++;
      }
      const score=valid*2+(seen?valid/seen:0);
      if(seen>=1 && valid/seen>=0.65 && score>candidateScore){candidate=c;candidateScore=score;}
    }
    if(candidate>=0) best.weight=candidate;
  }
  // Detect date column from actual values if the header uses an unknown label.
  if(best.row>=0 && best.date<0) {
    const start=best.row+1, width=Math.max(0,...rows.slice(start,start+40).map(r=>r.length));
    let candidate=-1, score=0;
    for(let c=0;c<width;c++){const s=beurerDateColumnScore(rows,c,start);if(s>score){score=s;candidate=c;}}
    if(score)best.date=candidate;
  }
  return best;
}
function findBeurerDateInRow(row) {
  for (const value of row || []) {
    const s=String(value??'').trim();
    if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(s) || /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(s) || /^\d{5}(?:\.\d+)?$/.test(s)) {
      const date=strictImportDate(s); if(date)return date;
    }
  }
  return null;
}
function normalizeBeurerTime(value) {
  const s=String(value??'').trim();
  if(!s)return '';
  const m=s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if(m)return `${String(m[1]).padStart(2,'0')}:${m[2]}${m[3]?`:${m[3]}`:''}`;
  return s;
}
function importWeightRows(rows, headerRow, weightCol, dateCol=-1, unitCol=-1, typeCol=-1, sourceName='Beurer CSV', timeCol=-1) {
  let count=0, rejected=0, noDate=0, badWeight=0;
  const firstData=headerRow>=0?headerRow+1:0;
  for(const row of rows.slice(firstData)) {
    if(!row || !row.length) continue;
    if(typeCol>=0 && row[typeCol] && !/gewicht|weight|body.?mass|masse/i.test(String(row[typeCol]))) continue;
    const unit=unitCol>=0?String(row[unitCol]||'').trim().toLowerCase():'';
    if(unit && !/kg|kilogram|lb|lbs|pound/.test(unit)) continue;
    let weight=parseImportNumber(row[weightCol]);
    if(/lb|lbs|pound/.test(unit)) weight*=0.45359237;
    if(weight<20 || weight>350) { badWeight++; continue; }
    let date=dateCol>=0?strictImportDate(row[dateCol]):null;
    if(!date) date=findBeurerDateInRow(row);
    if(!date) { noDate++; continue; }
    const time=timeCol>=0?normalizeBeurerTime(row[timeCol]):'';
    upsertWeight({date,time,weight,source:sourceName}); count++;
  }
  if(count){saveState();renderCurrent();}
  return {count,rejected:badWeight+noDate,badWeight,noDate};
}
function showBeurerColumnMapper(text, sourceName, rows) {
  const preview=rows.slice(0,10).map((row,i)=>`<tr><td>${i+1}</td>${row.slice(0,10).map(v=>`<td>${esc(String(v??'').slice(0,48))}</td>`).join('')}</tr>`).join('');
  const detected=detectBeurerColumns(rows);
  const rowGuess=detected.row>=0?detected.row:Math.min(Math.max(0,rows.findIndex(r=>r.length>1)),Math.max(0,rows.length-1));
  const rowOptions=Array.from({length:Math.min(rows.length,60)},(_,i)=>`<option value="${i}">Zeile ${i+1}: ${(rows[i]||[]).slice(0,4).join(' · ').slice(0,90).replace(/</g,'&lt;')}</option>`).join('');
  openModal('Beurer-CSV: Import einrichten',`<p class="muted small">Wähle die Zeile mit den Spaltennamen und ordne Datum sowie Körpergewicht zu. Die Vorschau zeigt die tatsächlichen Zellwerte deiner CSV. Der Import wird nur lokal verarbeitet.</p>
    <form class="modal-form" id="beurer-map-form">
      <label>Kopfzeile<select name="headerRow"><option value="-1">Keine Kopfzeile (erste Zeile enthält Messwerte)</option>${rowOptions}</select></label>
      <div class="field-row"><label>Gewichtsspalte<select name="weightCol" required></select></label><label>Datumsspalte<select name="dateCol"></select></label></div>
      <div class="field-row"><label>Uhrzeitsspalte (optional)<select name="timeCol"><option value="-1">Keine</option></select></label><label>Einheitsspalte (optional)<select name="unitCol"><option value="-1">Keine</option></select></label><label>Messart (optional)<select name="typeCol"><option value="-1">Keine</option></select></label></div>
      <div class="notice small">Vorschau der ersten Zeilen:</div><div style="overflow:auto;max-height:190px"><table class="data-table"><tbody>${preview}</tbody></table></div>
      <div class="modal-actions"><button type="button" class="secondary-btn" data-cancel>Abbrechen</button><button class="primary-btn">Gewichtswerte importieren</button></div>
    </form>`,body=>{
      const form=$('#beurer-map-form',body), header=form.elements.headerRow;
      if(rowGuess>=0)header.value=String(rowGuess);
      const fill=()=>{
        const hr=Number(header.value), cols=hr>=0?(rows[hr]||[]):(rows[0]||[]).map((_,i)=>`Spalte ${String.fromCharCode(65+i)}`);
        const options=cols.map((v,i)=>`<option value="${i}">${esc(importColumnLabel(i,hr>=0?v:''))}</option>`).join('');
        const setOptions=(name,selected,optional=false)=>{const el=form.elements[name];el.innerHTML=(optional?'<option value="-1">Nicht verwenden / automatisch</option>':'')+options;if(selected>=0 && selected<cols.length)el.value=String(selected);};
        const dateGuess=findColumn(cols,['date','datum','measurementdate','messdatum','timestamp','datetime','zeitpunkt','erfasstam']);
        const timeGuess=findColumn(cols,['time','uhrzeit','messzeit','zeit']);
        let weightGuess=findColumn(cols,['weight','gewicht','bodyweight','bodymass','koerpergewicht','gewichtkg','weightkg','gewichtinkg','weightinkg','massekg','masskg','wertkg','messwertkg']);
        if(weightGuess<0 && detected.value>=0)weightGuess=detected.value;
        if(weightGuess<0){const start=hr>=0?hr+1:0;const nums=cols.map((_,c)=>({c,score:rows.slice(start,start+80).filter(r=>{const t=String(r[c]??'').trim();return /^\d+(?:[.,]\d+)?(?:\s*(?:kg|kilogramm))?$/i.test(t)&&parseImportNumber(t)>=20&&parseImportNumber(t)<=350;}).length})).sort((a,b)=>b.score-a.score)[0];weightGuess=nums?.score?nums.c:0;}
        let actualDateGuess=dateGuess;
        if(actualDateGuess<0){const start=hr>=0?hr+1:0;const score=cols.map((_,c)=>({c,s:beurerDateColumnScore(rows,c,start)})).sort((a,b)=>b.s-a.s)[0];actualDateGuess=score?.s?score.c:-1;}
        setOptions('weightCol',weightGuess,false);setOptions('dateCol',actualDateGuess,true);setOptions('timeCol',timeGuess,true);setOptions('unitCol',-1,true);setOptions('typeCol',-1,true);
      };
      header.addEventListener('change',fill);fill();
      form.addEventListener('submit',e=>{
        e.preventDefault();
        const hr=Number(form.elements.headerRow.value), wc=Number(form.elements.weightCol.value), dc=Number(form.elements.dateCol.value), timc=Number(form.elements.timeCol.value), uc=Number(form.elements.unitCol.value), tc=Number(form.elements.typeCol.value);
        const result=importWeightRows(rows,hr,wc,dc,uc,tc,`Beurer CSV · ${sourceName}`,timc);
        closeModal();
        if(result.count)toast(`${result.count} Gewichtswerte importiert (${result.rejected} Zeilen übersprungen).`);
        else window.alert(`Es wurden keine Messwerte importiert.\n\nGültige Gewichte: 0\nZeilen ohne erkennbares Datum: ${result.noDate}\nZeilen mit ungültigem Gewicht: ${result.badWeight}\n\nPrüfe die ausgewählten Spalten oder sende mir die CSV-Datei zur Anpassung.`);
      });
    });
}
function importBeurerCSV(text, sourceName='Beurer.csv') {
  const rows=parseCSV(text);
  if(rows.length<2)return {count:0,error:`Die Datei enthält nur ${rows.length} erkannte Tabellenzeile(n). Möglicherweise ist es kein CSV-Rohdatenexport oder der Trenner wird nicht erkannt. Anfang der Datei: ${String(text).slice(0,180)}`};
  const info=detectBeurerColumns(rows);
  if(info.weight>=0) {
    const result=importWeightRows(rows,info.row,info.weight,info.date,info.unit,info.type,`Beurer CSV · ${sourceName}`,info.time);
    if(result.count) return {count:result.count,error:null};
  }
  showBeurerColumnMapper(text,sourceName,rows);
  return {count:0,error:null,mapper:true};
}
function importCSV(type, text, options={}) {
  if(type==='weight') return importBeurerCSV(text, options.sourceName || 'Beurer.csv');
  const rows=parseCSV(text);
  if(rows.length<2)return {count:0,error:'Die CSV-Datei enthält keine Datenzeilen.'};
  const headerRow=detectHeaderRow(rows,type);
  const headers=(rows[headerRow]||[]).map(v=>String(v||'').trim());
  const data=rows.slice(headerRow+1);
  let count=0;
  if(type==='nutrition'){
    const dateCol=findColumn(headers,['date','datum','day']);const kcalCol=findColumn(headers,['calories','kcal','kalorien','energy']);const pCol=findColumn(headers,['protein','proteing']);const cCol=findColumn(headers,['carbs','carbohydrates','kohlenhydrate','carbohydrateg']);const fCol=findColumn(headers,['fat','fett','fatg']);
    if([kcalCol,pCol,cCol,fCol].every(column=>column<0))return {count:0,error:'Kalorien- oder Makrospalten nicht erkannt.'};
    const dailyTotals=new Map();
    data.forEach(row=>{const date=parseDateValue(row[dateCol>=0?dateCol:0]);if(!dailyTotals.has(date))dailyTotals.set(date,{date,calories:0,protein:0,carbs:0,fat:0,source:'MyFitnessPal CSV'});const entry=dailyTotals.get(date);entry.calories+=kcalCol>=0?parseImportNumber(row[kcalCol]):0;entry.protein+=pCol>=0?parseImportNumber(row[pCol]):0;entry.carbs+=cCol>=0?parseImportNumber(row[cCol]):0;entry.fat+=fCol>=0?parseImportNumber(row[fCol]):0;});
    dailyTotals.forEach(entry=>{upsertNutrition(entry);count++;});
  } else if(type==='workouts'){
    const dateCol=findColumn(headers,['date','datum','workoutdate','completedat','startdate','training date']);const exerciseCol=findColumn(headers,['exercise','uebung','übung','exercise name','name','bewegung']);const weightCol=findColumn(headers,['weight','gewicht','load','kg']);const repsCol=findColumn(headers,['reps','repetitions','wiederholungen','rep']);const setsCol=findColumn(headers,['sets','satze','sätze','set count']);const nameCol=findColumn(headers,['workout','workoutname','plan','session','workout title']);
    if(exerciseCol<0)return {count:0,error:'Übungsspalte nicht erkannt. Erwartet: Exercise oder Übung.'};
    const grouped=new Map();
    data.forEach(row=>{
      const date=dateCol>=0?parseDateValue(row[dateCol]):fileDateHint(options.sourceName);
      const exercise=String(row[exerciseCol]||'').trim();if(!exercise)return;
      const workoutName=(nameCol>=0?String(row[nameCol]||'').trim():'') || String(options.sourceName||'').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim() || 'Importiertes Workout';
      const key=`${date}::${workoutName}`;
      let w=grouped.get(key);if(!w){w={id:uid(),name:workoutName,date,createdAt:new Date().toISOString(),duration:0,exercises:[]};grouped.set(key,w);}
      let ex=w.exercises.find(x=>x.name===exercise);
      if(!ex){let found=state.exercises.find(x=>x.name.toLowerCase()===exercise.toLowerCase());if(!found){found={id:uid(),name:exercise,muscle:'Import',equipment:'Importiert',custom:true};state.exercises.push(found);}ex={exerciseId:found.id,name:exercise,muscle:found.muscle,sets:[]};w.exercises.push(ex);}
      const reps=repsCol>=0?parseImportNumber(row[repsCol]):0,weight=weightCol>=0?parseImportNumber(row[weightCol]):0,sets=setsCol>=0?Math.max(1,Math.round(parseImportNumber(row[setsCol]))):1;
      for(let i=0;i<sets;i++)ex.sets.push({weight,reps,done:true});
    });
    grouped.forEach(incoming=>{
      const existing=state.workouts.find(w=>w.date===incoming.date && w.name===incoming.name);
      if(!existing){state.workouts.push(incoming);count++;return;}
      let changed=false;
      incoming.exercises.forEach(newEx=>{
        let oldEx=(existing.exercises||[]).find(x=>x.name.toLowerCase()===newEx.name.toLowerCase());
        if(!oldEx){existing.exercises.push(newEx);changed=true;return;}
        const oldSig=workoutExerciseSignature(oldEx),newSig=workoutExerciseSignature(newEx);
        if(oldSig!==newSig){oldEx.sets.push(...newEx.sets);changed=true;}
      });
      if(changed)count++;
    });
  }
  saveState();renderCurrent();
  return {count,error:null};
}
async function importCSVFiles(type, files) {
  const picked=[...files]; if(!picked.length)return;
  let total=0;const errors=[];
  for(const file of picked){
    try{
      const text=await readImportFile(file);
      const result=importCSV(type,text,{sourceName:file.name});
      total+=result.count;
      if(result.error)errors.push(`${file.name}: ${result.error}`);
    }catch(error){errors.push(`${file.name}: Datei konnte nicht gelesen werden.`);}
  }
  const label=type==='weight'?'Gewichtswerte':type==='nutrition'?'Ernährungstage':'Workouts';
  if(total)toast(`${total} ${label} aus ${picked.length} Datei(en) importiert.`);
  if(!total && !errors.length && type==='weight' && !document.querySelector('#beurer-map-form')) { window.alert('Es wurden keine Gewichtswerte erkannt. Bitte prüfe den CSV-Export oder sende mir die Originaldatei.'); }
  if(errors.length){
    const details=errors.slice(0,4).join('\n\n');
    window.alert(`Einige Dateien konnten nicht importiert werden:\n\n${details}${errors.length>4?`\n\n… und ${errors.length-4} weitere.`:''}`);
  }
}

function normalizedKey(value) { return String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,''); }
function objectField(object, aliases) {
  if(!object || typeof object!=='object' || Array.isArray(object)) return undefined;
  const wanted=new Set(aliases.map(normalizedKey));
  for(const [key,value] of Object.entries(object)) if(wanted.has(normalizedKey(key)) && value!==undefined && value!==null && value!=='') return value;
  return undefined;
}
function objectArrayField(object, aliases) {
  if(!object || typeof object!=='object' || Array.isArray(object)) return null;
  const wanted=new Set(aliases.map(normalizedKey));
  for(const [key,value] of Object.entries(object)) if(wanted.has(normalizedKey(key))) {
    if(Array.isArray(value)) return value;
    if(value && typeof value==='object') return Object.values(value);
  }
  return null;
}
function dateFromAny(value) {
  if(value===undefined||value===null||value==='') return null;
  if(typeof value==='number' || /^\d{10,13}$/.test(String(value).trim())) return strictImportDate(Number(value));
  return strictImportDate(value);
}
function parseMyGymTrackWeight(value, unit='') {
  let n=parseImportNumber(value); const u=String(unit||'').toLowerCase();
  if(/lb|lbs|pound/.test(u)) n*=0.45359237;
  return n;
}
function getExerciseName(exercise) {
  if(typeof exercise==='string') return exercise.trim();
  const raw=objectField(exercise,['exerciseName','movementName','name','title','displayName','label','exercise','movement']);
  if(typeof raw==='string') return raw.trim();
  if(raw && typeof raw==='object') return String(objectField(raw,['name','title','displayName','label'])||'').trim();
  return '';
}
function normalizeMyGymSet(set, parent={}) {
  if(typeof set==='number') return {weight:0,reps:parseImportNumber(set),done:true};
  if(Array.isArray(set)) return {weight:parseMyGymTrackWeight(set[0]),reps:Math.max(0,Math.round(parseImportNumber(set[1]))),done:true};
  const source=(set&&typeof set==='object')?set:{};
  const weightRaw=objectField(source,['weightKg','weight_kg','weightInKg','weight','loadKg','load_kg','load','resistanceKg','resistance','actualWeight','setWeight','kg','kgValue','value']) ?? objectField(parent,['weightKg','weight_kg','weight','loadKg','load','resistance','kg']);
  const repsRaw=objectField(source,['reps','rep','repetitions','repCount','repsCompleted','repsDone','actualReps','count']) ?? objectField(parent,['reps','rep','repetitions','repCount','repCount']);
  const unit=objectField(source,['weightUnit','unit','unitOfMeasure']) ?? objectField(parent,['weightUnit','unit']);
  let weight=parseMyGymTrackWeight(weightRaw,unit);
  if(weight<0 || weight>1000) weight=0;
  const reps=Math.max(0,Math.round(parseImportNumber(repsRaw)));
  const completed=objectField(source,['completed','isCompleted','isDone','done','finished']);
  return {weight,reps,done:completed===false||completed===0||String(completed).toLowerCase()==='false'?false:true};
}
function workoutFromMyGymObject(item, fallbackIndex=0) {
  if(!item || typeof item!=='object' || Array.isArray(item)) return null;
  const dateRaw=objectField(item,['date','workoutDate','startedAt','startDate','startTime','sessionStart','completedAt','finishedAt','createdAt','timestamp','performedAt','loggedAt','datetime']);
  const date=dateFromAny(dateRaw);
  const name=String(objectField(item,['workoutName','name','title','planName','routineName','templateName','sessionName'])||`MyGymTrack Workout ${fallbackIndex+1}`).trim();
  const exArray=objectArrayField(item,['exercises','workoutExercises','exerciseEntries','exerciseLogs','movements','movementEntries','performedExercises','exerciseList','movementList','items']);
  const exercises=[]; const setFlat=new Map();
  if(exArray) {
    for(const rawEx of exArray) {
      const exerciseName=getExerciseName(rawEx); if(!exerciseName) continue;
      const sets=objectArrayField(rawEx,['sets','setEntries','performedSets','setLogs','results','series','records']);
      let normalizedSets=[];
      if(sets) normalizedSets=sets.map(s=>normalizeMyGymSet(s,rawEx)).filter(s=>s.weight>0||s.reps>0);
      else {
        const single=normalizeMyGymSet(rawEx,{});
        const setCount=Math.max(1,Math.min(30,Math.round(parseImportNumber(objectField(rawEx,['setCount','numberOfSets','setsCount']))||1)));
        if(single.weight>0||single.reps>0) normalizedSets=Array.from({length:setCount},()=>({...single}));
      }
      if(!normalizedSets.length) continue;
      exercises.push({name:exerciseName,sets:normalizedSets});
    }
  }
  // Some exports flatten all sets into a single list instead of nesting them under exercises.
  if(!exercises.length) {
    const flat=objectArrayField(item,['sets','setEntries','performedSets','exerciseSets','trainingSets','logs']);
    if(flat) for(const record of flat) {
      const exerciseName=getExerciseName(record) || String(objectField(record,['exercise','exerciseName'])||'').trim();
      if(!exerciseName) continue;
      if(!setFlat.has(exerciseName)) setFlat.set(exerciseName,[]);
      const set=normalizeMyGymSet(record,{}); if(set.weight>0||set.reps>0)setFlat.get(exerciseName).push(set);
    }
    for(const [exerciseName,sets] of setFlat) if(sets.length) exercises.push({name:exerciseName,sets});
  }
  if(!date || !exercises.length) return null;
  const durationRaw=parseImportNumber(objectField(item,['durationMinutes','durationMin','duration','durationSeconds','elapsedSeconds','timeSeconds']));
  const durationSeconds=/second|elapsed/i.test(Object.keys(item).find(k=>/duration|elapsed/i.test(k))||'')?durationRaw:0;
  const duration=durationSeconds?Math.round(durationSeconds/60):Math.max(0,Math.round(durationRaw));
  const id=objectField(item,['id','workoutId','sessionId','uuid','identifier']);
  return {id:uid(),sourceExternalId:id?String(id):null,sourceApp:'MyGymTrack',name,date,duration,createdAt:new Date().toISOString(),exercises:exercises.map(ex=>{
    let found=state.exercises.find(x=>x.name.toLowerCase()===ex.name.toLowerCase());
    if(!found){found={id:uid(),name:ex.name,muscle:'Import',equipment:'MyGymTrack',custom:true};state.exercises.push(found);}
    return {exerciseId:found.id,name:ex.name,muscle:found.muscle,sets:ex.sets};
  })};
}
function collectMyGymWorkouts(rootValue) {
  const found=[]; const seen=new Set();
  function walk(node,depth=0) {
    if(!node || depth>16) return;
    if(Array.isArray(node)) {
      for(const item of node) {
        if(item && typeof item==='object' && !Array.isArray(item)) {
          const parsed=workoutFromMyGymObject(item,found.length);
          if(parsed){const id=String(objectField(item,['id','workoutId','sessionId','uuid'])||'')+'|'+parsed.date+'|'+parsed.name+'|'+parsed.exercises.length;if(!seen.has(id)){seen.add(id);found.push(parsed);}}
        }
        walk(item,depth+1);
      }
    } else if(typeof node==='object') {
      // A single workout object may be wrapped by keys such as data/export/backup.
      const parsed=workoutFromMyGymObject(node,found.length);
      if(parsed){const id=String(objectField(node,['id','workoutId','sessionId','uuid'])||'')+'|'+parsed.date+'|'+parsed.name+'|'+parsed.exercises.length;if(!seen.has(id)){seen.add(id);found.push(parsed);}}
      Object.values(node).forEach(value=>walk(value,depth+1));
    }
  }
  walk(rootValue);
  return found;
}
function gymTrackMuscleLabel(value) {
  const key=normalizeHeader(value);
  return ({brust:'Brust',schultern:'Schulter',arme:'Arme',ruecken:'Rücken',rucken:'Rücken',beine:'Beine',core:'Core',bizeps:'Bizeps',trizeps:'Trizeps'})[key] || (String(value||'').trim() ? String(value).trim() : 'Sonstiges');
}
function gymTrackPlanLabel(value) {
  const key=normalizeHeader(value);
  return ({push:'Push',pull:'Pull',legs:'Legs',beine:'Legs',core:'Core',ober:'Upper',upper:'Upper',unter:'Lower',lower:'Lower'})[key] || '';
}
async function importGymTrackCSV(file) {
  try {
    const text=await readImportFile(file);
    const rows=parseCSV(text);
    if(rows.length<2) throw new Error('Die CSV enthält keine Datenzeilen.');
    const headerIndex=rows.findIndex(row=>row.some(cell=>normalizeHeader(cell)==='name') && row.some(cell=>normalizeHeader(cell)==='targetsets'));
    if(headerIndex<0) throw new Error('Die erwarteten GymTrack-Spalten „name“ und „targetSets“ wurden nicht gefunden. Bitte den vollständigen GymTrack-Backup-CSV auswählen.');
    const headers=rows[headerIndex].map(x=>String(x||'').trim());
    const col=(key)=>headers.findIndex(h=>normalizeHeader(h)===normalizeHeader(key));
    const nameCol=col('name'), setsCol=col('targetSets'), repsCol=col('targetReps'), weightCol=col('targetWeight'), muscleCol=col('muscleGroup');
    const groupCols=[['groups/ppl/0','PPL'],['groups/ppl/1','PPL'],['groups/oberunter/0','UL']];
    const groupIndexes=groupCols.map(([key,type])=>({index:col(key),type})).filter(x=>x.index>=0);
    const sourceRows=rows.slice(headerIndex+1).filter(row=>String(row[nameCol]||'').trim());
    if(!sourceRows.length) throw new Error('Es wurden keine Übungen mit Namen gefunden.');
    const planExercises=new Map();
    const plannedNames=new Set();
    let added=0, updated=0, skipped=0, withTargets=0;
    for(const row of sourceRows) {
      const name=String(row[nameCol]||'').trim();
      if(!name) {skipped++;continue;}
      const muscle=gymTrackMuscleLabel(muscleCol>=0?row[muscleCol]:'');
      const targetSets=setsCol>=0?Math.round(parseImportNumber(row[setsCol])):0;
      const targetReps=repsCol>=0?Math.round(parseImportNumber(row[repsCol])):0;
      const targetWeight=weightCol>=0?parseImportNumber(row[weightCol]):0;
      let exercise=state.exercises.find(x=>normalizedKey(x.name)===normalizedKey(name));
      if(!exercise) {
        exercise={id:uid(),name,muscle,equipment:'GymTrack-Import',custom:true};
        state.exercises.push(exercise); added++;
      } else {
        updated++;
        if(!exercise.muscle || exercise.muscle==='Import') exercise.muscle=muscle;
      }
      if(targetSets>0) exercise.defaultSets=Math.max(1,Math.min(15,targetSets));
      if(targetReps>0) exercise.defaultReps=Math.max(1,Math.min(100,targetReps));
      if(targetWeight>0) exercise.defaultWeight=targetWeight;
      if(targetSets>0 || targetReps>0) withTargets++;
      for(const group of groupIndexes) {
        const assigned=gymTrackPlanLabel(row[group.index]);
        if(!assigned) continue;
        const planName=`GymTrack · ${assigned}`;
        if(!planExercises.has(planName)) planExercises.set(planName,[]);
        const list=planExercises.get(planName);
        if(!list.includes(exercise.id)) list.push(exercise.id);
      }
    }
    let plansAdded=0, plansUpdated=0;
    for(const [name,ids] of planExercises) {
      let plan=state.plans.find(p=>p.name===name);
      if(!plan) {plan={id:uid(),name,note:'Aus GymTrack-Backup importiert',exercises:[]};state.plans.push(plan);plansAdded++;}
      else plansUpdated++;
      for(const id of ids) if(!plan.exercises.includes(id)) plan.exercises.push(id);
    }
    saveState();renderCurrent();
    window.alert(`GymTrack-Import abgeschlossen.\n\nCSV-Zeilen: ${sourceRows.length}\nNeue Übungen: ${added}\nBereits vorhandene Übungen aktualisiert/abgeglichen: ${updated}\nÜbungen mit Ziel-Sätzen/Wiederholungen: ${withTargets}\nTrainingspläne neu angelegt: ${plansAdded}\nVorhandene GymTrack-Pläne ergänzt: ${plansUpdated}\n\nHinweis: Diese CSV enthält Übungs-Vorlagen und Split-Zuordnungen, aber keine absolvierten Workouts oder echten Trainingsgewichte.\nDeine bisherigen LiftLog-Daten und Workout-Historie wurden nicht gelöscht.`);
  } catch(error) {
    console.error('GymTrack CSV Import:',error);
    window.alert(`GymTrack-CSV konnte nicht importiert werden.\n\n${error.message || 'Unbekannter Fehler'}`);
  }
}

function myGymFingerprint(workout) {
  const body=(workout.exercises||[]).map(ex=>`${normalizedKey(ex.name)}:${(ex.sets||[]).map(s=>`${num(s.weight)}x${num(s.reps)}`).join(',')}`).sort().join('|');
  return `${workout.date}|${normalizedKey(workout.name)}|${body}`;
}
async function importMyGymTrackJSON(file) {
  try {
    const parsed=JSON.parse(await file.text());
    const imported=collectMyGymWorkouts(parsed);
    if(!imported.length) {
      window.alert('In dieser JSON-Datei wurden keine erkennbaren Workouts mit Datum, Übungen und Sätzen gefunden. Bitte exportiere in MyGymTrack den vollständigen Trainingsverlauf/Backup (nicht nur Trainingspläne) und sende mir bei erneutem Fehler eine anonymisierte Beispieldatei.');
      return;
    }
    const existingFingerprints=new Set(state.workouts.map(myGymFingerprint));
    const existingIds=new Set(state.workouts.map(w=>String(w.sourceExternalId||'' )).filter(Boolean));
    let added=0, duplicate=0, sets=0;
    for(const workout of imported) {
      const fingerprint=myGymFingerprint(workout);
      if(existingFingerprints.has(fingerprint) || (workout.sourceExternalId && existingIds.has(workout.sourceExternalId))) {duplicate++;continue;}
      state.workouts.push(workout); existingFingerprints.add(fingerprint); if(workout.sourceExternalId)existingIds.add(workout.sourceExternalId); added++;
      sets+=(workout.exercises||[]).reduce((sum,ex)=>sum+(ex.sets||[]).length,0);
    }
    saveState();renderCurrent();
    window.alert(`MyGymTrack-Import abgeschlossen.\n\nWorkouts erkannt: ${imported.length}\nNeu importiert: ${added}\nÜbersprungene Duplikate: ${duplicate}\nImportierte Sätze: ${sets}\n\nDeine vorhandenen LiftLog-Daten wurden beibehalten.`);
  } catch(error) {
    console.error('MyGymTrack JSON Import:',error);
    window.alert('Die JSON-Datei konnte nicht verarbeitet werden. Prüfe, ob es der JSON-Export aus MyGymTrack ist.');
  }
}

function importAppleHealthXML(text) {
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  if (xml.querySelector('parsererror')) { toast('Die Apple-Health-XML-Datei ist ungültig.'); return; }
  const records = [...xml.getElementsByTagName('Record')];
  const daily = new Map(); let weightCount = 0;
  const map = {
    HKQuantityTypeIdentifierDietaryEnergyConsumed: 'calories',
    HKQuantityTypeIdentifierDietaryProtein: 'protein',
    HKQuantityTypeIdentifierDietaryCarbohydrates: 'carbs',
    HKQuantityTypeIdentifierDietaryFatTotal: 'fat'
  };
  records.forEach(record => {
    const type = record.getAttribute('type');
    const date = parseDateValue(record.getAttribute('startDate') || record.getAttribute('creationDate'));
    const value = num(record.getAttribute('value'));
    if (type === 'HKQuantityTypeIdentifierBodyMass' && value > 0) {
      const unit = (record.getAttribute('unit') || '').toLowerCase();
      upsertWeight({ date, weight: unit === 'lb' ? value * 0.45359237 : value, source: 'Apple Health' });
      weightCount++;
    }
    if (map[type] && value >= 0) {
      if (!daily.has(date)) daily.set(date, { date, calories: 0, protein: 0, carbs: 0, fat: 0, source: 'Apple Health / MyFitnessPal' });
      let amount = value;
      if (map[type] === 'calories' && (record.getAttribute('unit') || '').toLowerCase() === 'kj') amount /= 4.184;
      daily.get(date)[map[type]] += amount;
    }
  });
  daily.forEach(entry => upsertNutrition(entry));
  const nutritionCount = daily.size;
  if (!weightCount && !nutritionCount) { toast('Keine passenden Gewicht- oder Ernährungsdaten in der XML-Datei gefunden.'); return; }
  saveState(); renderCurrent(); toast(`${weightCount} Gewichtswerte und ${nutritionCount} Ernährungstage importiert.`);
}

function download(filename, content, mime='application/json') {
  const blob=new Blob([content],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}
function exportBackup() {download(`liftlog-backup-${today()}.json`,JSON.stringify(state,null,2));toast('Backup heruntergeladen.');}
function importBackup(file) {
  file.text().then(text=>{const parsed=JSON.parse(text);if(!parsed||parsed.version!==1||!Array.isArray(parsed.workouts)||!Array.isArray(parsed.exercises))throw new Error('Ungültiges LiftLog-Backup');if(!confirm('Backup laden und die aktuell gespeicherten Daten auf diesem Gerät ersetzen?'))return;state={...freshState(),...parsed};saveState();renderCurrent();toast('Backup erfolgreich wiederhergestellt.');}).catch(err=>{console.error(err);toast('Backup konnte nicht gelesen werden.');});
}
function exportWorkoutsCSV() {
  const rows=[['date','workout','exercise','set','weight_kg','reps','done']];
  state.workouts.forEach(w=>(w.exercises||[]).forEach(ex=>(ex.sets||[]).forEach((s,i)=>rows.push([w.date,w.name,ex.name,i+1,s.weight,s.reps,s.done!==false?'yes':'no']))));
  const csv=rows.map(row=>row.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(';')).join('\n');download(`liftlog-workouts-${today()}.csv`,csv,'text/csv;charset=utf-8');
}
function manualWorkoutModal() {
  openModal('Workout rückwirkend nachtragen',`<form class="modal-form" id="manual-workout-form"><div class="field-row">${field('Datum','date',today(),'date')}${field('Name der Einheit','name','MyGymTrack Workout')}</div><label>Übungen und Sätze <textarea name="details" rows="6" placeholder="Bankdrücken; 40; 8\nBankdrücken; 40; 7\nLatziehen; 45; 10"></textarea></label><div class="muted small">Format pro Zeile: Übungsname; Gewicht in kg; Wiederholungen. Ein Satz pro Zeile.</div><div class="modal-actions"><button type="button" class="secondary-btn" data-cancel>Abbrechen</button><button class="primary-btn">Workout speichern</button></div></form>`,body=>$('#manual-workout-form',body).addEventListener('submit',e=>{e.preventDefault();const fd=new FormData(e.currentTarget);const grouped=new Map();String(fd.get('details')||'').split(/\r?\n/).forEach(line=>{const [rawName,rawWeight,rawReps]=line.split(/[;,	]/).map(s=>s.trim());if(!rawName)return;const name=rawName;let ex=grouped.get(name);if(!ex){let found=state.exercises.find(x=>x.name.toLowerCase()===name.toLowerCase());if(!found){found={id:uid(),name,muscle:'Import',equipment:'Manuell',custom:true};state.exercises.push(found);}ex={exerciseId:found.id,name,muscle:found.muscle,sets:[]};grouped.set(name,ex);}ex.sets.push({weight:num(rawWeight),reps:num(rawReps),done:true});});if(!grouped.size){toast('Bitte trage mindestens eine Übung ein.');return;}state.workouts.push({id:uid(),name:fd.get('name')||'Nachgetragenes Workout',date:fd.get('date'),createdAt:new Date().toISOString(),duration:0,exercises:[...grouped.values()]});saveState();closeModal();gotoView('history');toast('Workout nachgetragen.');}));
}

// Events
$$('[data-view]').forEach(button=>button.addEventListener('click',()=>gotoView(button.dataset.view)));
$$('[data-goto]').forEach(button=>button.addEventListener('click',()=>gotoView(button.dataset.goto)));
$('#quick-weight').addEventListener('click',showWeightModal);$('#add-weight').addEventListener('click',showWeightModal);
$('#dashboard-start').addEventListener('click',showStartWorkoutModal);$('#start-workout').addEventListener('click',showStartWorkoutModal);
$('#create-plan').addEventListener('click',()=>showPlanModal());$('#add-exercise').addEventListener('click',showAddExerciseModal);
$('#add-nutrition').addEventListener('click',()=>showNutritionModal($('#nutrition-date').value||today()));
$('#nutrition-date').value=today();$('#nutrition-date').addEventListener('change',renderNutrition);
$('#exercise-search').addEventListener('input',renderExerciseLibrary);
$('#history-filter').addEventListener('change',renderHistory);$('#progress-exercise').addEventListener('change',renderExerciseProgress);$('#weight-range').addEventListener('change',renderWeight);
$('#close-modal').addEventListener('click',closeModal);$('#modal-backdrop').addEventListener('click',e=>{if(e.target.id==='modal-backdrop')closeModal();});
$('#modal-body').addEventListener('click',e=>{if(e.target.closest('[data-cancel]'))closeModal();});
$('#plan-list').addEventListener('click',e=>{const start=e.target.closest('[data-start-plan]'),edit=e.target.closest('[data-edit-plan]'),del=e.target.closest('[data-delete-plan]');if(start){const plan=state.plans.find(p=>p.id===start.dataset.startPlan);createWorkoutFromPlan(plan);}if(edit){const plan=state.plans.find(p=>p.id===edit.dataset.editPlan);showPlanModal(plan);}if(del){if(confirm('Diesen Trainingsplan löschen?')){state.plans=state.plans.filter(p=>p.id!==del.dataset.deletePlan);saveState();renderTraining();}}});
$('#exercise-library').addEventListener('click',e=>{const btn=e.target.closest('[data-add-exercise-to-active]');if(btn)addExerciseToActive(btn.dataset.addExerciseToActive);});
$('#history-list').addEventListener('click',e=>{const btn=e.target.closest('[data-delete-workout]');if(btn&&confirm('Workout wirklich löschen?')){state.workouts=state.workouts.filter(w=>w.id!==btn.dataset.deleteWorkout);saveState();renderHistory();toast('Workout gelöscht.');}});
$('#weight-table').addEventListener('click',e=>{const btn=e.target.closest('[data-delete-weight]');if(btn&&confirm('Gewichtseintrag löschen?')){state.weights=state.weights.filter(w=>w.id!==btn.dataset.deleteWeight);saveState();renderWeight();}});
$('#save-goals').addEventListener('click',()=>{state.goals={weight:num($('#goal-weight').value),calories:num($('#goal-calories').value),protein:num($('#goal-protein').value)};saveState();toast('Ziele gespeichert.');});
$('#export-backup').addEventListener('click',exportBackup);$('#import-backup').addEventListener('click',()=>$('#backup-file').click());$('#backup-file').addEventListener('change',e=>{const file=e.target.files[0];if(file)importBackup(file);e.target.value='';});$('#export-workouts-csv').addEventListener('click',exportWorkoutsCSV);
$('#reset-data').addEventListener('click',()=>{if(confirm('Wirklich ALLE LiftLog-Daten auf diesem Gerät löschen? Dieser Schritt kann nicht rückgängig gemacht werden.')){state=freshState();saveState();renderCurrent();toast('Lokale Daten zurückgesetzt.');}});
function requestImport(type){pendingImportType=type;$('#csv-file').click();}
$('#import-nutrition').addEventListener('click',()=>requestImport('nutrition'));$('#import-weight').addEventListener('click',()=>requestImport('weight'));$('#import-gymtrack-csv').addEventListener('click',()=>$('#gymtrack-csv-file').click());$('#gymtrack-csv-file').addEventListener('change',e=>{const file=e.target.files?.[0];if(file)importGymTrackCSV(file);e.target.value='';});$('#import-mygymtrack').addEventListener('click',()=>$('#mygymtrack-file').click());$('#mygymtrack-file').addEventListener('change',e=>{const file=e.target.files?.[0];if(file)importMyGymTrackJSON(file);e.target.value='';});
$('#import-health').addEventListener('click',()=>$('#health-file').click());$('#health-file').addEventListener('change',e=>{const file=e.target.files[0];if(file)readImportFile(file).then(importAppleHealthXML).catch(()=>toast('Apple-Health-Export konnte nicht gelesen werden.'));e.target.value='';});
$('#csv-file').addEventListener('change',e=>{const files=e.target.files;if(files?.length&&pendingImportType)importCSVFiles(pendingImportType,files);e.target.value='';});
// Add a simple historical-entry shortcut in the history page header.
const historyIntro=$('#view-history .page-intro');const manualButton=document.createElement('button');manualButton.className='secondary-btn';manualButton.textContent='＋ Manuell nachtragen';manualButton.addEventListener('click',manualWorkoutModal);historyIntro.querySelector('div').appendChild(manualButton);

// Service worker makes the PWA available offline after the first visit (HTTPS or localhost).
if('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='localhost')) {
  const hadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadController)window.location.reload();});
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>reg.update().catch(()=>{})).catch(err=>console.warn('Service worker konnte nicht registriert werden',err));
}

renderSettings();gotoView('dashboard');
