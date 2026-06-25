import numpy as np
from scipy.optimize import minimize
import json

N = 30
v_ex = np.zeros(N)
# Let's make an arc
for i in range(N):
    x = i - N/2
    v_ex[i] = max(0, 100 - x**2)

# Equality constraints
sum_ex = np.sum(v_ex)
w = np.arange(N, 0, -1)
w_sum_ex = np.sum(w * v_ex)

eq_cons = [
    {'type': 'eq', 'fun': lambda x: np.sum(x) - sum_ex},
    {'type': 'eq', 'fun': lambda x: np.sum(w * x) - w_sum_ex}
]

bounds = [(0, 300) for _ in range(N)]

D = np.zeros((N-2, N))
for i in range(N-2):
    D[i, i] = 1.0; D[i, i+1] = -2.0; D[i, i+2] = 1.0

delta = 0.1
def obj_l1(x):
    d2 = D @ x
    return np.sum(np.sqrt(d2**2 + delta**2) - delta)

res = minimize(obj_l1, v_ex, method='SLSQP', bounds=bounds, constraints=eq_cons)

print("Sum:", np.sum(res.x), "Target:", sum_ex)
print("Shape:", np.round(res.x).astype(int).tolist())
