import { STAGES, PINOUT, ESP32_PINS, EXPLAIN_STEPS, DEMO_STAGES } from '../simulation/state.js';

const PIPELINE_NODES = ['Sensor', 'ESP32', 'Detect', 'LED', 'Relay', 'Pump', 'Soil', 'Maize'];

function getComponentDetails(id, s) {
  switch (id) {
    case 'esp32':
      return {
        name: 'ESP32 DevKit V1',
        pin: 'Reference Pinout (no .ino found in workspace)',
        role: 'Central microcontroller reading S1/S2 ADC & DHT11 data, driving LEDs, 16×2 LCD, and relay.',
        status: `${s.controlMode} · ${s.sensorFault ? 'Fault Lockout' : `ADC ${s.rawAdc} · ${s.moisture.toFixed(1)}%`}`,
      };
    case 'moisture_shallow':
      return {
        name: 'Soil Moisture Sensor (S1 · 15 cm)',
        pin: `${PINOUT.SENSOR_SHALLOW} · 3V3 · GND`,
        role: 'Capacitive v1.2 probe measuring shallow topsoil moisture near maize brace roots.',
        status: s.sensorFault ? 'FAULT (ADC 4095)' : `${s.moistureShallow.toFixed(1)}% · ADC ${s.rawAdcShallow}`,
      };
    case 'moisture_deep':
      return {
        name: 'Soil Moisture Sensor (S2 · 45 cm)',
        pin: `${PINOUT.SENSOR_DEEP} · 3V3 · GND`,
        role: 'Capacitive v1.2 probe monitoring deeper maize root-zone water penetration.',
        status: s.sensorFault ? 'FAULT (ADC 4095)' : `${s.moistureDeep.toFixed(1)}% · ADC ${s.rawAdcDeep}`,
      };
    case 'dht11':
      return {
        name: 'DHT11 Temp & Humidity Sensor',
        pin: `${PINOUT.DHT11} · 3V3 · GND`,
        role: 'Measures ambient air temperature and relative humidity inside a slatted radiation shield.',
        status: `CONNECTED · ${s.temperature.toFixed(1)}°C · ${Math.round(s.humidity)}% RH`,
      };
    case 'led_green':
      return {
        name: 'Green Status LED',
        pin: `${PINOUT.LED_GREEN} → 220Ω → GND`,
        role: 'Illuminates during normal soil moisture and healthy maize conditions.',
        status: s.ledGreen ? 'ON (Normal Condition)' : 'OFF',
      };
    case 'led_yellow':
      return {
        name: 'Yellow Warning LED',
        pin: `${PINOUT.LED_YELLOW} → 220Ω → GND`,
        role: 'Illuminates when soil moisture drops below the warning threshold.',
        status: s.ledYellow ? 'ON (Warning)' : 'OFF',
      };
    case 'led_red':
      return {
        name: 'Red Critical Alert LED',
        pin: `${PINOUT.LED_RED} → 220Ω → GND`,
        role: 'Blinks continuously during critical moisture stress or sensor fault.',
        status: s.ledRed ? 'BLINKING (Critical)' : 'OFF',
      };
    case 'lcd':
      return {
        name: '16×2 Character LCD Display (I2C)',
        pin: `GND · VCC · ${PINOUT.LCD_SDA} · ${PINOUT.LCD_SCL}`,
        role: 'Backlit 16×2 LCD with PCF8574 I2C backpack displaying live readings & status.',
        status: s.sensorFault
          ? '! SENSOR FAULT !'
          : `SOIL:${Math.round(s.moisture)}% TEMP:${Math.round(s.temperature)}C · PUMP:${s.irrigationOn ? 'ON' : 'OFF'}`,
      };
    case 'relay':
      return {
        name: '2-Channel Relay Module',
        pin: `${PINOUT.RELAY} · 5V · GND → Pump NO`,
        role: 'Electrically isolates ESP32 logic from the switched DC water pump circuit.',
        status: s.relayClosed ? 'ON (CLOSED — Energized)' : 'OFF (OPEN — Standby)',
      };
    case 'pump':
      return {
        name: 'DC Water Pump',
        pin: 'Switched via Relay NO Contact',
        role: 'Pumps water from the IBC tank through translucent manifolds and 3 maize drip lines.',
        status: `${s.pumpStatus}${s.irrigationOn ? ' · Flowing to Roots' : ''}`,
      };
    case 'breadboard':
      return {
        name: '830-Point Solderless Breadboard',
        pin: '+5V / GND Power Distribution Rails',
        role: 'Hosts ESP32 headers, 220 Ω LED resistors, status LEDs, and jumper buses.',
        status: 'Wired & Active',
      };
    case 'psu':
      return {
        name: 'Regulated 5V DC / 2A Power Supply',
        pin: PINOUT.POWER_RAIL,
        role: 'Powers ESP32 VIN, breadboard rails, LCD backlight, relay coils, and pump.',
        status: `${s.psuVoltage.toFixed(2)}V DC Output`,
      };
    default:
      return null;
  }
}

