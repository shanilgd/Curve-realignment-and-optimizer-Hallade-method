import numpy as np
from scipy.optimize import linprog
import json

# Existing curve: Trapezoid + noise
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
# U variables (for |V''|): N to 2N-3
# T variables (for |V - V_ex|): 2N-2 to 3N-3
n_vars = N + (N-2) + N
c = np.zeros(n_vars)

alpha = 0.05 # small penalty on deviating from original shape
c[N : 2*N-2] = 1.0       # minimize |V''|
c[2*N-2 : 3*N-2] = alpha # minimize |V - V_ex|

A_eq = []
b_eq = []
A_eq.append(np.concatenate([np.ones(N), np.zeros(n_vars - N)]))
b_eq.append(sum_ex)
A_eq.append(np.concatenate([w, np.zeros(n_vars - N)]))
b_eq.append(w_sum_ex)

A_ub = []
b_ub = []
# D V - U <= 0
# -D V - U <= 0
D = np.zeros((N-2, N))
for i in range(N-2):
    D[i, i] = 1.0; D[i, i+1] = -2.0; D[i, i+2] = 1.0
for i in range(N-2):
    row1 = np.zeros(n_vars); row1[:N] = D[i, :]; row1[N+i] = -1.0
    A_ub.append(row1); b_ub.append(0)
    row2 = np.zeros(n_vars); row2[:N] = -D[i, :]; row2[N+i] = -1.0
    A_ub.append(row2); b_ub.append(0)

# V - V_ex - T <= 0  => V - T <= V_ex
# -V + V_ex - T <= 0 => -V - T <= -V_ex
for i in range(N):
    row1 = np.zeros(n_vars); row1[i] = 1.0; row1[2*N-2 + i] = -1.0
    A_ub.append(row1); b_ub.append(v_ex[i])
    row2 = np.zeros(n_vars); row2[i] = -1.0; row2[2*N-2 + i] = -1.0
    A_ub.append(row2); b_ub.append(-v_ex[i])

bounds = [(0, 100) if v_ex[i] >= 0 else (-100, 0) for i in range(N)] + [(0, None) for _ in range(N-2)] + [(0, None) for _ in range(N)]
bounds[0] = (0, 0); bounds[1] = (0, 0); bounds[-1] = (0, 0); bounds[-2] = (0, 0)

res = linprog(c, A_ub=A_ub, b_ub=b_ub, A_eq=A_eq, b_eq=b_eq, bounds=bounds, method='highs')
print("LP Success:", res.success)
print("EXG:", np.round(v_ex).astype(int).tolist())
if res.success:
    print("PRO:", np.round(res.x[:N]).astype(int).tolist())
