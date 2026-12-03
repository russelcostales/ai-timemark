# TIME MARKING

PURPOSE: record how long the agent spends on each response, per day, and what it worked on. the Timemark app reads the log.
SETUP: put this file, time_mark.py and the log in one folder of your SOPs. set ZONE in time_mark.py. the start mark must be the first tool call of every turn.
SETUP PYTHON: python 3.9+. on Windows: pip install tzdata, and use py or python where this SOP says python3.
FILE: time.log, next to time_mark.py. append-only, script-owned; never delete or hand-edit.
SCRIPT: <absolute path>/time_mark.py. replace with the real path; the shell may not start in the repo.

## FORMAT
FORMAT LINE: date start end minutes day_total note. space-separated, one line per response, appended in the order responses end. note is the rest of the line.
FORMAT DATE: the day the response started. times are in the script's ZONE, HH:MM:SS. minutes to one decimal.
FORMAT TOTAL: day_total is the day's running sum including this line. the last line for a date is that day's total.
FORMAT NOTE: what the response worked on. one plain line, under 80 characters, no quotes, $, backticks or backslashes; the shell expands them. name the work, not the steps: "login form validation #12", not "read files and edited form.ts".
FORMAT EXAMPLE: 2026-12-07 09:12:03 09:40:11 28.1 61.4 login form validation #12

## MARK
MARK START: first tool call of every turn, before anything else: python3 <absolute path>/time_mark.py start.
MARK END: last tool call of every turn, right before the final reply: python3 <absolute path>/time_mark.py end "note". a question to the owner mid-turn is not the end; mark once after the turn's last tool call.
MARK EVERY: every turn, including turns that need no other tool. a turn with no shell cannot be marked; say so in the reply.

## FAIL
FAIL NO START: end exits "no start". the start call was skipped. do not guess a start; write nothing for that turn and say so in the reply.
FAIL NO NOTE: end exits "no note". the start is kept; run end again with the note.
FAIL SHARED: the start is saved in ~/.time_start for the machine user. two chats on one machine user at once overwrite each other's start.
