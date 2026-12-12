(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const fmt = (value, digits = 3) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value);
  const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const setStatus = (element, message, isError = false) => { element.textContent = message; element.dataset.state = isError ? 'error' : ''; };
  const g = 9.80665;

  $$('[data-dynamic-tab]').forEach(tab => tab.addEventListener('click', () => {
    const id = tab.dataset.dynamicTab;
    $$('[data-dynamic-tab]').forEach(item => { const selected = item === tab; item.classList.toggle('active', selected); item.setAttribute('aria-selected', String(selected)); });
    $$('.dynamic-panel').forEach(panel => { const active = panel.id === 'dynamic-' + id; panel.classList.toggle('active', active); panel.hidden = !active; });
  }));

  const loadType = $('#sdofLoadType');
  const harmonicFields = $$('.sdof-harmonic-field');
  const syncSdofLoadFields = () => harmonicFields.forEach(field => { field.hidden = loadType.value !== 'harmonic'; });
  loadType.addEventListener('change', syncSdofLoadFields);
  syncSdofLoadFields();

  function drawLineChart(canvas, points, xLabel, yLabel) {
    const ctx = canvas.getContext('2d');
    const cssWidth = Math.max(280, canvas.clientWidth || 520);
    const height = 260;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = cssWidth * ratio;
    canvas.height = height * ratio;
    canvas.style.height = height + 'px';
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const width = cssWidth;
    const margin = { left: 52, right: 14, top: 14, bottom: 40 };
    const plotW = width - margin.left - margin.right;
    const plotH = height - margin.top - margin.bottom;
    const maxX = Math.max(...points.map(point => point.x), 1e-9);
    let maxY = Math.max(...points.map(point => Math.abs(point.y)), 1e-9);
    maxY *= 1.15;
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim() || '#66736d';
    const grid = getComputedStyle(document.documentElement).getPropertyValue('--line').trim() || '#dbe5e0';
    ctx.clearRect(0, 0, width, height);
    ctx.font = '11px Inter, sans-serif';
    ctx.strokeStyle = grid;
    ctx.fillStyle = ink;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const y = margin.top + (plotH * i / 4);
      const value = maxY - (2 * maxY * i / 4);
      ctx.beginPath(); ctx.moveTo(margin.left, y); ctx.lineTo(width - margin.right, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(fmt(value, 2), margin.left - 7, y);
    }
    for (let i = 0; i <= 4; i += 1) {
      const x = margin.left + (plotW * i / 4);
      ctx.beginPath(); ctx.moveTo(x, margin.top); ctx.lineTo(x, margin.top + plotH); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(fmt(maxX * i / 4, 2), x, margin.top + plotH + 7);
    }
    ctx.strokeStyle = '#168060'; ctx.lineWidth = 2.4; ctx.beginPath();
    points.forEach((point, index) => {
      const x = margin.left + (point.x / maxX) * plotW;
      const y = margin.top + ((maxY - point.y) / (2 * maxY)) * plotH;
      if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(xLabel, margin.left + plotW / 2, height - 2);
    ctx.save(); ctx.translate(12, margin.top + plotH / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(yLabel, 0, 0); ctx.restore();
  }

  function integrateSdof({ mass, stiffness, dampingRatio, loadType, initialDisplacement, initialVelocity, forceAmplitude, forceFrequency, duration, dt }) {
    const count = Math.ceil(duration / dt);
    if (count < 2 || count > 20000) throw new Error('Pilih durasi dan Δt sehingga jumlah langkah berada antara 2 dan 20.000.');
    const damping = 2 * dampingRatio * Math.sqrt(stiffness * mass);
    const beta = 0.25;
    const gamma = 0.5;
    const forceAt = time => loadType === 'harmonic' ? forceAmplitude * Math.sin(2 * Math.PI * forceFrequency * time) : 0;
    const points = [];
    let displacement = initialDisplacement;
    let velocity = initialVelocity;
    let acceleration = (forceAt(0) - damping * velocity - stiffness * displacement) / mass;
    let maxAbs = Math.abs(displacement);
    points.push({ x: 0, y: displacement });
    for (let i = 0; i < count; i += 1) {
      const step = Math.min(dt, duration - i * dt);
      const time = Math.min(duration, (i + 1) * dt);
      const a0 = 1 / (beta * step * step);
      const a1 = gamma / (beta * step);
      const a2 = 1 / (beta * step);
      const a3 = 1 / (2 * beta) - 1;
      const a4 = gamma / beta - 1;
      const a5 = step * (gamma / (2 * beta) - 1);
      const effectiveStiffness = stiffness + a0 * mass + a1 * damping;
      const effectiveForce = forceAt(time)
        + mass * (a0 * displacement + a2 * velocity + a3 * acceleration)
        + damping * (a1 * displacement + a4 * velocity + a5 * acceleration);
      const nextDisplacement = effectiveForce / effectiveStiffness;
      const nextAcceleration = a0 * (nextDisplacement - displacement) - a2 * velocity - a3 * acceleration;
      const nextVelocity = velocity + step * ((1 - gamma) * acceleration + gamma * nextAcceleration);
      displacement = nextDisplacement;
      velocity = nextVelocity;
      acceleration = nextAcceleration;
      maxAbs = Math.max(maxAbs, Math.abs(displacement));
      if (i % Math.max(1, Math.floor(count / 1500)) === 0) points.push({ x: time, y: displacement });
    }
    if (points[points.length - 1].x < duration) points.push({ x: duration, y: displacement });
    return { points, maxAbs, damping };
  }

  function analyzeSdof() {
    const status = $('#sdofStatus');
    try {
      const mass = Number($('#sdofMass').value);
      const stiffness = Number($('#sdofStiffness').value) * 1000;
      const dampingRatio = Number($('#sdofDamping').value) / 100;
      const initialDisplacement = Number($('#sdofInitialDisplacement').value) / 1000;
      const initialVelocity = Number($('#sdofInitialVelocity').value) / 1000;
      const forceAmplitude = Number($('#sdofForce').value) * 1000;
      const forceFrequency = Number($('#sdofForceFrequency').value);
      const duration = Number($('#sdofDuration').value);
      const dt = Number($('#sdofTimeStep').value);
      if (![mass, stiffness, dampingRatio, initialDisplacement, initialVelocity, duration, dt].every(Number.isFinite) || mass <= 0 || stiffness <= 0 || dampingRatio < 0 || dampingRatio > 1 || duration <= 0 || dt <= 0 || forceAmplitude < 0 || forceFrequency <= 0) throw new Error('Periksa masukan. Massa, kekakuan, durasi, dan Δt harus positif; redaman 0–100%.');
      const response = integrateSdof({ mass, stiffness, dampingRatio, loadType: loadType.value, initialDisplacement, initialVelocity, forceAmplitude, forceFrequency, duration, dt });
      const omega = Math.sqrt(stiffness / mass);
      const period = 2 * Math.PI / omega;
      const criticalDamping = 2 * Math.sqrt(stiffness * mass);
      $('#sdofSummary').innerHTML = `<div><span>Periode alami</span><strong>${fmt(period, 4)} s</strong></div><div><span>Frekuensi alami</span><strong>${fmt(omega / (2 * Math.PI), 4)} Hz</strong></div><div><span>Perpindahan maksimum</span><strong>${fmt(response.maxAbs * 1000, 3)} mm</strong></div><div><span>Redaman kritis</span><strong>${fmt(criticalDamping / 1000, 2)} kN·s/m</strong></div>`;
      drawLineChart($('#sdofChart'), response.points.map(point => ({ x: point.x, y: point.y * 1000 })), 'Waktu (s)', 'u (mm)');
      setStatus(status, `Integrasi Newmark-β selesai (${Math.floor(duration / dt)} langkah, β = 1/4, γ = 1/2).`, false);
    } catch (error) { setStatus(status, error.message || 'Perhitungan SDOF tidak dapat dilakukan.', true); }
  }
  $('#sdofAnalyze').addEventListener('click', analyzeSdof);

  let floors = [
    { mass: 30, stiffness: 52823, height: 4 },
    { mass: 10, stiffness: 8932, height: 3.6 }
  ];
  const floorBody = $('#mdofFloors');
  function renderFloors() {
    floorBody.innerHTML = floors.map((floor, index) => `<tr data-floor-index="${index}"><td>Lantai ${index + 1}</td><td><input class="control floor-input" type="number" min="0.001" step="1" data-field="mass" value="${floor.mass}" aria-label="Massa lantai ${index + 1} dalam ton"></td><td><input class="control floor-input" type="number" min="0.001" step="100" data-field="stiffness" value="${floor.stiffness}" aria-label="Kekakuan lantai ${index + 1} dalam kilonewton per meter"></td><td><input class="control floor-input" type="number" min="0.001" step="0.1" data-field="height" value="${floor.height}" aria-label="Tinggi lantai ${index + 1} dalam meter"></td><td><button class="btn btn-secondary floor-remove" type="button" data-remove-floor="${index}" aria-label="Hapus lantai ${index + 1}" ${floors.length <= 1 ? 'disabled' : ''}>Hapus</button></td></tr>`).join('');
  }
  function readFloors() {
    const rows = [...floorBody.querySelectorAll('tr')];
    const values = rows.map(row => ({
      mass: Number(row.querySelector('[data-field="mass"]').value),
      stiffness: Number(row.querySelector('[data-field="stiffness"]').value),
      height: Number(row.querySelector('[data-field="height"]').value)
    }));
    if (!values.length || values.length > 12 || values.some(floor => !Object.values(floor).every(Number.isFinite) || floor.mass <= 0 || floor.stiffness <= 0 || floor.height <= 0)) throw new Error('Setiap lantai harus memiliki massa, kekakuan, dan tinggi bernilai positif; jumlah maksimum 12 lantai.');
    return values;
  }
  $('#mdofAddFloor').addEventListener('click', () => {
    if (floorBody.querySelectorAll('tr').length >= 12) { setStatus($('#mdofStatus'), 'Model dibatasi sampai 12 lantai.', true); return; }
    try {
      floors = readFloors();
      const last = floors[floors.length - 1];
      floors.push({ mass: last.mass, stiffness: last.stiffness, height: last.height });
      renderFloors();
      setStatus($('#mdofStatus'), 'Lantai baru ditambahkan di atas lantai sebelumnya.');
    } catch (error) { setStatus($('#mdofStatus'), error.message, true); }
  });
  floorBody.addEventListener('click', event => {
    const button = event.target.closest('[data-remove-floor]');
    if (!button) return;
    try {
      floors = readFloors();
      if (floors.length <= 1) return;
      floors.splice(Number(button.dataset.removeFloor), 1);
      renderFloors();
    } catch (error) { setStatus($('#mdofStatus'), error.message, true); }
  });
  floorBody.addEventListener('change', () => { try { floors = readFloors(); } catch { /* Keep editable values visible until the next analysis. */ } });

  function sampleProperties() {
    const fc = 30;
    const E = 4700 * Math.sqrt(fc) * 1e6;
    const inertia = side => Math.pow(side, 4) / 12;
    const kFixed = (I, length) => 12 * E * I / Math.pow(length, 3);
    const kPinFixed = (I, length) => 3 * E * I / Math.pow(length, 3);
    const I50 = inertia(0.5);
    const I40 = inertia(0.4);
    const I30 = inertia(0.3);
    const lower = 2 * kFixed(I50, 4) + kPinFixed(I40, 4);
    const upper = 2 * kFixed(I30, 3.6);
    return { fc, E: E / 1e6, I50, I40, I30, lower: lower / 1000, upper: upper / 1000 };
  }
  function applyExample(run = false) {
    const props = sampleProperties();
    floors = [
      { mass: 30, stiffness: props.lower, height: 4 },
      { mass: 10, stiffness: props.upper, height: 3.6 }
    ];
    renderFloors();
    $('#mdofExampleStiffness').innerHTML = `E = ${fmt(props.E, 1)} MPa; I₅₀ = ${fmt(props.I50 * 1e4, 3)} cm⁴; I₄₀ = ${fmt(props.I40 * 1e4, 3)} cm⁴; I₃₀ = ${fmt(props.I30 * 1e4, 3)} cm⁴. Maka k₁ = ${fmt(props.lower, 1)} kN/m dan k₂ = ${fmt(props.upper, 1)} kN/m.`;
    setStatus($('#mdofStatus'), 'Data contoh 2-DOF dari gambar telah dimuat.');
    if (run) analyzeMdof(false);
  }
  $('#mdofLoadExample').addEventListener('click', () => applyExample(false));
  $('#mdofApplyExample').addEventListener('click', () => applyExample(true));

  function jacobiEigen(matrix) {
    const n = matrix.length;
    const a = matrix.map(row => row.slice());
    const vectors = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? 1 : 0));
    const maxIterations = 100 * n * n;
    for (let iteration = 0; iteration < maxIterations; iteration += 1) {
      let p = 0; let q = 1; let max = 0;
      for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) if (Math.abs(a[i][j]) > max) { max = Math.abs(a[i][j]); p = i; q = j; }
      if (max < 1e-12) break;
      const angle = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
      const c = Math.cos(angle); const s = Math.sin(angle);
      const app = a[p][p]; const aqq = a[q][q]; const apq = a[p][q];
      a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
      a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
      a[p][q] = 0; a[q][p] = 0;
      for (let k = 0; k < n; k += 1) {
        if (k !== p && k !== q) {
          const akp = a[k][p]; const akq = a[k][q];
          a[k][p] = c * akp - s * akq; a[p][k] = a[k][p];
          a[k][q] = s * akp + c * akq; a[q][k] = a[k][q];
        }
        const vkp = vectors[k][p]; const vkq = vectors[k][q];
        vectors[k][p] = c * vkp - s * vkq;
        vectors[k][q] = s * vkp + c * vkq;
      }
    }
    const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[i][i] - a[j][j]);
    return order.map(index => ({ value: a[index][index], vector: vectors.map(row => row[index]) }));
  }
  function makeMatrices(model) {
    const n = model.length;
    const masses = model.map(floor => floor.mass * 1000);
    const stiffness = model.map(floor => floor.stiffness * 1000);
    const K = Array.from({ length: n }, () => Array(n).fill(0));
    stiffness.forEach((value, index) => {
      K[index][index] += value;
      if (index > 0) { K[index - 1][index - 1] += value; K[index][index - 1] -= value; K[index - 1][index] -= value; }
    });
    const normalized = K.map((row, i) => row.map((value, j) => value / Math.sqrt(masses[i] * masses[j])));
    const modes = jacobiEigen(normalized).map(item => {
      if (item.value <= 0) throw new Error('Matriks sistem tidak stabil. Pastikan setiap kekakuan dan massa positif.');
      const omega = Math.sqrt(item.value);
      const phi = item.vector.map((value, i) => value / Math.sqrt(masses[i]));
      const peak = Math.max(...phi.map(Math.abs));
      const normalizedPhi = phi.map(value => value / peak);
      if (normalizedPhi.find(value => Math.abs(value) > 1e-10) < 0) normalizedPhi.forEach((value, i) => { normalizedPhi[i] = -value; });
      const modalMass = normalizedPhi.reduce((sum, value, i) => sum + masses[i] * value * value, 0);
      const modalNumerator = normalizedPhi.reduce((sum, value, i) => sum + masses[i] * value, 0);
      const participation = modalNumerator / modalMass;
      return { omega, frequency: omega / (2 * Math.PI), period: 2 * Math.PI / omega, phi: normalizedPhi, modalMass, participation, effectiveMass: modalNumerator * modalNumerator / modalMass };
    });
    return { masses, K, modes, stiffness };
  }

  function modeSvg(phi, floors, period, index) {
    const width = 230; const height = 215; const left = 42; const right = 185; const bottom = 190; const top = 20;
    const totalHeight = floors.reduce((sum, floor) => sum + floor.height, 0);
    const y = [bottom]; let accumulated = 0;
    floors.forEach(floor => { accumulated += floor.height; y.push(bottom - (accumulated / totalHeight) * (bottom - top)); });
    const displacement = [0, ...phi];
    const points = displacement.map((value, i) => `${left + value * 50},${y[i]}`).join(' ');
    const levels = y.map((heightAtLevel, i) => `<line class="mode-axis" x1="${left - 10}" y1="${heightAtLevel}" x2="${right}" y2="${heightAtLevel}"/><text class="mode-label" x="4" y="${heightAtLevel + 4}">L${i}</text>`).join('');
    const dots = displacement.map((value, i) => `<circle class="mode-dot" cx="${left + value * 50}" cy="${y[i]}" r="5"/>`).join('');
    return `<div class="mdof-mode-card"><h4>Mode ${index + 1} · T = ${fmt(period, 4)} s</h4><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Bentuk mode ${index + 1}"><line class="mode-axis" x1="${left}" y1="${top}" x2="${left}" y2="${bottom}"/>${levels}<polyline class="mode-shape" points="${points}"/>${dots}</svg></div>`;
  }

  function makeTable(headers, rows) {
    return `<div class="mdof-table-wrap"><table class="mdof-result-table"><thead><tr>${headers.map(header => `<th>${header}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function renderModalResults(model, system) {
    const { masses, K, modes } = system;
    const totalMass = masses.reduce((sum, value) => sum + value, 0);
    const participation = modes.map(mode => mode.effectiveMass / totalMass);
    const cumulative = [];
    participation.reduce((sum, value, index) => { cumulative[index] = sum + value; return sum + value; }, 0);
    const modeRows = modes.map((mode, index) => [`Mode ${index + 1}`, fmt(mode.omega, 4), fmt(mode.frequency, 4), fmt(mode.period, 4), fmt(mode.participation, 4), `${fmt(participation[index] * 100, 2)}%`, `${fmt(cumulative[index] * 100, 2)}%`]);
    const shapeRows = model.map((_, floorIndex) => [`Lantai ${floorIndex + 1}`, ...modes.map(mode => fmt(mode.phi[floorIndex], 4))]);
    const matrixRows = K.map((row, i) => [`L${i + 1}`, ...row.map(value => fmt(value / 1e6, 3))]);
    $('#mdofResults').innerHTML = `<h3>Hasil analisis modal</h3><div class="mdof-summary"><div><span>Jumlah DOF</span><strong>${model.length}</strong></div><div><span>Massa total</span><strong>${fmt(totalMass / 1000, 2)} ton</strong></div><div><span>Partisipasi massa terkumpul</span><strong>${fmt(cumulative[cumulative.length - 1] * 100, 2)}%</strong></div><div><span>Model</span><strong>Shear building</strong></div></div><h4>Frekuensi dan partisipasi modal</h4>${makeTable(['Mode', 'ω (rad/s)', 'f (Hz)', 'T (s)', 'Γ', 'Massa efektif', 'Kumulatif'], modeRows)}<h4>Mode shape (normalisasi max |φ| = 1)</h4>${makeTable(['Lantai', ...modes.map((_, i) => `Mode ${i + 1}`)], shapeRows)}<div class="mdof-mode-grid">${modes.slice(0, 6).map((mode, i) => modeSvg(mode.phi, model, mode.period, i)).join('')}</div><details class="matrix-details"><summary>Matriks kekakuan global K (MN/m)</summary>${makeTable(['DOF', ...K.map((_, i) => `L${i + 1}`)], matrixRows)}</details><p class="dynamic-hint">Mode shape dinormalisasi terhadap perpindahan lantai terbesar. Tanda seluruh vektor mode dapat dibalik tanpa mengubah makna fisiknya.</p><div id="mdofSpectrumOutput"></div>`;
  }

  function spectrumAcceleration(period, sds, sd1, tl) {
    const ts = sd1 / sds;
    const t0 = 0.2 * ts;
    if (period <= t0) return sds * (0.4 + 0.6 * period / t0);
    if (period <= ts) return sds;
    if (period <= tl) return sd1 / period;
    return sd1 * tl / (period * period);
  }
  function cqcCorrelation(omegaA, omegaB, zeta) {
    if (Math.abs(omegaA - omegaB) < 1e-10) return 1;
    const ratio = Math.min(omegaA, omegaB) / Math.max(omegaA, omegaB);
    if (zeta === 0) return ratio > 0.999999 ? 1 : 0;
    const z2 = zeta * zeta;
    const numerator = 8 * z2 * (1 + ratio) * Math.pow(ratio, 1.5);
    const denominator = Math.pow(1 - ratio * ratio, 2) + 4 * z2 * ratio * Math.pow(1 + ratio, 2);
    return numerator / denominator;
  }
  function combineModal(values, modes, zeta, method) {
    if (method === 'srss') return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
    let total = 0;
    values.forEach((a, i) => values.forEach((b, j) => { total += a * b * cqcCorrelation(modes[i].omega, modes[j].omega, zeta); }));
    return Math.sqrt(Math.max(0, total));
  }
  function runSpectrum(model, system) {
    const sds = Number($('#mdofSds').value);
    const sd1 = Number($('#mdofSd1').value);
    const tl = Number($('#mdofTL').value);
    const zeta = Number($('#mdofDamping').value) / 100;
    const method = $('#mdofCombination').value;
    if (![sds, sd1, tl, zeta].every(Number.isFinite) || sds <= 0 || sd1 <= 0 || tl <= 0 || zeta < 0 || zeta > 0.3) throw new Error('SDS, SD1, dan TL harus positif; redaman harus 0–30%.');
    const { masses, modes, stiffness } = system;
    const modal = modes.map(mode => {
      const saG = spectrumAcceleration(mode.period, sds, sd1, tl);
      const sa = saG * g;
      const sd = sa / (mode.omega * mode.omega);
      const floorDisplacements = mode.phi.map(value => value * mode.participation * sd);
      const lateralForces = mode.phi.map((value, i) => masses[i] * value * mode.participation * sa);
      return { saG, sa, sd, floorDisplacements, lateralForces };
    });
    const floorDisplacements = masses.map((_, i) => combineModal(modal.map(item => item.floorDisplacements[i]), modes, zeta, method));
    const drifts = stiffness.map((_, i) => {
      const modalDrifts = modal.map(item => item.floorDisplacements[i] - (i > 0 ? item.floorDisplacements[i - 1] : 0));
      return combineModal(modalDrifts, modes, zeta, method);
    });
    const driftRatios = drifts.map((drift, i) => drift / model[i].height);
    const storyShears = stiffness.map((_, story) => {
      const modalStoryShears = modal.map(item => item.lateralForces.slice(story).reduce((sum, value) => sum + value, 0));
      return combineModal(modalStoryShears, modes, zeta, method);
    });
    const displacementRows = model.map((_, i) => [`Lantai ${i + 1}`, `${fmt(floorDisplacements[i] * 1000, 3)} mm`, `${fmt(drifts[i] * 1000, 3)} mm`, `${fmt(driftRatios[i] * 100, 4)}%`, `${fmt(storyShears[i] / 1000, 2)} kN`]);
    const modalRows = modes.map((mode, i) => [`Mode ${i + 1}`, `${fmt(mode.period, 4)} s`, `${fmt(modal[i].saG, 4)} g`, `${fmt(modal[i].sd * 1000, 3)} mm`, `${fmt(modal[i].lateralForces.reduce((sum, value) => sum + value, 0) / 1000, 2)} kN`]);
    return `<section class="spectrum-result"><h4>Respons spektrum (${method.toUpperCase()})</h4><p class="dynamic-hint">Spektrum elastis 5%: SDS = ${fmt(sds, 3)} g; SD1 = ${fmt(sd1, 3)} g; Tₗ = ${fmt(tl, 2)} s. CQC memakai redaman modal ζ = ${fmt(zeta * 100, 1)}%.</p><h4>Respons tiap mode</h4>${makeTable(['Mode', 'T', 'Sa', 'Sd modal', 'Geser dasar modal'], modalRows)}<h4>Respons gabungan per lantai</h4>${makeTable(['Lantai', 'Perpindahan', 'Drift tingkat', 'Drift / tinggi', 'Geser tingkat'], displacementRows)}</section>`;
  }

  function analyzeMdof(includeSpectrum = false) {
    const status = $('#mdofStatus');
    try {
      floors = readFloors();
      const system = makeMatrices(floors);
      renderModalResults(floors, system);
      if (includeSpectrum) $('#mdofSpectrumOutput').innerHTML = runSpectrum(floors, system);
      setStatus(status, `Analisis ${floors.length} DOF selesai. Mass participation dan mode shape ditampilkan di bawah.`);
    } catch (error) { setStatus(status, error.message || 'Analisis MDOF tidak dapat dilakukan.', true); }
  }
  $('#mdofAnalyze').addEventListener('click', () => analyzeMdof(false));
  $('#mdofSpectrum').addEventListener('click', () => analyzeMdof(true));

  renderFloors();
  analyzeSdof();
  applyExample(true);
})();
