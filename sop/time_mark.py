# Marks the start and end of one agent response in time.log (append-only).
# usage: python3 time_mark.py start | end "what was worked on"
# start saves the clock to $HOME/.time_start; end appends one line: date start end minutes day_total note
import sys, datetime, pathlib
from zoneinfo import ZoneInfo

ZONE = ZoneInfo("America/Chicago")  # set to your time zone (IANA name)
LOG = pathlib.Path(__file__).with_name("time.log")
STATE = pathlib.Path.home() / ".time_start"

now = datetime.datetime.now(ZONE).replace(microsecond=0, tzinfo=None)
mode = sys.argv[1] if len(sys.argv) > 1 else ""

if mode == "start":
    STATE.write_text(now.isoformat())
    print(f"start {now:%Y-%m-%d %H:%M:%S}")
    sys.exit()
if mode != "end":
    sys.exit('usage: time_mark.py start | end "note"')
if not STATE.exists():
    sys.exit("no start")
# one line, single spaces; checked before the start is consumed so end can be rerun
note = " ".join(" ".join(sys.argv[2:]).split())
if not note:
    sys.exit("no note")

start = datetime.datetime.fromisoformat(STATE.read_text().strip())
day = start.strftime("%Y-%m-%d")
minutes = round((now - start).total_seconds() / 60, 1)

total = minutes
if LOG.exists():
    # the last line of the day holds its running total; walk from the end
    for line in reversed(LOG.read_text(encoding="utf-8").splitlines()):
        parts = line.split()
        if len(parts) >= 5 and parts[0] == day:
            total = round(float(parts[4]) + minutes, 1)
            break

line = f"{day} {start:%H:%M:%S} {now:%H:%M:%S} {minutes} {total} {note}"
with LOG.open("a", encoding="utf-8") as f:
    f.write(line + "\n")
STATE.unlink()  # only after the line is written, so a failed write keeps the start
print(line)
