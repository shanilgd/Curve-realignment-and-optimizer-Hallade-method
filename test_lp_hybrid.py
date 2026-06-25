import numpy as np
from scipy.optimize import linprog
import json

N = 40
v_ex = np.zeros(N)
for i in range(5, 15): v_ex[i] = (i - 4) * 5
for i in range(15, 25): v_ex[i] = 50
for i in range(25, 35): v_ex[i] = 50 - (i - 24) * 5
v_ex[:3] = 0; v_ex[-3:] = 0

sum_ex = np.sum(v_ex)
w = np.arange(N, 0, -1)
w_sum_ex = np.sum(w * v_ex)

# V: 0 to N-1
# U1 (1st deriv): N to 2N-2 (len N-1)
# U2 (2nd deriv): 2N-1 to 3N-3 (len N-2)
n_vars = N + (N-1) + (N-2)
c = np.zeros(n_vars)
c[N: 2*N-1] = 1.0       # Weight for Total Variation (flattens tops)
c[2*N-1:] = 0.05        # Weight for 2nd deriv (straightens slopes)

A_eq = []
b_eq = []
eq1 = np.zeros(n_vars); eq1[:N] = 1.0
A_eq.append(eq1); b_eq.append(sum_ex)
eq2 = np.zeros(n_vars); eq2[:N] = w
A_eq.append(eq2); b_eq.append(w_sum_ex)

A_ub = []
b_ub = []

# U1 >= |V_i - V_{i-1}|
D1 = np.zeros((N-1, N))
for i in range(N-1):
    D1[i, i] = -1.0; D1[i, i+1] = 1.0
for i in range(N-1):
    r1 = np.zeros(n_vars); r1[:N] = D1[i, :]; r1[N+i] = -1.0
    A_ub.append(r1); b_ub.append(0)
    r2 = np.zeros(n_vars); r2[:N] = -D1[i, :]; r2[N+i] = -1.0
    A_ub.append(r2); b_ub.append(0)

# U2 >= |V_i - 2V_{i-1} + V_{i-2}|
D2 = np.zeros((N-2, N))
for i in range(N-2):
    D2[i, i] = 1.0; D2[i, i+1] = -2.0; D2[i, i+2] = 1.0
for i in range(N-2):
    r1 = np.zeros(n_vars); r1[:N] = D2[i, :]; r1[2*N-1+i] = -1.0
    A_ub.append(r1); b_ub.append(0)
    r2 = np.zeros(n_vars); r2[:N] = -D2[i, :]; r2[2*N-1+i] = -1.0
    A_ub.append(r2); b_ub.append(0)

# Slew Limit
L = np.tril(np.ones((N, N)))
L_shift = np.tril(np.ones((N, N)), -1)
M_slew = -2.0 * L_shift @ L
A_slew = M_slew
base = - (M_slew @ v_ex)

limit = 1000.0
for i in range(N):
    r1 = np.zeros(n_vars); r1[:N] = A_slew[i, :]; 
    A_ub.append(r1); b_ub.append(limit - base[i])
    r2 = np.zeros(n_vars); r2[:N] = -A_slew[i, :]; 
    A_ub.append(r2); b_ub.append(limit + base[i])

# Max Grad Limit
max_grad = 8.0
for i in range(N-1):
    r1 = np.zeros(n_vars); r1[:N] = D1[i, :]
    A_ub.append(r1); b_ub.append(max_grad)
    r2 = np.zeros(n_vars); r2[:N] = -D1[i, :]
    A_ub.append(r2); b_ub.append(max_grad)

bounds = [(0, 100) if v_ex[i] >= 0 else (-100, 0) for i in range(N)] + [(0, None) for _ in range((N-1)+(N-2))]
bounds[0] = (0, 0); bounds[1] = (0, 0); bounds[-1] = (0, 0); bounds[-2] = (0, 0)

res = linprog(c, A_ub=A_ub, b_ub=b_ub, A_eq=A_eq, b_eq=b_eq, bounds=bounds, method='highs')
print("LP Success:", res.success)
if res.success:
    print("PRO:", np.round(res.x[:N]).astype(int).tolist())
