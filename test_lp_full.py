import numpy as np
from scipy.optimize import linprog
import json

# Real-ish curve
N = 40
v_ex = np.zeros(N)
for i in range(5, 15): v_ex[i] = (i - 4) * 5
for i in range(15, 25): v_ex[i] = 50
for i in range(25, 35): v_ex[i] = 50 - (i - 24) * 5
np.random.seed(42)
v_ex += np.random.normal(0, 4, N)
v_ex[:3] = 0; v_ex[-3:] = 0

active_indices = np.arange(N)
n_active = N

n_vars = n_active + (n_active - 2)
c = np.zeros(n_vars)
c[n_active:] = 1.0

A_eq = []
b_eq = []
# Sum eq
A_eq.append(np.concatenate([np.ones(n_active), np.zeros(n_active-2)]))
b_eq.append(np.sum(v_ex))
# Weighted sum
w = np.arange(N, 0, -1)[active_indices]
A_eq.append(np.concatenate([w, np.zeros(n_active-2)]))
b_eq.append(np.sum(w * v_ex[active_indices]))

A_ub = []
b_ub = []
# D V - U <= 0  ==> D V - U <= 0
# -D V - U <= 0 ==> -D V - U <= 0
D = np.zeros((n_active-2, n_active))
for i in range(n_active-2):
    D[i, i] = 1.0; D[i, i+1] = -2.0; D[i, i+2] = 1.0

for i in range(n_active-2):
    row1 = np.zeros(n_vars); row1[:n_active] = D[i, :]; row1[n_active+i] = -1.0
    A_ub.append(row1); b_ub.append(0)
    row2 = np.zeros(n_vars); row2[:n_active] = -D[i, :]; row2[n_active+i] = -1.0
    A_ub.append(row2); b_ub.append(0)

# Slew Limit
L = np.tril(np.ones((N, N)))
L_shift = np.tril(np.ones((N, N)), -1)
M_slew = -2.0 * L_shift @ L
A_slew = M_slew
base = - (M_slew @ v_ex)

limit = 20.0
for i in range(N):
    # A_slew @ V_active <= limit - base
    r1 = np.zeros(n_vars); r1[:n_active] = A_slew[i, :]; 
    A_ub.append(r1); b_ub.append(limit - base[i])
    # -A_slew @ V_active <= limit + base
    r2 = np.zeros(n_vars); r2[:n_active] = -A_slew[i, :]; 
    A_ub.append(r2); b_ub.append(limit + base[i])

bounds = [(0, 100) if v_ex[i] >= 0 else (-100, 0) for i in range(N)] + [(0, None) for _ in range(n_active-2)]

res = linprog(c, A_ub=A_ub, b_ub=b_ub, A_eq=A_eq, b_eq=b_eq, bounds=bounds, method='highs')
print("LP Success:", res.success)
print("EXG:", np.round(v_ex).astype(int).tolist())
if res.success:
    print("PRO:", np.round(res.x[:n_active]).astype(int).tolist())
