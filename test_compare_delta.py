import json
import subprocess

code = open("python_optimizer_l1.py", "r").read()
code = code.replace("delta = 0.5", "delta = 0.05")
open("python_optimizer_l1.py", "w").write(code)

res_l1 = subprocess.run(["python", "python_optimizer_l1.py"], input=open("payload.json").read(), text=True, capture_output=True)

import json
print("EXG:", json.loads(open("payload.json").read())["v_ex"])
print("L1 :", json.loads(res_l1.stdout)["v_pro"])
