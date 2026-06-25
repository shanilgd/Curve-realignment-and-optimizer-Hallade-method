import subprocess
import json

base_payload = {
    "stns": [i for i in range(10)],
    "v_ex": [0, 5, 10, 15, 20, 20, 15, 10, 5, 0],
    "slew_limit": 50.0,
    "max_slew_in": [],
    "max_slew_out": [],
    "locked_versines": [],
    "max_gradient": 40.0
}

def test_payload(mods, name):
    p = base_payload.copy()
    p.update(mods)
    res = subprocess.run(["python", "python_optimizer.py"], input=json.dumps(p), text=True, capture_output=True)
    if "'NoneType' object is not subscriptable" in res.stdout:
        print(f"FAILED: {name}")
    elif "error" in res.stdout:
        print(f"Error string: {res.stdout.strip()}")
    else:
        print(f"Passed: {name}")

test_payload({"max_slew_in": [None]}, "Null in array")
test_payload({"locked_versines": [{"stn": 5, "val": 10}]}, "Valid lock")
test_payload({"max_gradient": None}, "Null max_gradient")
test_payload({"max_gradient": 0}, "Zero max_gradient")
