import json
import subprocess

# Simple curve
v_ex = [0, 5, 10, 15, 20, 20, 20, 20, 15, 10, 5, 0]
v_ex[5] = 18 # Add a dip

stns = list(range(len(v_ex)))
payload = {
    "stns": stns,
    "v_ex": v_ex,
    "max_slew_in": [],
    "max_slew_out": [],
    "slew_limit": 50.0,
    "locked_versines": [],
    "max_gradient": None
}

with open("payload.json", "w") as f:
    json.dump(payload, f)
