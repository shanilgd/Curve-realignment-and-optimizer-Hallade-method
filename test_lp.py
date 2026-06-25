import numpy as np
from scipy.optimize import linprog
import json

N = 30
v_ex = np.zeros(N)
for i in range(N):
    x = i - N/2
    v_ex[i] = max(0, 100 - x**2)

sum_ex = np.sum(v_ex)
w = np.arange(N, 0, -1)
w_sum_ex = np.sum(w * v_ex)

# V variables: 0 to N-1
# U variables: N to 2N-3
n_vars = N + (N-2)

c = np.zeros(n_vars)
c[N:] = 1.0 # Minimize sum of U

A_eq = []
b_eq = []

# Sum eq
eq1 = np.zeros(n_vars); eq1[:N] = 1.0
A_eq.append(eq1); b_eq.append(sum_ex)

# W-Sum eq
eq2 = np.zeros(n_vars); eq2[:N] = w
A_eq.append(eq2); b_eq.append(w_sum_ex)

# Endpoints = 0
eq3 = np.zeros(n_vars); eq3[0] = 1.0
A_eq.append(eq3); b_eq.append(0)
eq4 = np.zeros(n_vars); eq4[1] = 1.0
A_eq.append(eq4); b_eq.append(0)
eq5 = np.zeros(n_vars); eq5[-1] = 1.0
A_eq.append(eq5); b_eq.append(0)
eq6 = np.zeros(n_vars); eq6[-2] = 1.0
A_eq.append(eq6); b_eq.append(0)

A_ub = []
b_ub = []

# D V - U <= 0
# -D V - U <= 0
for i in range(N-2):
    row1 = np.zeros(n_vars)
    row1[i] = 1.0; row1[i+1] = -2.0; row1[i+2] = 1.0
    row1[N+i] = -1.0
    A_ub.append(row1); b_ub.append(0)
    
    row2 = np.zeros(n_vars)
    row2[i] = -1.0; row2[i+1] = 2.0; row2[i+2] = -1.0
    row2[N+i] = -1.0
    A_ub.append(row2); b_ub.append(0)

bounds = [(0, 300) for _ in range(N)] + [(0, None) for _ in range(N-2)]

res = linprog(c, A_ub=A_ub, b_ub=b_ub, A_eq=A_eq, b_eq=b_eq, bounds=bounds, method='highs')

print("LP Success:", res.success)
if res.success:
    print("Shape:", np.round(res.x[:N]).astype(int).tolist())
else:
    print("Failed")
