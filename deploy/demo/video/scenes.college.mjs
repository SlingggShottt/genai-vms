// The college demo video: the whole application, explained with the college cameras only.
// All six cameras are on the live wall (3 college + 3 bus station); every other example (playback,
// search, events, incidents, chat, timeline, cases) uses the three college cameras.
// Captions are short on purpose: encode.py puts them in a black strip under the picture.
//
//   VIDEO_MODE=college VIDEO_OUT=out-college SCENES_FILE=./scenes.college.mjs VMS_DEMO_ACCOUNT=1 \
//   ENCODE_EACH=1 node record.mjs            (with the six live streams running: .demo/demo-day.sh)
import fs from 'node:fs';
import path from 'node:path';

const fig = (HERE, name) => fs.readFileSync(path.join(HERE, 'slides', `${name}.svg`), 'utf8');
const slide = (title, body = '', svg = '') => `<h1>${title}</h1>${body ? `<p>${body}</p>` : ''}${svg}`;
const pick = async (select, re) => {
  const value = await select.evaluate((el, src) => {
    const o = [...el.options].find((x) => new RegExp(src, 'i').test(x.textContent));
    return o?.value ?? null;
  }, re);
  if (value === null) throw new Error(`no option matching ${re}`);
  await select.selectOption(value);
};
const nav = (r, href) => r.click(r.page.locator(`a[href="${href}"]`));
const scrollContent = async (r, dy) => {
  await r.glide(760, 560, 450);
  await r.scroll(dy);
};
const api = (c) => `${c.BASE.replace(':5173', ':8000')}/api/v1`;
/** Switch cameras through the API: only the codes in `enabled` stay on (restores everything else untouched). */
async function setCameras(c, enabledCodes) {
  const base = api(c);
  const login = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: c.env.VMS_ADMIN_EMAIL, password: c.env.VMS_ADMIN_PASSWORD }),
  });
  const { access_token: token } = await login.json();
  const h = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
  const cams = (await (await fetch(`${base}/cameras?limit=100`, { headers: h })).json()).items;
  for (const cam of cams) {
    const want = enabledCodes.includes(cam.code) || (enabledCodes === 'all6' && SIX.includes(cam.code));
    if (cam.enabled !== want) await fetch(`${base}/cameras/${cam.id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ enabled: want }) });
  }
}
const SIX = ['college-exit-gate', 'college-entry-gate', 'college-hod-cabin', 'bus-g331', 'bus-g340', 'bus-g505'];
const COLLEGE = ['college-exit-gate', 'college-entry-gate', 'college-hod-cabin'];
const videosPlaying = (n) =>
  `() => [...document.querySelectorAll('video')].filter((v) => v.readyState >= 2 && v.videoWidth > 0).length >= ${n}`;

export const scenes = [
  {
    id: 'c00-intro',
    title: 'Title and the system on one page',
    login: true,
    run: async (r, c) => {
      await r.page.goto(`${c.BASE}/login`);
      await r.slide(
        `<div class="big" style="font-size:84px">GenAI-VMS</div><h1 style="font-size:44px;font-weight:600">Reasoning-based video analytics for CCTV</h1>` +
          `<p>Search what happened in plain words · understand incidents phase by phase · ask questions and get cited answers</p>` +
          `<p style="font-size:22px">Runs on a laptop with a 4 GB GPU</p>`,
      );
      await r.cap('GenAI-VMS: ask questions of CCTV footage and get answers that cite their evidence');
      await r.hold(6500);
      await r.slide(slide('The system on one page', '', fig(c.HERE, 'big_picture')));
      await r.cap('Cameras record, AI builds a digital twin of every clip; search, alerts and reports all read it');
      await r.hold(15000);
      await r.slide(null);
    },
  },
  {
    id: 'c01-live',
    title: 'Login and the live wall with all six cameras',
    login: true,
    run: async (r, c) => {
      const { page } = r;
      await page.goto(`${c.BASE}/login`);
      await r.cap('Sign in as the demo operator');
      await r.type(page.getByLabel('Email'), c.env.VMS_ADMIN_EMAIL);
      await r.type(page.getByLabel('Password'), c.env.VMS_ADMIN_PASSWORD);
      await r.click(page.getByRole('button', { name: /sign in/i }));
      await page.waitForURL(`${c.BASE}/`);
      await r.click(page.getByRole('button', { name: '6 tiles' }));
      await page.waitForFunction(videosPlaying(6), null, { timeout: 90000 });
      await r.cap('Live wall: six cameras at once. Top row: the three college cameras. Bottom row: bus station');
      await r.hold(10000);
      await r.hover(page.getByText('College exit gate', { exact: false }).first());
      await r.cap('From here on, every example uses the college cameras');
      await r.hold(6000);
      await r.click(page.getByRole('button', { name: '1 tile' }));
      await r.cap('One tile for a closer look: the HOD cabin entrance');
      await r.hold(5000);
      await r.click(page.getByRole('button', { name: '6 tiles' }));
      await r.hover(page.getByRole('button', { name: 'Acknowledge' }).first());
      await r.cap('New alerts appear here as they happen; acknowledge, resolve or open each one');
      await r.hold(7000);
    },
  },
  {
    id: 'c02-playback',
    title: 'Playback of the college exit gate with the digital twin',
    run: async (r, c) => {
      const { page } = r;
      await nav(r, '/playback');
      await r.cap('Playback: pick a camera and a time range, the recording plays as video');
      const cam = page.locator('#playback-camera');
      await r.hover(cam);
      await pick(cam, 'College exit gate');
      const t0 = c.window.start.getTime() + 20_000;
      for (const [id, at] of [['#playback-start', t0], ['#playback-end', t0 + 200_000]]) {
        const el = page.locator(id);
        await r.hover(el, { ms: 450 });
        await el.fill(c.localInput(new Date(at)));
        await r.hold(300);
      }
      await r.click(page.getByRole('button', { name: 'Load' }));
      await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2, null, { timeout: 60000 });
      const vb = await page.locator('video').first().boundingBox();
      await r.glide(vb.x + 50, vb.y + vb.height - 56, 800);
      await page.locator('video').first().evaluate((v) => v.play());
      await page.waitForFunction(() => document.querySelector('video').currentTime > 1, null, { timeout: 30000 });
      await r.cap('The boxes and ids are the digital twin: what the AI found and tracks in every frame');
      await r.hold(11000);
      await r.click(page.getByRole('button', { name: /Detections on/ }));
      await r.cap('Detections can be switched off; the video is never altered');
      await r.hold(4000);
      await r.click(page.getByRole('button', { name: /Detections off/ }));
      await r.cap('Scrub anywhere on the timeline; the bar above shows how much footage exists');
      const bar = page.getByRole('slider', { name: 'Playback timeline' });
      const b = await bar.boundingBox();
      await r.glide(b.x + b.width * 0.55, b.y + b.height / 2, 900);
      await page.mouse.click(b.x + b.width * 0.55, b.y + b.height / 2);
      await r.hold(7000);
    },
  },
  {
    id: 'c03-search',
    title: 'Search in plain words on the college cameras',
    llm: true,
    run: async (r, c) => {
      const { page } = r;
      const resultsReady = () =>
        page.locator('section[aria-label="Results"] article, section[aria-label="Results"] li').first().waitFor({ timeout: 120000 });
      await nav(r, '/search');
      await r.cap('Search footage in plain words; no camera or time needed, here narrowed to one camera');
      await r.click(page.getByRole('button', { name: 'Fast', exact: true }));
      const camSel = page.locator('select').first();
      await r.hover(camSel);
      await pick(camSel, 'college-exit-gate');
      await r.type(page.getByLabel('Describe what to find'), 'a security guard in a blue uniform');
      await r.hold(500);
      await r.click(page.getByRole('button', { name: 'Search', exact: true }));
      await resultsReady();
      await page.waitForTimeout(1500);
      await r.cap('Fast mode: a fraction of a second, ranked by how well the pictures match the sentence');
      await r.hold(9000);
      await r.click(page.getByRole('button', { name: 'Reason', exact: true }));
      await r.click(page.getByRole('button', { name: 'Search', exact: true }));
      await r.cap('Reason mode: a language model re-reads the best candidates (about 10-15 s on this laptop)');
      await page.getByText(/ranked with reasoning/).waitFor({ timeout: 120000 });
      await page.waitForTimeout(1500);
      await r.hold(5000);
      await r.cap('"Why this result": the model score, its reason, and what the records could not confirm');
      await r.hover(page.getByText('Why this result').first());
      await r.hold(9000);
      await r.cap('Every result opens at that moment in the recording');
      await r.click(page.getByRole('link', { name: /Open in playback/ }).first());
      await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2, null, { timeout: 60000 });
      await page.locator('video').first().evaluate((v) => v.play()).catch(() => {});
      await r.hold(7500);
      await nav(r, '/search');
      await r.click(page.getByRole('button', { name: 'Fast', exact: true }));
      await pick(page.locator('select').first(), 'college-hod-cabin');
      await r.type(page.getByLabel('Describe what to find'), 'a person using the kiosk');
      await r.click(page.getByRole('button', { name: 'Search', exact: true }));
      await resultsReady();
      await page.waitForTimeout(1500);
      await r.cap('Same idea on the HOD cabin camera: a person using the library kiosk');
      await r.hold(8000);
    },
  },
  {
    id: 'c04-events',
    title: 'Events verified by the vision model',
    run: async (r, c) => {
      const { page } = r;
      const alertId = c.psql("select a.id from core.alerts a where a.camera_id='college-exit-gate' and a.event_type='loitering' and a.status='open' order by a.start_ts limit 1");
      await nav(r, '/events');
      await r.cap('Events: six cheap rules watch every clip; a vision model double-checks what they find');
      await r.hold(4500);
      const camSel = page.locator('#events-camera');
      await r.hover(camSel);
      await pick(camSel, 'College exit gate');
      await r.cap('Filter by camera, severity, status or time: here the college exit gate');
      await r.hold(4500);
      await r.click(page.locator(`a[href="/events/${alertId}"]`));
      await page.locator('video').first().waitFor();
      await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2, null, { timeout: 60000 });
      await page.locator('video').first().evaluate((v) => v.play()).catch(() => {});
      await r.cap('One event: the clip, the keyframes, and a caption written by the vision model with its confidence');
      await r.hold(9000);
      await r.hover(page.getByText(/Verified by the vision model/));
      await r.cap('If the model had said "no", this would be kept for audit but never shown to an operator');
      await r.hold(6500);
      await scrollContent(r, 480);
      await r.cap('The keyframes are the evidence the model looked at');
      await r.hold(5000);
      const ack = page.locator('main').getByRole('button', { name: 'Acknowledge' }).first();
      if (await ack.count()) {
        await r.click(ack);
        await r.cap('Acknowledge with a note, resolve it, or save it to a case; every action is audited');
        const dlg = page.getByRole('dialog');
        await r.type(dlg.getByRole('textbox'), 'Reviewed the clip; a person waiting at the gate, no action needed.');
        await r.hold(600);
        await r.click(dlg.getByRole('button', { name: 'Acknowledge' }));
        await r.hold(4500);
      }
      await nav(r, '/events');
      await pick(page.locator('#events-camera'), 'HOD cabin');
      const hodId = c.psql("select a.id from core.alerts a where a.camera_id='college-hod-cabin' and a.event_type='intrusion' and a.status='open' order by a.start_ts limit 1");
      await r.cap('The HOD cabin entrance: a visit outside the zone\'s 09:00-17:00 schedule is an after-hours intrusion');
      await r.hold(4500);
      await r.click(page.locator(`a[href="/events/${hodId}"]`));
      await page.locator('video').first().waitFor();
      await page.locator('video').first().evaluate((v) => v.play()).catch(() => {});
      await r.cap('This one was analysed automatically: the report is linked right here under "Reasoning"');
      await r.hold(8000);
    },
  },
  {
    id: 'c05-analyze',
    title: 'Analyse incident on a college event (sped up)',
    llm: true,
    run: async (r, c) => {
      const { page } = r;
      const alertId = c.psql(
        "select a.id from core.alerts a where a.camera_id='college-exit-gate' and a.status in ('open','acknowledged') and not exists (select 1 from reasoning.incidents i where a.event_id = any(i.event_ids) and i.status <> 'failed') order by a.start_ts desc limit 1",
      );
      if (!alertId) throw new Error('no college exit-gate event without a report left to analyse');
      await nav(r, '/events');
      await pick(page.locator('#events-camera'), 'College exit gate');
      await r.hold(1200);
      await r.click(page.locator(`a[href="/events/${alertId}"]`));
      await page.locator('video').first().waitFor();
      await r.cap('Why did it happen? Click "Analyse incident": the system finds the phases and writes a cited report');
      await r.hold(4500);
      await r.click(page.getByRole('button', { name: 'Analyse incident' }));
      await r.speedStart(10);
      const stages = [
        [/locating|queued|starting/i, 'Step 1: where are the five phases in time? A vision model looks at five frames'],
        [/reading/i, 'Step 2: read each phase, camera by camera, as evidence items with ids'],
        [/writ|report|final/i, 'Step 3: write the report; every claim must cite evidence, uncited claims are dropped'],
      ];
      let shown = -1;
      const done = page.locator('main a[href^="/incidents/"]').filter({ hasNotText: /^Analysing/ });
      for (let waited = 0; waited < 600000 && !(await done.count()); waited += 1500) {
        const txt = await page.getByRole('status').first().innerText().catch(() => '');
        const k = stages.findIndex(([re]) => re.test(txt));
        if (k > shown) {
          shown = k;
          await r.cap(stages[k][1]);
        }
        await page.waitForTimeout(1500);
      }
      await r.speedEnd();
      await r.cap('The report is ready, with a summary here and the full report one click away');
      await r.hold(6500);
    },
  },
  {
    id: 'c06-incident',
    title: 'The incident report with citations',
    run: async (r) => {
      const { page } = r;
      await nav(r, '/incidents');
      await r.cap('Incidents: reports written from the footage, each with a severity and a confidence');
      await r.hold(5500);
      await r.click(page.locator('main a[href^="/incidents/"]').filter({ hasText: /college-hod-cabin/ }).first());
      await page.getByRole('heading', { name: 'Phases' }).waitFor({ timeout: 30000 });
      await r.cap('The phase timeline: baseline, action, aftermath; each phase is a clickable span of the recording');
      await r.hold(6500);
      await r.click(page.getByRole('button', { name: 'Play' }).first());
      await r.cap('Play any phase: the player jumps to that stretch of the footage');
      await r.hold(7000);
      await scrollContent(r, 520);
      await r.cap('Every sentence cites evidence: the chips point at the exact frame or answer it came from');
      await r.hold(6000);
      await r.click(page.getByRole('button', { name: /^Evidence ev-/ }).first());
      await r.hold(5000);
      await scrollContent(r, 700);
      await r.cap('"What this report cannot tell": it states its own limits and records which model wrote it');
      await r.hold(6500);
      await r.hover(page.getByRole('button', { name: /Download PDF/ }));
      await r.cap('Download the report as a PDF');
      await r.hold(3500);
    },
  },
  {
    id: 'c07-assistant',
    title: 'Assistant chat about the college cameras',
    llm: true,
    run: async (r) => {
      const { page } = r;
      await nav(r, '/assistant');
      await r.click(page.getByRole('button', { name: 'New conversation' }));
      await r.cap('Assistant: ask in chat; it can only use seven fixed lookups and never writes database queries');
      await r.hold(5000);
      const box = page.getByLabel('Ask a question');
      const ask = async (q, line) => {
        await r.type(box, q);
        await r.hold(500);
        await r.click(page.getByRole('button', { name: 'Send' }));
        await r.cap(line);
        await page.getByRole('button', { name: 'Stop' }).waitFor({ timeout: 20000 }).catch(() => {});
        await page.getByRole('button', { name: 'Stop' }).waitFor({ state: 'detached', timeout: 180000 });
        await r.hold(8500);
      };
      await ask('What happened on college-hod-cabin today?', 'The answer starts with what the lookup found, and the chips are real records you can open');
      await ask('Were there any crowding events on college-exit-gate today?', 'It names the camera and the times, and shows what it looked up');
      await r.hover(page.getByLabel('What the assistant looked up').last());
      await r.hold(4500);
      await ask('Find a person on a motorbike', 'The same search as the Search page, from chat, with the matches cited');
    },
  },
  {
    id: 'c08-timeline',
    title: 'Timeline: lanes per camera and synced playback (college cameras only)',
    before: (c) => setCameras(c, COLLEGE), // the synced player takes the first lanes: keep the college cameras only
    after: (c) => setCameras(c, 'all6'),
    run: async (r) => {
      const { page } = r;
      await nav(r, '/timeline');
      await r.cap('Timeline: one lane per camera, with its events and incident reports over a chosen period');
      await r.hold(6000);
      const lane = (code) => page.getByRole('group', { name: new RegExp(`Timeline of ${code}`) });
      const markerXs = async (code) =>
        (await lane(code).locator('button[aria-label*=" event at "]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))).map((b) => b.x);
      const drag = async (code, x0, x1) => {
        const lb = await lane(code).boundingBox();
        const y = lb.y + lb.height * 0.5;
        await r.glide(x0, y, 800);
        await page.mouse.down();
        for (let i = 1; i <= 16; i++) {
          await page.mouse.move(x0 + (x1 - x0) * (i / 16), y);
          await r.hold(45);
        }
        await page.mouse.up();
      };
      const xs = [...(await markerXs('college-hod-cabin')), ...(await markerXs('college-exit-gate')), ...(await markerXs('college-entry-gate'))];
      await r.cap('Drag across a lane to pick a period, then zoom in on it');
      await drag('college-hod-cabin', Math.min(...xs) - 14, Math.max(...xs) + 24);
      await r.hold(2500);
      await r.click(page.getByRole('button', { name: 'Zoom to selection' }));
      await r.cap('Every event is a bar you can press: type, time, and links to the event or its report');
      await r.hold(3000);
      const marker = lane('college-hod-cabin').locator('button[aria-label*=" event at "]').first();
      const mb = await marker.boundingBox();
      await r.glide(mb.x + mb.width / 2, mb.y + mb.height / 2, 800);
      await page.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2);
      await r.hold(6500);
      const lb = await lane('college-hod-cabin').boundingBox();
      await r.cap('Select a period, then play the cameras together from one playhead');
      await drag('college-hod-cabin', lb.x + lb.width * 0.25, lb.x + lb.width * 0.6);
      await r.hold(3000);
      await r.click(page.getByRole('button', { name: /Play \d cameras together/ }));
      await page.waitForFunction(() => [...document.querySelectorAll('video')].some((v) => v.readyState >= 2), null, { timeout: 60000 });
      await page.waitForTimeout(1500);
      await scrollContent(r, 430);
      // the Play button sits below the grid, outside the picture: press it without scrolling to it
      await page.getByRole('button', { name: 'Play', exact: true }).evaluate((el) => el.click());
      await r.cap('The same moment on every camera, in sync: the three college cameras');
      await r.hold(13000);
    },
  },
  {
    id: 'c09-cases',
    title: 'Cases: collect evidence into an investigation',
    run: async (r) => {
      const { page } = r;
      await nav(r, '/cases');
      await r.cap('Cases: bookmark events, reports, footage moments and searches into one investigation');
      await r.hold(4500);
      await r.click(page.locator('a[href^="/cases/"]').filter({ hasText: /Gate security review/ }).first());
      await r.cap('A case for the college gates: its events, a note, and links back to the footage');
      await r.hold(7500);
      await nav(r, '/cases');
      await r.click(page.locator('a[href^="/cases/"]').filter({ hasText: /HOD cabin/ }).first());
      await r.cap('Another case: the after-hours visits at the HOD cabin entrance and their reports');
      await r.hold(7000);
    },
  },
  {
    id: 'c10-reports',
    title: 'Daily security report',
    llm: false,
    run: async (r) => {
      const { page } = r;
      await nav(r, '/reports');
      await r.cap('Daily security reports: facts from fixed queries, a narrative written by the model and checked against them');
      await r.hold(5000);
      await r.click(page.locator('main a[href^="/reports/"]').first());
      await page.getByRole('heading', { name: /Daily security report/ }).waitFor({ timeout: 60000 });
      await r.cap('Counts by camera, type and hour, response times, and the incident reports; exportable as a PDF');
      await r.hold(8000);
      await scrollContent(r, 600);
      await r.hold(5500);
    },
  },
  {
    id: 'c11-settings',
    title: 'Settings: cameras, zones, camera links',
    run: async (r) => {
      const { page } = r;
      await r.click(page.locator('a[href="/settings"]'));
      await r.cap('Settings (admin): cameras can be added, edited, enabled or disabled without a restart');
      await r.hold(6500);
      await r.click(page.getByRole('link', { name: 'Zones' }));
      await pick(page.locator('#zones-camera'), 'College exit gate');
      await r.cap('Zones: areas drawn on a camera frame, such as the exit lane; the rules work on them');
      await r.hold(7000);
      await pick(page.locator('#zones-camera'), 'HOD cabin');
      await r.cap('The HOD cabin zone has a schedule: 09:00-17:00 is normal, any visit outside it is an alert');
      await r.hold(7000);
      await r.click(page.getByRole('link', { name: 'Camera links' }));
      await r.cap('Camera links tell the system which cameras are neighbours, so events can join across cameras');
      await r.hold(7500);
    },
  },
  {
    id: 'c12-outro',
    title: 'What we measured',
    login: true,
    run: async (r, c) => {
      await r.page.goto(`${c.BASE}/login`);
      await r.slide(slide('Speed on a 4 GB laptop GPU', '', fig(c.HERE, 'latency_chart')));
      await r.cap('Fast search 0.22 s, reason search about 15 s, perception uses 966 MB of GPU memory');
      await r.hold(10000);
      await r.slide(slide('Does search find the right clip?', '', fig(c.HERE, 'retrieval_chart')));
      await r.cap('36 queries on real footage: the right clip is in the top 10 for 67 % (reason), 56 % (fast), 24 % random');
      await r.hold(10000);
      await r.slide(`<div class="big" style="font-size:72px">GenAI-VMS</div><p>Search · understand · explain · ask, on a laptop</p><p style="font-size:22px">Every claim cites its evidence, and we report our results honestly</p>`);
      await r.cap('');
      await r.hold(5000);
    },
  },
];
