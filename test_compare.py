import json
import subprocess
import copy

with open("python_optimizer.py", "r") as f:
    code = f.read()

# Replace objective
old_obj = """        DZ = D @ Z
        P_active = 2.0 * (DZ.T @ DZ)
        
        def objective(x_active):
            return 0.5 * (x_active.T @ P_active @ x_active)
            
        def jacobian(x_active):
            return P_active @ x_active"""

new_obj = """        DZ = D @ Z
        delta = 0.5
        
        def objective(x_active):
            d2 = DZ @ x_active
            return np.sum(np.sqrt(d2**2 + delta**2) - delta)
            
        def jacobian(x_active):
            d2 = DZ @ x_active
            grad_d2 = d2 / np.sqrt(d2**2 + delta**2)
            return DZ.T @ grad_d2"""

code_l1 = code.replace(old_obj, new_obj)

with open("python_optimizer_l1.py", "w") as f:
    f.write(code_l1)

# Run L2
res_l2 = subprocess.run(["python", "python_optimizer.py"], input=open("payload.json").read(), text=True, capture_output=True)
# Run L1
res_l1 = subprocess.run(["python", "python_optimizer_l1.py"], input=open("payload.json").read(), text=True, capture_output=True)

import json
print("EXG:", json.loads(open("payload.json").read())["v_ex"])
print("L2 :", json.loads(res_l2.stdout)["v_pro"])
print("L1 :", json.loads(res_l1.stdout)["v_pro"])
