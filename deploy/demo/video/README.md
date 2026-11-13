# Demo video

Records a scripted walkthrough of the real UI (headless Brave, DevTools screencast) scene by scene,
then joins the scenes into one 1080p MP4 with captions drawn on screen. Nothing is mocked: it clicks
through the running stack, so it needs the stack up and fresh footage.

```bash
make up PROFILE=infra,core && deploy/demo/start.sh      # stack
make demo-refresh                                       # ~45 min: fresh footage, events, alerts (footage expires after 24 h)
docker start vms-camera-sim                             # live tiles (swap config/camera_sim.yaml for the MEVA + cam01 manifest first)
cd deploy/demo/video && npm i                           # once (playwright-core)
../../../.venv/bin/python export_slides.py              # study-guide figures -> slides/ (intro and outro)
node record.mjs --list                                  # scenes
node record.mjs                                         # all scenes (05-analyze waits for a real 2-4 min analysis, shown sped up)
node record.mjs 03-search 07-assistant                  # re-record only some
../../../.venv/bin/python assemble.py 00 01 02 03 04 05 06 07 08 09 10 11 13
```

Output: `out/final/GenAI-VMS-demo.mp4`, `.srt` (captions) and `narration.md` (the captions with timestamps,
to read aloud for a voice-over). Each scene is its own recording (`out/<scene>/`), so one that goes wrong
is re-recorded alone. Scenes marked `llm: true` clear the gateway's response cache first so model steps show
their real latency; waits on a model are shown sped up with a badge.

Notes
- `config/topology.yaml` (gitignored) is how the correlation container learns the camera links; links drawn
  in Settings only reach the host API. Events judged after the replay finish arrive too late to be grouped
  across cameras (each group closes before the next event arrives), so the video shows no linked groups.
- Scene `12-observability` (Grafana) is optional and off by default: most scrape targets read 0 on this setup.
- Frames are large (about 2.7 GB for the full set); delete `out/*/frames` after assembling.

## College demo mode (captions in a strip under the picture)

`scenes.college.mjs` is a second set of scenes: the whole application explained with one camera group
(the college cameras), all six cameras on the live wall. The captions are *not* drawn over the page: the
picture is recorded 1000 px tall and `encode.py` adds a black 80 px strip (7.4 % of 1080) under it and burns
the captions into that strip (ASS subtitles, one short line, "[sped up 10x]" prefix while a wait is sped up),
so nothing in the application is ever covered.

```bash
.demo/demo-day.sh                       # the six live streams (recording off)
cd deploy/demo/video && npm i
export VIDEO_MODE=college VIDEO_OUT=out-college SCENES_FILE=./scenes.college.mjs VMS_DEMO_ACCOUNT=1 ENCODE_EACH=1
node record.mjs                         # every scene; each is encoded at once and its frames deleted (disk is small)
VIDEO_OUT=out-college FINAL_NAME=GenAI-VMS-college-demo ../../../.venv/bin/python assemble.py c00 c01 c02 c03 c04 c05 c06 c07 c08 c09 c10 c11 c12
```

Notes: `VMS_DEMO_ACCOUNT=1` logs in as the account in `.demo/demo-account.txt`. Scenes pick the college events
from the database, so re-recording `c04`/`c05` needs open college events that have no report yet. The final
join uses ffmpeg's concat *filter*: joining the scene files by stream copy gave broken timestamps.
`extend_tail.py` repairs scenes recorded before `encode.py` kept the last still hold.