export function buildHUD(root, simState, actions) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="left-stack">
        <div class="title-card">
          <div class="title-row">
            <span class="brand-dot" id="hud-brand-dot"></span>
            <h1>ROOTSENSE</h1>
            <span class="sim-tag">Simulated Data</span>
          </div>
          <div class="title-sub">3D Maize &amp; IoT Engineering Digital Twin</div>
          <div class="stage-line">
            <span class="stage-pill" id="hud-stage-pill">Stage 1 · Normal Condition</span>
          </div>
          <div class="stage-desc" id="hud-stage-desc"></div>
          <div class="pipeline-strip" id="pipeline-strip">
            ${PIPELINE_NODES.map((n, i) => `<span class="pipe-node" data-step="${i}">${n}</span>`).join('')}
          </div>
        </div>

        <div class="inspector-card hidden" id="inspector-card">
          <div class="insp-head">
            <span class="insp-title" id="insp-title">Component</span>
            <button class="icon-close" id="insp-close" title="Close">×</button>
          </div>
          <div class="insp-pin" id="insp-pin"></div>
          <div class="insp-role" id="insp-role"></div>
          <div class="insp-status">
            <span id="insp-status-val">—</span>
            <button class="mini-action-btn" id="insp-back">Field View</button>
          </div>
        </div>

        <div class="legend-card hidden" id="legend-card">
          <div class="legend-title">
            <span>Signal Legend</span>
            <span style="color:#f0c46c;">Simulated Signals</span>
          </div>
          <div class="legend-grid">
            <span class="leg-item"><span class="leg-dot" style="background:#38c9e8"></span>Sensor → ESP32</span>
            <span class="leg-item"><span class="leg-dot" style="background:#f5b836"></span>Control → Relay / LED</span>
            <span class="leg-item"><span class="leg-dot" style="background:#b28cf5"></span>I2C → 16×2 LCD</span>
            <span class="leg-item"><span class="leg-dot" style="background:#f26438"></span>Switched → Pump</span>
          </div>
        </div>

        <div class="explain-card hidden" id="explain-card">
          <div class="explain-head">
            <span class="explain-title" id="exp-title">1. Soil Moisture Measurement</span>
            <button class="icon-close" id="exp-close" title="Close Walkthrough">×</button>
          </div>
          <div class="explain-desc" id="exp-desc"></div>
          <div class="explain-nav">
            <button class="exp-btn" id="exp-prev">← Prev</button>
            <span style="font-size:9.5px;color:#b9beae;" id="exp-count">Step 1 / 9</span>
            <button class="exp-btn" id="exp-next">Next →</button>
          </div>
        </div>
      </div>

      <div class="monitor-wrap">
        <button class="monitor-toggle-mobile" id="btn-mobile-monitor">Monitor ▾</button>

        <div class="telemetry-card" id="telemetry-card">
          <div class="panel-head">
            <span class="panel-title">Live Monitor</span>
            <div class="led-row" title="Mirrors 3D Breadboard LEDs">
              <span class="led-chip"><span class="mini-led green" id="mini-led-g"></span>G</span>
              <span class="led-chip"><span class="mini-led yellow" id="mini-led-y"></span>Y</span>
              <span class="led-chip"><span class="mini-led red" id="mini-led-r"></span>R</span>
            </div>
          </div>

          <div class="telemetry-grid">
            <div class="metric">
              <span class="metric-label">Soil Moisture</span>
              <span class="metric-value water" id="val-moisture">67.5%</span>
            </div>
            <div class="metric">
              <span class="metric-label">Raw ADC (12-bit)</span>
              <span class="metric-value" id="val-adc">1817</span>
            </div>
            <div class="metric">
              <span class="metric-label">Temperature</span>
              <span class="metric-value" id="val-temp">26.2°C</span>
            </div>
            <div class="metric">
              <span class="metric-label">Humidity</span>
              <span class="metric-value" id="val-humidity">58%</span>
            </div>
            <div class="metric">
              <span class="metric-label">Crop Health</span>
              <span class="metric-value small good" id="val-health">Healthy</span>
            </div>
            <div class="metric">
              <span class="metric-label">Crop Stress</span>
              <span class="metric-value small good" id="val-stress">Low</span>
            </div>
            <div class="metric">
              <span class="metric-label">Relay Status</span>
              <span class="metric-value small" id="val-relay">OFF (OPEN)</span>
            </div>
            <div class="metric">
              <span class="metric-label">Pump Status</span>
              <span class="metric-value small" id="val-pump">STANDBY</span>
            </div>
            <div class="metric" style="grid-column: span 2;">
              <span class="metric-label">Sensor Connectivity</span>
              <span class="metric-value small good" id="val-sensor">CONNECTED · PSU 5.02V DC</span>
            </div>
          </div>

          <div class="plot-bars">
            <div class="bar-row">
              <span class="bar-name">S1 · 15 cm</span>
              <div class="bar-track"><div class="bar-fill" id="bar-shallow" style="width:69%"></div></div>
              <span class="bar-pct" id="pct-shallow">69%</span>
            </div>
            <div class="bar-row">
              <span class="bar-name">S2 · 45 cm</span>
              <div class="bar-track"><div class="bar-fill" id="bar-deep" style="width:66%"></div></div>
              <span class="bar-pct" id="pct-deep">66%</span>
            </div>
          </div>

          <div class="thresh-box">
            <button class="thresh-toggle" id="thresh-toggle">
              <span>Maize Thresholds</span>
              <span id="thresh-summary">30 / 50 / 70% ▾</span>
            </button>
            <div class="thresh-sliders" id="thresh-sliders">
              <label class="thresh-row">
                <span>Dry Crit: <b id="lbl-dry">30%</b></span>
                <input type="range" id="rng-dry" min="15" max="40" value="30" />
              </label>
              <label class="thresh-row">
                <span>Warn: <b id="lbl-warn">50%</b></span>
                <input type="range" id="rng-warn" min="36" max="62" value="50" />
              </label>
              <label class="thresh-row">
                <span>Target: <b id="lbl-target">70%</b></span>
                <input type="range" id="rng-target" min="58" max="86" value="70" />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="center-banners">
      <div class="demo-banner hidden" id="demo-banner">
        <div class="demo-top">
          <span class="demo-title" id="demo-title">Demo · Stage 1/12</span>
          <div class="demo-actions">
            <button class="exp-btn" id="demo-pause">Pause</button>
            <button class="exp-btn" id="demo-restart">Restart</button>
            <button class="exp-btn" id="demo-exit">Exit</button>
          </div>
        </div>
        <div class="demo-desc" id="demo-desc"></div>
        <div class="demo-bar"><div class="demo-fill" id="demo-fill" style="width:8%"></div></div>
      </div>

      <div class="stress-banner hidden" id="stress-banner">
        <span class="stress-dot"></span>
        <span id="stress-banner-msg">Maize water stress detected — moisture critically low.</span>
        <button class="stress-cta" id="btn-banner-action">Irrigate</button>
      </div>
    </div>

    <div class="hud-bottom">
      <div class="mode-strip" id="mode-strip">
        <button class="step-btn" data-mode="normal">Normal</button>
        <button class="step-btn" data-mode="warning">Warning</button>
        <button class="step-btn" data-mode="critical">Critical</button>
        <button class="step-btn" data-mode="irrigation">Irrigation</button>
        <button class="step-btn" data-mode="recovery">Recovery</button>
        <button class="step-btn" data-mode="fault">Sensor Failure</button>
        <button class="step-btn" data-mode="heat">Heatwave</button>
        <button class="step-btn" data-mode="rain">Rainfall</button>
      </div>

      <div class="control-dock">
        <button class="ctrl-btn demo-cta" id="btn-demo">START ROOTSENSE DEMO</button>
        <span class="dock-sep"></span>
        <button class="ctrl-btn active" id="btn-playpause">Pause</button>
        <button class="ctrl-btn" id="btn-reset">Reset</button>
        <button class="ctrl-btn active" id="btn-mode-toggle" title="Toggle Auto / Manual Control">Auto</button>
        <button class="ctrl-btn" id="btn-irrigation">Pump: OFF</button>
        <span class="dock-sep"></span>
        <button class="ctrl-btn" id="btn-circuit">Circuit View</button>
        <button class="ctrl-btn" id="btn-explain">Explain</button>
        <button class="ctrl-btn" id="btn-underground">Roots</button>
        <span class="dock-sep"></span>
        <button class="ctrl-btn" id="btn-cam-default">Field</button>
        <button class="ctrl-btn" id="btn-cam-hw">Hardware</button>
        <button class="ctrl-btn" id="btn-cam-top">Top</button>
        <button class="ctrl-btn" id="btn-cam-side">Side</button>
        <button class="ctrl-btn" id="btn-zoom-in" title="Zoom In">+</button>
        <button class="ctrl-btn" id="btn-zoom-out" title="Zoom Out">−</button>
      </div>

      <div class="hint-text">Click any hardware component or ESP32 pin to zoom &amp; inspect · C Circuit · E Explain · U Roots · Space Pause</div>
    </div>
  `;

  const el = {
    brandDot: root.querySelector('#hud-brand-dot'),
    stagePill: root.querySelector('#hud-stage-pill'),
    stageDesc: root.querySelector('#hud-stage-desc'),
    pipeNodes: Array.from(root.querySelectorAll('.pipe-node')),
    inspCard: root.querySelector('#inspector-card'),
    inspTitle: root.querySelector('#insp-title'),
    inspPin: root.querySelector('#insp-pin'),
    inspRole: root.querySelector('#insp-role'),
    inspStatusVal: root.querySelector('#insp-status-val'),
    legendCard: root.querySelector('#legend-card'),
    explainCard: root.querySelector('#explain-card'),
    expTitle: root.querySelector('#exp-title'),
    expDesc: root.querySelector('#exp-desc'),
    expCount: root.querySelector('#exp-count'),
    telemetryCard: root.querySelector('#telemetry-card'),
    btnMobileMon: root.querySelector('#btn-mobile-monitor'),
    miniG: root.querySelector('#mini-led-g'),
    miniY: root.querySelector('#mini-led-y'),
    miniR: root.querySelector('#mini-led-r'),
    valMoisture: root.querySelector('#val-moisture'),
    valAdc: root.querySelector('#val-adc'),
    valTemp: root.querySelector('#val-temp'),
    valHumidity: root.querySelector('#val-humidity'),
    valHealth: root.querySelector('#val-health'),
    valStress: root.querySelector('#val-stress'),
    valRelay: root.querySelector('#val-relay'),
    valPump: root.querySelector('#val-pump'),
    valSensor: root.querySelector('#val-sensor'),
    barShallow: root.querySelector('#bar-shallow'),
    pctShallow: root.querySelector('#pct-shallow'),
    barDeep: root.querySelector('#bar-deep'),
    pctDeep: root.querySelector('#pct-deep'),
    threshSummary: root.querySelector('#thresh-summary'),
    threshSliders: root.querySelector('#thresh-sliders'),
    lblDry: root.querySelector('#lbl-dry'),
    lblWarn: root.querySelector('#lbl-warn'),
    lblTarget: root.querySelector('#lbl-target'),
    rngDry: root.querySelector('#rng-dry'),
    rngWarn: root.querySelector('#rng-warn'),
    rngTarget: root.querySelector('#rng-target'),
    demoBanner: root.querySelector('#demo-banner'),
    demoTitle: root.querySelector('#demo-title'),
    demoDesc: root.querySelector('#demo-desc'),
    demoFill: root.querySelector('#demo-fill'),
    demoPause: root.querySelector('#demo-pause'),
    stressBanner: root.querySelector('#stress-banner'),
    stressBannerMsg: root.querySelector('#stress-banner-msg'),
    btnBannerAction: root.querySelector('#btn-banner-action'),
    btnPlayPause: root.querySelector('#btn-playpause'),
    btnModeToggle: root.querySelector('#btn-mode-toggle'),
    btnIrrigation: root.querySelector('#btn-irrigation'),
    btnCircuit: root.querySelector('#btn-circuit'),
    btnExplain: root.querySelector('#btn-explain'),
    btnUnderground: root.querySelector('#btn-underground'),
    modeBtns: Array.from(root.querySelectorAll('[data-mode]')),
  };

  // Wire controls
  root.querySelector('#btn-demo').addEventListener('click', () => actions.startDemo());
  el.demoPause.addEventListener('click', () => actions.toggleDemoPause());
  root.querySelector('#demo-restart').addEventListener('click', () => actions.startDemo());
  root.querySelector('#demo-exit').addEventListener('click', () => actions.stopDemo());

  el.btnPlayPause.addEventListener('click', () => {
    if (simState.running) actions.pause();
    else actions.start();
  });
  root.querySelector('#btn-reset').addEventListener('click', () => actions.reset());
  el.btnModeToggle.addEventListener('click', () => {
    actions.setControlMode(simState.controlMode === 'AUTO' ? 'MANUAL' : 'AUTO');
  });
  el.btnIrrigation.addEventListener('click', () => actions.toggleIrrigation());
  el.btnCircuit.addEventListener('click', () => actions.toggleCircuitView());
  el.btnExplain.addEventListener('click', () => actions.toggleExplainMode());
  el.btnUnderground.addEventListener('click', () => actions.toggleUnderground());

  root.querySelector('#btn-cam-default').addEventListener('click', () => actions.setCamera('default'));
  root.querySelector('#btn-cam-hw').addEventListener('click', () => actions.setCamera('hardware'));
  root.querySelector('#btn-cam-top').addEventListener('click', () => actions.setCamera('top'));
  root.querySelector('#btn-cam-side').addEventListener('click', () => actions.setCamera('side'));
  root.querySelector('#btn-zoom-in').addEventListener('click', () => actions.zoom(-1.8));
  root.querySelector('#btn-zoom-out').addEventListener('click', () => actions.zoom(1.8));

  root.querySelector('#exp-close').addEventListener('click', () => actions.closeExplainMode());
  root.querySelector('#exp-prev').addEventListener('click', () => actions.stepExplain(-1));
  root.querySelector('#exp-next').addEventListener('click', () => actions.stepExplain(1));

  root.querySelector('#insp-close').addEventListener('click', () => {
    actions.selectComponent(null);
    actions.selectPin(null);
  });
  root.querySelector('#insp-back').addEventListener('click', () => {
    actions.selectComponent(null);
    actions.selectPin(null);
    actions.setCamera('default');
  });

  el.btnMobileMon.addEventListener('click', () => {
    const open = el.telemetryCard.classList.toggle('mobile-open');
    el.btnMobileMon.textContent = open ? 'Monitor ▴' : 'Monitor ▾';
  });

  el.btnBannerAction.addEventListener('click', () => {
    if (simState.sensorFault) actions.toggleSensorFault();
    else actions.setIrrigation(true);
  });

  root.querySelector('#thresh-toggle').addEventListener('click', () => {
    el.threshSliders.classList.toggle('open');
  });
  const syncThresholds = () => {
    actions.setThresholds({
      dry: Number(el.rngDry.value),
      warn: Number(el.rngWarn.value),
      target: Number(el.rngTarget.value),
    });
  };
  el.rngDry.addEventListener('input', syncThresholds);
  el.rngWarn.addEventListener('input', syncThresholds);
  el.rngTarget.addEventListener('input', syncThresholds);

  // 8-mode strip (Normal, Warning, Critical, Irrigation, Recovery, Sensor Failure, Heatwave, Rainfall)
  el.modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.getAttribute('data-mode');
      if (m === 'normal') actions.jumpToStage(1);
      else if (m === 'warning') actions.jumpToStage(2);
      else if (m === 'critical') actions.jumpToStage(3);
      else if (m === 'irrigation') actions.jumpToStage(4);
      else if (m === 'recovery') actions.jumpToStage(5);
      else if (m === 'fault') actions.toggleSensorFault();
      else if (m === 'heat') actions.toggleHeatwave();
      else if (m === 'rain') actions.toggleRainfall();
    });
  });

  function barColor(pct) {
    if (simState.sensorFault) return '#d45044';
    if (pct >= simState.thresholdWarn) return '#48a2cf';
    if (pct > simState.thresholdDry) return '#d89635';
    return '#d45044';
  }

  function update(elapsed = 0) {
    const info = simState.getStageInfo();
    el.stagePill.textContent = simState.sensorFault
      ? 'FAULT · Sensor Disconnected'
      : `Stage ${info.id} · ${info.name}`;
    el.stagePill.className = 'stage-pill';
    if (simState.sensorFault) el.stagePill.classList.add('fault');
    else if (simState.stage === 3) el.stagePill.classList.add('warn');
    else if (simState.stage === 4 || simState.irrigationOn || simState.rainfallOn) el.stagePill.classList.add('water');

    el.brandDot.style.background = simState.sensorFault
      ? '#d45044'
      : simState.stressAlert
      ? '#d89635'
      : simState.irrigationOn || simState.rainfallOn
      ? '#48a2cf'
      : '#6ead52';

    el.stageDesc.textContent = simState.statusMessage;

    el.pipeNodes.forEach((node, idx) => {
      node.className = 'pipe-node';
      if (idx < simState.pipelineStep) node.classList.add('done');
      else if (idx === simState.pipelineStep) node.classList.add('active');
    });

    const redHz = simState.sensorFault ? 14.0 : 7.0;
    const redVisible = simState.ledRed && (!simState.ledRedBlink || Math.sin(elapsed * redHz) > -0.05);
    el.miniG.classList.toggle('on', simState.ledGreen);
    el.miniY.classList.toggle('on', simState.ledYellow);
    el.miniR.classList.toggle('on', redVisible);

    el.valMoisture.textContent = simState.sensorFault ? 'ERR' : `${simState.moisture.toFixed(1)}%`;
    el.valMoisture.className = `metric-value ${
      simState.sensorFault || simState.moisture <= simState.thresholdDry
        ? 'danger'
        : simState.moisture < simState.thresholdWarn
        ? 'warn'
        : 'water'
    }`;

    el.valAdc.textContent = simState.sensorFault ? '4095 (ERR)' : String(simState.rawAdc);
    el.valTemp.textContent = `${simState.temperature.toFixed(1)}°C`;
    el.valTemp.className = `metric-value ${simState.temperature >= 36 ? 'warn' : ''}`;
    el.valHumidity.textContent = `${Math.round(simState.humidity)}%`;

    el.valHealth.textContent = simState.cropHealth;
    el.valHealth.className = `metric-value small ${
      simState.sensorFault
        ? 'danger'
        : simState.cropHealth === 'Healthy' || simState.cropHealth === 'Recovering'
        ? 'good'
        : simState.cropHealth === 'Rehydrating'
        ? 'water'
        : simState.cropHealth === 'Mild Stress'
        ? 'warn'
        : 'danger'
    }`;

    el.valStress.textContent = simState.waterStressLevel;
    el.valStress.className = `metric-value small ${
      simState.waterStressLevel === 'Low' ? 'good' : simState.waterStressLevel.startsWith('Mod') ? 'warn' : 'danger'
    }`;

    el.valRelay.textContent = simState.relayClosed ? 'ON (CLOSED)' : 'OFF (OPEN)';
    el.valRelay.className = `metric-value small ${simState.relayClosed ? 'good' : ''}`;

    el.valPump.textContent = simState.pumpStatus;
    el.valPump.className = `metric-value small ${
      simState.pumpStatus === 'RUNNING' ? 'good' : simState.pumpStatus === 'LOCKOUT' ? 'danger' : ''
    }`;

    el.valSensor.textContent = simState.sensorFault
      ? `DISCONNECTED · ${simState.psuVoltage.toFixed(2)}V DC`
      : `CONNECTED · ${simState.psuVoltage.toFixed(2)}V DC`;
    el.valSensor.className = `metric-value small ${simState.sensorFault ? 'danger' : 'good'}`;

    const ps = simState.sensorFault ? 0 : Math.round(simState.moistureShallow);
    const pd = simState.sensorFault ? 0 : Math.round(simState.moistureDeep);
    el.barShallow.style.width = `${ps}%`;
    el.barShallow.style.background = barColor(ps);
    el.pctShallow.textContent = simState.sensorFault ? 'ERR' : `${ps}%`;
    el.barDeep.style.width = `${pd}%`;
    el.barDeep.style.background = barColor(pd);
    el.pctDeep.textContent = simState.sensorFault ? 'ERR' : `${pd}%`;

    el.threshSummary.textContent = `${simState.thresholdDry} / ${simState.thresholdWarn} / ${simState.thresholdTarget}% ▾`;
    el.lblDry.textContent = `${simState.thresholdDry}%`;
    el.lblWarn.textContent = `${simState.thresholdWarn}%`;
    el.lblTarget.textContent = `${simState.thresholdTarget}%`;

    el.demoBanner.classList.toggle('hidden', !simState.demoActive);
    if (simState.demoActive) {
      const ds = DEMO_STAGES[simState.demoStage - 1] || DEMO_STAGES[0];
      el.demoTitle.textContent = `Demo · Stage ${ds.id}/12: ${ds.title}`;
      el.demoDesc.textContent = ds.desc;
      el.demoFill.style.width = `${Math.round((ds.id / 12) * 100)}%`;
      el.demoPause.textContent = simState.demoPaused ? 'Resume' : 'Pause';
    }

    el.stressBanner.classList.toggle('hidden', !simState.stressAlert || simState.demoActive);
    if (simState.sensorFault) {
      el.stressBannerMsg.textContent = 'Soil sensor fault! Pump safely locked OPEN.';
      el.btnBannerAction.textContent = 'Restore';
    } else {
      el.stressBannerMsg.textContent = 'Maize water stress detected — moisture critically low.';
      el.btnBannerAction.textContent = 'Irrigate';
    }

    const pinInfo = simState.selectedPin ? ESP32_PINS[simState.selectedPin] : null;
    const det = pinInfo
      ? {
          name: `ESP32 Pin · ${pinInfo.label}`,
          pin: `${pinInfo.dir} → ${pinInfo.target}`,
          role: pinInfo.role,
          status: 'Connected (Reference Pinout)',
        }
      : simState.selectedComponent
      ? getComponentDetails(simState.selectedComponent, simState)
      : null;

    el.inspCard.classList.toggle('hidden', !det);
    if (det) {
      el.inspTitle.textContent = det.name;
      el.inspPin.textContent = pinInfo ? det.pin : `Connections: ${det.pin}`;
      el.inspRole.textContent = det.role;
      el.inspStatusVal.textContent = det.status;
    }

    el.legendCard.classList.toggle('hidden', !simState.circuitView);
    el.explainCard.classList.toggle('hidden', !simState.explainActive);
    if (simState.explainActive) {
      const es = EXPLAIN_STEPS[simState.explainStep] || EXPLAIN_STEPS[0];
      el.expTitle.textContent = es.title;
      el.expDesc.textContent = es.desc;
      el.expCount.textContent = `Step ${simState.explainStep + 1} / ${EXPLAIN_STEPS.length}`;
    }

    el.btnPlayPause.textContent = simState.running ? 'Pause' : 'Resume';
    el.btnPlayPause.classList.toggle('active', simState.running);
    el.btnModeToggle.textContent = simState.controlMode === 'AUTO' ? 'Auto' : 'Manual';
    el.btnModeToggle.classList.toggle('active', simState.controlMode === 'AUTO');
    el.btnIrrigation.textContent = simState.irrigationOn ? 'Pump: ON' : 'Pump: OFF';
    el.btnIrrigation.classList.toggle('water-active', simState.irrigationOn);
    el.btnCircuit.classList.toggle('circuit-active', simState.circuitView);
    el.btnExplain.classList.toggle('explain-active', simState.explainActive);
    el.btnUnderground.classList.toggle('active', simState.undergroundView);

    el.modeBtns.forEach((btn) => {
      const m = btn.getAttribute('data-mode');
      btn.className = 'step-btn';
      if (m === 'fault' && simState.sensorFault) btn.classList.add('active', 'stress');
      else if (m === 'heat' && simState.heatwaveOn) btn.classList.add('active', 'warn');
      else if (m === 'rain' && simState.rainfallOn) btn.classList.add('active', 'water');
      else if (!simState.sensorFault && !simState.heatwaveOn && !simState.rainfallOn) {
        if (m === 'normal' && simState.stage === 1) btn.classList.add('active');
        if (m === 'warning' && simState.stage === 2) btn.classList.add('active', 'warn');
        if (m === 'critical' && simState.stage === 3) btn.classList.add('active', 'stress');
        if (m === 'irrigation' && simState.stage === 4) btn.classList.add('active', 'water');
        if (m === 'recovery' && simState.stage === 5) btn.classList.add('active');
      }
    });
  }

  update(0);
  return { update };
}
