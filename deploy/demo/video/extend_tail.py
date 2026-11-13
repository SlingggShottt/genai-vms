"""Extends the end of already-encoded scenes whose last hold was cut (see encode.py): repeats the final
still frame for the missing time. Only for scenes recorded before that fix; `python extend_tail.py <out-dir>`."""

import json
import re
import subprocess
import sys
from pathlib import Path

out = Path(sys.argv[1]).resolve()


def last_srt_end(srt: Path) -> float:
    ends = re.findall(r"--> (\d+):(\d+):(\d+),(\d+)", srt.read_text())
    h, m, s, ms = map(int, ends[-1])
    return h * 3600 + m * 60 + s + ms / 1000


for d in sorted(out.glob("c*")):
    mp4, meta, srt = d / "demo.mp4", d / "meta.json", d / "demo.srt"
    if not (mp4.exists() and meta.exists() and srt.exists()):
        continue
    dur = json.loads(meta.read_text())["seconds"]
    tail = last_srt_end(srt) + 0.9 - dur
    if tail < 0.3 or (d / ".tail-done").exists():
        print(f"{d.name}: no tail to add ({tail:.1f} s)")
        continue
    tail = min(tail, 12.0)
    still = d / "still.png"
    run = lambda c: subprocess.run(["sg", "docker", "-c", c], check=True)  # noqa: E731
    run(f"docker run --rm -v '{d}':/work -w /work --entrypoint ffmpeg genai-vms-camera-sim -hide_banner -loglevel error -y -ss {dur - 0.6:.2f} -i demo.mp4 -frames:v 1 still.png")
    t_img = tail + 0.45
    flt = (f"[0:v]trim=0:{dur - 0.45:.2f},setpts=PTS-STARTPTS[a];"
           f"[1:v]fade=t=out:st={t_img - 0.4:.2f}:d=0.4,format=yuv420p,setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1:a=0")
    run(f"docker run --rm -v '{d}':/work -w /work --entrypoint ffmpeg genai-vms-camera-sim -hide_banner -loglevel error -y -i demo.mp4 -loop 1 -framerate 30 -t {t_img:.2f} -i still.png "
        f"-filter_complex '{flt}' -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -movflags +faststart out.mp4")
    (d / "out.mp4").replace(mp4)
    meta.write_text(json.dumps({"seconds": dur + tail}))
    still.unlink()
    (d / ".tail-done").write_text("1")
    print(f"{d.name}: +{tail:.1f} s")
