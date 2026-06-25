import numpy as np
from scipy.optimize import linprog
import json

N = 40
v_ex = np.zeros(N)
for i in range(5, 15): v_ex[i] = (i - 4) * 5
for i in range(15, 25): v_ex[i] = 50
for i in range(25, 35): v_ex[i] = 50 - (i - 24) * 5
np.random.seed(42)
v_ex += np.random.normal(0, 4, N)
v_ex[:3] = 0; v_ex[-3:] = 0

sum_ex = np.sum(v_ex)
w = np.arange(N, 0, -1)
w_sum_ex = np.sum(w * v_ex)

# V variables: 0 to N-1
# U variables (for |V'|): N to 2N-2
n_vars = N + (N-1)
c = np.zeros(n_vars)
c[N:] = 1.0 # Minimize |V'|

A_eq = []
b_eq = []
A_eq.append(np.concatenate([np.ones(N), np.zeros(N-1)]))
b_eq.append(sum_ex)
A_eq.append(np.concatenate([w, np.zeros(N-1)]))
b_eq.append(w_sum_ex)

A_ub = []
b_ub = []

# V_{i+1} - V_i - U_i <= 0
# -V_{i+1} + V_i - U_i <= 0
D1 = np.zeros((N-1, N))
for i in range(N-1):
    D1[i, i] = -1.0; D1[i, i+1] = 1.0
    
for i in range(N-1):
    row1 = np.zeros(n_vars); row1[:N] = D1[i, :]; row1[N+i] = -1.0
    A_ub.append(row1); b_ub.append(0)
    row2 = np.zeros(n_vars); row2[:N] = -D1[i, :]; row2[N+i] = -1.0
    A_ub.append(row2); b_ub.append(0)

# Slew limit
L = np.tril(np.ones((N, N)))
L_shift = np.tril(np.ones((N, N)), -1)
M_slew = -2.0 * L_shift @ L
A_slew = M_slew
base = - (M_slew @ v_ex)

limit = 1000.0 # INFINITE SLEW
for i in range(N):
    r1 = np.zeros(n_vars); r1[:N] = A_slew[i, :]; 
    A_ub.append(r1); b_ub.append(limit - base[i])
    r2 = np.zeros(n_vars); r2[:N] = -A_slew[i, :]; 
    A_ub.append(r2); b_ub.append(limit + base[i])

# Max Grad limit (let's say 5.0)
max_grad = 5.0
for i in range(N-1):
    r1 = np.zeros(n_vars); r1[:N] = D1[i, :]
    A_ub.append(r1); b_ub.append(max_grad)
    r2 = np.zeros(n_vars); r2[:N] = -D1[i, :]
    A_ub.append(r2); b_ub.append(max_grad)

bounds = [(0, 100) if v_ex[i] >= 0 else (-100, 0) for i in range(N)] + [(0, None) for _ in range(N-1)]
bounds[0] = (0, 0); bounds[1] = (0, 0); bounds[-1] = (0, 0); bounds[-2] = (0, 0)

res = linprog(c, A_ub=A_ub, b_ub=b_ub, A_eq=A_eq, b_eq=b_eq, bounds=bounds, method='highs')
print("LP Success:", res.success)
if res.success:
    print("PRO:", np.round(res.x[:N]).astype(int).tolist())
