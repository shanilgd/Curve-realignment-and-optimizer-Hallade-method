import numpy as np
from scipy.optimize import minimize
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

eq_cons = [
    {'type': 'eq', 'fun': lambda x: np.sum(x) - sum_ex},
    {'type': 'eq', 'fun': lambda x: np.sum(w * x) - w_sum_ex}
]
bounds = [(0, 100) if v_ex[i] >= 0 else (-100, 0) for i in range(N)]
bounds[0] = (0, 0); bounds[1] = (0, 0); bounds[-1] = (0, 0); bounds[-2] = (0, 0)

L = np.tril(np.ones((N, N)))
L_shift = np.tril(np.ones((N, N)), -1)
M_slew = -2.0 * L_shift @ L
A_slew = M_slew
base = - (M_slew @ v_ex)

def obj_slew(x):
    slew = A_slew @ x + base
    return np.sum(slew**2)

# Add Gradient constraint
max_grad = 6.0
D1 = np.zeros((N-1, N))
for i in range(N-1):
    D1[i, i] = -1.0; D1[i, i+1] = 1.0

def grad_ineq(x):
    grad = D1 @ x
    return np.concatenate((max_grad - grad, grad - (-max_grad)))

grad_cons = {'type': 'ineq', 'fun': grad_ineq}

res = minimize(obj_slew, v_ex, method='SLSQP', bounds=bounds, constraints=[eq_cons[0], eq_cons[1], grad_cons], options={'maxiter': 1000})
print("Success:", res.success)
print("EXG:", np.round(v_ex).astype(int).tolist())
print("PRO:", np.round(res.x).astype(int).tolist())

slew = A_slew @ res.x + base
print("Max Slew:", np.max(np.abs(slew)))
